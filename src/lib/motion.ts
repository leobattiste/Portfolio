import { flushSync } from "react-dom";
import { motionReduced } from "./settings";

type Transition = { finished: Promise<void>; ready?: Promise<void>; updateCallbackDone?: Promise<void> };
type WithTransitions = Document & {
  startViewTransition?: (update: () => void) => Transition;
};

/* Animates a change on the same page: the browser pictures the page before
   and after, then moves named things (feed cards, pictures, the tab bar) to
   their new places and fades the rest. `kind` picks the style in CSS
   (data-same="reorder" or "swap"). Without support, or with reduced motion,
   the change just happens. */
export function animate(update: () => void, kind: "reorder" | "swap" = "swap"): Promise<void> {
  const doc = document as WithTransitions;
  if (!doc.startViewTransition || motionReduced()) {
    update();
    return Promise.resolve();
  }
  const root = document.documentElement;
  // data-vt also turns glass solid and lifts the tab bar while pictures move.
  root.dataset.vt = "";
  root.dataset.same = kind;
  const transition = doc.startViewTransition(() => flushSync(update));
  // A skipped or aborted transition rejects these too; that's not an error.
  transition.ready?.catch(() => {});
  transition.updateCallbackDone?.catch(() => {});
  return transition.finished
    .catch(() => {})
    .finally(() => {
      delete root.dataset.vt;
      delete root.dataset.same;
    });
}
