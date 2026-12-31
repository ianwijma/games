/** What the money wheel says in a casino, in as few words as there are. Never more than what the page may show. Pure. */
import { COLOURS, RING } from "../../casino/wheelcolours";
import type { ColoursView } from "../../casino/wheelcoloursview";
import type { StayView } from "../../casino/wheelstayview";
import type { WheelBase } from "../../casino/wheelview";
import { dollars, sumText } from "../casinoparts";
import { money } from "../dice/words";

/** What the page knows besides the wheel. */
export interface Around {
  /** Of everybody else, by seat. */
  nameAt(seat: number): string;
  /** They said that they are ready, also when the table did not hear of it yet. */
  ready: boolean;
  /** It turns, and nobody can see yet where it ends. */
  turns: boolean;
}
export const colourName = (c: number): string => COLOURS[c]?.name ?? "";

/** Short, because the clock stands beside it. */
const waitText = (slow: readonly { seat: number }[], nameAt: Around["nameAt"]): string =>
  `Waiting for ${slow.length > 1 ? `${slow.length} friends` : slow.map((o) => nameAt(o.seat)).join()}`;
const swingText = ({ turn, seat }: WheelBase, nameAt: Around["nameAt"]): string =>
  turn === seat ? "It's yours. Swing it!" : `${nameAt(turn)} swings it`;

const onText = (much: number, alone: boolean): string =>
  `${dollars(much)} on it${alone ? ". Swing!" : ""}`;

/** `sum`: their chips, also when the table did not hear of them yet. */
export function coloursText(
  t: ColoursView,
  { nameAt, ready, turns, sum }: Around & { sum: number },
): string {
  const { phase, others, before, roll, bet, gain } = t;
  if (turns || phase === "turns") return "No more bets";
  if (phase === "told") {
    const came = colourName(cameOf(t) ?? before[0] ?? 0);
    if (bet === 0) return roll ? `${came}!` : "";
    if (gain === 0) return `${came}. You keep it`;
    return gain > 0 ? `${came}! You win ${dollars(gain)}` : `${came}. You lose ${dollars(gain)}`;
  }
  if (phase === "swing") return swingText(t, nameAt);
  if (ready) {
    const slow = others.filter((o) => !o.ready);
    return slow.length > 0 ? waitText(slow, nameAt) : "No more bets";
  }
  return sum === 0 ? "Tap a colour to bet" : onText(sum, others.length === 0);
}
/** Which colour came, when it is there to be seen. */
export function cameOf({ phase, roll }: Pick<ColoursView, "phase" | "roll">): number | null {
  if (phase !== "told" || !roll?.drawn) return null;
  return RING[roll.drawn.wedge] ?? null;
}

export function stayText(t: StayView, { nameAt, ready, turns }: Around): string {
  const { phase, others, pot, laid, last, won, bet, gain } = t;
  const still = others.filter((o) => o.pot > 0);
  if (turns || phase === "turns") {
    return pot > 0 ? "Anything but red" : still.length > 0 ? "You just look now" : "";
  }
  if (phase === "told") {
    if (won > 0) return `The most there is: you take ${dollars(won)}`;
    if (last?.times !== 0) return "";
    if (gain < 0) return `Red! You lose ${dollars(gain)}`;
    return bet > 0 && t.gain === 0 ? "Red. But you have yours back" : "Red!";
  }
  if (phase === "swing" && pot > 0) return swingText(t, nameAt);
  if (phase === "bet") {
    if (ready) {
      const slow = others.filter((o) => !o.ready);
      return slow.length > 0 ? waitText(slow, nameAt) : "No more bets";
    }
    if (laid > 0) return onText(laid, others.length === 0);
    if (won > 0) return tookText(t);
    return "How much do you put on it?";
  }
  if (pot > 0) {
    const slow = still.filter((o) => !o.ready);
    if (ready) return slow.length > 0 ? waitText(slow, nameAt) : "Once more!";
    return `You have ${money(pot)} now. Once more?`;
  }
  if (won > 0) return tookText(t);
  const [one] = still;
  if (!one) return "";
  return still.length > 1
    ? `${still.length} friends are still on`
    : `${nameAt(one.seat)} is still on`;
}
const tookText = ({ won, gain }: StayView): string => `You take ${dollars(won)}: ${sumText(gain)}`;

/** For who cannot see it: what a colour is, and what lies on it. */
export function colourSays(
  c: number,
  mine: number,
  { others }: Pick<ColoursView, "others">,
  nameAt: Around["nameAt"],
): string {
  const { many = 0, times = 0 } = COLOURS[c] ?? {};
  const theirs = others.flatMap((o) => {
    const much = o.bets.find(([one]) => one === c)?.[1];
    return much === undefined ? [] : [`${nameAt(o.seat)} has ${dollars(much)}`];
  });
  return [
    `${colourName(c)}, ${times} times your money, on ${many} of 24`,
    ...(mine > 0 ? [`you have ${dollars(mine)} on it`] : []),
    ...theirs,
  ].join(", ");
}
