/**
 * The machine under a finger. Pull down anywhere on it and the lever comes along, so a thumb does not have to find it.
 * A tap on a drum is for that drum.
 */
import type { SlotShow } from "./show";

/** Moving less than this (px) is a tap. */
const STILL = 10;
/** So close to the lever (px) your finger has it at once. */
const NEAR = 44;

/** `el` lies over the canvas and is as big. Call what comes back to stop. */
export function touches(
  el: HTMLElement,
  show: Pick<SlotShow, "drag" | "letGo" | "lever" | "drum">,
  drums: number,
  tap: (drum: number) => void,
): () => void {
  let finger: { id: number; x: number; y: number; from: number; pulls: boolean } | null = null;
  const at = (e: PointerEvent) => {
    const box = el.getBoundingClientRect();
    return { x: e.clientX - box.left, y: e.clientY - box.top };
  };
  const down = (e: PointerEvent) => {
    if (finger || (e.pointerType === "mouse" && e.button !== 0)) return;
    const { x, y } = at(e);
    finger = { id: e.pointerId, x, y, from: y, pulls: Math.abs(x - show.lever().x) < NEAR };
    el.setPointerCapture(e.pointerId);
    if (finger.pulls) show.drag(0);
  };
  const move = (e: PointerEvent) => {
    if (e.pointerId !== finger?.id) return;
    const { y } = at(e);
    if (!finger.pulls && y - finger.y > STILL) finger = { ...finger, pulls: true, from: y };
    if (finger.pulls) show.drag(y - finger.from);
  };
  const end = (e: PointerEvent) => {
    if (e.pointerId !== finger?.id) return;
    const { pulls, x, y } = finger;
    finger = null;
    if (pulls) return show.letGo();
    if (e.type !== "pointerup") return;
    for (let drum = 0; drum < drums; drum++) {
      const { x: middle, wide } = show.drum(drum);
      const [top, low] = [show.drum(drum, 1.5).y, show.drum(drum, -1.5).y];
      if (Math.abs(x - middle) <= wide / 2 + 2 && y > top && y < low) tap(drum);
    }
  };
  el.addEventListener("pointerdown", down);
  el.addEventListener("pointermove", move);
  el.addEventListener("pointerup", end);
  el.addEventListener("pointercancel", end);
  return () => {
    if (finger?.pulls) show.letGo();
    el.removeEventListener("pointerdown", down);
    el.removeEventListener("pointermove", move);
    el.removeEventListener("pointerup", end);
    el.removeEventListener("pointercancel", end);
  };
}
