"use client";
import { openOdds, type PokerView } from "@games/cards/poker";
import { createRandom } from "@games/game";
import { useEffect, useId, useState, useSyncExternalStore } from "react";
import type { Hud } from "./play";

/**
 * How often you win, as in the tutorial. Everybody decides for themselves, on their own device, and it is off
 * until you want it. It only knows what you can know: the others may have any two cards, until those lie open.
 */
const KEY = "fast-poker:chances";
const listeners = new Set<() => void>();
let now: boolean | null = null;
const get = (): boolean => {
  if (now !== null) return now;
  try {
    now = localStorage.getItem(KEY) === "1";
  } catch {
    // No storage: then it only lasts as long as the page.
    now = false;
  }
  return now;
};
export function showChances(on: boolean): void {
  now = on;
  try {
    localStorage.setItem(KEY, on ? "1" : "0");
  } catch {
    // The same.
  }
  for (const listener of listeners) listener();
}
/** Another tab changed it, or a test did. */
export function forgetChances(): void {
  now = null;
  for (const listener of listeners) listener();
}
const watch = (listener: () => void) => {
  listeners.add(listener);
  const other = (e: StorageEvent) => e.key === KEY && forgetChances();
  addEventListener("storage", other);
  return () => {
    listeners.delete(listener);
    removeEventListener("storage", other);
  };
};
const useWanted = (): boolean => useSyncExternalStore(watch, get, () => false);

/** In the lobby and in the menu at the table. */
export function ChanceSwitch() {
  const on = useWanted();
  const id = useId();
  return (
    <label className="switch" htmlFor={id}>
      <input
        id={id}
        type="checkbox"
        role="switch"
        checked={on}
        aria-checked={on}
        aria-describedby={`${id}-detail`}
        onChange={(e) => showChances(e.target.checked)}
      />
      <span className="switch-track" aria-hidden="true">
        <span className="switch-knob" />
      </span>
      <span className="switch-text">
        <span className="switch-name">Chance of winning</span>
        <span id={`${id}-detail`} className="muted">
          {on ? "On" : "Off"}. In percent, while you look at your cards.
        </span>
      </span>
    </label>
  );
}

/** What has to be counted now: everybody who still plays, and the cards that you know. */
interface Question {
  hand: number;
  seats: number[];
  hands: (number[] | null)[];
  board: number[];
}

/**
 * By what the table has shown, never by what the page knows already. Null when there is nothing to say: you are
 * out while the others still hide their cards, or everybody can see who wins. Pure.
 */
export function questionOf(table: PokerView, seat: number, hud: Hud): Question | null {
  if (table.phase === "rest" || hud.table.told) return null;
  const alive = table.seats.filter((s) => s.plays && hud.seats[s.seat]?.did !== "out");
  const hands = alive.map((s) => {
    const cards = s.seat === seat ? s.cards : (hud.seats[s.seat]?.cards ?? []);
    return cards.length === 2 && cards.every((c) => c >= 0) ? [...cards] : null;
  });
  const open = hands.every((h) => h !== null);
  const mine = alive.findIndex((s) => s.seat === seat);
  if (alive.length < 2 || (!open && (mine < 0 || !hands[mine]))) return null;
  // The first three come together: one or two of them say nothing yet.
  const board = hud.table.board.length < 3 ? [] : [...hud.table.board];
  if (open && board.length === 5) return null;
  return { hand: table.hand, seats: alive.map((s) => s.seat), hands, board };
}

/** So long (ms) it may count for each picture, or a slow phone starts to stutter. */
const WORKS = 4;

/**
 * How often everybody wins, in hundreds, by seat: only yours, and those of the others when all cards lie open.
 * `null` when it is off or when there is nothing to say.
 */
export function useChances(
  table: PokerView,
  seat: number,
  hud: Hud | null,
): Partial<Record<number, number>> | null {
  const on = useWanted();
  const question = on && hud ? questionOf(table, seat, hud) : null;
  const text = question ? JSON.stringify(question) : null;
  const [found, setFound] = useState<{ hand: number; often: Record<number, number> } | null>(null);
  useEffect(() => {
    if (text === null) return;
    const { hand, seats, hands, board } = JSON.parse(text) as Question;
    const odds = openOdds(hands, board, createRandom(hand));
    let frame = 0;
    const work = () => {
      const until = performance.now() + WORKS;
      let done = false;
      while (!done && performance.now() < until) done = odds.more(10);
      if (!done) {
        frame = requestAnimationFrame(work);
        return;
      }
      const often = odds.often();
      setFound({ hand, often: Object.fromEntries(seats.map((s, k) => [s, often[k] ?? 0])) });
    };
    frame = requestAnimationFrame(work);
    return () => cancelAnimationFrame(frame);
  }, [text]);
  // Until the new ones are there, those of a moment ago stay: a line that jumps to nothing and back is worse.
  if (!question || found?.hand !== question.hand) return null;
  const open = question.hands.every((h) => h !== null);
  return Object.fromEntries(
    question.seats.filter((s) => s === seat || open).map((s) => [s, found.often[s]]),
  );
}
