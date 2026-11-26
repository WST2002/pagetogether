import type { MessageKey } from "@/i18n/messages";

// The first-time tour of the result screen. A step with a selector points at that element; a step whose element is
// not on the page (for example no answers left to check) is left out.
export interface TourStep {
  key: MessageKey;
  selector?: string;
}

export const TOUR_STEPS: TourStep[] = [
  { key: "tour.hello" },
  { key: "tour.counts", selector: '[data-tour="counts"]' },
  { key: "tour.fix", selector: '[data-tour="fix"]' },
  { key: "tour.check", selector: '[data-tour="check"]' },
  { key: "tour.explain", selector: '[data-action="explain"]' },
  { key: "tour.ask", selector: '[data-tour="actions"]' },
];

export function visibleSteps(onPage: (selector: string) => boolean, steps: TourStep[] = TOUR_STEPS): TourStep[] {
  return steps.filter((step) => !step.selector || onPage(step.selector));
}

const KEY = "pagetogether.tourDone";

// Browser storage can be missing or blocked (private mode); the tour then simply shows again next time.
export function tourDone(storage: Pick<Storage, "getItem"> | undefined = globalThis.localStorage): boolean {
  try {
    return storage?.getItem(KEY) === "1";
  } catch {
    return false;
  }
}

export function setTourDone(done: boolean, storage: Pick<Storage, "setItem" | "removeItem"> | undefined = globalThis.localStorage): void {
  try {
    if (done) storage?.setItem(KEY, "1");
    else storage?.removeItem(KEY);
  } catch {
    // Nothing to do: see tourDone.
  }
}
