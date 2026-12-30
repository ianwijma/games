"use client";
import { type RefObject, useEffect, useRef, useState } from "react";
import type { Play } from "./play";

/** The ring goes a bit further than your thumb, so every corner is in reach. */
const FURTHER = 1.25;
/** Dots of the page for one press on an arrow. */
const STEP = 12;
/** It stays so far inside the screen. */
const EDGE = 14;

/**
 * Where you aim. As on the pad of a laptop: where the thumb is does not matter, only how it moves, so it never lies
 * on what you aim at. Letting go throws. A mouse is the ring itself, and a click throws.
 */
export function Ring({
  play,
  shelf,
  active,
  hint,
}: {
  play: Pick<Play, "fire" | "middle">;
  /** Another number: a shelf was begun, and the ring starts in the middle again. */
  shelf: number;
  /** There is something to throw, and it is not over. */
  active: boolean;
  /** Somebody who never played is told what to do, beside the ring. */
  hint: boolean;
}) {
  const area = useRef<HTMLDivElement>(null);
  const ring = useRef<HTMLDivElement>(null);
  const at = useRef({ x: 0, y: 0 });
  const [held, setHeld] = useState(false);
  const live = useRef(active);
  live.current = active;

  // biome-ignore lint/correctness/useExhaustiveDependencies: another shelf is another middle
  useEffect(() => {
    const el = area.current;
    if (!el) return;
    const place = () => {
      const { width, height } = el.getBoundingClientRect();
      const keep = (v: number, most: number) => Math.max(EDGE, Math.min(most - EDGE, v));
      Object.assign(at.current, { x: keep(at.current.x, width), y: keep(at.current.y, height) });
      if (ring.current) {
        ring.current.style.transform = `translate(${at.current.x}px, ${at.current.y}px)`;
      }
    };
    const home = () => {
      Object.assign(at.current, play.middle());
      place();
    };
    home();
    // Its middle is only known when the stall knows its size: a moment after this.
    const soon = requestAnimationFrame(home);
    let used = false;
    /** Somebody aims. A slow phone may not have drawn a picture yet: then the ring goes to its middle first. */
    const use = () => {
      if (used) return;
      used = true;
      cancelAnimationFrame(soon);
      home();
    };

    let thumb: { id: number; x: number; y: number } | null = null;
    const local = (e: PointerEvent) => {
      const box = el.getBoundingClientRect();
      return { x: e.clientX - box.left, y: e.clientY - box.top };
    };
    const down = (e: PointerEvent) => {
      if (thumb || !live.current || (e.pointerType === "mouse" && e.button !== 0)) return;
      use();
      if (e.pointerType === "mouse") {
        Object.assign(at.current, local(e));
        place();
        play.fire(at.current.x, at.current.y);
        return;
      }
      thumb = { id: e.pointerId, x: e.clientX, y: e.clientY };
      el.setPointerCapture(e.pointerId);
      setHeld(true);
    };
    const move = (e: PointerEvent) => {
      if (e.pointerType === "mouse") {
        use();
        Object.assign(at.current, local(e));
        place();
      } else if (e.pointerId === thumb?.id) {
        at.current.x += (e.clientX - thumb.x) * FURTHER;
        at.current.y += (e.clientY - thumb.y) * FURTHER;
        thumb = { id: e.pointerId, x: e.clientX, y: e.clientY };
        place();
      }
    };
    const end = (e: PointerEvent) => {
      if (e.pointerId !== thumb?.id) return;
      thumb = null;
      setHeld(false);
      if (e.type === "pointerup") play.fire(at.current.x, at.current.y);
    };
    const key = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || !live.current) return;
      if (e.target instanceof Element && e.target.closest("dialog, input, textarea")) return;
      const by = (
        { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as const
      )[e.key as "ArrowUp"];
      if (by) {
        e.preventDefault();
        use();
        at.current.x += by[0] * STEP;
        at.current.y += by[1] * STEP;
        place();
      } else if (e.key === " " && !e.repeat) {
        // On another button the space bar presses that one.
        if (e.target instanceof HTMLElement && e.target.closest("button, a")) return;
        e.preventDefault();
        use();
        play.fire(at.current.x, at.current.y);
      }
    };
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", end);
    el.addEventListener("pointercancel", end);
    window.addEventListener("keydown", key);
    window.addEventListener("resize", place);
    return () => {
      cancelAnimationFrame(soon);
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", end);
      el.removeEventListener("pointercancel", end);
      window.removeEventListener("keydown", key);
      window.removeEventListener("resize", place);
    };
  }, [play, shelf]);

  return (
    <div className="unc-touch" ref={area as RefObject<HTMLDivElement>}>
      <div className={`unc-ring${held ? " held" : ""}`} ref={ring} hidden={!active}>
        {hint && (
          <p className="unc-tip">
            Drag anywhere to aim.
            <br />
            Let go to throw.
          </p>
        )}
      </div>
    </div>
  );
}
