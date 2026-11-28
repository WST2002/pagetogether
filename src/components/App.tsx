"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { languageByCode, type LangCode } from "@/i18n/languages";
import { loadMessages, t, type MessageKey } from "@/i18n/messages";
import type { InferenceSourceLabel } from "@/lib/ai/models";
import { buildExplainPrompt, buildJudgePrompt, type Explanation } from "@/lib/ai/prompts";
import { nanoStatus, readRoute, type NanoStatus, type ReadMode } from "@/lib/ai/route";
import { AiError, withTimeout } from "@/lib/ai/resilience";
import { progressFromPage, weekSummary } from "@/lib/progress";
import { prepareImage } from "@/lib/image";
import { demoPage } from "@/lib/demoPage";
import { applyCloudVerdicts, applyCorrection, type CloudVerdict, type PageResult } from "@/lib/pageResult";
import { DEFAULT_SETTINGS, getSettings, listPages, savePage, saveSettings, type SavedPage, type Settings } from "@/lib/store";
import { setTourDone, tourDone } from "@/lib/tour";
import { I18nProvider } from "./i18n";
import { ConsentSheet } from "./result";
import { AskScreen, ExplainScreen, HomeScreen, ReadingScreen, ResultScreen, SettingsScreen, TeacherScreen, WelcomeScreen } from "./screens";
import { Tour } from "./Tour";

export type Screen = "welcome" | "home" | "reading" | "result" | "explain" | "ask" | "teacher" | "settings";

// Where Back goes when there is no app history behind the screen (after a reload or an opened link).
const PARENT: Partial<Record<Screen, Screen>> = { welcome: "home", result: "home", explain: "result", ask: "result", teacher: "result", settings: "home" };

export interface Session {
  id: string;
  createdAt: number;
  photoUrl: string;
  page: PageResult;
  source: InferenceSourceLabel;
  photoSent: boolean;
  textChars: number;
  explanations: Partial<Record<LangCode, { explanation: Explanation; source: InferenceSourceLabel }>>;
  // The ready-made sample page the guide opens on before any page is checked: never saved, never read by any AI.
  demo?: boolean;
}

export interface ReadingState {
  photoUrl: string;
  phase: "preparing" | "reading-device" | "reading-cloud" | "checking";
  // Where the page was read, so the steps keep saying it while the answers are checked.
  cloud?: boolean;
  error?: { key: MessageKey; canTryCloud: boolean };
}

type Image = { base64: string; mimeType: string };

const offline = () => typeof navigator !== "undefined" && navigator.onLine === false;
const errorKey = (error: unknown): MessageKey => (error instanceof AiError ? `error.${error.kind}` : offline() ? "error.offline" : "error.generic");

// The AI code loads after the first screen (keeps startup light), then is cached for offline use.
const warmAiCode = () => Promise.all([import("@/lib/ai/readPage"), import("@/lib/ai/explain"), import("@/lib/cloudData")]);
// A last guard over the whole read (loading the AI code, the security token, the model): the parent never waits forever.
const READ_LIMIT_MS: Record<ReadMode, number> = { "on-device": 200_000, cloud: 90_000 };
const newId = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : String(Date.now()));

// Only cloud verdicts for items the parent has not changed since the request was sent.
function stillMatching(verdicts: CloudVerdict[], sent: PageResult, now: PageResult): CloudVerdict[] {
  return verdicts.filter(({ index }) => {
    const before = sent.items[index];
    const after = now.items[index];
    return before && after && before.question === after.question && before.childAnswer === after.childAnswer;
  });
}

