/** What a table with a dome says in a casino, in as few words as there are. Never more than what the page may show. Pure. */
import {
  atLeast,
  BIG,
  becomes,
  chanceOn,
  eyesOn,
  FLOOR,
  SAME,
  SMALL,
  totalOn,
} from "@games/tumble/sicbo";
import { sum } from "../../casino/dome";
import type { LiarView } from "../../casino/domeliar";
import type { OpenView } from "../../casino/domeopen";
import type { StreakView } from "../../casino/domestreak";
import { GUESTS } from "../../casino/pokerguests";
import { dollars, sumText } from "../casinoparts";
import { money } from "../dice/words";

/** What the page knows besides the table. */
export interface Around {
  /** Of everybody else, by seat. */
  nameAt(seat: number): string;
  /** They said that they are ready, also when the table did not hear of it yet. */
  ready: boolean;
}
/** Short, because the clock stands beside it. */
const waitText = (slow: readonly { seat: number }[], nameAt: Around["nameAt"]): string =>
  `Waiting for ${slow.length > 1 ? `${slow.length} friends` : slow.map((o) => nameAt(o.seat)).join()}`;
/** So many times as much: 2, 1.8, 216. */
export const timesText = (n: number): string =>
  `×${n >= 9.95 ? Math.round(n) : Number(n.toFixed(1))}`;
const of100 = (part: number): string => `${Math.round(part * 100)}%`;
/** What lies there now, also outside. */
export const lies = ({ opened, out }: Pick<LiarView, "opened" | "out">): number[] =>
  out === null ? [...opened] : [out, ...opened];

// --- Open up ---

/** What a field is called in a line of text. */
export function fieldName(field: number): string {
  if (field === SMALL) return "Small";
  if (field === BIG) return "Big";
  if (field === SAME) return "3 the same";
  const eyes = eyesOn(field);
  return eyes === null ? `${totalOn(field)} in all` : `a ${eyes}`;
}
/** The same where there is hardly any room. */
export const fieldShort = (field: number): string =>
  field === SAME ? "3 same" : `${totalOn(field) ?? fieldName(field)}`;
/** A number of a die can come more than once, and then it brings more. */
const isLeast = (field: number, opened: readonly number[]): boolean => {
  const { least, most } = chanceOn(field, opened);
  return most > least;
};
/** So many times your money, when it comes: "×8", or "×2+" for two or more. */
export const paysText = (field: number, opened: readonly number[]): string =>
  `${timesText(becomes(field, opened, 1))}${isLeast(field, opened) ? "+" : ""}`;
/** What so much money there can be. */
export const canBe = (field: number, opened: readonly number[], money: number): string =>
  `can be ${dollars(becomes(field, opened, money))}${isLeast(field, opened) ? "+" : ""}`;
/** For who cannot see it: what a field is, and what lies there. */
export function fieldSays(field: number, t: OpenView, nameAt: Around["nameAt"]): string {
  const range = field === SMALL ? ", 3 to 10" : field === BIG ? ", 11 to 18" : "";
  const { part } = chanceOn(field, t.opened);
  if (part === 0) return `${fieldName(field)}, cannot come any more`;
  const own = t.field === field && t.pot > 0 ? [`${money(t.pot)} of yours`] : [];
  const theirs = t.others.flatMap((o) =>
    o.field === field && o.pot > 0 ? [`${money(o.pot)} of ${nameAt(o.seat)}`] : [],
  );
  const times = timesText(becomes(field, t.opened, 1)).slice(1);
  const pays = `${times}${isLeast(field, t.opened) ? " or more" : ""} times your money`;
  return [`${fieldName(field)}${range}`, pays, ...own, ...theirs].join(", ");
}
const gainText = (gain: number, bet: number): string =>
  gain > 0
    ? `You win ${dollars(gain)}`
    : gain < 0
      ? `You lose ${dollars(gain)}`
      : bet > 0
        ? "You keep it"
        : "";
export function openText(t: OpenView, { nameAt, ready }: Around): string {
  const { phase, turn, judge, seat, opened, field, pot, others, won, bet, gain, asks } = t;
  const [mine, step] = [turn === seat, opened.length];
  const total = `${sum(opened)}`;
  if (phase === "shake") return mine ? "Shake first. Then you bet" : `${nameAt(turn)} shakes`;
  const over = [step === 3 && total, bet > 0 && gainText(gain, bet)].filter(Boolean).join(". ");
  if (step === 3) return over;
  if (won > 0 && pot === 0) return `You take ${dollars(won)}: ${sumText(gain)}`;
  if (phase === "bet" && ready) {
    const slow = others.filter((o) => !o.ready && (step === 0 || o.pot > 0));
    return slow.length > 0 ? waitText(slow, nameAt) : "No more bets";
  }
  if (pot > 0 && field !== null) {
    if (phase === "open" && !asks)
      return `${mine ? "Lift it" : `${nameAt(turn)} lifts it`}: ${fieldName(field)}?`;
    if (step === 0) return `${dollars(pot)} on ${fieldName(field)} ${canBe(field, opened, pot)}`;
    return `Worth ${money(pot)} now. Move it?`;
  }
  if (bet > 0) return `${gainText(gain, bet)}. Bet again?`;
  if (judge !== null || !asks) return step === 0 ? "No more bets" : `${total} so far`;
  return step === 0 ? "Where does your money go?" : `${total} so far. You can still bet`;
}

