/**
 * Touch rules of the sheet (d175): how long a press-and-hold takes, and when a finger moving over
 * the sheet must not move the page. iOS rubber-bands the page when a scroll area cannot scroll
 * further (or at all); `touch-action` and `overscroll-behavior` do not cover every case, so the
 * sheet vetoes those moves itself.
 */

/** Press and hold: how long before a hold fires, and how far a finger may drift meanwhile. */
export const HOLD_MS = 450;
export const HOLD_SLOP = 10;

/** Whether a scroll area marked `data-scroll="x" | "y"` can still move for a finger that moved by (dx, dy). */
export function canScrollFor(el: Element, dx: number, dy: number): boolean {
  const axis = el.getAttribute("data-scroll");
  if (axis === "y") {
    if (Math.abs(dy) < Math.abs(dx)) return false;
    // A finger moving down pulls the content toward its top.
    return dy > 0 ? el.scrollTop > 0 : el.scrollTop + el.clientHeight < el.scrollHeight - 1;
  }
  if (axis === "x") {
    if (Math.abs(dx) < Math.abs(dy)) return false;
    return dx > 0 ? el.scrollLeft > 0 : el.scrollLeft + el.clientWidth < el.scrollWidth - 1;
  }
  return false;
}

/**
 * Must this touch move be cancelled? Yes unless the touch is inside a scroll area (between `target`
 * and `root`) that can scroll the way the finger moves; then the area scrolls and the page stays.
 */
export function blocksTouchMove(
  target: EventTarget | null,
  root: Element,
  dx: number,
  dy: number,
): boolean {
  let el = target instanceof Element ? target : null;
  while (el) {
    if (canScrollFor(el, dx, dy)) return false;
    if (el === root) break;
    el = el.parentElement;
  }
  return true;
}
