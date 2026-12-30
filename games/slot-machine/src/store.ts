/** One game per browser for every kind of machine: the card you are on, your book, and whether you know how it goes. */
import {
  type Game,
  isOver,
  type Machine,
  NUDGES,
  newRecords,
  PULLS,
  placesOf,
  type Records,
  SQUARES,
} from "@games/wheels/slots";
import type { Kind } from "./kind";

export const keyOf = (kind: Pick<Kind, "id">) => `games:${kind.id}`;
/**
 * Another number, and older games start over. Tasks that come or go need none, because the book knows them by
 * name. The jackpot needed none either: whoever played before it begins with a new pot. And whoever played before
 * the joker was explained still gets to hear it.
 */
const VERSION = 1;

type Saved = Pick<Kind, "id" | "machine">;
type Area = Pick<Storage, "getItem" | "setItem">;
const area = (): Storage | null => {
  try {
    return globalThis.localStorage;
  } catch {
    return null;
  }
};

export interface Save {
  /** Null when the card was over, or is broken: then there comes a new one. */
  game: Game | null;
  records: Records;
  /** Turns in which somebody new still gets advice. */
  lessons: number;
  /** Times that it still says what a joker is. */
  jokers: number;
}
/** So often it says what a joker is: the first time you may tap it away by accident. */
export const JOKERS = 3;

const isCount = (n: unknown): n is number => Number.isInteger(n) && (n as number) >= 0;
const countOr = (n: unknown, otherwise: number) => (isCount(n) ? n : otherwise);
const all = <T>(list: unknown, length: number, is: (v: unknown) => v is T): list is T[] =>
  Array.isArray(list) && list.length === length && list.every(is);
const isBool = (v: unknown): v is boolean => typeof v === "boolean";

/** Tasks by name, so the next version may have others. */
function readGame(m: Machine, data: Record<string, unknown> | null): Game | null {
  if (!data) return null;
  const { card, ticked, at, held, turn, pulls, nudges, coins } = data;
  const drums = m.strips.length;
  const isName = (v: unknown): v is string => m.tasks.some((task) => task.id === v);
  if (!all(card, SQUARES, isName) || new Set(card).size !== SQUARES) return null;
  if (!all(ticked, SQUARES, isBool) || !all(held, drums, isBool)) return null;
  if (!all(at, drums, isCount) || at.some((place) => place >= placesOf(m))) return null;
  if (!isCount(turn) || turn < 1 || !isCount(coins)) return null;
  if (!isCount(pulls) || pulls > PULLS || !isCount(nudges) || nudges > NUDGES) return null;
  const tasks = card.map((name) => m.tasks.findIndex((task) => task.id === name));
  const jackpot = { jackpot: countOr(data.jackpot, 0), hit: countOr(data.hit, 0) };
  const game: Game = { card: tasks, ticked, at, held, turn, pulls, nudges, coins, ...jackpot };
  return isOver(game) ? null : game;
}

/** Null when there is none, or when it is broken: then a new game starts. */
export function readSave(kind: Saved, from: Area | null = area()): Save | null {
  const m = kind.machine;
  try {
    const data = JSON.parse(from?.getItem(keyOf(kind)) ?? "null");
    if (data?.version !== VERSION) return null;
    const { book, cards, full, best, pot, jackpots, biggest } = data.records;
    if (![cards, full, best, data.lessons].every(isCount)) return null;
    const fresh = newRecords(m);
    return {
      game: readGame(m, data.game),
      records: {
        book: m.tasks.map((task) => countOr(book?.[task.id], 0)),
        ...{ cards, full, best },
        pot: Math.max(fresh.pot, countOr(pot, 0)),
        ...{ jackpots: countOr(jackpots, 0), biggest: countOr(biggest, 0) },
      },
      lessons: data.lessons,
      jokers: countOr(data.jokers, JOKERS),
    };
  } catch {
    return null;
  }
}

/** Storage can be full or closed. Then the game goes on, it is only not kept. */
export function writeSave(kind: Saved, save: Save, to: Area | null = area()) {
  const { game, records, lessons, jokers } = save;
  const name = (t: number) => kind.machine.tasks[t]?.id ?? "";
  const data = {
    version: VERSION,
    game: game && { ...game, card: game.card.map(name) },
    records: { ...records, book: Object.fromEntries(records.book.map((n, t) => [name(t), n])) },
    ...{ lessons, jokers },
  };
  try {
    to?.setItem(keyOf(kind), JSON.stringify(data));
  } catch {
    // Not kept.
  }
}

/** The next game is a new one. */
export function clearSave(kind: Saved, from: Pick<Storage, "removeItem"> | null = area()) {
  try {
    from?.removeItem(keyOf(kind));
  } catch {
    // There was none.
  }
}
