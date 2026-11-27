"use client";
import { useEffect, useState } from "react";
import { languageByCode, type LangCode } from "@/i18n/languages";
import { loadMessages, t } from "@/i18n/messages";
import type { ObjectStoryScene } from "@/lib/objectStory";
import { useI18n } from "./i18n";
import { Icon } from "./icons";
import { Thing } from "./things";
import { ListenButton } from "./ui";

const MAX_DRAWN = 24;

function Objects({ scene, step }: { scene: ObjectStoryScene; step: number }) {
  const [first, second, third] = scene.steps.map((s) => s.count);
  if (scene.kind === "fraction") {
    const plates = second;
    const perPlate = first / plates;
    const takenPlates = scene.steps[2].vars.a;
    return (
      <div className="flex flex-wrap justify-center gap-3" aria-hidden>
        {Array.from({ length: step === 0 ? 1 : plates }, (_, p) => (
          <div
            key={p}
            className={`flex min-w-16 flex-wrap justify-center gap-1 rounded-full border-4 p-3 transition ${step === 2 && p < takenPlates ? "border-saffron bg-saffron/10" : "border-ink/15 bg-white"}`}
          >
            {Array.from({ length: step === 0 ? first : perPlate }, (_, r) => (
              <Thing key={r} kind="roti" />
            ))}
          </div>
        ))}
      </div>
    );
  }
  if (scene.kind === "multiply") {
    const each = step === 0 ? 1 : second;
    return (
      <div className="flex flex-col items-center gap-1" aria-hidden>
        {Array.from({ length: first }, (_, r) => (
          <div key={r} className="flex gap-1">
            {Array.from({ length: each }, (_, c) => (
              <Thing key={c} kind="laddoo" className="size-7" />
            ))}
          </div>
        ))}
      </div>
    );
  }
  if (scene.kind === "place-value") {
    const groups: [number, "note100" | "note10" | "coin"][] = [
      [first, "note100"],
      [second, "note10"],
      [third, "coin"],
    ];
    return (
      <div className="grid grid-cols-3 gap-2 text-center" aria-hidden>
        {groups.map(([count, kind], g) => (
          <div
            key={g}
            className={`flex min-h-24 flex-wrap content-start justify-center gap-1 rounded-2xl bg-white p-2 ${g <= step ? "pop-in" : "invisible"}`}
          >
            {count === 0 ? (
              <span className="self-center text-2xl font-bold text-ink/40">0</span>
            ) : (
              Array.from({ length: Math.min(count, 9) }, (_, i) => <Thing key={i} kind={kind} className="size-7" />)
            )}
          </div>
        ))}
      </div>
    );
  }
  const total = scene.kind === "add" ? third : first;
  const shown = scene.kind === "add" ? (step === 0 ? first : total) : total;
  const crossed = scene.kind === "subtract" && step >= 1 ? second : 0;
  return (
    <div className="flex flex-wrap justify-center gap-1" aria-hidden>
      {Array.from({ length: Math.min(shown, MAX_DRAWN) }, (_, i) => (
        <span key={i} className={scene.kind === "add" && step >= 1 && i >= first ? "pop-in" : ""}>
          <Thing kind="mango" faded={i >= shown - crossed} />
        </span>
      ))}
    </div>
  );
}

// The story is told in the language the parent picked for the explanation, which can differ from the app's language.
export function ObjectStory({ scene, question, lang }: { scene: ObjectStoryScene; question: string; lang: LangCode }) {
  const { tr, lang: uiLang } = useI18n();
  const [step, setStep] = useState(0);
  const [shown, setShown] = useState<LangCode>(uiLang);
  useEffect(() => {
    let live = true;
    loadMessages(lang)
      .then(() => live && setShown(lang))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [lang]);
  useEffect(() => {
    if (step >= scene.steps.length - 1) return;
    const timer = setTimeout(() => setStep((s) => s + 1), 1600);
    return () => clearTimeout(timer);
  }, [step, scene.steps.length]);
  const lines = scene.steps.map((s) => t(shown, s.key, s.vars));
  const language = languageByCode(shown);
  return (
    <div data-testid="object-story" data-kind={scene.kind} className="space-y-4 rounded-3xl bg-saffron/10 p-4">
      <p className="text-center text-xl font-bold" dir="ltr">
        {question}
      </p>
      <Objects scene={scene} step={step} />
      <ol className="space-y-1" lang={language.bcp47} dir={language.dir}>
        {lines.slice(0, step + 1).map((line, i) => (
          <li key={i} className={`pop-in text-lg ${i === step ? "font-bold" : "font-semibold"}`}>
            {line}
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap gap-2">
        <ListenButton text={lines.join(". ")} lang={shown} />
        <button
          type="button"
          className="inline-flex min-h-12 items-center gap-2 rounded-full px-4 font-semibold underline underline-offset-4 transition hover:bg-ink/5"
          onClick={() => setStep(0)}
        >
          <Icon name="replay" className="size-5" />
          {tr("story.replay")}
        </button>
      </div>
    </div>
  );
}
