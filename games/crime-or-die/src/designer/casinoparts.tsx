/** What the machines and the tables of a casino have in common on the screen. */
import type { CSSProperties, ReactNode, RefObject } from "react";
import { nameOf, RANKS, rankOf, suitOf } from "../casino/cards";
import type { TableView } from "../casino/table";

export const dollars = (n: number) => `$${Math.abs(Math.round(n)).toLocaleString("en")}`;
/** What they won or lost, with a sign before it. */
export const sumText = (n: number) => (n > 0 ? `+${dollars(n)}` : n < 0 ? `-${dollars(n)}` : "$0");

/** What a key does here. False: it is not for the casino. */
export type CasinoKeys = (code: string) => boolean;
/** Somebody else at the same table. */
export interface Mate {
  id: string;
  name: string;
  colour: readonly [number, number, number];
}
export interface CasinoProps {
  table: TableView | null;
  /** What they have on them. */
  cash: number;
  /** The casino, for above the machine. */
  name: string;
  keys: boolean;
  /** False: they do not have that much, or they do not sit here any more. */
  bet: (what: number, much: number) => boolean;
  /** Two dice, or the money wheel, out of their hand: see `handOf` in `casino/dice.ts` and `casino/wheel.ts`. */
  throwDice: (n: number, hand: readonly number[]) => void;
  leave: () => void;
  /** Who the others in the room are. */
  mates: readonly Mate[];
  /** How much of the screen it covers, from the right and from below, so the picture can make room. */
  covers: (right: number, bottom: number) => void;
  handle: RefObject<CasinoKeys | null>;
}

/** The time that is left for all of them. It is always there, so nothing below it moves. */
export function Clock({ left, of }: { left: number | null; of: number }) {
  const style = { "--part": left === null ? 0 : left / of } as CSSProperties;
  return (
    <div className="cod-casino-clock" data-late={(left ?? 9) < 3 || undefined} style={style}>
      {left !== null && <time>{Math.ceil(left)} s</time>}
    </div>
  );
}

/** What they put in. `on`: which one is chosen. Null: every tap puts another one down. */
export function Chips({
  all,
  on,
  room,
  keys,
  off = false,
  clay,
  choose,
  children,
}: {
  all: readonly number[];
  on: number | null;
  /** Dollars that can still go in. */
  room: number;
  keys: boolean;
  off?: boolean;
  /** The colours that the chips have on the table. */
  clay?: readonly string[];
  choose: (n: number) => void;
  children?: ReactNode;
}) {
  return (
    <div className="cod-chips">
      <fieldset aria-label="Your bet">
        {all.map((c, n) => (
          <button
            key={c}
            type="button"
            aria-pressed={on === null ? undefined : n === on}
            data-poor={room < c || undefined}
            disabled={off || (on === null && room < c)}
            style={clay ? ({ "--clay": clay[n] } as CSSProperties) : undefined}
            onClick={() => choose(n)}
          >
            {dollars(c)}
            {keys && <kbd>{n + 1}</kbd>}
          </button>
        ))}
      </fieldset>
      {children}
    </div>
  );
}

/** In the order of `SUITS`. Every suit has a shape of its own, so the colour is never the only sign. */
const SHAPES = [
  "M12 2c4 5 9 7.500 9 12a4.600 4.600 0 0 1-7.600 3.500L15 22H9l1.600-4.500A4.600 4.600 0 0 1 3 14c0-4.500 5-7 9-12z",
  "M12 21C5 15.500 2.500 12 2.500 8.400A4.900 4.900 0 0 1 12 6.600a4.900 4.900 0 0 1 9.500 1.800C21.500 12 19 15.500 12 21z",
  "M12 2.500a4.500 4.500 0 0 1 3.900 6.700 4.600 4.600 0 1 1-2.500 8L15 22H9l1.600-4.800a4.600 4.600 0 1 1-2.500-8A4.500 4.500 0 0 1 12 2.500z",
  "M12 2l8 10-8 10L4 12z",
] as const;
const RED = new Set([1, 3]);
/** One card, on its face or on its back. */
export function Card({ card }: { card: number }) {
  if (card < 0) return <i className="cod-card" data-back role="img" aria-label="A hidden card" />;
  const suit = suitOf(card);
  return (
    <i
      className="cod-card"
      data-red={RED.has(suit) || undefined}
      role="img"
      aria-label={nameOf(card)}
    >
      <b>{RANKS[rankOf(card)]}</b>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d={SHAPES[suit]} />
      </svg>
    </i>
  );
}
