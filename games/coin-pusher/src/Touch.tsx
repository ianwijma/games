"use client";
import { STEPS } from "@games/chip-pusher";
import { useEffect, useRef, useState } from "react";
import { FLAPS, TOWER } from "./game";
import type { Notice, Play } from "./play";
import { ROUND_CHIPS } from "./quota";
import type { WheelPart } from "./wheel";

/** Stay this long on one spot (ms), and chips keep coming. */
export const HOLD = 350;
/** Moving more than this (px) is aiming, not holding. */
const STILL = 8;
/** How long a number stays (ms), and something to read, as in the stylesheet. And how many there are at once. */
const SHOWN = 1100;
const SHOWN_BIG = 2400;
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
  /** Something big, in the middle of the screen. Null: a number where the chip fell. */
  text: string | null;
  value: number;
  x: number;
  y: number;
  /** When it came, ms. */
  at: number;
}

/** Chips that fall next to each other within this time (ms) and distance (px) are one number. */
const TOGETHER = { ms: 450, px: 72 };

/** What a part of the wheel gives. */
const prize = (part: WheelPart): string =>
  part.what === "chips"
    ? `${part.chips} chips`
    : {
        flaps: `No side gaps for ${FLAPS / STEPS} seconds`,
        stops: "All your stops back",
        token: "A gold token",
        tower: "A tower!",
      }[part.what];

/** What to say about something big. Null when it is only a number, or nothing at all. */
export function big(news: Notice["news"]): string | null {
  switch (news.what) {
    case "jackpot":
      return `Jackpot +${news.value.toLocaleString("en")}`;
    case "card":
      if (news.left === 0) return "A tower is coming!";
      return `${news.left} more ${news.left === 1 ? "card" : "cards"} for a tower`;
    case "tower":
      if (news.why === "push") return `${TOWER.push} in one push: a tower!`;
      if (news.why === "house") return "Full house: the highest tower!";
      return `A tower of ${news.chips} chips`;
    case "present":
      return `In the present: ${news.name.toLowerCase()}`;
    case "token":
      return "The gold token: a tower!";
    case "token lost":
      return "Token lost. A new one comes later";
    case "wheel":
      return prize(news.part);
    case "push":
      if (news.round !== null) return `Round ${news.round}! ${ROUND_CHIPS} new chips`;
      if (news.times === 1) return null;
      return `${news.chips} chips × ${news.times}: ${news.points.toLocaleString("en")}`;
    default:
      return null;
  }
}

/** The numbers with this one added. Null when it went into one that is already there. */
export function addNotice(
  all: readonly Shown[],
  { news, x, y }: Notice,
  key: number,
  at: number,
): { all: Shown[]; fresh: boolean } | null {
  const text = big(news);
  if (text !== null) {
    // Only the last one: they stand in the same place.
    const rest = all.filter((n) => n.text === null);
    return { all: [...rest.slice(1 - MOST), { key, text, value: 0, x, y, at }], fresh: true };
  }
  if (news.what !== "won") return null;
  const { value } = news;
  const near = (n: Shown) =>
    n.text === null && at - n.at < TOGETHER.ms && Math.abs(n.x - x) < TOGETHER.px;
  const old = all.find(near);
  if (old) {
    const more = all.map((n) => (n === old ? { ...n, value: n.value + value } : n));
    return { all: more, fresh: false };
  }
  return { all: [...all.slice(1 - MOST), { key, text, value, x, y, at }], fresh: true };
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
      const stays = big(notice.news) === null ? SHOWN : SHOWN_BIG;
      const timer = window.setTimeout(() => {
        timers.delete(timer);
        show(all.filter((n) => n.key !== mine));
      }, stays);
      timers.add(timer);
    });
    return () => {
      stop();
      for (const timer of timers) clearTimeout(timer);
    };
  }, [play]);

  return shown.map(({ key, text, value, x, y }) =>
    text !== null ? (
      <span key={key} className="pusher-plus big" role="status">
        {text}
      </span>
    ) : (
      <span key={key} className="pusher-plus" style={{ left: x, top: y }} aria-hidden="true">
        +{value.toLocaleString("en")}
      </span>
    ),
  );
}
