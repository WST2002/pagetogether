"use client";
import { useEffect, useRef, useState } from "react";
import { LANGUAGES, languageByCode, type LangCode } from "@/i18n/languages";
import type { MessageKey } from "@/i18n/messages";
import { buildTeacherNotePrompt } from "@/lib/ai/prompts";
import type { InferenceSourceLabel } from "@/lib/ai/models";
import type { NanoStatus } from "@/lib/ai/route";
import { AiError } from "@/lib/ai/resilience";
import { pickStory } from "@/lib/objectStory";
import { langForScript } from "@/lib/speak";
import { clearLocalData, type SavedPage, type Settings } from "@/lib/store";
import type { ReadingState, Session } from "./App";
import { useI18n } from "./i18n";
import { Icon } from "./icons";
import { ObjectStory } from "./ObjectStory";
import { ItemCard, PrivacyMeter, ProgressSteps } from "./result";
import { BigButton, Card, ListenButton, SourceBadge, TopBar } from "./ui";

const QUICK_LANGS: LangCode[] = ["en", "hi", "bho", "bn", "ta"];
const INDIAN_LANGUAGES = LANGUAGES.filter((language) => language.bcp47.endsWith("-IN"));
const WORLD_LANGUAGES = LANGUAGES.filter((language) => !language.bcp47.endsWith("-IN"));
const SAMPLES: { name: string; key: MessageKey }[] = [
  { name: "maths-fractions", key: "home.sample.maths" },
  { name: "english-words", key: "home.sample.english" },
  { name: "hindi-matra", key: "home.sample.hindi" },
];

function Notice({ messageKey }: { messageKey: MessageKey | null }) {
  const { tr } = useI18n();
  if (!messageKey) return null;
  return (
    <p role="alert" className="rounded-2xl bg-alert/10 p-4 text-lg font-semibold text-alert">
      {tr(messageKey)}
    </p>
  );
}

export function WelcomeScreen({ lang, onPick, onContinue }: { lang: LangCode; onPick: (lang: LangCode) => void; onContinue: () => void }) {
  const { tr } = useI18n();
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="space-y-2 pt-6 text-center">
        {/* eslint-disable-next-line @next/next/no-img-element -- static app icon */}
        <img src="/icons/icon-192.png" alt="" width={72} height={72} className="mx-auto rounded-2xl shadow-md" />
        <h1 className="text-3xl font-bold">{tr("app.name")}</h1>
        <p className="text-xl">{tr("app.tagline")}</p>
      </div>
      <h2 className="text-xl font-bold">{tr("welcome.pickLanguage")}</h2>
      {[INDIAN_LANGUAGES, WORLD_LANGUAGES].map((group, g) => (
        <section key={g} className="space-y-2">
          {g === 1 && <h3 className="text-lg font-bold">{tr("welcome.worldLanguages")}</h3>}
          <div
            className="grid grid-cols-[repeat(auto-fill,minmax(8.5rem,1fr))] gap-2"
            role="radiogroup"
            aria-label={g === 0 ? tr("welcome.pickLanguage") : tr("welcome.worldLanguages")}
          >
            {group.map((language) => (
              <button
                key={language.code}
                type="button"
                role="radio"
                aria-checked={language.code === lang}
                data-lang={language.code}
                onClick={() => onPick(language.code)}
                className={`min-h-16 min-w-0 break-words rounded-2xl px-3 py-2 text-start ring-2 ${language.code === lang ? "bg-ink text-paper ring-ink" : "bg-white ring-ink/10"}`}
              >
                <span className="block text-lg font-bold" lang={language.bcp47} dir={language.dir}>
                  {language.native}
                </span>
                <span className="block text-sm opacity-70">{language.english}</span>
              </button>
            ))}
          </div>
        </section>
      ))}
      <p className="flex items-center justify-center gap-2 text-center text-base">
        <Icon name="lock" className="size-5 text-good" />
        {tr("welcome.privacy")}
      </p>
      <BigButton onClick={onContinue}>{tr("welcome.continue")}</BigButton>
    </div>
  );
}

