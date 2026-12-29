"use client";
import { useEffect, useRef, useState } from "react";
import type { Hud, Play } from "./play";

const KEYS: Record<string, -1 | 1> = { ArrowLeft: -1, a: -1, A: -1, ArrowRight: 1, d: 1, D: 1 };
/** Drives in which the two halves still say what they are for. */
const LEARNS = 2;

/** Everything you do while you drive: tap the left or the right half, or press a key. */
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
      play.tap(side);
      setFound((all) => (all.includes(side) ? all : [...all, side]));
    };
    // On the way down, not on the way up: every part of a second counts here.
    const down = (e: PointerEvent) => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      e.preventDefault();
      if (now.current.mode === "drive") {
        const { left, width } = el.getBoundingClientRect();
        go(e.clientX < left + width / 2 ? -1 : 1);
      } else if (now.current.mode === "over") play.drive();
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
    el.addEventListener("contextmenu", none);
    window.addEventListener("keydown", key);
    return () => {
      el.removeEventListener("pointerdown", down);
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
            <b>Tap</b>
          </div>
        ))}
    </div>
  );
}
