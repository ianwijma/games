"use client";
import { createFingers } from "@games/road";
import { useEffect, useRef, useState } from "react";
import type { Hud, Play } from "./play";
import { readHabit, writeHabit } from "./store";

const KEYS: Record<string, -1 | 1> = { ArrowLeft: -1, a: -1, A: -1, ArrowRight: 1, d: 1, D: 1 };
/** Drives in which the two halves still say what they are for. */
const LEARNS = 2;
/** So close to the side of the screen (px) a phone takes a swipe for itself. */
const EDGE = 30;

/** Everything you do while you drive: tap a half of the screen, swipe, or press a key. */
export function Hands({
  play,
  hud,
}: {
  play: Pick<Play, "tap" | "drive" | "rest" | "goOn">;
  hud: Hud;
}) {
  const area = useRef<HTMLDivElement>(null);
  /** The sides that they found in this drive. */
  const [found, setFound] = useState<readonly number[]>([]);
  const { mode, panel } = hud;
  const now = useRef({ mode, panel });
  now.current = { mode, panel };

  useEffect(() => {
    if (mode === "drive") setFound([]);
  }, [mode]);

  useEffect(() => {
    const el = area.current;
    if (!el) return;
    const go = (side: -1 | 1) => {
      setFound((all) => (all.includes(side) ? all : [...all, side]));
      return play.tap(side);
    };
    const fingers = createFingers({ go, habit: readHabit(), learned: writeHabit });
    const down = (e: PointerEvent) => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      e.preventDefault();
      if (now.current.mode === "drive") {
        const { left, width } = el.getBoundingClientRect();
        const half = e.clientX < left + width / 2 ? -1 : 1;
        fingers.down(e.pointerId, e.clientX, half, e.pointerType === "mouse");
        try {
          // A swipe may end over the button to rest, or outside of the page.
          el.setPointerCapture(e.pointerId);
        } catch {
          // It is gone already: a very short tap. That one counts all the same.
        }
      } else if (now.current.mode === "over") play.drive();
    };
    const move = (e: PointerEvent) => fingers.move(e.pointerId, e.clientX);
    const up = (e: PointerEvent) => fingers.up(e.pointerId);
    const cancel = (e: PointerEvent) => fingers.cancel(e.pointerId);
    // On an iPhone a swipe from the edge of the screen goes back to the last page, unless this says no.
    const edge = (e: TouchEvent) => {
      const x = e.touches[0]?.clientX ?? 0;
      if (now.current.mode === "drive" && (x < EDGE || x > window.innerWidth - EDGE)) {
        e.preventDefault();
      }
    };
    const key = (e: KeyboardEvent) => {
      // A dialog is open, or somebody writes feedback.
      const at = e.target instanceof Element ? e.target : null;
      if (e.repeat || e.ctrlKey || e.metaKey || at?.closest("dialog, input, textarea")) return;
      const side = KEYS[e.key];
      const { mode } = now.current;
      if (side && mode === "drive") {
        e.preventDefault();
        go(side);
      } else if ((e.key === "Escape" || e.key === "p") && mode === "drive") {
        play.rest();
      } else if (e.key === " " || e.key === "Enter") {
        // A button that has the focus does its own thing.
        if (at?.closest("button, a")) return;
        e.preventDefault();
        if (mode === "rest") play.goOn();
        else if (mode !== "drive") play.drive();
      }
    };
    const none = (e: Event) => e.preventDefault();
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", cancel);
    el.addEventListener("touchstart", edge, { passive: false });
    el.addEventListener("contextmenu", none);
    window.addEventListener("keydown", key);
    return () => {
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", cancel);
      el.removeEventListener("touchstart", edge);
      el.removeEventListener("contextmenu", none);
      window.removeEventListener("keydown", key);
    };
  }, [play]);

  const learns = mode === "drive" && hud.game.drives < LEARNS;
  return (
    <div className="nb-hands" ref={area}>
      {learns &&
        ([-1, 1] as const).map((side) => (
          <div
            key={side}
            className={`nb-learn ${side < 0 ? "left" : "right"}${found.includes(side) ? " found" : ""}`}
            aria-hidden="true"
          >
            <svg viewBox="0 0 40 40" width="72" height="72" aria-hidden="true">
              <path
                d={side < 0 ? "M25 7L12 20l13 13" : "M15 7l13 13-13 13"}
                fill="none"
                stroke="currentColor"
                strokeWidth="5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <b>Tap or swipe</b>
          </div>
        ))}
    </div>
  );
}
