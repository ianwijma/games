import { CARDS, type Game, id, STOPS, VALUES } from "./game";

/** One game per browser. It stays where you left it: the table, your chips and the jackpot. */
export const SAVE_KEY = `games:${id}`;
/** Another number, and older games start over. The table has a version of its own. */
const VERSION = 2;

/** More chips than this is not a game somebody played. */
const MOST = 100_000;

type Area = Pick<Storage, "getItem" | "setItem">;
const area = (): Storage | null => {
  try {
    return globalThis.localStorage;
  } catch {
    return null;
  }
};

const isList = (list: unknown, below: number): list is number[] =>
  Array.isArray(list) &&
  list.length < MOST &&
  list.every((n) => Number.isInteger(n) && n >= 0 && n < below);
const isCount = (n: unknown): n is number => Number.isInteger(n) && (n as number) >= 0;

/** Bytes as text, for a storage that only takes text. */
const pack = (bytes: Uint8Array) => {
  let text = "";
  for (let i = 0; i < bytes.length; i += 4096)
    text += String.fromCharCode(...bytes.subarray(i, i + 4096));
  return btoa(text);
};
const unpack = (text: string) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

/** Null when there is none, or when it is broken: then a new game starts. */
export function readSave(from: Area | null = area()): { game: Game; table: Uint8Array } | null {
  try {
    const data = JSON.parse(from?.getItem(SAVE_KEY) ?? "null");
    if (data?.version !== VERSION) return null;
    // Games from before the half moon have no blue lamps and no stops, and those from before the towers have
    // nothing that counts for one: those begin as in a new game.
    const { rack, pot, deck, lit, gifts = 0, stops = STOPS, cards, best } = data.game as Game;
    const { toTower = 0, hand = [] } = data.game as Game;
    const good =
      isList(rack, VALUES.length) &&
      isList(pot, VALUES.length) &&
      isList(deck, CARDS) &&
      isList(hand, CARDS) &&
      [lit, gifts, stops, cards, best, toTower].every(isCount);
    if (!good) return null;
    const game = { rack, pot, deck, lit, gifts, stops: Math.min(stops, STOPS), cards, best };
    return { game: { ...game, toTower, hand }, table: unpack(data.table) };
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
export function writeSave(game: Game, table: Uint8Array, to: Area | null = area()) {
  try {
    to?.setItem(SAVE_KEY, JSON.stringify({ version: VERSION, game, table: pack(table) }));
  } catch {
    // Not kept.
  }
}
