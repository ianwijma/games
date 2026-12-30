/**
 * When what happens while a wheel turns, dice roll and cards are dealt, and how big a win is. The picture and the sound both ask
 * here, so what somebody hears is what they see. Pure.
 */
import { gotOf, putOf, seatOf } from "@games/cards";
import { pokerSeat } from "@games/cards/poker";
import { prizeOf } from "./prizes";
import type { TableView } from "./table";

/** How a wheel slows down, as the four numbers of `cubic-bezier` in the styles. */
export const WHIRL = [0.12, 0.6, 0.25, 1] as const;
/** Whole turns that a wheel makes before it stands still. */
export const TURNS_ROUND = 3;
/** The part of the way it did after this part of the time. */
export function whirlAt(time: number): number {
  const [x1, y1, x2, y2] = WHIRL;
  const on = (a: number, b: number, s: number) =>
    3 * a * s * (1 - s) * (1 - s) + 3 * b * s * s * (1 - s) + s * s * s;
  let [from, to] = [0, 1];
  for (let k = 0; k < 24; k++) {
    const s = (from + to) / 2;
    if (on(x1, x2, s) < time) from = s;
    else to = s;
  }
  return on(y1, y2, (from + to) / 2);
}
/** Seconds at which one of so many pegs goes past the pointer. In the beginning that is too fast to hear every one. */
export function pegsAt(pegs: number, lasts: number, apart: number): number[] {
  const out: number[] = [];
  let last = -1;
  for (let t = 0; t < 1; t += 0.002) {
    const now = Math.floor(whirlAt(t) * pegs);
    if (now === last || (out.length > 0 && t * lasts - (out.at(-1) as number) < apart)) continue;
    last = now;
    out.push(t * lasts);
  }
  return out;
}

/** The part of the time after which the first die lies still, the second, and the third. */
export const lies = (k: number): number => 0.6 + k * 0.17;
/** Seconds of what a board shows in which nothing moves any more. */
export const RESTS = { dice: 0.6, moneywheel: 0.5 } as const;

/** What a round at a game brought them. */
export interface Takings {
  round: number;
  /** Dollars that came back, or that a thing is worth which came out, and what they had put in. */
  won: number;
  bet: number;
}
export function takingsOf(t: TableView): Takings {
  const { round } = t;
  const none = { round, won: 0, bet: 0 };
  switch (t.game) {
    // Many small things pay for one card, and it shows each of them itself: see `designer/slots`.
    case "slots":
      return { round: t.paid, won: t.won, bet: t.bought?.price ?? 0 };
    case "blackjack": {
      const own = seatOf(t.cards, t.seat);
      return own ? { round, won: gotOf(own), bet: putOf(own) } : none;
    }
    case "poker": {
      // What nobody could answer just comes back, so that is no win.
      const own = pokerSeat(t.cards, t.seat);
      return own ? { round, won: own.got, bet: own.put } : none;
    }
    case "claw": {
      // What came out is worth something, also when they keep it. Two things in one play are two wins, and each of them counts as
      // soon as it is known what became of it.
      const known = t.got.filter(([, sold]) => sold !== null);
      return {
        ...{ round: t.out - (t.got.length - known.length), bet: t.price },
        won: known.reduce((sum, [prize]) => sum + prizeOf(prize).pays, 0),
      };
    }
    case "cans":
    case "bonk":
      return { round, won: t.paid + (t.got === null ? 0 : prizeOf(t.got).pays), bet: t.price };
    case "brakes":
      return { round, won: t.paid, bet: t.price };
    // Also while the others still run: whoever takes their money has it.
    case "race":
      return t.over ? { round, won: t.won, bet: t.put } : none;
    // Its coins fall where they fall: see `designer/pusher`.
    case "pusher":
      return none;
    case "craps":
      // Every throw is a result of its own, and so is every time that they took their money: those are counted down.
      if (t.took > 0) return { round: -t.jumps, won: t.took, bet: t.put };
      // A bet that only grows is not theirs yet.
      return t.phase === "told" && t.way === "number"
        ? { round: t.thrown, won: Math.max(0, t.bet + t.gain), bet: t.bet }
        : { ...none, round: t.thrown };
    case "baccarat":
      // Whoever takes their money halfway has it at once, and at the end that is no second win.
      return t.got > 0 ? { round, won: t.got, bet: t.put } : none;
    default:
      return t.phase === "paid" ? { round, won: t.won, bet: t.decided } : none;
  }
}

/** 0: nothing, or only their own bet back. 1: a win. 2: a real one. 3: everybody in the room looks up. */
export type Big = 0 | 1 | 2 | 3;
/** From how many times what they put in it is a real win, and one to talk about. */
const [REAL, HUGE] = [3, 10] as const;
export function bigOf({ won, bet }: Pick<Takings, "won" | "bet">): Big {
  if (won <= bet) return 0;
  if (won >= bet * HUGE) return 3;
  return won >= bet * REAL ? 2 : 1;
}
