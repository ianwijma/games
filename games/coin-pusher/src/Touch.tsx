"use client";
import { useEffect, useRef, useState } from "react";
import type { Notice, Play } from "./play";

/** Stay this long on one spot (ms), and chips keep coming. */
export const HOLD = 350;
/** Moving more than this (px) is aiming, not holding. */
const STILL = 8;
/** How long a number stays (ms), as in the stylesheet, and how many there are at once. */
const SHOWN = 1100;
const MOST = 12;

/**
 * The table under your finger. When the slot goes by itself, a tap is a chip, right away: you choose the
 * moment. When it follows you: slide to aim, let go to drop. Stay for a stream.
 */
export function Touch({ play }: { play: Play }) {
  const area = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = area.current;
    if (!el) return;
    let finger: { id: number; x: number; y: number } | null = null;
    let timer = 0;
    let streaming = false;
    const aim = (e: PointerEvent) => {
      const box = el.getBoundingClientRect();
      play.aim(e.clientX - box.left, e.clientY - box.top);
    };
    const wait = () => {
      clearTimeout(timer);
      timer = window.setTimeout(() => {
        streaming = true;
        play.stream(true);
      }, HOLD);
    };
    const down = (e: PointerEvent) => {
      if (finger || (e.pointerType === "mouse" && e.button !== 0)) return;
      finger = { id: e.pointerId, x: e.clientX, y: e.clientY };
      el.setPointerCapture(e.pointerId);
      if (play.aims) aim(e);
      else play.drop();
      wait();
    };
    const move = (e: PointerEvent) => {
      if (e.pointerId !== finger?.id || !play.aims) return;
      aim(e);
      if (streaming || Math.hypot(e.clientX - finger.x, e.clientY - finger.y) < STILL) return;
      finger = { id: e.pointerId, x: e.clientX, y: e.clientY };
      wait();
    };
    const end = (e: PointerEvent) => {
      if (e.pointerId !== finger?.id) return;
      finger = null;
      clearTimeout(timer);
      if (play.aims && !streaming && e.type === "pointerup") play.drop();
      streaming = false;
      play.stream(false);
    };
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", end);
    el.addEventListener("pointercancel", end);
    return () => {
      clearTimeout(timer);
      play.stream(false);
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", end);
      el.removeEventListener("pointercancel", end);
    };
  }, [play]);

  return (
    <div className="pusher-touch" ref={area}>
      <Notices play={play} />
    </div>
  );
}

interface Shown {
  key: number;
  what: "won" | "jackpot";
  value: number;
  x: number;
  y: number;
  /** When it came, ms. */
  at: number;
}

/** Chips that fall next to each other within this time (ms) and distance (px) are one number. */
const TOGETHER = { ms: 450, px: 72 };

/** The numbers with this one added. Null when it went into one that is already there. */
export function addNotice(
  all: readonly Shown[],
  { news, x, y }: Notice,
  key: number,
  at: number,
): { all: Shown[]; fresh: boolean } | null {
  if (news.what !== "won" && news.what !== "jackpot") return null;
  const { what, value } = news;
  const near = (n: Shown) =>
    what === "won" &&
    n.what === "won" &&
    at - n.at < TOGETHER.ms &&
    Math.abs(n.x - x) < TOGETHER.px;
  const old = all.find(near);
  if (old) {
    const more = all.map((n) => (n === old ? { ...n, value: n.value + value } : n));
    return { all: more, fresh: false };
  }
  return { all: [...all.slice(1 - MOST), { key, what, value, x, y, at }], fresh: true };
}

/** What you won, where it fell. */
function Notices({ play }: { play: Play }) {
  const [shown, setShown] = useState<readonly Shown[]>([]);
  useEffect(() => {
    let all: readonly Shown[] = [];
    let key = 0;
    const show = (next: readonly Shown[]) => {
      all = next;
      setShown(next);
    };
    const timers = new Set<number>();
    const stop = play.onNotice((notice) => {
      const mine = ++key;
      const added = addNotice(all, notice, mine, performance.now());
      if (!added) return;
      show(added.all);
      if (!added.fresh) return;
      const timer = window.setTimeout(() => {
        timers.delete(timer);
        show(all.filter((n) => n.key !== mine));
      }, SHOWN);
      timers.add(timer);
    });
    return () => {
      stop();
      for (const timer of timers) clearTimeout(timer);
    };
  }, [play]);

  return shown.map(({ key, what, value, x, y }) =>
    what === "jackpot" ? (
      <span key={key} className="pusher-plus big" role="status">
        Jackpot +{value.toLocaleString("en")}
      </span>
    ) : (
      <span key={key} className="pusher-plus" style={{ left: x, top: y }} aria-hidden="true">
        +{value.toLocaleString("en")}
      </span>
    ),
  );
}
