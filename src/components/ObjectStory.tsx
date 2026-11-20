"use client";
import { useEffect, useState } from "react";
import type { ObjectStoryScene } from "@/lib/objectStory";
import { useI18n } from "./i18n";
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
              <span key={r} className="text-3xl">🫓</span>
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
              <span key={c} className="text-2xl">🟠</span>
            ))}
          </div>
        ))}
      </div>
    );
  }
  if (scene.kind === "place-value") {
    const groups: [number, string][] = [
      [first, "💵 100"],
      [second, "💵 10"],
      [third, "🪙 1"],
    ];
    return (
      <div className="grid grid-cols-3 gap-2 text-center" aria-hidden>
        {groups.map(([count, label], g) => (
          <div key={g} className={`rounded-2xl p-2 transition ${g <= step ? "bg-white opacity-100" : "opacity-30"}`}>
            <div className="text-sm font-bold">{label}</div>
            <div className="text-2xl">{"▮".repeat(Math.min(count, 9)) || "–"}</div>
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
        <span key={i} className={`text-3xl transition ${i >= shown - crossed ? "opacity-25 grayscale" : ""} ${scene.kind === "add" && step >= 1 && i >= first ? "pop-in" : ""}`}>
          🥭
        </span>
      ))}
    </div>
  );
}

export function ObjectStory({ scene, question }: { scene: ObjectStoryScene; question: string }) {
  const { tr } = useI18n();
  const [step, setStep] = useState(0);
  useEffect(() => {
    if (step >= scene.steps.length - 1) return;
    const timer = setTimeout(() => setStep((s) => s + 1), 1600);
    return () => clearTimeout(timer);
  }, [step, scene.steps.length]);
  const lines = scene.steps.map((s) => tr(s.key, s.vars));
  return (
    <div data-testid="object-story" data-kind={scene.kind} className="space-y-4 rounded-3xl bg-saffron/10 p-4">
      <p className="text-center text-xl font-bold" dir="ltr">{question}</p>
      <Objects scene={scene} step={step} />
      <ol className="space-y-1">
        {lines.map((line, i) => (
          <li key={i} className={`text-lg transition ${i <= step ? "font-semibold opacity-100" : "opacity-30"}`}>
            {line}
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap gap-2">
        <ListenButton text={lines.join(". ")} />
        <button type="button" className="min-h-12 rounded-full px-4 font-semibold underline underline-offset-4" onClick={() => setStep(0)}>
          ↺ {tr("story.replay")}
        </button>
      </div>
    </div>
  );
}
