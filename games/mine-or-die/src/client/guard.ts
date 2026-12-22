"use client";
/**
 * A sheet never moves the page: a finger on it that cannot scroll anything inside it is cancelled
 * (`blocksTouchMove`). One hook for every sheet of the board; the inventory sheet, the menu and the
 * confirms use the same one.
 */
import { type RefObject, useEffect } from "react";
import { blocksTouchMove, createTouchTracker, itemDragOn } from "./sheet-touch";

export function useSheetGuard(ref: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    const tracker = createTouchTracker();
    const change = (e: TouchEvent): void => tracker.change(e.touches);
    const move = (e: TouchEvent): void => {
      const d = tracker.move(e.touches);
      if (!e.cancelable) return;
      // An item is being dragged: nothing on the sheet may pan, from the very first move on (the
      // browser decides then) and whatever fingers are down.
      if (itemDragOn() || (d && blocksTouchMove(e.target, root, d.dx, d.dy))) e.preventDefault();
    };
    const passive = { passive: true };
    root.addEventListener("touchstart", change, passive);
    root.addEventListener("touchend", change, passive);
    root.addEventListener("touchcancel", change, passive);
    root.addEventListener("touchmove", move, { passive: false });
    return () => {
      root.removeEventListener("touchstart", change);
      root.removeEventListener("touchend", change);
      root.removeEventListener("touchcancel", change);
      root.removeEventListener("touchmove", move);
    };
  }, [ref]);
}
