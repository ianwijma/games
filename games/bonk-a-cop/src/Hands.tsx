"use client";
import { KEYS } from "@games/bonk";
import { useEffect, useRef } from "react";
import type { Hud, Play } from "./play";

/** Everything you do while you play: a tap, a click or a key. */
export function Hands({
  play,
  hud,
}: {
  play: Pick<Play, "tap" | "bonk" | "slam" | "play" | "rest" | "goOn">;
  hud: Hud;
}) {
  const area = useRef<HTMLDivElement>(null);
  const mode = useRef(hud.mode);
  mode.current = hud.mode;

  useEffect(() => {
    const el = area.current;
    if (!el) return;
    const down = (e: PointerEvent) => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      e.preventDefault();
      if (mode.current === "over") return play.play();
      const { left, top } = el.getBoundingClientRect();
      play.tap(e.clientX - left, e.clientY - top);
    };
    const key = (e: KeyboardEvent) => {
      // A dialog is open, or somebody writes feedback.
      const at = e.target instanceof Element ? e.target : null;
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      if (at?.closest("dialog, input, textarea")) return;
      const hole = KEYS[e.code];
      const now = mode.current;
      if (hole !== undefined && now === "play") {
        e.preventDefault();
        play.bonk(hole);
      } else if ((e.key === "Escape" || e.key === "p") && now === "play") {
        play.rest();
      } else if (e.key === " " || e.key === "Enter") {
        if (now === "play") {
          e.preventDefault();
          return play.slam();
        }
        // A button that has the focus does its own thing.
        if (at?.closest("button, a")) return;
        e.preventDefault();
        if (now === "rest") play.goOn();
        else play.play();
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

  return <div className="bk-hands" ref={area} />;
}
