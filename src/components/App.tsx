"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { languageByCode, type LangCode } from "@/i18n/languages";
import { loadMessages, t, type MessageKey } from "@/i18n/messages";
import type { InferenceSourceLabel } from "@/lib/ai/models";
import { buildExplainPrompt, buildJudgePrompt, type Explanation } from "@/lib/ai/prompts";
import { nanoStatus, readRoute, type NanoStatus, type ReadMode } from "@/lib/ai/route";
import { AiError } from "@/lib/ai/resilience";
import { progressFromPage, weekSummary } from "@/lib/progress";
import { prepareImage } from "@/lib/image";
import { applyCloudVerdicts, applyCorrection, type PageResult } from "@/lib/pageResult";
import { DEFAULT_SETTINGS, getSettings, listPages, savePage, saveSettings, type SavedPage, type Settings } from "@/lib/store";
import { I18nProvider } from "./i18n";
import { ConsentSheet } from "./result";
import { AskScreen, ExplainScreen, HomeScreen, ReadingScreen, ResultScreen, SettingsScreen, TeacherScreen, WelcomeScreen } from "./screens";

export type Screen = "welcome" | "home" | "reading" | "result" | "explain" | "ask" | "teacher" | "settings";

export interface Session {
  id: string;
  photoUrl: string;
  page: PageResult;
  source: InferenceSourceLabel;
  photoSent: boolean;
  textChars: number;
  explanations: Partial<Record<LangCode, { explanation: Explanation; source: InferenceSourceLabel }>>;
}

export interface ReadingState {
  photoUrl: string;
  phase: "preparing" | "reading-device" | "reading-cloud" | "checking";
  error?: { key: MessageKey; canTryCloud: boolean };
}

const offline = () => typeof navigator !== "undefined" && navigator.onLine === false;
const errorKey = (error: unknown): MessageKey => (error instanceof AiError ? `error.${error.kind}` : offline() ? "error.offline" : "error.generic");

// The AI code loads after the first screen (keeps startup light), then is cached for offline use.
const warmAiCode = () => Promise.all([import("@/lib/ai/readPage"), import("@/lib/ai/explain"), import("@/lib/cloudData")]);
const newId = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : String(Date.now()));

