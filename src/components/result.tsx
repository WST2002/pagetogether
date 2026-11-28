"use client";
import { useEffect, useId, useRef, useState } from "react";
import type { PageItem } from "@/lib/pageResult";
import { useI18n } from "./i18n";
import { Icon } from "./icons";
import { BigButton, Card, StatusIcon } from "./ui";

export function PrivacyMeter({ photoSent, textChars }: { photoSent: boolean; textChars: number }) {
  const { tr } = useI18n();
  return (
    <div data-testid="privacy-meter" className="glass space-y-1 rounded-2xl p-4 text-base">
      <p className="flex items-center gap-2 font-semibold">
        <Icon name={photoSent ? "cloud" : "lock"} className="size-5 text-good" />
        {photoSent ? tr("privacy.photoSent") : tr("privacy.photoStayed")}
      </p>
      {textChars > 0 ? (
        <p className="text-ink/80">{tr("privacy.textSent", { count: textChars })}</p>
      ) : (
        !photoSent && <p className="text-ink/80">{tr("privacy.nothingSent")}</p>
      )}
    </div>
  );
}

export function ItemCard({ item, index, onFix }: { item: PageItem; index: number; onFix: (answer: string, question: string) => void }) {
  const { tr } = useI18n();
  const [editing, setEditing] = useState(false);
  const questionId = useId();
  const [question, setQuestion] = useState(item.question);
  const [answer, setAnswer] = useState(item.childAnswer);
  return (
    <li data-testid="item" data-status={item.status} className="pop-in glass rounded-2xl p-[16px]" style={{ animationDelay: `${index * 120}ms` }}>
      <div className="flex flex-wrap items-start gap-3">
        <StatusIcon status={item.status} />
        <div className="min-w-0 flex-1 basis-[8rem] space-y-1">
          <p id={questionId} className="break-words text-lg font-semibold" dir="auto">{item.question.replace(/\s*[=\-–—]\s*[_?.\s]*$/, "")}</p>
          <p className="text-base" dir="auto">{tr("result.childWrote", { answer: item.childAnswer || tr("result.blank") })}</p>
          <p className="text-sm font-semibold uppercase tracking-wide text-ink/70">
            {tr(item.status === "please-check" && item.source === "cloud" ? "result.status.unsure" : `result.status.${item.status}`)}
          </p>
          {item.status === "needs-attention" && item.expected && (
            <p className="text-base font-semibold text-warn" dir="auto">{tr("result.rightAnswer", { answer: item.expected })}</p>
          )}
          {item.corrected && <p className="text-sm text-ink/70">{tr("result.corrected")}</p>}
        </div>
        {!editing && (
          <button type="button" data-tour="fix" aria-describedby={questionId} onClick={() => setEditing(true)} className="min-h-12 max-w-full rounded-full px-3 text-base font-semibold underline underline-offset-4 transition hover:bg-ink/5">
            {tr("result.edit")}
          </button>
        )}
      </div>
      {editing && (
        <form
          className="mt-3 space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            const changed = answer.trim() !== item.childAnswer || (question.trim() || item.question) !== item.question;
            if (changed) onFix(answer, question);
            setEditing(false);
          }}
        >
          <label className="block">
            <span className="text-base font-semibold">{tr("result.editQuestion")}</span>
            <input value={question} onChange={(e) => setQuestion(e.target.value)} dir="auto" className="mt-1 w-full rounded-xl border-2 border-ink/20 p-3 text-lg" />
          </label>
          <label className="block">
            <span className="text-base font-semibold">{tr("result.editAnswer")}</span>
            <input value={answer} onChange={(e) => setAnswer(e.target.value)} dir="auto" className="mt-1 w-full rounded-xl border-2 border-ink/20 p-3 text-lg" autoFocus />
          </label>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(9rem,1fr))] gap-2">
            <BigButton type="submit">{tr("result.save")}</BigButton>
            <BigButton
              variant="secondary"
              onClick={() => {
                setQuestion(item.question);
                setAnswer(item.childAnswer);
                setEditing(false);
              }}
            >
              {tr("result.cancel")}
            </BigButton>
          </div>
        </form>
      )}
    </li>
  );
}

export function ConsentSheet({ deviceCanRead, onYes, onNo, onSetupDevice }: { deviceCanRead: boolean; onYes: () => void; onNo: () => void; onSetupDevice?: () => void }) {
  const { tr } = useI18n();
  const yes = useRef<HTMLButtonElement>(null);
  const decline = useRef(onNo);
  useEffect(() => {
    decline.current = onNo;
  });
  useEffect(() => {
    yes.current?.focus();
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && decline.current();
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, []);
  return (
    <div role="dialog" aria-modal="true" aria-labelledby="consent-title" className="screen-in fixed inset-0 z-50 flex items-end justify-center bg-ink/35 p-[12px] backdrop-blur-sm sm:items-center">
      <Card className="max-h-[92dvh] w-full max-w-md space-y-4 overflow-y-auto">
        <h2 id="consent-title" className="text-2xl font-bold">{tr("consent.title")}</h2>
        {/* Same words as Settings: a device that can read after a download is not told it cannot read. */}
        {!deviceCanRead && <p className="text-base text-ink/70">{tr(onSetupDevice ? "settings.nano.downloadable" : "consent.noDevice")}</p>}
        <p className="text-lg">{tr("consent.body")}</p>
        <BigButton ref={yes} onClick={onYes}>{tr("consent.yes")}</BigButton>
        <BigButton variant="secondary" onClick={onNo}>{tr("consent.no")}</BigButton>
        {onSetupDevice && <BigButton variant="quiet" onClick={onSetupDevice}>{tr("consent.setupDevice")}</BigButton>}
      </Card>
    </div>
  );
}

export function ProgressSteps({ steps, current }: { steps: string[]; current: number }) {
  return (
    <ol className="space-y-2" aria-live="polite">
      {steps.map((step, i) => (
        <li key={step} className={`flex items-center gap-3 text-lg ${i === current ? "font-bold" : i < current ? "text-good" : "text-ink/70"}`}>
          <span aria-hidden className="grid size-8 place-items-center rounded-full bg-white ring-1 ring-ink/10">
            {i < current ? "✓" : i === current ? "…" : i + 1}
          </span>
          {step}
        </li>
      ))}
    </ol>
  );
}
