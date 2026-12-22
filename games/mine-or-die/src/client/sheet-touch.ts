/**
 * Touch rules of the sheet (d175): how long a press-and-hold takes, and when a finger moving over
 * the sheet must not move the page. iOS rubber-bands the page when a scroll area cannot scroll
 * further (or at all); `touch-action` and `overscroll-behavior` do not cover every case, so the
 * sheet vetoes those moves itself.
 */

/** Press and hold: how long before a hold fires, and how far a finger may drift meanwhile. */
export const HOLD_MS = 450;
export const HOLD_SLOP = 10;

/**
 * How many item drags are on (`useSlotDrag`). While one is, the browser must not pan anything: a
 * pan takes the touch away (`pointercancel`) and the drag is lost. The sheets cancel every touch
 * move then (`itemDragOn`), whichever finger moves.
 */
let itemDrags = 0;
export function setItemDrag(on: boolean): void {
  itemDrags = Math.max(0, itemDrags + (on ? 1 : -1));
}
export const itemDragOn = (): boolean => itemDrags > 0;

/** A finger must move this far (px) from where it landed before a move is judged at all. */
export const TOUCH_SLOP = 6;

interface TouchPoint {
  identifier: number;
  clientX: number;
  clientY: number;
}

/**
 * Follows the one finger on the sheet. `change` is called with the touches still down after every
 * touchstart, touchend and touchcancel: one finger is tracked from where it is now, anything else
 * (none, or two) is not tracked. `move` gives the move to judge, or null while there is nothing to
 * judge: no tracked finger, a second finger down, a tremor inside `TOUCH_SLOP` (the browser has not
 * decided to scroll yet; vetoing now would drop the whole scroll on iOS), or no movement.
 */
export function createTouchTracker() {
  let id: number | null = null;
  let start = { x: 0, y: 0 };
  let last = { x: 0, y: 0 };
  let moved = false;
  return {
    change(touches: ArrayLike<TouchPoint>): void {
      const t = touches.length === 1 ? touches[0] : undefined;
      if (!t) {
        id = null;
        return;
      }
      id = t.identifier;
      start = last = { x: t.clientX, y: t.clientY };
      moved = false;
    },
    move(touches: ArrayLike<TouchPoint>): { dx: number; dy: number } | null {
      const t = touches[0];
      if (id === null || touches.length !== 1 || !t || t.identifier !== id) return null;
      const dx = t.clientX - last.x;
      const dy = t.clientY - last.y;
      last = { x: t.clientX, y: t.clientY };
      if (!moved) {
        if (Math.hypot(t.clientX - start.x, t.clientY - start.y) < TOUCH_SLOP) return null;
        moved = true;
        // The first judged move is the whole way from the start: its direction is the finger's.
        return { dx: t.clientX - start.x, dy: t.clientY - start.y };
      }
      return dx === 0 && dy === 0 ? null : { dx, dy };
    },
  };
}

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
