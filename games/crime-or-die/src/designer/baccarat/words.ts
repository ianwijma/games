/** What the baccarat table of a casino says, and which card somebody hopes for. Only from what everybody there can see. Pure. */
import {
  ANY,
  type Chances,
  chancesOf,
  digit,
  HIDDEN,
  kindOf,
  known,
  type May,
  worth,
} from "@games/cards/baccarat";
import { AGAINST, BANK, chancesAt } from "../../casino/baccarat";
import type { BaccaratView, Dealt, Side, Won } from "../../casino/baccaratview";
import { dollars } from "../casinoparts";
import { NAMES } from "./look";

type Seen = Omit<BaccaratView, "sum" | "mates">;
type NameAt = (seat: number) => string;

export const percent = (part: number): string => `${Math.round(part * 100)}%`;
const facesOf = (hand: readonly Dealt[]) =>
  hand.map(({ card }) => card).filter((c) => c !== HIDDEN);
/**
 * What a hand counts as far as it lies open. Null: nothing of it does, or one card of a hand in the dark says nothing. Your own two
 * only when you have bent both of them open: this page knows them before that, and it would tell you what comes.
 */
export function totalOf({ way, hands, phase, looked }: Seen, side: Side): number | null {
  const faces = facesOf(hands[side]);
  const dark =
    way === "bank" &&
    ((phase === "look" && !looked[side]) ||
      hands[side].slice(0, 2).some(({ card }) => card === HIDDEN));
  return faces.length === 0 || dark ? null : digit(faces);
}
/** The first hand of two open cards that comes over 9: what it is in full, and what counts of it. At `bank` only your own. */
export function overOf(view: Seen): { side: Side; sum: number; left: number } | null {
  const { way, hands, seat, holder } = view;
  const own: readonly Side[] =
    way === "squeeze" ? [AGAINST, BANK] : [holder === seat ? BANK : AGAINST];
  for (const side of own) {
    const [faces, left] = [facesOf(hands[side]), totalOf(view, side)];
    const sum = faces.reduce((all, card) => all + worth(kindOf(card)), 0);
    if (faces.length === 2 && left !== null && sum > 9) return { side, sum, left };
  }
  return null;
}
/** The side that they want to win. Null: they only look. */
export function sideOf({ way, mine, holder, seat }: Seen): Side | null {
  if (way === "bank" && holder === seat) return BANK;
  return mine && mine.took === null ? mine.side : null;
}

/** What it would be for them when the card that is bent is worth this: they win, nobody does, or they lose. */
export type Good = "win" | "tie" | "lose";
/** For every worth that this card can still have. Null: it is not about them. `may`: what this page may say of it by now. */
export function goodFor(view: Seen, may: May): ReadonlyMap<number, Good> | null {
  const { hands, bend } = view;
  const side = sideOf(view);
  if (side === null || !bend || view.phase !== "bend") return null;
  const as = (hand: readonly Dealt[], w: number): May[] =>
    hand.flatMap(({ id, card }, k): May[] => {
      if (id === bend.id) return [may.filter((kind) => worth(kind) === w)];
      if (card !== HIDDEN) return [known(card)];
      // Of a hand in the dark nobody knows a thing, but its third card lies there.
      return view.way === "bank" && k < 2 ? [ANY] : [];
    });
  const out = new Map<number, Good>();
  for (const w of new Set(may.map(worth))) {
    const { win, tie } = chancesOf(as(hands[side], w), as(hands[1 - side] ?? [], w));
    out.set(w, win >= 0.5 ? "win" : win + tie >= 0.5 ? "tie" : "lose");
  }
  return out;
}
/** How often they win now. Null: that is not for this table to say. */
export function winsNow(view: Seen): Chances | null {
  const side = sideOf(view);
  return view.way === "squeeze" && view.phase === "bend" && side !== null
    ? chancesAt(view, side)
    : null;
}