export function HomeScreen({
  recent,
  week,
  onPhoto,
  onSample,
  onOpen,
  onSettings,
}: {
  recent: SavedPage[];
  week: { strong: string[]; weak: string[] };
  onPhoto: (file: Blob) => void;
  onSample: (name: string) => void;
  onOpen: (page: SavedPage) => void;
  onSettings: () => void;
}) {
  const { tr } = useI18n();
  const camera = useRef<HTMLInputElement>(null);
  const gallery = useRef<HTMLInputElement>(null);
  const pick = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (file) onPhoto(file);
  };
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3 pt-2">
        <div className="flex min-w-0 items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element -- static app icon */}
          <img src="/icons/icon-192.png" alt="" width={48} height={48} className="size-12 shrink-0 rounded-xl shadow-sm" />
          <div className="min-w-0">
            <p className="text-base font-semibold text-warn">{tr("app.name")}</p>
            <h1 className="text-2xl font-bold leading-tight">{tr("home.title")}</h1>
          </div>
        </div>
        <button
          type="button"
          onClick={onSettings}
          aria-label={tr("home.settings")}
          className="grid size-14 shrink-0 place-items-center rounded-full bg-white shadow-sm ring-1 ring-ink/10"
        >
          <Icon name="settings" />
        </button>
      </div>
      <input
        ref={camera}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={pick}
        data-testid="camera-input"
      />
      <input ref={gallery} type="file" accept="image/*" className="hidden" onChange={pick} data-testid="gallery-input" />
      <div className="space-y-6 lg:grid lg:grid-cols-2 lg:items-start lg:gap-10 lg:space-y-0">
        <div className="space-y-6">
          <div className="space-y-3">
            <BigButton icon="camera" onClick={() => camera.current?.click()} className="min-h-20 text-xl">
              {tr("home.takePhoto")}
            </BigButton>
            <BigButton icon="image" variant="secondary" onClick={() => gallery.current?.click()}>
              {tr("home.choosePhoto")}
            </BigButton>
          </div>
          <p className="flex items-start gap-2 text-base text-ink/80">
            <Icon name="lock" className="mt-0.5 size-5 text-good" />
            {tr("home.privacy")}
          </p>
          {(week.strong.length > 0 || week.weak.length > 0) && (
            <Card className="space-y-2">
              <h2 className="text-xl font-bold">{tr("week.title")}</h2>
              {week.strong.length > 0 && (
                <p className="flex items-start gap-2 text-lg">
                  <Icon name="check" className="mt-1 size-5 text-good" />
                  {tr("week.strong", { topics: week.strong.join(", ") })}
                </p>
              )}
              {week.weak.length > 0 && (
                <p className="flex items-start gap-2 text-lg">
                  <Icon name="alert" className="mt-1 size-5 text-warn" />
                  {tr("week.weak", { topics: week.weak.join(", ") })}
                </p>
              )}
            </Card>
          )}
        </div>
        <div className="space-y-6">
          <Card className="space-y-3">
            <h2 className="text-xl font-bold">{tr("home.trySample")}</h2>
            <div className="grid gap-2">
              {SAMPLES.map((sample) => (
                <button
                  key={sample.name}
                  type="button"
                  data-sample={sample.name}
                  onClick={() => onSample(sample.name)}
                  className="flex min-h-16 w-full items-center gap-4 rounded-2xl bg-paper p-2 text-start ring-1 ring-ink/10 transition hover:ring-ink/30 focus-visible:outline-4 focus-visible:outline-saffron"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element -- small preview of the bundled sample page */}
                  <img
                    src={`/demo/${sample.name}.jpg`}
                    alt=""
                    width={48}
                    height={60}
                    className="h-15 w-12 shrink-0 rounded-lg object-cover shadow-sm"
                  />
                  <span className="min-w-0 text-lg font-semibold">{tr(sample.key)}</span>
                </button>
              ))}
            </div>
          </Card>
          <section className="space-y-2">
            <h2 className="text-xl font-bold">{tr("home.recent")}</h2>
            {recent.length === 0 ? (
              <p className="text-base text-ink/70">{tr("home.noRecent")}</p>
            ) : (
              <ul className="space-y-2">
                {recent.slice(0, 10).map((saved) => (
                  <li key={saved.id}>
                    <button
                      type="button"
                      onClick={() => onOpen(saved)}
                      className="flex min-h-14 w-full items-center justify-between rounded-2xl bg-white px-4 py-2 text-start ring-1 ring-ink/10"
                    >
                      <span className="font-semibold" dir="auto">
                        {[saved.page.subject, saved.page.topic].filter(Boolean).join(": ") || "—"}
                      </span>
                      <span className="text-sm text-ink/70">{new Date(saved.createdAt).toLocaleDateString()}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}

export function ReadingScreen({
  state,
  onCancel,
  onTryCloud,
  onHome,
}: {
  state: ReadingState;
  onCancel: () => void;
  onTryCloud: () => void;
  onHome: () => void;
}) {
  const { tr } = useI18n();
  const reading = state.phase === "reading-cloud" ? tr("steps.readingCloud") : tr("steps.readingDevice");
  const steps = [tr("steps.preparing"), reading, tr("steps.checking")];
  const current = state.phase === "preparing" ? 0 : state.phase === "checking" ? 2 : 1;
  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <div className="relative mx-auto max-h-[45vh] overflow-hidden rounded-3xl ring-1 ring-ink/10">
        {/* eslint-disable-next-line @next/next/no-img-element -- local object URL, never uploaded */}
        <img src={state.photoUrl} alt="" className="mx-auto max-h-[45vh] w-auto object-contain" />
        {!state.error && <div className="scan-line absolute inset-x-0 h-1 bg-saffron shadow-[0_0_24px_6px] shadow-saffron/60" />}
      </div>
      {state.error ? (
        <div className="space-y-3">
          <p role="alert" className="rounded-2xl bg-alert/10 p-4 text-lg font-semibold text-alert">
            {tr(state.error.key)}
          </p>
          {state.error.canTryCloud && <BigButton onClick={onTryCloud}>{tr("error.tryCloud")}</BigButton>}
          <BigButton variant="secondary" onClick={onHome}>
            {tr("nav.home")}
          </BigButton>
        </div>
      ) : (
        <>
          <ProgressSteps steps={steps} current={current} />
          {state.phase === "reading-device" && <p className="text-base text-ink/70">{tr("steps.slowHint")}</p>}
          <BigButton variant="quiet" onClick={onCancel}>
            {tr("steps.cancel")}
          </BigButton>
        </>
      )}
    </div>
  );
}

export function ResultScreen({
  session,
  busy,
  notice,
  onFix,
  onCheckOthers,
  onExplain,
  onAsk,
  onTeacher,
  onNewPage,
  onBack,
}: {
  session: Session;
  busy: ReadonlySet<string>;
  notice: MessageKey | null;
  onFix: (index: number, answer: string, question: string) => void;
  onCheckOthers: () => void;
  onExplain: () => void;
  onAsk: () => void;
  onTeacher: () => void;
  onNewPage: () => void;
  onBack: () => void;
}) {
  const { tr } = useI18n();
  const { page } = session;
  const count = (status: string) => page.items.filter((item) => item.status === status).length;
  const title =
    page.subject && page.topic
      ? tr("result.title", { subject: page.subject, topic: page.topic })
      : page.subject || page.topic || tr("home.title");
  return (
    <div className="space-y-5">
      <TopBar title={title} onBack={onBack} />
      <div className="space-y-5 lg:grid lg:grid-cols-[minmax(0,1fr)_24rem] lg:items-start lg:gap-8 lg:space-y-0">
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-2">
            <SourceBadge source={session.source} />
          </div>
          <p className="sr-only" data-testid="counts">
            {tr("result.counts", { correct: count("correct"), wrong: count("needs-attention"), check: count("please-check") })}
          </p>
          <div className="grid grid-cols-3 gap-2" aria-hidden>
            {(
              [
                ["correct", "bg-good/10 text-good"],
                ["needs-attention", "bg-warn/10 text-warn"],
                ["please-check", "bg-slate-500/10 text-slate-700"],
              ] as const
            ).map(([status, style]) => (
              <div key={status} className={`rounded-2xl px-2 py-3 text-center ${style}`}>
                <div className="text-3xl font-bold leading-none">{count(status)}</div>
                <div className="mt-1 text-sm font-semibold">{tr(`result.status.${status}`)}</div>
              </div>
            ))}
          </div>
          <ul className="space-y-3">
            {page.items.map((item, index) => (
              <ItemCard
                key={`${session.id}-${index}-${item.question}-${item.childAnswer}`}
                item={item}
                index={index}
                onFix={(answer, question) => onFix(index, answer, question)}
              />
            ))}
          </ul>
          {page.needsCloud.length > 0 && (
            <Card className="space-y-2">
              <BigButton onClick={onCheckOthers} disabled={busy.has("judge")}>
                {busy.has("judge") ? tr("result.checkingOthers") : tr("result.checkOthers")}
              </BigButton>
              <p className="text-base text-ink/70">{tr("result.checkOthersHint")}</p>
            </Card>
          )}
          <Notice messageKey={notice} />
        </div>
        <aside className="space-y-5 lg:sticky lg:top-8">
          <Card className="space-y-2">
            <h2 className="text-xl font-bold">{tr("result.teacherNote")}</h2>
            {page.teacherNote ? (
              <>
                <p className="text-lg text-alert" dir="auto">
                  {page.teacherNote}
                </p>
                <ListenButton text={page.teacherNote} lang={langForScript(page.teacherNote)} />
              </>
            ) : (
              <p className="text-base text-ink/70">{tr("result.noTeacherNote")}</p>
            )}
            {page.homeworkDue && (
              <p className="text-lg font-semibold" dir="auto">
                {tr("result.homeworkDue", { date: page.homeworkDue })}
              </p>
            )}
          </Card>
          {session.photoUrl && <PrivacyMeter photoSent={session.photoSent} textChars={session.textChars} />}
          <div className="grid gap-3">
            <BigButton icon="lightbulb" data-action="explain" onClick={onExplain}>
              {tr("result.explain")}
            </BigButton>
            <BigButton icon="chat" data-action="ask" variant="secondary" onClick={onAsk}>
              {tr("result.ask")}
            </BigButton>
            <BigButton icon="mail" data-action="teacher" variant="secondary" onClick={onTeacher}>
              {tr("result.teacher")}
            </BigButton>
            <BigButton variant="quiet" onClick={onNewPage}>
              {tr("result.newPage")}
            </BigButton>
          </div>
        </aside>
      </div>
    </div>
  );
}

function useExplanation(session: Session, lang: LangCode, onLoad: (lang: LangCode) => void) {
  const current = session.explanations[lang];
  const has = Boolean(current);
  const load = useRef(onLoad);
  useEffect(() => {
    load.current = onLoad;
  });
  useEffect(() => {
    if (!has) load.current(lang);
  }, [lang, has]);
  return current;
}

export function ExplainScreen({
  session,
  busy,
  notice,
  onLoad,
  onBack,
}: {
  session: Session;
  busy: ReadonlySet<string>;
  notice: MessageKey | null;
  onLoad: (lang: LangCode) => void;
  onBack: () => void;
}) {
  const { tr, lang: uiLang } = useI18n();
  const [lang, setLang] = useState<LangCode>(uiLang);
  const current = useExplanation(session, lang, onLoad);
  const story = pickStory(session.page);
  const chips = QUICK_LANGS.includes(uiLang) ? QUICK_LANGS : [uiLang, ...QUICK_LANGS.slice(0, 4)];
  const sections: [MessageKey, string][] = current
    ? [
        ["explain.summary", current.explanation.summary],
        ["explain.method", current.explanation.method],
        ["explain.example", current.explanation.everydayExample],
        ["explain.teacherNote", current.explanation.teacherNoteMeaning],
      ]
    : [];
  return (
    <div className="space-y-5">
      <TopBar title={tr("explain.title")} onBack={onBack} />
      <div className="flex flex-wrap gap-2" role="group" aria-label={tr("explain.otherLanguage")}>
        {chips.map((code) => (
          <button
            key={code}
            type="button"
            data-lang-chip={code}
            aria-pressed={code === lang}
            onClick={() => setLang(code)}
            className={`min-h-12 rounded-full px-4 text-base font-semibold ring-2 ${code === lang ? "bg-ink text-paper ring-ink" : "bg-white ring-ink/10"}`}
          >
            <span lang={languageByCode(code).bcp47}>{languageByCode(code).native}</span>
          </button>
        ))}
      </div>
      <div
        className={
          story ? "space-y-5 lg:grid lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)] lg:items-start lg:gap-8 lg:space-y-0" : "space-y-5"
        }
      >
        {story && (
          <section className="space-y-2 lg:sticky lg:top-8">
            <h2 className="text-xl font-bold">{tr("explain.story")}</h2>
            <ObjectStory scene={story.scene} question={story.question} />
          </section>
        )}
        <div className="space-y-5">
          {!current && busy.has(`explain:${lang}`) && (
            <p className="animate-pulse text-lg" aria-live="polite">
              {tr("explain.loading", { language: languageByCode(lang).native })}
            </p>
          )}
          {!current && !busy.has(`explain:${lang}`) && notice && (
            <div className="space-y-2">
              <Notice messageKey={notice} />
              <BigButton onClick={() => onLoad(lang)}>{tr("error.retry")}</BigButton>
            </div>
          )}
          {current && (
            <div className="space-y-4" data-testid="explanation">
              <SourceBadge source={current.source} kind="explain" />
              {sections.map(([key, text]) => (
                <Card key={key} className="pop-in space-y-2">
                  <h2 className="text-lg font-bold">{tr(key)}</h2>
                  <p className="text-lg leading-relaxed" lang={languageByCode(lang).bcp47} dir={languageByCode(lang).dir}>
                    {text}
                  </p>
                  <ListenButton text={text} lang={lang} />
                </Card>
              ))}
            </div>
          )}
          {session.photoUrl && <PrivacyMeter photoSent={session.photoSent} textChars={session.textChars} />}
        </div>
      </div>
    </div>
  );
}

export function AskScreen({
  session,
  busy,
  notice,
  onLoad,
  onBack,
}: {
  session: Session;
  busy: ReadonlySet<string>;
  notice: MessageKey | null;
  onLoad: (lang: LangCode) => void;
  onBack: () => void;
}) {
  const { tr, lang } = useI18n();
  const current = useExplanation(session, lang, onLoad);
  const [index, setIndex] = useState(0);
  const [shown, setShown] = useState(false);
  const [right, setRight] = useState(0);
  const questions = current?.explanation.questions ?? [];
  const done = index >= questions.length && questions.length > 0;
  const answer = (correct: boolean) => {
    if (correct) setRight((r) => r + 1);
    setShown(false);
    setIndex((i) => i + 1);
  };
  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <TopBar title={tr("ask.title")} onBack={onBack} />
      {!current && busy.has(`explain:${lang}`) && (
        <p className="animate-pulse text-lg">{tr("explain.loading", { language: languageByCode(lang).native })}</p>
      )}
      {!current && !busy.has(`explain:${lang}`) && notice && (
        <div className="space-y-2">
          <Notice messageKey={notice} />
          <BigButton onClick={() => onLoad(lang)}>{tr("error.retry")}</BigButton>
        </div>
      )}
      {current && !done && (
        <Card className="space-y-4">
          <p className="text-base font-semibold text-ink/70">{tr("ask.progress", { n: index + 1 })}</p>
          <p className="text-2xl font-bold leading-snug" data-testid="ask-question">
            {questions[index].ask}
          </p>
          <ListenButton text={questions[index].ask} />
          {shown ? (
            <>
              <p className="text-xl text-good">{tr("ask.answer", { answer: questions[index].answer })}</p>
              <div className="grid grid-cols-[repeat(auto-fit,minmax(9rem,1fr))] gap-2">
                <BigButton onClick={() => answer(true)}>✓ {tr("ask.right")}</BigButton>
                <BigButton variant="secondary" onClick={() => answer(false)}>
                  ↺ {tr("ask.again")}
                </BigButton>
              </div>
            </>
          ) : (
            <BigButton variant="secondary" onClick={() => setShown(true)}>
              {tr("ask.showAnswer")}
            </BigButton>
          )}
        </Card>
      )}
      {done && (
        <Card className="space-y-3 text-center">
          <Icon name="star" className="mx-auto size-14 text-saffron" />
          <p className="text-2xl font-bold" data-testid="ask-done">
            {tr("ask.done", { n: right })}
          </p>
          <p className="text-lg">{tr("ask.doneHint")}</p>
          <BigButton onClick={onBack}>{tr("nav.back")}</BigButton>
        </Card>
      )}
    </div>
  );
}

export function TeacherScreen({
  session,
  childName,
  onSent,
  onBack,
}: {
  session: Session | null;
  childName?: string;
  onSent: (chars: number) => void;
  onBack: () => void;
}) {
  const { tr, lang } = useI18n();
  const [words, setWords] = useState("");
  const [name, setName] = useState(childName ?? "");
  const [note, setNote] = useState("");
  const [noteSource, setNoteSource] = useState<InferenceSourceLabel>("cloud");
  const [state, setState] = useState<"idle" | "making" | "copied">("idle");
  const [error, setError] = useState<MessageKey | null>(null);
  const make = async () => {
    setState("making");
    setError(null);
    try {
      const { draftTeacherNote } = await import("@/lib/ai/explain");
      const result = await draftTeacherNote(words, lang, name);
      if (result.source === "cloud") onSent(buildTeacherNotePrompt(words.trim(), lang, name.trim() || undefined).length);
      setNote(result.note);
      setNoteSource(result.source);
      setState("idle");
    } catch (e) {
      setError(e instanceof AiError ? `error.${e.kind}` : navigator.onLine === false ? "error.offline" : "error.generic");
      setState("idle");
    }
  };
  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <TopBar title={tr("teacher.title")} onBack={onBack} />
      <p className="text-lg">{tr("teacher.hint")}</p>
      <label className="block">
        <span className="sr-only">{tr("teacher.title")}</span>
        <textarea
          value={words}
          onChange={(e) => setWords(e.target.value)}
          rows={4}
          dir="auto"
          placeholder={tr("teacher.placeholder")}
          className="w-full rounded-2xl border-2 border-ink/20 p-4 text-lg"
        />
      </label>
      <label className="block">
        <span className="text-base font-semibold">{tr("teacher.childName")}</span>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          dir="auto"
          className="mt-1 w-full rounded-xl border-2 border-ink/20 p-3 text-lg"
        />
      </label>
      <BigButton onClick={make} disabled={!words.trim() || state === "making"}>
        {state === "making" ? tr("teacher.making") : tr("teacher.make")}
      </BigButton>
      <Notice messageKey={error} />
      {note && (
        <Card className="space-y-3">
          <p className="text-lg leading-relaxed" lang="en" dir="ltr" data-testid="teacher-note">
            {note}
          </p>
          <SourceBadge source={noteSource} kind="note" />
          {noteSource === "on-device" && <p className="text-base text-warn">{tr("teacher.offlineCaution")}</p>}
          <div className="grid grid-cols-[repeat(auto-fit,minmax(9rem,1fr))] gap-2">
            <BigButton
              variant="secondary"
              onClick={async () => {
                await navigator.clipboard?.writeText(note).catch(() => undefined);
                setState("copied");
              }}
            >
              {state === "copied" ? tr("teacher.copied") : tr("teacher.copy")}
            </BigButton>
            <a
              href={`https://wa.me/?text=${encodeURIComponent(note)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="grid min-h-14 place-items-center rounded-2xl bg-good px-4 text-lg font-semibold text-white"
            >
              {tr("teacher.whatsapp")}
            </a>
          </div>
        </Card>
      )}
      {session?.photoUrl && <PrivacyMeter photoSent={session.photoSent} textChars={session.textChars} />}
    </div>
  );
}

export function SettingsScreen({
  settings,
  nano,
  onSetupDevice,
  onChange,
  onDeleted,
  onBack,
}: {
  settings: Settings;
  nano: NanoStatus;
  onSetupDevice: (onProgress: (fraction: number) => void) => Promise<boolean>;
  onChange: (settings: Settings) => void;
  onDeleted: () => void;
  onBack: () => void;
}) {
  const { tr } = useI18n();
  const [confirm, setConfirm] = useState(false);
  const [deleted, setDeleted] = useState<"done" | "cloud-failed" | null>(null);
  const [download, setDownload] = useState<number | "failed" | null>(null);
  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <TopBar title={tr("settings.title")} onBack={onBack} />
      <Card className="space-y-2">
        <label htmlFor="lang" className="text-lg font-bold">
          {tr("settings.language")}
        </label>
        <select
          id="lang"
          value={settings.lang}
          onChange={(e) => onChange({ ...settings, lang: e.target.value as LangCode })}
          className="min-h-14 w-full rounded-xl border-2 border-ink/20 bg-white px-3 text-lg"
        >
          {[INDIAN_LANGUAGES, WORLD_LANGUAGES].map((group, g) => (
            <optgroup key={g} label={g === 0 ? "India" : tr("welcome.worldLanguages")}>
              {group.map((language) => (
                <option key={language.code} value={language.code}>
                  {language.native} · {language.english}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      </Card>
      <Card className="space-y-2">
        <h2 className="text-lg font-bold">{tr("settings.voiceSpeed")}</h2>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(9rem,1fr))] gap-2">
          {(
            [
              [0.75, "settings.slow"],
              [0.95, "settings.normal"],
            ] as const
          ).map(([rate, key]) => (
            <BigButton
              key={key}
              variant={Math.abs(settings.voiceRate - rate) < 0.1 ? "primary" : "secondary"}
              aria-pressed={Math.abs(settings.voiceRate - rate) < 0.1}
              onClick={() => onChange({ ...settings, voiceRate: rate })}
            >
              {tr(key)}
            </BigButton>
          ))}
        </div>
      </Card>
      <Card className="space-y-2">
        <h2 className="text-lg font-bold">{tr("settings.readMode")}</h2>
        {(["on-device", "cloud"] as const).map((mode) => (
          <label key={mode} className="flex min-h-14 items-center gap-3 rounded-xl px-2 text-lg">
            <input
              type="radio"
              name="mode"
              className="size-6"
              checked={settings.readMode === mode}
              onChange={() => onChange({ ...settings, readMode: mode })}
            />
            {tr(mode === "on-device" ? "settings.onDevice" : "settings.cloud")}
          </label>
        ))}
        <p className="text-base text-ink/70" data-testid="nano-status">
          {tr(`settings.nano.${nano}`)}
        </p>
        {(nano === "downloadable" || nano === "downloading") && (
          <>
            <BigButton
              variant="secondary"
              data-testid="setup-device"
              disabled={typeof download === "number"}
              onClick={async () => {
                setDownload(0);
                const ok = await onSetupDevice((fraction) => setDownload(Math.round(fraction * 100)));
                setDownload(ok ? null : "failed");
              }}
            >
              {typeof download === "number" ? tr("settings.nano.progress", { percent: download }) : tr("settings.nano.get")}
            </BigButton>
            {download === "failed" && (
              <p role="status" className="text-base text-alert">
                {tr("settings.nano.failed")}
              </p>
            )}
          </>
        )}
      </Card>
      <Card className="space-y-3">
        <p className="text-base text-ink/70">{tr("settings.progressNote")}</p>
        {deleted ? (
          <p role="status" className={`text-lg font-semibold ${deleted === "done" ? "text-good" : "text-alert"}`}>
            {tr(deleted === "done" ? "settings.deleted" : "settings.deleteFailed")}
          </p>
        ) : confirm ? (
          <>
            <p className="text-lg font-semibold">{tr("settings.deleteConfirm")}</p>
            <BigButton
              variant="danger"
              onClick={async () => {
                await clearLocalData().catch(() => undefined);
                const cloudOk = await import("@/lib/cloudData")
                  .then((m) => m.deleteCloudData())
                  .then(() => true)
                  .catch(() => false);
                setDeleted(cloudOk ? "done" : "cloud-failed");
                onDeleted();
              }}
            >
              {tr("settings.deleteYes")}
            </BigButton>
            <BigButton variant="secondary" onClick={() => setConfirm(false)}>
              {tr("result.cancel")}
            </BigButton>
          </>
        ) : (
          <BigButton variant="danger" onClick={() => setConfirm(true)}>
            {tr("settings.delete")}
          </BigButton>
        )}
      </Card>
    </div>
  );
}
