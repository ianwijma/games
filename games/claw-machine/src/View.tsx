"use client";
import { useEffect, useRef } from "react";
import type { Play } from "./play";

/** Radians for a pixel of your finger. */
const TURN = 0.0045;
/** Moving less than this (px) is a tap. */
const STILL = 8;

/**
 * The machine under your finger. Slide to lean over and look from the side, as you would stand beside a
 * real one: from the front nobody can see how far away a toy lies. A tap looks from the front again.
 */
export function View({ play }: { play: Play }) {
  const area = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = area.current;
    if (!el) return;
    let finger: { id: number; x: number; far: number } | null = null;
    const down = (e: PointerEvent) => {
      if (finger || (e.pointerType === "mouse" && e.button !== 0)) return;
      finger = { id: e.pointerId, x: e.clientX, far: 0 };
      el.setPointerCapture(e.pointerId);
    };
    const move = (e: PointerEvent) => {
      if (e.pointerId !== finger?.id) return;
      const by = e.clientX - finger.x;
      finger = { id: e.pointerId, x: e.clientX, far: finger.far + Math.abs(by) };
      if (finger.far >= STILL) play.lean(-by * TURN);
    };
    const end = (e: PointerEvent) => {
      if (e.pointerId !== finger?.id) return;
      if (e.type === "pointerup" && finger.far < STILL) play.straight();
      finger = null;
    };
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", end);
    el.addEventListener("pointercancel", end);
    return () => {
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", end);
      el.removeEventListener("pointercancel", end);
    };
  }, [play]);
  return <div className="claw-touch" ref={area} />;
}
