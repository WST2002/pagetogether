"use client";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { visibleSteps, type TourStep } from "@/lib/tour";
import { Helper } from "./Helper";
import { useI18n } from "./i18n";
import { ListenButton } from "./ui";

type Box = { top: number; left: number; width: number; height: number };
const PAD = 8;
const CARD_W = 360;

// First-time tour of the result screen: the page dims, one part is lit up, and Pagey explains it in short, speakable lines.
export function Tour({ onDone }: { onDone: () => void }) {
  const { tr } = useI18n();
  const [steps] = useState<TourStep[]>(() => visibleSteps((selector) => !!document.querySelector(selector)));
  const [index, setIndex] = useState(0);
  const [box, setBox] = useState<Box | null>(null);
  const next = useRef<HTMLButtonElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const [cardH, setCardH] = useState(320);
  const step = steps[index];
  const last = index === steps.length - 1;

  // The card's real height decides where it fits (long translations and big text make it taller).
  useLayoutEffect(() => {
    if (card.current) setCardH(card.current.offsetHeight);
  }, [index]);

  // Light up the step's element: bring it near the top of the screen (room for the card below), then follow it.
  useLayoutEffect(() => {
    const target = step?.selector ? document.querySelector<HTMLElement>(step.selector) : null;
    if (!target) return;
    const measure = () => {
      const r = target.getBoundingClientRect();
      setBox({ top: r.top - PAD, left: r.left - PAD, width: r.width + PAD * 2, height: r.height + PAD * 2 });
    };
    target.scrollIntoView({ block: "start" });
    window.scrollBy(0, -96);
    measure();
    window.addEventListener("scroll", measure, true);
    window.addEventListener("resize", measure);
    return () => {
      window.removeEventListener("scroll", measure, true);
      window.removeEventListener("resize", measure);
    };
  }, [step]);

  useEffect(() => next.current?.focus(), [index]);
  // When the guide closes, focus goes back to the page heading instead of being lost.
  useEffect(() => () => document.querySelector<HTMLElement>("main h1")?.focus({ preventScroll: true }), []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onDone();
      // The guide is a dialog: Tab goes round its own buttons and never reaches the page behind it.
      if (event.key !== "Tab" || !card.current) return;
      const stops = [...card.current.querySelectorAll<HTMLElement>("button, a[href]")];
      if (stops.length === 0) return;
      const at = stops.indexOf(document.activeElement as HTMLElement);
      const to = event.shiftKey ? (at <= 0 ? stops.length - 1 : at - 1) : at === -1 || at === stops.length - 1 ? 0 : at + 1;
      event.preventDefault();
      stops[to].focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onDone]);

  if (!step) return null;
  // The fix step quotes the real button label, so the guide never names a button that is not on screen.
  const text = tr(step.key, { fix: tr("result.edit") });
  // A step without an element (the greeting) lights nothing, even if an earlier step left a box behind.
  const lit = step.selector ? box : null;
  const vw = typeof window === "undefined" ? 400 : window.innerWidth;
  const vh = typeof window === "undefined" ? 800 : window.innerHeight;
  const width = Math.min(CARD_W, vw - 32);
  // The card goes below the lit part if it fits, else above it, else it is pinned to the bottom of the screen,
  // so its buttons are always on screen. With nothing lit it sits in the middle.
  const fitsBelow = lit ? lit.top + lit.height + 12 + cardH <= vh - 16 : false;
  const fitsAbove = lit ? lit.top - 12 - cardH >= 16 : false;
  const place: React.CSSProperties = !lit
    ? { top: Math.max(16, (vh - cardH) / 2) }
    : fitsBelow
      ? { top: lit.top + lit.height + 12 }
      : fitsAbove
        ? { top: lit.top - 12 - cardH }
        : { bottom: 16 };
  const cardStyle: React.CSSProperties = {
    width,
    left: lit ? Math.min(Math.max(16, lit.left), vw - width - 16) : (vw - width) / 2,
    maxHeight: vh - 32,
    ...place,
  };

  return (
    <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-labelledby="tour-text" data-testid="tour">
      {lit ? (
        <div
          className="pointer-events-none fixed rounded-2xl ring-4 ring-saffron transition-all duration-300"
          style={{ ...lit, boxShadow: "0 0 0 9999px rgb(12 17 42 / 0.62)" }}
        />
      ) : (
        <div className="fixed inset-0 bg-[rgb(12_17_42/0.62)]" />
      )}
      <div ref={card} className="pop-in fixed overflow-y-auto rounded-3xl bg-paper p-4 shadow-2xl ring-1 ring-ink/10" style={cardStyle} key={index}>
        {/* With very large text the words move under Pagey instead of squeezing into a thin column beside it. */}
        <div className="flex flex-wrap items-start gap-3">
          <Helper className="size-20 shrink-0" />
          <div className="min-w-[min(12rem,100%)] flex-1 space-y-2">
            <p className="text-sm font-semibold text-ink/70">{tr("tour.step", { n: index + 1, total: steps.length })}</p>
            <p id="tour-text" className="text-lg font-semibold leading-snug">
              {text}
            </p>
            <ListenButton key={index} text={text} />
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <button type="button" onClick={onDone} className="min-h-12 rounded-full px-3 break-normal text-base font-semibold underline underline-offset-4 transition hover:bg-ink/5">
            {tr("tour.skip")}
          </button>
          <div className="flex flex-wrap gap-2">
            {index > 0 && (
              <button
                type="button"
                onClick={() => setIndex(index - 1)}
                className="min-h-12 rounded-full bg-white px-4 break-normal text-base font-semibold ring-1 ring-ink/15 transition hover:bg-ink/5"
              >
                {tr("tour.back")}
              </button>
            )}
            <button
              ref={next}
              type="button"
              onClick={() => (last ? onDone() : setIndex(index + 1))}
              className="min-h-12 rounded-full border border-ink bg-ink px-5 break-normal text-base font-semibold text-white transition hover:bg-ink/90"
            >
              {last ? tr("tour.done") : tr("tour.next")}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
