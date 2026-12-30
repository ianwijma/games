/**
 * "Your wheel": twelve wedges, and you decide what is on them. What goes past the leather pays a little, every time, and where
 * it stops pays a lot. After every swing something new comes on it. Every evening asks for more than the last one. Pure.
 */
import type { Random } from "@games/game";

export const PLACES = 12;
export const SWINGS = 4;

/** What an evening asks for: number 1 is the first. */
const ASKS = [30, 80, 150, 250, 380, 550] as const;
export const asksOf = (evening: number): number => {
  const known = ASKS[evening - 1];
  if (known !== undefined) return known;
  // From there on a third more every evening.
  return Math.round((550 * 1.33 ** (evening - ASKS.length)) / 10) * 10;
};

export interface Piece {
  kind: Kind;
  /** What is in the pig, or how big the snowball is. */
  has: number;
}
interface About {
  name: string;
  /** What it does, for on a button. */
  says: string;
  /** It is on offer once you did so many evenings, ever. 0: from the beginning. */
  from: number;
  has?: number;
}
export const PIECES = {
  coin: { name: "Coin", says: "Stops here: 60", from: 0 },
  toll: { name: "Toll", says: "Goes past: 1", from: 0 },
  pig: { name: "Pig", says: "Goes past: eats 2. Stops here: all of it", from: 0 },
  snow: { name: "Snowball", says: "Stops here: 40, and then it grows by 40", from: 0, has: 40 },
  double: { name: "Double", says: "Stops here: the whole swing counts double", from: 0 },
  bell: { name: "Bell", says: "Goes past: half a coin for every bell you have", from: 0 },
  again: { name: "Once more", says: "Stops here: 25, and a free swing", from: 1 },
  mirror: { name: "Mirror", says: "Stops here: what both neighbours would pay", from: 1 },
  gate: { name: "Big gate", says: "Goes past: 3. Stops here: lose 30", from: 2 },
  empty: { name: "Collector", says: "Goes past: 1 for every empty wedge", from: 2 },
  heir: { name: "Heir", says: "Stops here: all your pigs and snowballs", from: 3 },
  oil: { name: "Oil", says: "Everything beside it counts twice when it goes past", from: 3 },
  gem: { name: "Gem", says: "Stops here: 150. Goes past: costs 1", from: 4 },
  crown: { name: "Crown", says: "Stops here: 10 for every wedge that is not empty", from: 5 },
} as const satisfies Record<string, About>;
export type Kind = keyof typeof PIECES;
export const KINDS = Object.keys(PIECES) as Kind[];
/** What you can get once you did so many evenings, ever. */
export const knownAfter = (evenings: number): Kind[] =>
  KINDS.filter((kind) => PIECES[kind].from <= evenings);

export interface Build {
  /** The first evening is 1. */
  evening: number;
  /** Swings that are left in it. */
  swings: number;
  coins: number;
  /** Null: nothing is on it yet. */
  wedges: (Piece | null)[];
}
export const makePiece = (kind: Kind): Piece => {
  const about: About = PIECES[kind];
  return { kind, has: about.has ?? 0 };
};
export const startBuild = (): Build => ({
  ...{ evening: 1, swings: SWINGS, coins: 0 },
  wedges: Array.from({ length: PLACES }, (_, k) =>
    k % 3 === 0 ? makePiece("coin") : k === 4 ? makePiece("toll") : null,
  ),
});
const at = <T>(all: readonly T[], place: number): T =>
  all[((place % PLACES) + PLACES) % PLACES] as T;
const count = (wedges: Build["wedges"], kind: Kind) =>
  wedges.filter((piece) => piece?.kind === kind).length;

/** What this wedge pays when it goes past the leather. The pig eats at that moment, so this changes `wedges`. */
export function goesPast(wedges: Build["wedges"], wedge: number): number {
  const piece = at(wedges, wedge);
  if (!piece) return 0;
  const beside = [at(wedges, wedge - 1), at(wedges, wedge + 1)];
  const times = 2 ** beside.filter((one) => one?.kind === "oil").length;
  switch (piece.kind) {
    case "toll":
      return times;
    case "bell":
      return (count(wedges, "bell") / 2) * times;
    case "gate":
      return 3 * times;
    case "empty":
      return wedges.filter((one) => one === null).length * times;
    case "gem":
      return -1;
    case "pig":
      piece.has += 2 * times;
      return 0;
    default:
      return 0;
  }
}
/** What it pays when the wheel stops there. A mirror beside a mirror sees nothing. */
export function paysAt(wedges: Build["wedges"], wedge: number, mirrored = false): number {
  const piece = at(wedges, wedge);
  switch (piece?.kind) {
    case "coin":
      return 60;
    case "again":
      return 25;
    case "gem":
      return 150;
    case "gate":
      return -30;
    case "pig":
    case "snow":
      return piece.has;
    case "heir":
      return wedges.reduce((sum, one) => sum + (one?.has ?? 0), 0);
    case "crown":
      return 10 * wedges.filter((one) => one !== null).length;
    case "mirror":
      return mirrored ? 0 : paysAt(wedges, wedge - 1, true) + paysAt(wedges, wedge + 1, true);
    default:
      return 0;
  }
}

/** What a whole swing brought. */
export interface Brought {
  wedge: number;
  kind: Kind | null;
  /** From what went past, from where it stopped, and all of it together. Never less than nothing. */
  past: number;
  stop: number;
  got: number;
  free: boolean;
}
/** The wheel stands: `passed` went by, and the last one of them is where it stopped. */
export function countsUp(build: Build, passed: readonly number[], wedge: number): Brought {
  const past = passed.reduce((sum, one) => sum + goesPast(build.wedges, one), 0);
  const piece = at(build.wedges, wedge);
  const stop = paysAt(build.wedges, wedge);
  const got = Math.max(0, Math.round((past + stop) * (piece?.kind === "double" ? 2 : 1)));
  if (piece?.kind === "pig") piece.has = 0;
  if (piece?.kind === "snow") piece.has += 40;
  if (piece?.kind === "heir") {
    for (const one of build.wedges) if (one?.kind === "pig") one.has = 0;
  }
  const free = piece?.kind === "again";
  build.coins += got;
  if (!free) build.swings--;
  return { wedge, kind: piece?.kind ?? null, past: Math.floor(past), stop, got, free };
}

/** Three things to choose from. */
export const offersFrom = (known: readonly Kind[], random: Random): Kind[] =>
  random.shuffle([...known]).slice(0, 3);
/** Whether the evening is over, and how. */
export const evening = (build: Build): "goes on" | "made" | "failed" =>
  build.swings > 0 ? "goes on" : build.coins >= asksOf(build.evening) ? "made" : "failed";
