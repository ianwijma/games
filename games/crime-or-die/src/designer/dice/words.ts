/** What a dice table of a casino says, in as few words as there are. Pure. */
import { boxOf, FIRST, isBox, ONCE, paysOf, SEVEN } from "@games/tumble/craps";
import type { DiceTableView } from "../../casino/dice";
import { dollars, sumText } from "../casinoparts";
import { unitOf } from "./cloth";

/** With cents, when there are any: a bet that grows by a bit is hardly ever a whole number of dollars. */
export const money = (much: number): string => {
  const cents = Math.floor(much * 100 + 1e-6) / 100;
  return Number.isInteger(cents)
    ? dollars(cents)
    : `$${cents.toLocaleString("en", { minimumFractionDigits: 2 })}`;
};

/** What a field is called: "the 8 first", "box 6". */
export function fieldName(field: number, point: number): string {
  if (field === FIRST) return `the ${point} first`;
  if (field === SEVEN) return "the 7 first";
  return field === ONCE ? "the next throw" : `the ${boxOf(field)}`;
}
/** What a chip there does, for who holds a finger on it. */
export function fieldText(field: number, point: number, chip: number): string {
  if (field === ONCE) return "2, 3, 4, 9, 10, 11 or 12 wins";
  const unit = unitOf(field, point, chip);
  const wins = `${dollars(unit)} wins ${dollars(unit * paysOf(field, point))}`;
  if (field === FIRST) return `${point} before 7: ${wins}`;
  return field === SEVEN ? `7 before ${point}: ${wins}` : `Every ${boxOf(field)}: ${wins}`;
}

/** What the page knows besides the table. */
export interface Around {
  /** Of everybody else, by seat. */
  nameAt(seat: number): string;
  /** Your chips, also when the table did not hear of them yet. */
  sum: number;
  /** You said that you are ready. */
  ready: boolean;
}
export const sumOf = ({ roll }: Pick<DiceTableView, "roll">): number =>
  roll ? roll.eyes[0] + roll.eyes[1] : 0;

/** Short, because the clock stands beside it. */
const waitText = (slow: readonly { seat: number }[], nameAt: Around["nameAt"]): string =>
  `Waiting for ${slow.length > 1 ? `${slow.length} friends` : slow.map((o) => nameAt(o.seat)).join()}`;
/** While the chips go down, while they wait for a throw, and while somebody chooses. */
function asksText(t: DiceTableView, { nameAt, sum, ready }: Around): string {
  const { way, phase, point, thrower, seat, others, pot, took, put } = t;
  const [mine, name] = [thrower === seat, nameAt(thrower)];
  if (phase === "bet") {
    if (ready) {
      const slow = others.filter((o) => !o.ready);
      return slow.length > 0 ? waitText(slow, nameAt) : "No more bets";
    }
    if (sum > 0) return `${dollars(sum)} on the table`;
    if (took > 0) return tookText(took, put);
    return way === "jump" ? "Bet. Every throw makes it more" : `What comes first: ${point} or 7?`;
  }
  if (way === "jump") {
    if (took > 0 && pot === 0) return tookText(took, put);
    if (phase === "choose") {
      if (pot > 0 && !mine && !ready) return `You have ${money(pot)}. Stay on?`;
      const slow = others.filter((o) => o.pot > 0 && !o.ready && o.seat !== thrower);
      return slow.length > 0 ? waitText(slow, nameAt) : "";
    }
    if (!mine) return `${name} throws`;
    return t.first ? "Throw! Only a 7 takes it" : `You have ${money(pot)}. Once more?`;
  }
  if (point === null) return mine ? "Throw a number to bet on" : `${name} throws a number`;
  return mine ? `Throw! ${point} or 7?` : `${name} throws: ${point} or 7?`;
}
const tookText = (took: number, put: number): string =>
  `You take ${dollars(took)}: ${sumText(took - put)}`;

/** What a throw did, once the dice lie there and the table has said so. */
export function toldText(t: DiceTableView): string {
  const { way, point, bet, gain, pot, took, put } = t;
  const sum = sumOf(t);
  if (way === "jump") {
    // Who took theirs before only sees what happens to the others.
    if (took > 0 && bet > 0) return `The most there is! ${tookText(took, put)}`;
    if (sum !== 7) return pot > 0 ? `${sum}! Now you have ${money(pot)}` : `${sum}`;
    return bet > 0 ? `7! It took ${money(bet)}` : "7! It took it all";
  }
  if (point === null) {
    if (isBox(sum)) return `The number is ${sum}`;
    return `${sum} is no number to bet on. Again!`;
  }
  const ends = sum === point ? `${sum} came first` : sum === 7 ? "7 came first" : `${sum}`;
  if (bet === 0) return ends === `${sum}` ? `${sum}. Still ${point} or 7` : ends;
  if (gain === 0) return `${ends}. You keep it`;
  return gain > 0 ? `${ends}. You win ${sumText(gain)}` : `${ends}. You lose ${dollars(gain)}`;
}

/** The line below the picture. `flies`: nobody can say anything about these dice. */
export function lineOf(t: DiceTableView, flies: boolean, around: Around): string {
  if (flies || t.phase === "roll") {
    // Who is off hopes for nothing.
    if (t.way === "jump") return t.pot > 0 ? "Not a 7!" : `${around.nameAt(t.thrower)} throws`;
    return t.point === null ? "4, 5, 6, 8, 9 or 10?" : `${t.point} or 7?`;
  }
  return t.phase === "told" ? toldText(t) : asksText(t, around);
}
/** For who cannot see it: what lies on a field. */
export function fieldSays(
  field: number,
  t: DiceTableView,
  chip: number,
  much: number,
  nameAt: Around["nameAt"],
): string {
  const point = t.point ?? 6;
  const what = t.way === "jump" ? "Your bet" : fieldText(field, point, chip);
  const theirs = t.others.flatMap((o) => {
    const on = o.bets.find(([f]) => f === field)?.[1];
    return on === undefined ? [] : [`${dollars(on)} of ${nameAt(o.seat)}`];
  });
  return [what, ...(much > 0 ? [`${dollars(much)} of yours`] : []), ...theirs].join(", ");
}