// --- Streak ---

/** As high as the last one is right too, so that is what stands on the buttons. */
export const guessText = (up: boolean, than: number): string =>
  `${than} or ${up ? "more" : "less"}`;
export function streakText(t: StreakView, { nameAt, ready }: Around): string {
  const { phase, turn, seat, opened, than, pot, put, guess, waits, others, won, bet, gain } = t;
  const mine = turn === seat;
  const total = sum(opened);
  if (phase === "told" && opened.length === 3) {
    if (won > 0) return `${total}! The most there is: you take ${dollars(won)}`;
    if (pot > 0) return `${total}! Now you have ${money(pot)}`;
    return bet > 0 ? `${total}. It took your ${dollars(bet)}` : `${total}`;
  }
  if (phase === "bet" || (phase === "shake" && t.asks)) {
    if (ready) {
      const slow = others.filter((o) => !o.ready);
      return slow.length > 0 ? waitText(slow, nameAt) : "No more bets";
    }
    if (won > 0) return `You take ${dollars(won)}: ${sumText(gain)}`;
    // What is not shaken yet is only a bet.
    if (pot > 0 && t.laid === 0) return `You have ${money(pot)}. Once more?`;
    if (pot > 0) return `${dollars(put)} on it. Shake!`;
    return "Bet. Every right guess adds to it";
  }
  if (phase === "shake") return mine ? "Shake!" : `${nameAt(turn)} shakes`;
  if (pot === 0) return `The last one was ${than}`;
  if (guess) return `${guessText(guess.up, than)}? Then you have ${money(guess.to)}`;
  if (waits) return "First another die";
  return opened.length > 0
    ? `${total} so far. ${than} or more, or less?`
    : `${than} or more, or less?`;
}

// --- Liar ---

export const crookAt = ({ chairs }: Pick<LiarView, "chairs">, seat: number): string | null => {
  const guest = chairs.find((c) => c.seat === seat)?.guest ?? null;
  return guest === null ? null : (GUESTS[guest]?.name ?? "Somebody");
};
/** By luck alone, this is how often it is true for who sees only what lies outside. */
export const luckOf = ({ said, out }: Pick<LiarView, "said" | "out">): string =>
  said === null || out === null ? "" : of100(atLeast(said.many, [out]));
export function liarText(t: LiarView, around: Around & { looked: boolean }): string {
  const { phase, turn, judge, seat, bar, said, stake, pot, chairs, ready, verdict, winner } = t;
  const nameAt = (at: number) => (at === seat ? "you" : (crookAt(t, at) ?? around.nameAt(at)));
  const mine = turn === seat;
  if (winner !== null && (phase === "told" || (phase === "bet" && stake === 0))) {
    if (winner === seat) return `You take it all: ${dollars(t.won)}!`;
    return winner < 0 ? "You are out. The crooks keep it" : `${nameAt(winner)} takes it all`;
  }
  if (phase === "bet") {
    if (around.ready) return `Waiting for the others`;
    if (stake > 0) {
      const [first] = ready;
      return `${first === undefined ? "Somebody" : nameAt(first)} plays for ${dollars(stake)}`;
    }
    return "The last one takes it all";
  }
  if (phase === "told" && verdict) {
    const you = verdict.loser === seat;
    const out = (chairs.find((c) => c.seat === verdict.loser)?.hearts ?? 1) === 0;
    const who = you ? "You" : nameAt(verdict.loser);
    const does = out ? (you ? "are out" : "is out") : you ? "lose a heart" : "loses a heart";
    return `${verdict.lie ? "A lie!" : "It was true!"} ${who} ${does}`;
  }
  if (phase === "shake") {
    if (mine)
      return bar > FLOOR ? `Shake, and say more than ${bar}` : "Shake it, and look under it";
    return bar > FLOOR ? `${nameAt(turn)} has to beat ${bar}` : `${nameAt(turn)} shakes`;
  }
  if (phase === "look") {
    if (!mine) return `${nameAt(turn)} looks under it`;
    if (!around.looked) return "Look. Only you will see it";
    const own = sum(t.mine ?? []);
    return own > bar ? `You have ${own}. What do you say?` : `You have ${own}, so you have to lie`;
  }
  if (phase === "judge" && said) {
    if (judge === seat) return `${nameAt(said.seat)}: "${said.many} or more". True?`;
    return `Does ${nameAt(judge ?? 0)} believe ${nameAt(said.seat)}?`;
  }
  const opener = judge ?? turn;
  if (opener === seat) return said ? `Is it ${said.many} or more? Lift it` : "Lift it";
  return pot > 0 ? `${nameAt(opener)} lifts it` : "";
}
