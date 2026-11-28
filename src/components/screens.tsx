"use client";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { LANGUAGES, languageByCode, matchesLanguage, type LangCode } from "@/i18n/languages";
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
import { HeroArt } from "./HeroArt";
import { Icon, type IconName } from "./icons";
import { ObjectStory } from "./ObjectStory";
import { ItemCard, PrivacyMeter, ProgressSteps } from "./result";
import { BackButton, BigButton, Card, ListenButton, SourceBadge, TopBar } from "./ui";

const QUICK_LANGS: LangCode[] = ["en", "hi", "bho", "bn", "ta"];
// The day a page was saved, in the parent's language ("27 नव॰"). Browsers write Manipuri dates in Bengali script,
// not the Meetei Mayek the app uses, so Manipuri gets digits only.
function savedDay(createdAt: number, lang: LangCode): string {
  const date = new Date(createdAt);
  if (lang === "mni") return date.toLocaleDateString("en-IN", { day: "numeric", month: "numeric" });
  return date.toLocaleDateString(languageByCode(lang).bcp47, { day: "numeric", month: "short" });
}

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

export function WelcomeScreen({
  lang,
  onPick,
  onContinue,
  onBack,
}: {
  lang: LangCode;
  onPick: (lang: LangCode) => void;
  onContinue: () => void;
  onBack?: () => void;
}) {
  const { tr } = useI18n();
  const [query, setQuery] = useState("");
  const anchor = useRef<{ code: LangCode; top: number } | null>(null);
  const groups = [INDIAN_LANGUAGES, WORLD_LANGUAGES].map((group) => group.filter((language) => matchesLanguage(language, query)));
  const current = languageByCode(lang);
  // The screen switches to the picked language at once; keep the tapped button under the finger even if the texts above change length.
  useLayoutEffect(() => {
    const held = anchor.current;
    anchor.current = null;
    const button = held && document.querySelector<HTMLElement>(`[data-lang="${held.code}"]`);
    if (held && button) window.scrollBy(0, button.getBoundingClientRect().top - held.top);
  }, [lang]);
  const pick = (code: LangCode, button: HTMLElement) => {
    anchor.current = { code, top: button.getBoundingClientRect().top };
    onPick(code);
  };
  return (
    <div className="mx-auto max-w-5xl space-y-8 pb-32">
      <header className="flex items-center justify-between gap-3 pt-2">
        <div className="flex min-w-0 items-center gap-3">
          {onBack && <BackButton onClick={onBack} />}
          {/* eslint-disable-next-line @next/next/no-img-element -- static app icon */}
          <img src="/icons/icon-192.png" alt="" width={40} height={40} className="size-10 shrink-0 rounded-xl shadow-sm" />
          <span className="min-w-0 truncate text-lg font-extrabold tracking-tight">{tr("app.name")}</span>
        </div>
        <span className="hidden items-center gap-2 whitespace-nowrap rounded-full bg-white/80 px-3 py-1.5 text-sm font-semibold ring-1 ring-ink/10 sm:inline-flex">
          <Icon name="globe" className="size-4" />
          <span lang={current.bcp47} dir={current.dir}>
            {current.native}
          </span>
        </span>
      </header>
      <section className="hero relative overflow-hidden rounded-[2rem] px-[24px] py-[28px] text-white sm:px-[40px] sm:py-[40px] lg:grid lg:min-h-[26rem] lg:grid-cols-[1.15fr_1fr] lg:items-center lg:gap-6">
        <HeroArt className="mx-auto mb-2 w-full max-w-[13rem] sm:mb-4 sm:max-w-[20rem] lg:order-2 lg:mb-0 lg:max-w-none" />
        <div className="space-y-6">
          <h1 className="text-balance text-[1.7rem] font-extrabold leading-[1.15] tracking-tight sm:text-5xl sm:leading-[1.1]">
            {tr("app.tagline")}
          </h1>
          <ul className="flex flex-wrap gap-2">
            {(
              [
                ["lock", tr("welcome.privacy")],
                ["globe", tr("trust.languages", { n: LANGUAGES.length })],
                ["check", tr("trust.free")],
              ] as [IconName, string][]
            ).map(([icon, text]) => (
              <li
                key={icon}
                className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1.5 text-[0.8rem] font-semibold ring-1 ring-white/20 sm:text-sm"
              >
                <Icon name={icon} className="size-4 text-saffron" />
                {text}
              </li>
            ))}
          </ul>
        </div>
      </section>
      <section aria-labelledby="pick-title" className="panel space-y-5 p-[20px] sm:p-[28px]">
        <div className="space-y-3 sm:flex sm:items-center sm:justify-between sm:gap-6 sm:space-y-0">
          <h2 id="pick-title" className="text-xl font-bold sm:text-2xl">
            {tr("welcome.pickLanguage")}
          </h2>
          <label className="flex min-h-12 items-center gap-3 rounded-2xl bg-paper px-[14px] ring-1 ring-ink/10 focus-within:ring-2 focus-within:ring-saffron sm:w-80">
            <Icon name="search" className="size-5 text-ink/60" />
            <span className="sr-only">{tr("welcome.search")}</span>
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={tr("welcome.search")}
              className="min-w-0 flex-1 bg-transparent py-2.5 text-base outline-none placeholder:text-ink/65"
            />
          </label>
        </div>
        {groups.every((group) => group.length === 0) && <p className="py-6 text-center text-lg text-ink/70">{tr("welcome.noMatch")}</p>}
        {groups.map((group, g) =>
          group.length === 0 ? null : (
            <div key={g} className="space-y-3">
              {g === 1 && <h3 className="pt-2 text-sm font-bold text-ink/75">{tr("welcome.worldLanguages")}</h3>}
              <div
                className="grid grid-cols-[repeat(auto-fill,minmax(8.5rem,1fr))] gap-2.5"
                role="radiogroup"
                // Same order in every language: an RTL pick must not mirror the list under the finger.
                dir="ltr"
                aria-label={g === 0 ? tr("welcome.pickLanguage") : tr("welcome.worldLanguages")}
              >
                {group.map((language) => {
                  const chosen = language.code === lang;
                  return (
                    <button
                      key={language.code}
                      type="button"
                      role="radio"
                      aria-checked={chosen}
                      data-lang={language.code}
                      onClick={(event) => pick(language.code, event.currentTarget)}
                      className={`relative min-h-16 min-w-0 break-words rounded-2xl px-[14px] py-2.5 text-start transition focus-visible:outline-4 focus-visible:outline-saffron ${chosen ? "bg-ink/[0.06] ring-2 ring-ink" : "bg-paper/70 ring-1 ring-ink/10 hover:bg-white hover:ring-ink/30"}`}
                    >
                      <span className="block pe-5 text-lg font-bold" lang={language.bcp47} dir={language.dir}>
                        {language.native}
                      </span>
                      <span className="block text-sm text-ink/75">{language.english}</span>
                      {chosen && (
                        <span className="absolute end-2 top-2 grid size-5 place-items-center rounded-full bg-ink text-white">
                          <Icon name="check" className="size-3.5 stroke-[3]" />
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ),
        )}
      </section>
      <HowItWorks />
      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-ink/10 bg-paper/85 px-[16px] pb-[max(12px,env(safe-area-inset-bottom))] pt-3 backdrop-blur-xl">
        <div className="mx-auto flex max-w-5xl items-center gap-4">
          <p className="hidden min-w-0 items-center gap-2 text-base text-ink/70 sm:flex">
            <Icon name="globe" className="size-5" />
            <span className="font-bold text-ink" lang={current.bcp47} dir={current.dir}>
              {current.native}
            </span>
          </p>
          <BigButton onClick={onContinue} className="sm:ms-auto sm:w-auto sm:min-w-72">
            <span className="inline-flex items-center gap-2">
              {tr("welcome.continue")}
              <Icon name="arrow" className="size-5 rtl:rotate-180" />
            </span>
          </BigButton>
        </div>
      </div>
    </div>
  );
}

function HowItWorks() {
  const { tr } = useI18n();
  const steps: [IconName, MessageKey][] = [
    ["camera", "how.step1"],
    ["check", "how.step2"],
    ["lightbulb", "how.step3"],
  ];
  return (
    <section aria-labelledby="how-title" className="space-y-4">
      <h2 id="how-title" className="text-xl font-bold">
        {tr("how.title")}
      </h2>
      <ol className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-3">
        {steps.map(([icon, key], i) => (
          <li key={key} className="panel flex items-start gap-4 p-[18px] sm:flex-col">
            <span className="relative grid size-12 shrink-0 place-items-center rounded-2xl bg-saffron/15 text-warn-ink">
              <Icon name={icon} />
              <span className="absolute -end-1.5 -top-1.5 grid size-6 place-items-center rounded-full bg-ink text-xs font-bold text-white">
                {i + 1}
              </span>
            </span>
            <span className="min-w-0 text-base font-semibold leading-snug">{tr(key)}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

function LanguageButton({ onClick }: { onClick: () => void }) {
  const { tr, lang } = useI18n();
  const current = languageByCode(lang);
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={tr("settings.language")}
      className="lift inline-flex min-h-12 items-center gap-2 rounded-full bg-white/80 px-4 text-base font-semibold ring-1 ring-ink/10"
    >
      <Icon name="globe" className="size-5" />
      <span lang={current.bcp47} dir={current.dir} className="max-sm:sr-only">
        {current.native}
      </span>
    </button>
  );
}

export function HomeScreen({
  recent,
  week,
  onPhoto,
  onSample,
  onOpen,
  onSettings,
  onLanguage,
}: {
  recent: SavedPage[];
  week: { strong: string[]; weak: string[] };
  onPhoto: (file: Blob) => void;
  onSample: (name: string) => void;
  onOpen: (page: SavedPage) => void;
  onSettings: () => void;
  onLanguage: () => void;
}) {
  const { tr, lang } = useI18n();
  const camera = useRef<HTMLInputElement>(null);
  const gallery = useRef<HTMLInputElement>(null);
  const pick = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (file) onPhoto(file);
  };
  return (
    <div className="mx-auto max-w-5xl space-y-8">
      <header className="flex items-center justify-between gap-3 pt-2">
        <div className="flex min-w-0 items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element -- static app icon */}
          <img src="/icons/icon-192.png" alt="" width={40} height={40} className="size-10 shrink-0 rounded-xl shadow-sm" />
          <span className="truncate text-lg font-extrabold tracking-tight">{tr("app.name")}</span>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <LanguageButton onClick={onLanguage} />
          <button
            type="button"
            onClick={onSettings}
            aria-label={tr("home.settings")}
            className="lift grid size-12 shrink-0 place-items-center rounded-full bg-white/80 ring-1 ring-ink/10"
          >
            <Icon name="settings" />
          </button>
        </div>
      </header>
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
      <section className="hero relative overflow-hidden rounded-[2rem] px-[24px] py-[28px] text-white sm:px-[40px] sm:py-[40px] lg:grid lg:grid-cols-[1.5fr_1fr] lg:items-center lg:gap-6">
        <div className="space-y-6">
          <div className="space-y-3">
            <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">{tr("home.title")}</h1>
            <p className="max-w-xl text-lg text-white/85">{tr("home.subtitle")}</p>
          </div>
          <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
            <BigButton icon="camera" variant="light" className="sm:w-auto" onClick={() => camera.current?.click()}>
              {tr("home.takePhoto")}
            </BigButton>
            <BigButton icon="image" variant="onDark" className="sm:w-auto" onClick={() => gallery.current?.click()}>
              {tr("home.choosePhoto")}
            </BigButton>
          </div>
          <p className="flex items-start gap-2 text-sm text-white/80">
            <Icon name="lock" className="mt-0.5 size-4 text-saffron" />
            {tr("home.privacy")}
          </p>
        </div>
        <HeroArt className="hidden w-full lg:block" />
      </section>
      {(week.strong.length > 0 || week.weak.length > 0) && (
        <section className="panel space-y-2 p-[20px]">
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
        </section>
      )}
      <section className="space-y-4">
        <h2 className="text-xl font-bold">{tr("home.trySample")}</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          {SAMPLES.map((sample) => (
            <button
              key={sample.name}
              type="button"
              data-sample={sample.name}
              onClick={() => onSample(sample.name)}
              className="panel lift group flex items-center gap-4 overflow-hidden p-[10px] text-start focus-visible:outline-4 focus-visible:outline-saffron sm:flex-col sm:items-stretch sm:p-0"
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- small preview of the bundled sample page */}
              <img
                src={`/demo/${sample.name}.jpg`}
                alt=""
                width={240}
                height={160}
                className="h-16 w-14 shrink-0 rounded-xl object-cover object-top sm:h-36 sm:w-full sm:rounded-none"
              />
              <span className="flex min-w-0 flex-1 items-center justify-between gap-2 sm:px-[16px] sm:pb-[14px]">
                <span className="min-w-0 text-lg font-semibold">{tr(sample.key)}</span>
                <Icon name="arrow" className="size-5 text-ink/50 transition group-hover:translate-x-0.5 rtl:rotate-180" />
              </span>
            </button>
          ))}
        </div>
      </section>
      <div className="grid gap-8 lg:grid-cols-[1.4fr_1fr]">
        <HowItWorks />
        <section className="space-y-4">
          <h2 className="text-xl font-bold">{tr("home.recent")}</h2>
          {recent.length === 0 ? (
            <p className="panel flex items-center gap-3 p-[18px] text-base text-ink/70">
              <Icon name="book" className="size-5" />
              {tr("home.noRecent")}
            </p>
          ) : (
            <ul className="panel divide-y divide-ink/10 overflow-hidden">
              {recent.slice(0, 10).map((saved) => (
                <li key={saved.id}>
                  <button
                    type="button"
                    onClick={() => onOpen(saved)}
                    className="flex min-h-14 w-full items-center justify-between gap-3 px-[18px] py-2 text-start hover:bg-ink/[0.03]"
                  >
                    <span className="font-semibold" dir="auto">
                      {[saved.page.subject, saved.page.topic].filter(Boolean).join(": ") || "—"}
                    </span>
                    <span className="shrink-0 text-sm text-ink/70">{savedDay(saved.createdAt, lang)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}

export function ReadingScreen({
  state,
  onCancel,
  onTryCloud,
  onRetry,
  onHome,
  deviceFirst,
}: {
  state: ReadingState;
  onCancel: () => void;
  onTryCloud: () => void;
  // Offline: try the same photo again once the internet is back.
  onRetry: () => void;
  onHome: () => void;
  // Whether this device will read the page itself; until reading starts, the steps say where it will happen.
  deviceFirst: boolean;
}) {
  const { tr } = useI18n();
  const inCloud = state.phase === "reading-cloud" || (state.phase === "preparing" && !deviceFirst) || (state.phase === "checking" && state.cloud === true);
  const reading = inCloud ? tr("steps.readingCloud") : tr("steps.readingDevice");
  const steps = [tr("steps.preparing"), reading, tr("steps.checking")];
  const current = state.phase === "preparing" ? 0 : state.phase === "checking" ? 2 : 1;
  return (
    <div className="space-y-4">
      {!state.error && <BackButton onClick={onCancel} />}
      <div className="mx-auto max-w-2xl space-y-5 md:grid md:max-w-5xl md:grid-cols-2 md:items-center md:gap-10 md:space-y-0">
        <div className="glass relative mx-auto max-h-[45vh] overflow-hidden rounded-3xl md:max-h-[75vh]">
          {/* eslint-disable-next-line @next/next/no-img-element -- local object URL, never uploaded */}
          <img src={state.photoUrl} alt="" className="mx-auto max-h-[45vh] w-auto object-contain md:max-h-[75vh]" />
          {!state.error && <div className="scan-line absolute inset-x-0 h-1 bg-saffron shadow-[0_0_24px_6px] shadow-saffron/60" />}
        </div>
        <div className="space-y-5">
          {state.error ? (
            <div className="space-y-3">
              <p role="alert" className="rounded-2xl bg-alert/10 p-4 text-lg font-semibold text-alert">
                {tr(state.error.key)}
              </p>
              {state.error.canTryCloud && <BigButton onClick={onTryCloud}>{tr("error.tryCloud")}</BigButton>}
              {state.error.key === "error.offline" && <BigButton onClick={onRetry}>{tr("error.retry")}</BigButton>}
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
      </div>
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
  onReadInCloud,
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
  // Set while the photo is still here, so an on-device read can be checked again in the cloud.
  onReadInCloud?: () => void;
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
            {session.demo ? (
              <span data-testid="sample-badge" className="inline-flex items-center rounded-full bg-saffron/15 px-3 py-1 text-sm font-semibold text-warn-ink">
                {tr("result.sample")}
              </span>
            ) : (
              <SourceBadge source={session.source} />
            )}
          </div>
          {session.source === "on-device" && (
            <Card className="space-y-3">
              <p className="text-base">{tr("result.deviceNote")}</p>
              {onReadInCloud && (
                <BigButton variant="secondary" onClick={onReadInCloud}>
                  {tr("error.tryCloud")}
                </BigButton>
              )}
            </Card>
          )}
          <p className="sr-only" data-testid="counts">
            {tr("result.counts", { correct: count("correct"), wrong: count("needs-attention"), check: count("please-check") })}
          </p>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(5.5rem,1fr))] gap-2" aria-hidden data-tour="counts">
            {(
              [
                ["correct", "bg-[#e3f0e7] text-good-ink"],
                ["needs-attention", "bg-[#f8e8da] text-warn-ink"],
                ["please-check", "bg-[#e9eaee] text-slate-700"],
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
            <Card className="space-y-2" data-tour="check">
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
          <div className="grid grid-cols-[minmax(0,1fr)] gap-3">
            <BigButton icon="lightbulb" data-action="explain" onClick={onExplain}>
              {tr("result.explain")}
            </BigButton>
            <div className="grid grid-cols-[minmax(0,1fr)] gap-3" data-tour="actions">
              <BigButton icon="chat" data-action="ask" variant="secondary" onClick={onAsk}>
                {tr("result.ask")}
              </BigButton>
              <BigButton icon="mail" data-action="teacher" variant="secondary" onClick={onTeacher}>
                {tr("result.teacher")}
              </BigButton>
            </div>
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
            className={`min-h-12 rounded-full px-4 text-base font-semibold ring-2 ${code === lang ? "border border-ink bg-ink text-paper ring-ink" : "glass lift ring-transparent"}`}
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
            <ObjectStory scene={story.scene} question={story.question} lang={lang} />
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
                  <h2 id={`section-${key}`} className="text-lg font-bold">{tr(key)}</h2>
                  <p className="text-lg leading-relaxed" lang={languageByCode(lang).bcp47} dir={languageByCode(lang).dir}>
                    {text}
                  </p>
                  {/* A new language is a new button, so speech in the old one stops. */}
                  <ListenButton key={lang} text={text} lang={lang} describedBy={`section-${key}`} />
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
          <div className="flex items-center gap-3">
            <div className="flex gap-1.5" aria-hidden>
              {questions.map((_, i) => (
                <span
                  key={i}
                  className={`h-2.5 rounded-full transition-all ${i < index ? "w-2.5 bg-good" : i === index ? "w-8 bg-ink" : "w-2.5 bg-ink/20"}`}
                />
              ))}
            </div>
            <p className="text-base font-semibold text-ink/70">{tr("ask.progress", { n: index + 1 })}</p>
          </div>
          <p className="text-2xl font-bold leading-snug" data-testid="ask-question">
            {questions[index].ask}
          </p>
          <ListenButton key={index} text={questions[index].ask} />
          {shown ? (
            <>
              <p className="text-xl text-good">{tr("ask.answer", { answer: questions[index].answer })}</p>
              <div className="grid grid-cols-[repeat(auto-fit,minmax(9rem,1fr))] gap-2">
                <BigButton onClick={() => answer(true)}>✓ {tr("ask.right")}</BigButton>
                <BigButton variant="secondary" onClick={() => answer(false)}>
                  {tr("ask.again")}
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
    <div className="mx-auto max-w-2xl space-y-5 lg:max-w-5xl">
      <TopBar title={tr("teacher.title")} onBack={onBack} />
      <div className="space-y-5 lg:grid lg:grid-cols-2 lg:items-start lg:gap-8 lg:space-y-0">
        <div className="space-y-5">
          <p className="text-lg">{tr("teacher.hint")}</p>
          <label className="block">
            <span className="sr-only">{tr("teacher.title")}</span>
            <textarea
              value={words}
              onChange={(e) => setWords(e.target.value)}
              rows={4}
              dir="auto"
              placeholder={tr("teacher.placeholder")}
              className="glass w-full rounded-2xl p-4 text-lg outline-none focus:ring-2 focus:ring-saffron"
            />
          </label>
          <label className="block">
            <span className="text-base font-semibold">{tr("teacher.childName")}</span>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              dir="auto"
              className="glass mt-1 w-full rounded-xl p-3 text-lg outline-none focus:ring-2 focus:ring-saffron"
            />
          </label>
          <BigButton onClick={make} disabled={!words.trim() || state === "making"}>
            {state === "making" ? tr("teacher.making") : tr("teacher.make")}
          </BigButton>
          <Notice messageKey={error} />
        </div>
        <div className="space-y-5">
          {note && (
            <Card className="pop-in space-y-3">
              <p className="text-lg leading-relaxed" lang="en" dir="ltr" data-testid="teacher-note">
                {note}
              </p>
              <SourceBadge source={noteSource} kind="note" />
              {noteSource === "on-device" && <p className="text-base text-warn">{tr("teacher.offlineCaution")}</p>}
              <div className="grid grid-cols-[repeat(auto-fit,minmax(13rem,1fr))] gap-2">
                <BigButton
                  variant="secondary"
                  icon="copy"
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
                  className="lift inline-flex min-h-14 items-center justify-center gap-3 rounded-2xl bg-good px-4 text-lg font-semibold text-white [overflow-wrap:normal]"
                >
                  <Icon name="chat" />
                  {tr("teacher.whatsapp")}
                </a>
              </div>
            </Card>
          )}
          {session?.photoUrl && <PrivacyMeter photoSent={session.photoSent} textChars={session.textChars} />}
        </div>
      </div>
    </div>
  );
}

export function SettingsScreen({
  settings,
  nano,
  onSetupDevice,
  onChange,
  onDeleted,
  onTourAgain,
  onBack,
}: {
  settings: Settings;
  nano: NanoStatus;
  onSetupDevice: (onProgress: (fraction: number) => void) => Promise<boolean>;
  onChange: (settings: Settings) => void;
  onDeleted: () => void;
  onTourAgain: () => void;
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
        <label htmlFor="lang" className="flex items-center gap-2 text-lg font-bold">
          <Icon name="globe" className="size-5" />
          {tr("settings.language")}
        </label>
        <select
          id="lang"
          value={settings.lang}
          onChange={(e) => onChange({ ...settings, lang: e.target.value as LangCode })}
          className="glass min-h-14 w-full rounded-xl px-3 text-lg outline-none transition hover:ring-1 hover:ring-ink/25 focus:ring-2 focus:ring-saffron"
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
        <h2 className="flex items-center gap-2 text-lg font-bold">
          <Icon name="speaker" className="size-5" />
          {tr("settings.voiceSpeed")}
        </h2>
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
        <h2 className="flex items-center gap-2 text-lg font-bold">
          <Icon name="device" className="size-5" />
          {tr("settings.readMode")}
        </h2>
        {(["on-device", "cloud"] as const).map((mode) => (
          <label key={mode} className="flex min-h-14 items-center gap-3 rounded-xl px-2 text-lg transition hover:bg-ink/5">
            <input
              type="radio"
              name="mode"
              className="size-6 accent-ink"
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
      <Card className="space-y-2">
        <BigButton variant="secondary" onClick={onTourAgain}>
          {tr("settings.tour")}
        </BigButton>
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