/** Who won, and with what. */
function endOf({ way, hands, won }: Seen): string {
  const [a, b] = hands.map((hand) => digit(facesOf(hand))) as [number, number];
  if (won === null || won === 2) return `Both have ${a}`;
  const score = `${Math.max(a, b)} against ${Math.min(a, b)}`;
  if (way === "bank") return `The bank ${won === BANK ? "wins" : "loses"}, ${score}`;
  return `${NAMES.squeeze[won]} wins, ${score}`;
}
/** What a round brought them, with a sign. Nothing: they had nothing on it. */
const gainText = (put: number, got: number): string => {
  if (put === 0) return "";
  const gain = got - put;
  return gain === 0 ? ": your money is back" : `: ${gain > 0 ? "+" : "-"}${dollars(gain)}`;
};
/** For the sign with what came before: one letter. */
export const signOf = (won: Won): string => (won === 2 ? "=" : won === BANK ? "B" : "P");

/** `much`: what lies there of theirs, also before the table has heard of it. `waits`: they said that they are ready. */
export function lineOf(
  view: Seen,
  { nameAt, much, waits }: { nameAt: NameAt; much: number; waits: boolean },
): string {
  const { way, phase, seat, holder, leader, bend, asks, others, pot, full, put, got, mine } = view;
  const own = holder === seat;
  const who = (at: number | null) => (at === null ? "The house" : nameAt(at));
  const late = others.filter(({ ready }) => !ready).map((o) => nameAt(o.seat));
  const waiting = late.length === 1 ? `Waiting for ${late[0]}` : "Waiting for the others";
  if (phase === "bet" && way === "squeeze") {
    if (waits) return waiting;
    return much > 0
      ? `${dollars(much)} on ${NAMES.squeeze[mine?.side ?? 0]}`
      : "Who gets closest to 9?";
  }
  if (phase === "bet") {
    if (!own) return `${nameAt(holder)} is the bank`;
    return much > 0 ? `${dollars(much)} in your bank` : "You are the bank. What goes in?";
  }
  if (phase === "dare") {
    if (own || waits) return waiting;
    return much > 0
      ? `${dollars(much)} against ${nameAt(holder)}`
      : `${nameAt(holder)} has ${dollars(pot)} in it`;
  }
  if (phase === "look") {
    return own || leader === seat ? "Only you see your two cards" : "They look at their cards";
  }
  if (phase === "choose") {
    const at = asks === BANK ? holder : leader;
    return at === seat ? "One more card?" : `${who(at)} thinks: one more card?`;
  }
  if (phase === "bend") {
    const now = winsNow(view);
    if (bend?.turner === seat)
      return now ? `Yours. You win ${percent(now.win)}` : "Your third card";
    if (bend?.turner != null) return `${nameAt(bend.turner)} bends it open`;
    if (now) return `You win ${percent(now.win)}`;
    return way === "bank"
      ? `${who(asks === null ? leader : holder)} takes one more`
      : "The cards open";
  }
  if (phase === "show") return way === "bank" ? "Everything opens" : "";
  if (phase === "hold") {
    if (full) return `${dollars(pot)}: there is not more in the safe`;
    return own ? endOf(view) : `${nameAt(holder)} has ${dollars(pot)}. Go on?`;
  }
  if (way === "bank" && got > 0 && own) return `${dollars(got)} is yours`;
  return `${endOf(view)}${gainText(put, got)}`;
}
/** The big word in the middle, when it is over. */
export function plateOf(view: Seen): { text: string; good: boolean | null } | null {
  const { phase, way, won, put, got, holder, seat } = view;
  if (phase !== "told" && phase !== "hold") return null;
  const own = holder === seat && way === "bank";
  const good =
    phase === "hold"
      ? own
        ? won === BANK || null
        : null
      : put === 0 || got === put
        ? null
        : got > put;
  if (won === 2) return { text: "Draw", good: null };
  if (phase === "told" && own && got > 0) return { text: dollars(got), good: true };
  return { text: won === AGAINST && way === "squeeze" ? "Player" : "Bank", good };
}
