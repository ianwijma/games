/** What a throw did, what is asked now, and what everybody shouts for: one line for each. Pure. */
import type { View } from "./game";
import { BOXES, growsBy, isBox, SEVEN } from "./odds";
import { aOf, dollars, farText } from "./words";

export interface Told {
  text: string;
  /** For the big number: good for you, bad for you, or neither. */
  mood: "good" | "bad" | "plain";
}
const plain = (text: string): Told => ({ text, mood: "plain" });

/** What the dice that lie there did, for this seat (-1: who only watches). */
export function toldOf(view: View, sum: number, own: number, next: string): Told {
  const [won, lost] = [view.gains[own] ?? 0, view.losses[own] ?? 0];
  // The host has not said yet what it did.
  if (view.phase === "roll") return plain(" ");
  if (view.config.mode === "number") {
    const { point } = view;
    if (point === null) {
      return plain(isBox(sum) ? `The number is ${sum}` : `No box for ${aOf(sum)}: once more`);
    }
    const mine = won > 0 ? `you win ${dollars(won)}` : lost > 0 ? `you lose ${dollars(lost)}` : "";
    const mood = won > lost ? "good" : lost > won ? "bad" : "plain";
    if (sum === point) return { text: `The ${sum} came first${mine && `: ${mine}`}`, mood };
    if (sum === 7) return { text: `The 7 came first${mine && `: ${mine}`}`, mood };
    if (mine) return { text: mine[0]?.toUpperCase() + mine.slice(1), mood };
    return plain(`Still ${point} or 7`);
  }
  if (view.config.mode === "jump") {
    if (sum !== 7) {
      const more = `+${Math.round((growsBy(sum) - 1) * 100)}% for who is on`;
      return { text: more, mood: won > 0 ? "good" : "plain" };
    }
    if (lost > 0) return { text: `Too long: ${dollars(lost)} gone`, mood: "bad" };
    const caught = view.losses.filter((l) => l > 0).length;
    return own >= 0 && caught > 0
      ? { text: "You were off in time", mood: "good" }
      : plain(`The dice go to ${next}`);
  }
  if (sum === 7) {
    const out = view.lit.length;
    if (out === 0) return plain(`Nothing lost. The dice go to ${next}`);
    return { text: `${out === 1 ? "One box goes" : `${out} boxes go`} out`, mood: "bad" };
  }
  if (view.kept.length === BOXES.length) return { text: "The board is full!", mood: "good" };
  if (view.lit.includes(sum) && view.gains.some((g) => g > 0)) {
    return { text: `The ${sum} is lit`, mood: "good" };
  }
  return plain(isBox(sum) ? `The ${sum} was lit already` : `No box for ${aOf(sum)}`);
}

/** What this seat hopes for, as a shout. */
export function shoutOf(view: View, seat: number): string {
  const { config, point, bets, on, lit, kept } = view;
  if (config.mode === "number") {
    if (point === null) return "Come on!";
    const mine = bets[seat] ?? [];
    return mine.length > 0 && mine.every(([field]) => field === SEVEN) ? "Seven!" : `${point}!`;
  }
  if (config.mode === "jump") return on[seat] ? "No seven!" : "Seven!";
  const open = BOXES.filter((n) => !lit.includes(n) && !kept.includes(n));
  return open.length === 1 ? `${open[0]}!` : "Light it!";
}

/** The second line of the plate, when nobody has to do anything special. */
export function lineOf(view: View, own: number, names: readonly string[]): string {
  const { phase, thrower, point, config } = view;
  const who = thrower === own ? "You" : names[thrower];
  if (phase === "over") return "The evening is over";
  if (phase === "bet") return `What comes first: ${point} or 7?`;
  if (phase === "choose") {
    if (config.mode === "board" && thrower !== own) return `${who} decides. Shout!`;
    return config.mode === "board" ? "Once more, or lock it?" : "Stay on, or jump off?";
  }
  if (phase === "throw") {
    const throws = thrower === own ? "You throw" : `${who} throws`;
    if (config.mode === "number") {
      return point === null ? `${throws} for the number` : `${throws}: ${point} before a 7?`;
    }
    return `${throws}. ${farText(view)}`;
  }
  return farText(view);
}