export default function App() {
  const [ready, setReady] = useState(false);
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [screen, setScreen] = useState<Screen>("home");
  const [nano, setNano] = useState<NanoStatus>("unavailable");
  const [session, setSession] = useState<Session | null>(null);
  const [reading, setReading] = useState<ReadingState | null>(null);
  const [consent, setConsent] = useState<{ image: { base64: string; mimeType: string }; photoUrl: string } | null>(null);
  const [recent, setRecent] = useState<SavedPage[]>([]);
  const [week, setWeek] = useState<{ strong: string[]; weak: string[] }>({ strong: [], weak: [] });
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<MessageKey | null>(null);
  const runId = useRef(0);
  const lastImage = useRef<{ image: { base64: string; mimeType: string }; photoUrl: string } | null>(null);

  const refreshRecent = useCallback(async () => {
    const pages = await listPages().catch(() => []);
    setRecent(pages);
    const entries = pages.flatMap((saved) => {
      const progress = progressFromPage(saved.page, saved.createdAt);
      return progress ? [progress] : [];
    });
    setWeek(weekSummary(entries, Date.now()));
  }, []);

  const go = useCallback((next: Screen, replace = false) => {
    setScreen(next);
    if (typeof history !== "undefined") (replace ? history.replaceState : history.pushState).call(history, { screen: next }, "");
  }, []);

  useEffect(() => {
    (async () => {
      const stored = await getSettings().catch(() => DEFAULT_SETTINGS);
      await loadMessages(stored.lang).catch(() => undefined);
      setSettings(stored);
      await refreshRecent();
      setNano(await nanoStatus());
      const first: Screen = stored.chosenLanguage ? "home" : "welcome";
      setScreen(first);
      history.replaceState({ screen: first }, "");
      setReady(true);
      const idle = (callback: () => void) => ("requestIdleCallback" in window ? requestIdleCallback(callback) : setTimeout(callback, 1500));
      idle(() => void warmAiCode().catch(() => undefined));
    })();
    const onPop = (event: PopStateEvent) => setScreen((event.state?.screen as Screen) ?? "home");
    addEventListener("popstate", onPop);
    return () => removeEventListener("popstate", onPop);
  }, [refreshRecent]);

  useEffect(() => {
    const language = languageByCode(settings.lang);
    document.documentElement.lang = language.bcp47;
    document.documentElement.dir = language.dir;
    document.title = t(settings.lang, "app.name");
  }, [settings.lang]);

  const updateSettings = async (next: Settings) => {
    await loadMessages(next.lang).catch(() => undefined);
    setSettings(next);
    await saveSettings(next).catch(() => undefined);
  };

  const persist = async (next: Session) => {
    const explanations = Object.fromEntries(Object.entries(next.explanations).map(([lang, value]) => [lang, value?.explanation]));
    await savePage({ id: next.id, createdAt: Date.now(), page: next.page, source: next.source, explanations }).catch(() => undefined);
    await refreshRecent();
  };

  const read = async (image: { base64: string; mimeType: string }, photoUrl: string, mode: ReadMode) => {
    const id = ++runId.current;
    setConsent(null);
    setReading({ photoUrl, phase: mode === "on-device" ? "reading-device" : "reading-cloud" });
    go("reading", screen === "reading");
    try {
      const { readPage } = await import("@/lib/ai/readPage");
      const result = await readPage(image, mode);
      if (id !== runId.current) return;
      setReading({ photoUrl, phase: "checking" });
      const next: Session = { id: newId(), photoUrl, page: result.page, source: result.source, photoSent: mode === "cloud", textChars: 0, explanations: {} };
      setSession(next);
      await persist(next);
      setReading(null);
      go("result", true);
    } catch (error) {
      if (id !== runId.current) return;
      setReading({ photoUrl, phase: mode === "on-device" ? "reading-device" : "reading-cloud", error: { key: errorKey(error), canTryCloud: mode === "on-device" } });
    }
  };

  const startWithPhoto = async (file: Blob) => {
    setNotice(null);
    const photoUrl = URL.createObjectURL(file);
    if (session?.photoUrl && session.photoUrl !== photoUrl) URL.revokeObjectURL(session.photoUrl);
    setSession(null);
    setReading({ photoUrl, phase: "preparing" });
    go("reading");
    let image: { base64: string; mimeType: string };
    try {
      const prepared = await prepareImage(file);
      image = { base64: prepared.base64, mimeType: prepared.mimeType };
    } catch {
      setReading({ photoUrl, phase: "preparing", error: { key: "error.generic", canTryCloud: false } });
      return;
    }
    lastImage.current = { image, photoUrl };
    const status = await nanoStatus();
    setNano(status);
    const route = readRoute(status, false, settings.readMode);
    if (route === "on-device") await read(image, photoUrl, "on-device");
    else setConsent({ image, photoUrl });
  };

  const trySample = async (name: string) => {
    const blob = await (await fetch(`/demo/${name}.jpg`)).blob();
    await startWithPhoto(blob);
  };

  const updatePage = (page: PageResult, extraChars = 0) => {
    if (!session) return;
    const next = { ...session, page, textChars: session.textChars + extraChars, explanations: {} };
    setSession(next);
    void persist(next);
  };

  const checkOthers = async () => {
    if (!session) return;
    setBusy("judge");
    setNotice(null);
    try {
      const sent = buildJudgePrompt(session.page).length;
      const { judgeOpenAnswers } = await import("@/lib/ai/explain");
      const verdicts = await judgeOpenAnswers(session.page);
      updatePage(applyCloudVerdicts(session.page, verdicts), sent);
    } catch (error) {
      setNotice(errorKey(error));
    } finally {
      setBusy(null);
    }
  };

  const explain = async (lang: LangCode) => {
    if (!session || session.explanations[lang]) return;
    setBusy("explain");
    setNotice(null);
    try {
      const sent = buildExplainPrompt(session.page, lang).length;
      const { explainPage } = await import("@/lib/ai/explain");
      const result = await explainPage(session.page, lang);
      const next = { ...session, textChars: session.textChars + sent, explanations: { ...session.explanations, [lang]: result } };
      setSession(next);
      void persist(next);
      const progress = progressFromPage(session.page, Date.now());
      if (progress) void import("@/lib/cloudData").then((m) => m.recordProgress(progress)).catch(() => undefined);
    } catch (error) {
      setNotice(errorKey(error));
    } finally {
      setBusy(null);
    }
  };

  if (!ready) return <main className="min-h-dvh" />;

  const back = () => history.back();
  const view = (() => {
    switch (screen) {
      case "welcome":
        return (
          <WelcomeScreen
            lang={settings.lang}
            onPick={(lang) => void updateSettings({ ...settings, lang })}
            onContinue={() => {
              void updateSettings({ ...settings, chosenLanguage: true });
              go("home", true);
            }}
          />
        );
      case "reading":
        return reading ? (
          <ReadingScreen
            state={reading}
            onCancel={() => {
              runId.current++;
              setReading(null);
              go("home", true);
            }}
            onTryCloud={() => lastImage.current && setConsent(lastImage.current)}
            onHome={() => go("home", true)}
          />
        ) : null;
      case "result":
        return session ? (
          <ResultScreen
            session={session}
            busy={busy}
            notice={notice}
            onFix={(index, answer, question) => updatePage(applyCorrection(session.page, index, answer, question))}
            onCheckOthers={checkOthers}
            onExplain={() => go("explain")}
            onAsk={() => go("ask")}
            onTeacher={() => go("teacher")}
            onNewPage={() => go("home")}
            onBack={back}
          />
        ) : null;
      case "explain":
        return session ? <ExplainScreen session={session} busy={busy} notice={notice} onLoad={explain} onBack={back} /> : null;
      case "ask":
        return session ? <AskScreen session={session} busy={busy} notice={notice} onLoad={explain} onBack={back} /> : null;
      case "teacher":
        return <TeacherScreen session={session} childName={settings.childName} onSent={(chars) => session && setSession({ ...session, textChars: session.textChars + chars })} onBack={back} />;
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
            onChange={updateSettings}
            onDeleted={async () => {
              setSession(null);
              setRecent([]);
              setWeek({ strong: [], weak: [] });
              const fresh = { ...DEFAULT_SETTINGS, lang: settings.lang, chosenLanguage: true };
              await updateSettings(fresh);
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
            onOpen={(saved) => {
              const explanations = Object.fromEntries(
                Object.entries(saved.explanations ?? {}).map(([lang, explanation]) => [lang, { explanation, source: "cloud" as const }]),
              );
              setSession({ id: saved.id, photoUrl: "", page: saved.page, source: saved.source, photoSent: false, textChars: 0, explanations });
              go("result");
            }}
            onSettings={() => go("settings")}
          />
        );
    }
  })();

  return (
    <I18nProvider lang={settings.lang} voiceRate={settings.voiceRate}>
      <main className="mx-auto min-h-dvh w-full max-w-xl px-4 pb-16 pt-4">{view}</main>
      {consent && (
        <ConsentSheet
          deviceCanRead={nano === "available"}
          onSetupDevice={
            nano === "downloadable" || nano === "downloading"
              ? () => {
                  setConsent(null);
                  setReading(null);
                  go("settings", true);
                }
              : undefined
          }
          onYes={() => void read(consent.image, consent.photoUrl, "cloud")}
          onNo={() => {
            setConsent(null);
            setReading(null);
            go("home", true);
          }}
        />
      )}
    </I18nProvider>
  );
}
