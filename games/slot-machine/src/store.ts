import { type Game, id, isOver, NUDGES, PULLS, type Records } from "./game";
import { DRUMS, PLACES, TASKS } from "./tasks";

/** One game per browser: the card you are on, your book, and whether you know how it goes. */
export const SAVE_KEY = `games:${id}`;
/** Another number, and older games start over. A task that comes or goes needs none: the book knows them by name. */
const VERSION = 1;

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
}

const isCount = (n: unknown): n is number => Number.isInteger(n) && (n as number) >= 0;
const all = <T>(list: unknown, length: number, is: (v: unknown) => v is T): list is T[] =>
  Array.isArray(list) && list.length === length && list.every(is);
const isBool = (v: unknown): v is boolean => typeof v === "boolean";

/** Tasks by name, so the next version may have others. */
function readGame(data: Record<string, unknown> | null): Game | null {
  if (!data) return null;
  const { card, ticked, at, held, turn, pulls, nudges, coins } = data;
  const isName = (v: unknown): v is string => TASKS.some((task) => task.id === v);
  if (!all(card, 9, isName) || new Set(card).size !== 9) return null;
  if (!all(ticked, 9, isBool) || !all(held, DRUMS, isBool)) return null;
  if (!all(at, DRUMS, isCount) || at.some((place) => place >= PLACES)) return null;
  if (!isCount(turn) || turn < 1 || !isCount(coins)) return null;
  if (!isCount(pulls) || pulls > PULLS || !isCount(nudges) || nudges > NUDGES) return null;
  const tasks = card.map((name) => TASKS.findIndex((task) => task.id === name));
  const game: Game = { card: tasks, ticked, at, held, turn, pulls, nudges, coins };
  return isOver(game) ? null : game;
}

/** Null when there is none, or when it is broken: then a new game starts. */
export function readSave(from: Area | null = area()): Save | null {
  try {
    const data = JSON.parse(from?.getItem(SAVE_KEY) ?? "null");
    if (data?.version !== VERSION) return null;
    const { book, cards, full, best } = data.records;
    if (![cards, full, best, data.lessons].every(isCount)) return null;
    return {
      game: readGame(data.game),
      records: {
        book: TASKS.map((task) => (isCount(book?.[task.id]) ? book[task.id] : 0)),
        ...{ cards, full, best },
      },
      lessons: data.lessons,
    };
  } catch {
    return null;
  }
}

/** Storage can be full or closed. Then the game goes on, it is only not kept. */
export function writeSave({ game, records, lessons }: Save, to: Area | null = area()) {
  const name = (t: number) => TASKS[t]?.id ?? "";
  const data = {
    version: VERSION,
    game: game && { ...game, card: game.card.map(name) },
    records: { ...records, book: Object.fromEntries(records.book.map((n, t) => [name(t), n])) },
    lessons,
  };
  try {
    to?.setItem(SAVE_KEY, JSON.stringify(data));
  } catch {
    // Not kept.
  }
}

/** The next game is a new one. */
export function clearSave(from: Pick<Storage, "removeItem"> | null = area()) {
  try {
    from?.removeItem(SAVE_KEY);
  } catch {
    // There was none.
  }
}
