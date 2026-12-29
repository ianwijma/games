import { type Game, id } from "./game";
import { TOYS } from "./toys";

/** One game per browser. It stays where you left it: your shelf, and every toy in the box. */
export const SAVE_KEY = `games:${id}`;
/** Another number, and older games start over. The box has a version of its own: then only the box is new. */
const VERSION = 1;

type Area = Pick<Storage, "getItem" | "setItem">;
const area = (): Storage | null => {
  try {
    return globalThis.localStorage;
  } catch {
    return null;
  }
};

const isCount = (n: unknown): n is number => Number.isInteger(n) && (n as number) >= 0;

/** Bytes as text, for a storage that only takes text. */
const pack = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
const unpack = (text: string) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

/** Null when there is none, or when it is broken: then a new game starts. */
export function readSave(from: Area | null = area()): { game: Game; box: Uint8Array } | null {
  try {
    const data = JSON.parse(from?.getItem(SAVE_KEY) ?? "null");
    if (data?.version !== VERSION) return null;
    const { shelf, plays } = data.game as Game;
    if (!Array.isArray(shelf) || !shelf.every(isCount) || !isCount(plays)) return null;
    // Toys that came later: nobody has them yet.
    return { game: { shelf: TOYS.map((_, i) => shelf[i] ?? 0), plays }, box: unpack(data.box) };
  } catch {
    return null;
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

/** Storage can be full or closed. Then the game goes on, it is only not kept. */
export function writeSave(game: Game, box: Uint8Array, to: Area | null = area()) {
  try {
    to?.setItem(SAVE_KEY, JSON.stringify({ version: VERSION, game, box: pack(box) }));
  } catch {
    // Not kept.
  }
}