export default function App() {
  const [ready, setReady] = useState(false);
  const [settings, setSettingsState] = useState<Settings>(DEFAULT_SETTINGS);
  const [screen, setScreen] = useState<Screen>("home");
  const [nano, setNano] = useState<NanoStatus>("unavailable");
  const [session, setSessionState] = useState<Session | null>(null);
  const [reading, setReading] = useState<ReadingState | null>(null);
  const [consent, setConsent] = useState<{ image: Image; photoUrl: string; run: number } | null>(null);
  const [recent, setRecent] = useState<SavedPage[]>([]);
  const [week, setWeek] = useState<{ strong: string[]; weak: string[] }>({ strong: [], weak: [] });
  const [busy, setBusy] = useState<ReadonlySet<string>>(new Set());
  const [notice, setNotice] = useState<MessageKey | null>(null);

  // Refs hold the latest values for async work that finishes after the parent has moved on.
  const runId = useRef(0);
  const screenRef = useRef<Screen>("home");
  const sessionRef = useRef<Session | null>(null);
  const settingsRef = useRef<Settings>(DEFAULT_SETTINGS);
  const photoRef = useRef<string | null>(null);
  const lastImage = useRef<{ image: Image; photoUrl: string; run: number } | null>(null);
  const recorded = useRef(new Set<string>());

  const setSession = useCallback((update: Session | null | ((current: Session | null) => Session | null)) => {
    const next = typeof update === "function" ? update(sessionRef.current) : update;
    sessionRef.current = next;
    setSessionState(next);
    return next;
  }, []);

  const releasePhoto = useCallback(() => {
    if (photoRef.current) URL.revokeObjectURL(photoRef.current);
    photoRef.current = null;
  }, []);

  const markBusy = (key: string, on: boolean) =>
    setBusy((current) => {
      const next = new Set(current);
      if (on) next.add(key);
      else next.delete(key);
      return next;
    });

  const refreshRecent = useCallback(async () => {
    const pages = await listPages().catch(() => []);
    setRecent(pages);
    const entries = pages.flatMap((saved) => {
      const progress = progressFromPage(saved.page, saved.createdAt);
      return progress ? [progress] : [];
    });
    setWeek(weekSummary(entries, Date.now()));
  }, []);

  // Other open tabs of the app hear when pages are saved or deleted here, so their lists never show deleted pages.
  const pagesChannel = useRef<BroadcastChannel | null>(null);
  // Set further down, once the screen helpers exist: a page deleted in another tab is closed here too.
  const deletedElsewhere = useRef<() => void>(() => undefined);
  useEffect(() => {
    if (typeof BroadcastChannel === "undefined") return;
    const channel = new BroadcastChannel("pagetogether-pages");
    channel.onmessage = (event: MessageEvent) => {
      if (event.data === "deleted") deletedElsewhere.current();
      void refreshRecent();
    };
    pagesChannel.current = channel;
    return () => channel.close();
  }, [refreshRecent]);

  // Where the next screen should be scrolled to: the top for a new screen, the old place when going Back.
  const scrollTarget = useRef(0);
  const go = useCallback((next: Screen, replace = false) => {
    // Remember how far down this screen was, so Back can return to the same place.
    if (!replace) history.replaceState({ ...history.state, scroll: window.scrollY }, "");
    scrollTarget.current = 0;
    screenRef.current = next;
    setScreen(next);
    // depth = how many app screens are behind this one, so Back never leaves the app.
    const depth = (history.state?.depth ?? 0) + (replace ? 0 : 1);
    if (typeof history !== "undefined") (replace ? history.replaceState : history.pushState).call(history, { screen: next, depth }, "");
  }, []);

  useEffect(() => {
    deletedElsewhere.current = () => {
      releasePhoto();
      setSession(null);
      recorded.current.clear();
      if (["result", "explain", "ask", "teacher"].includes(screenRef.current)) go("home", true);
    };
  }, [go, releasePhoto, setSession]);

  // Stops any reading in progress: its result, error or consent request will be ignored.
  const abortReading = useCallback(() => {
    runId.current++;
    setReading(null);
    setConsent(null);
    if (!sessionRef.current || sessionRef.current.photoUrl !== photoRef.current) releasePhoto();
  }, [releasePhoto]);

  useEffect(() => {
    (async () => {
      const stored = await getSettings().catch(() => DEFAULT_SETTINGS);
      await loadMessages(stored.lang).catch(() => undefined);
      settingsRef.current = stored;
      setSettingsState(stored);
      await refreshRecent();
      setNano(await nanoStatus());
      const first: Screen = stored.chosenLanguage ? "home" : "welcome";
      screenRef.current = first;
      setScreen(first);
      history.replaceState({ screen: first, depth: 0 }, "");
      history.scrollRestoration = "manual";
      setReady(true);
      const idle = (callback: () => void) => ("requestIdleCallback" in window ? requestIdleCallback(callback) : setTimeout(callback, 1500));
      idle(() => void warmAiCode().catch(() => undefined));
    })();
    const onPop = (event: PopStateEvent) => {
      if (screenRef.current === "reading") abortReading();
      const next = (event.state?.screen as Screen) ?? "home";
      scrollTarget.current = event.state?.scroll ?? 0;
      screenRef.current = next;
      setScreen(next);
    };
    addEventListener("popstate", onPop);
    return () => removeEventListener("popstate", onPop);
  }, [refreshRecent, abortReading]);

  useEffect(() => {
    const language = languageByCode(settings.lang);
    document.documentElement.lang = language.bcp47;
    document.documentElement.dir = language.dir;
    document.title = t(settings.lang, "app.name");
  }, [settings.lang]);

  // Merges into the latest settings, so quick taps (pick a language, then Continue) never undo each other.
  const updateSettings = async (patch: Partial<Settings>) => {
    const next = { ...settingsRef.current, ...patch };
    settingsRef.current = next;
    await loadMessages(next.lang).catch(() => undefined);
    setSettingsState(settingsRef.current);
    await saveSettings(settingsRef.current).catch(() => undefined);
  };

  const persist = async (next: Session) => {
    if (next.demo) return;
    const explanations = Object.fromEntries(Object.entries(next.explanations).map(([lang, value]) => [lang, value?.explanation]));
    await savePage({ id: next.id, createdAt: next.createdAt, page: next.page, source: next.source, explanations }).catch(() => undefined);
    await refreshRecent();
    pagesChannel.current?.postMessage("changed");
  };

  const read = async (image: Image, photoUrl: string, mode: ReadMode, run: number) => {
    if (run !== runId.current) return;
    setConsent(null);
    setReading({ photoUrl, phase: mode === "on-device" ? "reading-device" : "reading-cloud" });
    if (screenRef.current !== "reading") go("reading");
    try {
      const result = await withTimeout(
        import("@/lib/ai/readPage").then(({ readPage }) => readPage(image, mode)),
        READ_LIMIT_MS[mode],
      );
      if (run !== runId.current) return;
      setReading({ photoUrl, phase: "checking", cloud: result.source === "cloud" });
      const next: Session = { id: newId(), createdAt: Date.now(), photoUrl, page: result.page, source: result.source, photoSent: mode === "cloud", textChars: 0, explanations: {} };
      setSession(next);
      await persist(next);
      if (run !== runId.current) return;
      setReading(null);
      go("result", true);
    } catch (error) {
      if (run !== runId.current) return;
      setReading({ photoUrl, phase: mode === "on-device" ? "reading-device" : "reading-cloud", error: { key: errorKey(error), canTryCloud: mode === "on-device" } });
    }
  };

  const startWithPhoto = async (file: Blob) => {
    const run = ++runId.current;
    setNotice(null);
    setConsent(null);
    releasePhoto();
    const photoUrl = URL.createObjectURL(file);
    photoRef.current = photoUrl;
    setSession(null);
    setReading({ photoUrl, phase: "preparing" });
    go("reading");
    let image: Image;
    try {
      const prepared = await prepareImage(file);
      if (prepared.blank) {
        // Nothing written on it: say so here, the photo never goes to any AI.
        if (run === runId.current) setReading({ photoUrl, phase: "preparing", error: { key: "error.empty", canTryCloud: false } });
        return;
      }
      image = { base64: prepared.base64, mimeType: prepared.mimeType };
    } catch {
      if (run === runId.current) setReading({ photoUrl, phase: "preparing", error: { key: "error.notPhoto", canTryCloud: false } });
      return;
    }
    if (run !== runId.current) return;
    lastImage.current = { image, photoUrl, run };
    const status = await nanoStatus();
    if (run !== runId.current) return;
    setNano(status);
    if (readRoute(status, false, settingsRef.current.readMode) === "on-device") await read(image, photoUrl, "on-device", run);
    // With no network the cloud cannot help: say so now, instead of asking to send the photo and failing after Yes.
    else if (offline()) setReading({ photoUrl, phase: "preparing", error: { key: "error.offline", canTryCloud: false } });
    else setConsent({ image, photoUrl, run });
  };

  const openSaved = (saved: SavedPage) => {
    runId.current++;
    releasePhoto();
    const explanations = Object.fromEntries(
      Object.entries(saved.explanations ?? {}).map(([lang, explanation]) => [lang, { explanation, source: "cloud" as const }]),
    );
    setSession({ id: saved.id, createdAt: saved.createdAt, photoUrl: "", page: saved.page, source: saved.source, photoSent: false, textChars: 0, explanations });
    go("result");
  };

  const trySample = async (name: string) => {
    const url = `/demo/${name}.jpg`;
    let blob: Blob;
    try {
      const response = await fetch(url);
      if (!response.ok) throw new Error(`sample ${response.status}`);
      blob = await response.blob();
    } catch (error) {
      // Offline (or the file is missing): say so instead of a tap that does nothing.
      runId.current++;
      setReading({ photoUrl: url, phase: "preparing", error: { key: errorKey(error), canTryCloud: false } });
      go("reading");
      return;
    }
    await startWithPhoto(blob);
  };

  // After the offline message: a sample is fetched again; a photo already prepared goes on to the cloud question.
  const retryRead = () => {
    if (offline() || !reading) return;
    const sample = reading.photoUrl.match(/^\/demo\/([\w-]+)\.jpg$/)?.[1];
    if (sample) {
      void trySample(sample);
      return;
    }
    const last = lastImage.current;
    if (!last || last.run !== runId.current) return;
    setReading({ photoUrl: last.photoUrl, phase: "preparing" });
    setConsent(last);
  };
  const retryWhenOnline = useRef(retryRead);
  useEffect(() => {
    retryWhenOnline.current = retryRead;
  });
  const waitingForNetwork = screen === "reading" && reading?.error?.key === "error.offline";
  useEffect(() => {
    if (!waitingForNetwork) return;
    const onOnline = () => retryWhenOnline.current();
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, [waitingForNetwork]);

  const fixItem = (index: number, answer: string, question: string) => {
    const next = setSession((current) => current && { ...current, page: applyCorrection(current.page, index, answer, question), explanations: {} });
    if (next) void persist(next);
  };

  const checkOthers = async () => {
    const sent = sessionRef.current;
    if (!sent || busy.has("judge")) return;
    markBusy("judge", true);
    setNotice(null);
    try {
      const chars = buildJudgePrompt(sent.page).length;
      const { judgeOpenAnswers } = await import("@/lib/ai/explain");
      const verdicts = await judgeOpenAnswers(sent.page);
      const next = setSession((current) =>
        current && current.id === sent.id
          ? {
              ...current,
              page: applyCloudVerdicts(current.page, stillMatching(verdicts, sent.page, current.page)),
              textChars: current.textChars + chars,
              explanations: {},
            }
          : current,
      );
      if (next && next.id === sent.id) void persist(next);
    } catch (error) {
      if (sessionRef.current?.id === sent.id) setNotice(errorKey(error));
    } finally {
      markBusy("judge", false);
    }
  };

  const explain = async (lang: LangCode) => {
    const sent = sessionRef.current;
    const key = `explain:${lang}`;
    if (!sent || sent.explanations[lang] || busy.has(key)) return;
    markBusy(key, true);
    setNotice(null);
    try {
      const chars = buildExplainPrompt(sent.page, lang).length;
      const { explainPage } = await import("@/lib/ai/explain");
      const result = await explainPage(sent.page, lang);
      const next = setSession((current) => {
        if (!current || current.id !== sent.id) return current;
        const fresh = current.page === sent.page;
        return { ...current, textChars: current.textChars + chars, explanations: fresh ? { ...current.explanations, [lang]: result } : current.explanations };
      });
      if (next && next.id === sent.id) {
        void persist(next);
        const progress = progressFromPage(next.page, next.createdAt);
        if (progress && !next.demo && !recorded.current.has(next.id)) {
          recorded.current.add(next.id);
          void import("@/lib/cloudData").then((m) => m.recordProgress(progress)).catch(() => recorded.current.delete(next.id));
        }
      }
    } catch (error) {
      if (sessionRef.current?.id === sent.id) setNotice(errorKey(error));
    } finally {
      markBusy(key, false);
    }
  };

  // After a reload the page and photo are gone from memory, but history still has those screens: show home instead of a blank page.
  const missing = (["result", "explain", "ask"].includes(screen) && !session) || (screen === "reading" && !reading);
  const shown: Screen = missing ? "home" : screen;
  const [touring, setTouring] = useState(false);

  // A new screen moves keyboard and screen-reader focus to its heading, so it is announced and Tab starts at the top.
  const firstScreen = useRef(true);
  useEffect(() => {
    if (!ready) return;
    if (firstScreen.current) {
      firstScreen.current = false;
      return;
    }
    window.scrollTo({ top: scrollTarget.current, behavior: "instant" });
    const heading = document.querySelector<HTMLElement>("main h1");
    if (!heading || heading.contains(document.activeElement)) return;
    heading.tabIndex = -1;
    heading.focus({ preventScroll: true });
  }, [shown, ready]);

  // The first result screen gets the tour, once the answer cards have finished sliding in.
  useEffect(() => {
    if (shown !== "result" || !session || tourDone()) return;
    const timer = setTimeout(() => setTouring(true), 900);
    return () => clearTimeout(timer);
  }, [shown, session]);

  const endTour = useCallback(() => {
    setTourDone(true);
    setTouring(false);
  }, []);

  if (!ready) return <main className="min-h-dvh" />;

  // With app history behind us, use the browser's Back (keeps it in step); otherwise go to the parent screen.
  const back = () => {
    if ((history.state?.depth ?? 0) > 0) history.back();
    else go(PARENT[screenRef.current] ?? "home", true);
  };
  const view = (() => {
    switch (shown) {
      case "welcome":
        return (
          <WelcomeScreen
            lang={settings.lang}
            onPick={(lang) => void updateSettings({ lang })}
            onBack={settings.chosenLanguage ? back : undefined}
            onContinue={() => {
              if (settings.chosenLanguage) return back();
              void updateSettings({ chosenLanguage: true });
              go("home", true);
            }}
          />
        );
      case "reading":
        return reading ? (
          <ReadingScreen
            state={reading}
            deviceFirst={readRoute(nano, false, settings.readMode) === "on-device"}
            onCancel={() => {
              abortReading();
              go("home", true);
            }}
            onTryCloud={() => {
              const last = lastImage.current;
              if (last && last.run === runId.current) setConsent(last);
            }}
            onRetry={retryRead}
            onHome={() => {
              abortReading();
              go("home", true);
            }}
          />
        ) : null;
      case "result":
        return session ? (
          <ResultScreen
            session={session}
            busy={busy}
            notice={notice}
            onFix={fixItem}
            onCheckOthers={checkOthers}
            onExplain={() => go("explain")}
            onAsk={() => go("ask")}
            onTeacher={() => go("teacher")}
            onNewPage={() => go("home")}
            onBack={back}
            onReadInCloud={
              // A page opened from "Earlier pages" has no photo (photos are never saved).
              session.photoUrl
                ? () => {
                    const last = lastImage.current;
                    if (last && last.photoUrl === session.photoUrl && last.run === runId.current) setConsent(last);
                  }
                : undefined
            }
          />
        ) : null;
      case "explain":
        return session ? <ExplainScreen session={session} busy={busy} notice={notice} onLoad={explain} onBack={back} /> : null;
      case "ask":
        return session ? <AskScreen session={session} busy={busy} notice={notice} onLoad={explain} onBack={back} /> : null;
      case "teacher":
        return (
          <TeacherScreen
            session={session}
            childName={settings.childName}
            onSent={(chars) => {
              const id = sessionRef.current?.id;
              setSession((current) => (current && current.id === id ? { ...current, textChars: current.textChars + chars } : current));
            }}
            onBack={back}
          />
        );
      case "settings":
        return (
          <SettingsScreen
            settings={settings}
            nano={nano}
            onSetupDevice={async (onProgress) => {
              try {
                const { prepareDeviceModel } = await import("@/lib/ai/readPage");
                await prepareDeviceModel(onProgress);
                return true;
              } catch {
                return false;
              } finally {
                setNano(await nanoStatus());
              }
            }}
            onChange={(next) => void updateSettings(next)}
            onTourAgain={() => {
              setTourDone(false);
              // Always something to see at once: the page on screen, the newest saved page, or a sample page.
              if (session) go("result");
              else if (recent[0]) openSaved(recent[0]);
              else {
                runId.current++;
                releasePhoto();
                setSession({ id: "demo", createdAt: Date.now(), photoUrl: "", page: demoPage(), source: "cloud", photoSent: false, textChars: 0, explanations: {}, demo: true });
                go("result");
              }
            }}
            onDeleted={async () => {
              releasePhoto();
              setSession(null);
              recorded.current.clear();
              setRecent([]);
              setWeek({ strong: [], weak: [] });
              pagesChannel.current?.postMessage("deleted");
              await updateSettings({ ...DEFAULT_SETTINGS, lang: settingsRef.current.lang, chosenLanguage: true });
            }}
            onBack={back}
          />
        );
      default:
        return (
          <HomeScreen
            recent={recent}
            week={week}
            onPhoto={startWithPhoto}
            onSample={trySample}
            onOpen={openSaved}
            onSettings={() => go("settings")}
            onLanguage={() => go("welcome")}
          />
        );
    }
  })();

  return (
    <I18nProvider lang={settings.lang} voiceRate={settings.voiceRate}>
      <main className="mx-auto min-h-dvh w-full max-w-xl px-[16px] pb-16 pt-4 md:max-w-3xl md:px-[24px] lg:max-w-6xl lg:px-10 lg:pt-8" inert={consent !== null}>
        <div key={shown} className="screen-in">
          {view}
        </div>
      </main>
      {touring && shown === "result" && !consent && <Tour onDone={endTour} />}
      {consent && (
        <ConsentSheet
          deviceCanRead={nano === "available"}
          onSetupDevice={
            nano === "downloadable" || nano === "downloading"
              ? () => {
                  abortReading();
                  go("settings", true);
                }
              : undefined
          }
          onYes={() => void read(consent.image, consent.photoUrl, "cloud", consent.run)}
          onNo={() => {
            abortReading();
            go("home", true);
          }}
        />
      )}
    </I18nProvider>
  );
}
