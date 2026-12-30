import { id, newShelf, overBy, type Run, type Shelf, WAYS, type Way } from "./game";
import { CHOICE, type Choice, isLevel, LEVELS, type Setup, setupOf, valuesFrom } from "./setup";
import { TOYS } from "./toys";

/**
 * What stays in the browser. Your shelf is one, for good. Each way to play has a game of its own: every toy
 * in the box, and what it was started with. Then what the lobby has on, and your best on every level.
 */
export const SAVE_KEY = `games:${id}`;
const KEYS: Record<Way, string> = { endless: SAVE_KEY, plays: `${SAVE_KEY}:plays` };
export const SHELF_KEY = `${SAVE_KEY}:shelf`;
const WAY_KEY = `${SAVE_KEY}:way`;
const CHOICE_KEY = `${SAVE_KEY}:setup`;
const BEST_KEY = `${SAVE_KEY}:best`;
/** Another number, and older games start over. The box has a version of its own: then only the box is new. */
const VERSION = 2;
/** From before the lobby: the shelf was in the game, and there was one kind of machine. */
const NO_LOBBY = 1;

type Area = Pick<Storage, "getItem" | "setItem">;
const area = (): Storage | null => {
  try {
    return globalThis.localStorage;
  } catch {
    return null;
  }
};
/** Null when it is not there, or no JSON, or the storage is closed. */
// biome-ignore lint/suspicious/noExplicitAny: whoever reads it looks at every part
const read = (key: string, from: Area | null): any => {
  try {
    return JSON.parse(from?.getItem(key) ?? "null");
  } catch {
    return null;
  }
};
/** Storage can be full or closed. Then the game goes on, it is only not kept. */
const keep = (key: string, what: unknown, to: Area | null) => {
  try {
    to?.setItem(key, JSON.stringify(what));
  } catch {
    // Not kept.
  }
};

const isCount = (n: unknown): n is number => Number.isInteger(n) && (n as number) >= 0;

/** Bytes as text, for a storage that only takes text. */
const pack = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
const unpack = (text: string) => {
  try {
    return Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
  } catch {
    return null;
  }
};

/** Your shelf. An empty one when there is none, or when it is broken. */
export function readShelf(from: Area | null = area()): Shelf {
  const old = read(SAVE_KEY, from);
  const kept = read(SHELF_KEY, from) ?? (old?.version === NO_LOBBY ? old.game : null);
  const { shelf, plays } = kept ?? {};
  if (!Array.isArray(shelf) || !shelf.every(isCount) || !isCount(plays)) return newShelf();
  // Toys that came later: nobody has them yet.
  return { shelf: TOYS.map((_, i) => shelf[i] ?? 0), plays };
}
export const writeShelf = ({ shelf, plays }: Shelf, to: Area | null = area()) =>
  keep(SHELF_KEY, { shelf, plays }, to);

/** A game that is going. */
export interface Save {
  box: Uint8Array;
  /** Toys in the box: the lobby says it without opening it. */
  toys: number;
  /** The machine it was started on. It stays on it, whatever is chosen for the next one. */
  setup: Setup;
  run: Run | null;
}

const isRun = (run: Partial<Run> | null | undefined): run is Run =>
  isCount(run?.left) && isCount(run?.won) && (run?.best === null || isCount(run?.best));

/** Null when there is none, when it is over, or when it is broken: then a new game starts. */
export function readSave(way: Way, from: Area | null = area()): Save | null {
  const data = read(KEYS[way], from);
  const old = data?.version === NO_LOBBY && way === "endless";
  if (!old && data?.version !== VERSION) return null;
  const box = typeof data.box === "string" ? unpack(data.box) : null;
  if (!box) return null;
  const medium = setupOf(CHOICE);
  if (old) return { box, toys: medium.toys, setup: medium, run: null };
  const { toys, run } = data;
  const values = valuesFrom(data.setup);
  if (!values || !isLevel(data.setup.level) || !isCount(toys)) return null;
  if (way === "plays" ? !isRun(run) : run !== null) return null;
  if (overBy(run, toys, values.refill)) return null;
  return { box, toys, setup: { ...values, level: data.setup.level }, run };
}
export const writeSave = (way: Way, { box, ...rest }: Save, to: Area | null = area()) =>
  keep(KEYS[way], { version: VERSION, ...rest, box: pack(box) }, to);

/** The next game is a new one. Your shelf stays, also when it was still in there. */
export function clearSave(
  way: Way,
  from: Pick<Storage, keyof Area | "removeItem"> | null = area(),
) {
  writeShelf(readShelf(from), from);
  try {
    from?.removeItem(KEYS[way]);
  } catch {
    // There was none.
  }
}

/** How you played the last time. */
export function readWay(from: Area | null = area()): Way {
  const kept = read(WAY_KEY, from);
  return WAYS.find((way) => way === kept) ?? "endless";
}
export const writeWay = (way: Way, to: Area | null = area()) => keep(WAY_KEY, way, to);

/** What the lobby had on the last time. */
export function readChoice(from: Area | null = area()): Choice {
  const kept = read(CHOICE_KEY, from);
  const own = valuesFrom(kept?.own);
  const level = isLevel(kept?.level) ? kept.level : CHOICE.level;
  return { level: level === "custom" && !own ? CHOICE.level : level, own };
}
export const writeChoice = (choice: Choice, to: Area | null = area()) =>
  keep(CHOICE_KEY, choice, to);

/** The most toys that you ever won in a game with a fixed number of plays. Every level has its own. */
export function readBest(level: Setup["level"], from: Area | null = area()): number | null {
  const best = read(BEST_KEY, from)?.[level];
  return isCount(best) ? best : null;
}
/** Kept when it is more than before. */
export function writeBest(level: Setup["level"], won: number, at: Area | null = area()) {
  if (won <= (readBest(level, at) ?? -1)) return;
  const all = [...Object.keys(LEVELS), "custom"] as Setup["level"][];
  const best = Object.fromEntries(all.map((one) => [one, readBest(one, at)]));
  keep(BEST_KEY, { ...best, [level]: won }, at);
}
