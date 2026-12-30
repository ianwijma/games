import { CARDS, FLAPS, type Game, id, STOPS, VALUES } from "./game";
import { type Best, isBetter, type Run, WAYS, type Way } from "./quota";
import { BARE, readSetup, type Setup, setupFrom } from "./setup";
import { PARTS } from "./wheel";

/** One game per browser for each way to play. It stays where you left it: the table, your chips, the jackpot. */
export const SAVE_KEY = `games:${id}`;
const KEYS: Record<Way, string> = { endless: SAVE_KEY, quota: `${SAVE_KEY}:quota` };
const WAY_KEY = `${SAVE_KEY}:way`;
const BEST_KEY = `${SAVE_KEY}:best`;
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
const isRun = (run: Partial<Run> | null): run is Run =>
  run !== null &&
  isCount(run.round) &&
  run.round > 0 &&
  isCount(run.points) &&
  typeof run.over === "boolean";

/** Bytes as text, for a storage that only takes text. */
const pack = (bytes: Uint8Array) => {
  let text = "";
  for (let i = 0; i < bytes.length; i += 4096)
    text += String.fromCharCode(...bytes.subarray(i, i + 4096));
  return btoa(text);
};
const unpack = (text: string) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

/** `setup`: the machine this game was started on. It stays on it, whatever is chosen for the next one. */
export interface Save {
  game: Game;
  table: Uint8Array;
  setup: Setup;
}

/** Null when there is none, or when it is broken: then a new game starts. */
export function readSave(way: Way, from: Area | null = area()): Save | null {
  try {
    const data = JSON.parse(from?.getItem(KEYS[way]) ?? "null");
    if (data?.version !== VERSION) return null;
    // Games from before the half moon have no blue lamps and no stops, and those from before the towers have
    // nothing that counts for one: those begin as in a new game.
    const { rack, pot, deck, lit, gifts = 0, stops = STOPS, cards, best } = data.game as Game;
    const { toTower = 0, hand = [], run = null } = data.game as Game;
    const { tokens = 0, owed = [], spins = [], flaps = 0 } = data.game as Game;
    const good =
      isList(rack, VALUES.length) &&
      isList(pot, VALUES.length) &&
      isList(deck, CARDS) &&
      isList(hand, CARDS) &&
      [lit, gifts, stops, cards, best, toTower, tokens, flaps].every(isCount) &&
      isList(spins, PARTS) &&
      Array.isArray(owed) &&
      owed.every((who) => who === "token" || who === "wheel") &&
      (way === "quota" ? isRun(run) : run === null);
    if (!good) return null;
    const game = { rack, pot, deck, lit, gifts, stops: Math.min(stops, STOPS), cards, best };
    const more = { toTower, hand, tokens, owed, spins, flaps: Math.min(flaps, FLAPS), run };
    // A part that came later is not on the machine of this game. Games from before the lobby were on the
    // machine that this device had chosen.
    const setup = data.setup ? setupFrom(data.setup, BARE) : readSetup(from);
    return { game: { ...game, ...more }, table: unpack(data.table), setup };
  } catch {
    return null;
  }
}

/** The next game is a new one. */
export function clearSave(way: Way, from: Pick<Storage, "removeItem"> | null = area()) {
  try {
    from?.removeItem(KEYS[way]);
  } catch {
    // There was none.
  }
}

/** Storage can be full or closed. Then the game goes on, it is only not kept. */
const keep = (key: string, text: string, to: Area | null) => {
  try {
    to?.setItem(key, text);
  } catch {
    // Not kept.
  }
};
export function writeSave(way: Way, { game, table, setup }: Save, to: Area | null = area()) {
  keep(KEYS[way], JSON.stringify({ version: VERSION, game, table: pack(table), setup }), to);
}

/** How you played the last time. */
export function readWay(from: Area | null = area()): Way {
  try {
    const kept = from?.getItem(WAY_KEY);
    return WAYS.find((way) => way === kept) ?? "endless";
  } catch {
    return "endless";
  }
}
export const writeWay = (way: Way, to: Area | null = area()) => keep(WAY_KEY, way, to);

/** The furthest you ever came in a quota game. */
export function readBest(from: Area | null = area()): Best | null {
  try {
    const best = JSON.parse(from?.getItem(BEST_KEY) ?? "null");
    return isRun({ ...best, over: true }) ? { round: best.round, points: best.points } : null;
  } catch {
    return null;
  }
}
/** Kept when it is further than before. True when it was. */
export function writeBest({ round, points }: Best, at: Area | null = area()): boolean {
  if (!isBetter({ round, points }, readBest(at))) return false;
  keep(BEST_KEY, JSON.stringify({ round, points }), at);
  return true;
}
