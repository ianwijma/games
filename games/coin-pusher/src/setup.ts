import { type Facts, type Kit, SIZES } from "@games/chip-pusher";
import type { Begin, Rules } from "./game";

/**
 * What is on this machine, and how generous it is. Every part can be off, and the game still works: a new
 * part gets a switch in this list, a line in `kitOf` when the physics have to know it, and a function in
 * `cabinet.ts` that draws it.
 */
export interface Setup {
  /** A board with pins under the slot. Off: a chip falls straight on the shelf. */
  pins: boolean;
  /** The slot goes to and fro by itself, and you choose the moment. Off: it follows your finger. */
  sweep: boolean;
  /** Prizes are thrown in from the sides. Off: they fall from above. */
  dispensers: boolean;
  /**
   * A half moon of lamps counts what you win, and a card comes when it is full. Off: the machine counts
   * the chips you drop and says nothing, as most real ones do.
   */
  lamps: boolean;
  /** One way through the pins is lit: a chip through there counts for more. Needs both. */
  lane: boolean;
  /** On the way to a card chips come: at the blue lamps, or without a word when there are no lamps. */
  gifts: boolean;
  /** A button that stops the shelf for a moment. You can press it a few times, and win those back. */
  stop: boolean;
  /** Every value has a chip of its own size, and there are fewer pins for it. Off: all are 24 mm. */
  sizes: boolean;
  /** The jackpot comes up out of the table as a tower. Off: every card over the edge gives it to you. */
  towers: boolean;
  /** How hard it is to get a card over the edge. */
  level: Level;
  /** How a new table begins, when it has towers. */
  begin: BeginBy;
}

export type Level = "easy" | "normal" | "hard";
/** Always the same, or as the level says. */
export type BeginBy = Begin | "level";
export type Part = Exclude<keyof Setup, "level" | "begin">;

/**
 * How often a card comes: that decides how often one falls. In test games of 1,400 chips, as fast as a
 * finger on Drop gives them, one fell every 140 chips on easy, every 370 on normal and every 870 on hard.
 */
type LevelOf = { name: string; begin: Begin } & Pick<Rules, "each" | "start">;
export const LEVELS: Record<Level, LevelOf> = {
  easy: { name: "Easy", each: 4, start: 3, begin: "tower" },
  normal: { name: "Normal", each: 12, start: 2, begin: "near" },
  hard: { name: "Hard", each: 30, start: 1, begin: "empty" },
};

export const BEGINS: Record<BeginBy, string> = {
  level: "By level",
  tower: "Tower",
  near: "Close",
  empty: "Empty",
};

export const SETUP: Setup = {
  pins: true,
  sweep: true,
  dispensers: true,
  lamps: true,
  lane: true,
  gifts: true,
  stop: true,
  sizes: true,
  towers: true,
  level: "normal",
  begin: "level",
};

/** What the switches in the lobby say about each part (`Settings.tsx`). */
export const SWITCHES: readonly {
  key: Part;
  name: string;
  /** It does nothing without these. */
  needs?: readonly Part[];
}[] = [
  { key: "sweep", name: "The slot moves by itself" },
  { key: "pins", name: "Board with pins" },
  { key: "dispensers", name: "Prizes come from the sides" },
  { key: "lamps", name: "Half moon of lamps" },
  { key: "gifts", name: "Blue lamps give chips" },
  { key: "lane", name: "Lit lane in the pins", needs: ["pins", "lamps"] },
  { key: "stop", name: "Stop button" },
  { key: "sizes", name: "Every chip its own size" },
  { key: "towers", name: "The jackpot is a tower" },
];

export const isOn = (setup: Setup, key: Part): boolean =>
  setup[key] && (SWITCHES.find((s) => s.key === key)?.needs ?? []).every((k) => setup[k]);
/** The names of the parts that are off. */
export const offIn = (setup: Setup): string[] =>
  SWITCHES.filter(({ key }) => !isOn(setup, key)).map(({ name }) => name);

const KEY = "games:coin-pusher:setup";
type Area = Pick<Storage, "getItem" | "setItem">;
const area = (): Area | null => {
  try {
    return globalThis.localStorage;
  } catch {
    return null;
  }
};

/** A setup out of something that was kept. What is not in it, or makes no sense, is as in `SETUP`. */
export function setupFrom(kept: Partial<Setup> | null): Setup {
  const setup = { ...SETUP };
  if (!kept) return setup;
  for (const { key } of SWITCHES) {
    const on = kept[key];
    if (typeof on === "boolean") setup[key] = on;
  }
  if (kept.level && Object.hasOwn(LEVELS, kept.level)) setup.level = kept.level;
  if (kept.begin && Object.hasOwn(BEGINS, kept.begin)) setup.begin = kept.begin;
  return setup;
}

/** What this device chose for a new game. */
export function readSetup(from: Area | null = area()): Setup {
  try {
    return setupFrom(JSON.parse(from?.getItem(KEY) ?? "null"));
  } catch {
    return { ...SETUP };
  }
}

export function writeSetup(setup: Setup, to: Area | null = area()) {
  try {
    to?.setItem(KEY, JSON.stringify(setup));
  } catch {
    // Only for this visit.
  }
}

export const rulesOf = ({ lamps, gifts, towers, level }: Setup): Rules => {
  const { each, start } = LEVELS[level];
  return { counts: lamps ? "wins" : "drops", each, start, gifts, towers };
};

/** How a new table begins on this machine. */
export const beginOf = ({ towers, level, begin }: Setup): Begin => {
  if (!towers) return "empty";
  return begin === "level" ? LEVELS[level].begin : begin;
};

/** Rows of pins. */
const ROWS = 5;
/** Steps (60 a second) for the slot there and back. Not the 240 of the shelf, or they always meet. */
const SWEEP = 270;

/** The size of every value, from 1 to 500: 20, 24, 28, 33 and 39 mm. */
const SIZE = [1, 0, 2, 3, 4] as const;
/** What stands on a tower: a small box, in centimetres and grams. */
const PRESENT = { width: 4.2, height: 3, long: 4.2, weight: 30 };

/** The parts for the physics. */
export const kitOf = (setup: Setup): Kit => ({
  tray: true,
  pins: setup.pins ? (setup.sizes ? SIZES.rows : ROWS) : 0,
  dispensers: setup.dispensers ? ["left", "right"] : [],
  ...(setup.sizes && { chips: { wide: SIZES.wide, of: (tag) => SIZE[tag] ?? 0 } }),
  lift: setup.towers,
  // Always there: a table with a present on it does not load on a machine that does not know it.
  prizes: [PRESENT],
});

/** Where the slot is after so many steps, when it goes by itself: from -1 to 1. */
export const sweepAt = (steps: number) => Math.sin((steps / SWEEP) * Math.PI * 2);

/** The ways out of the pins: between which two places over the width. None without pins. */
export function lanesOf({ pins }: Pick<Facts, "pins">): { from: number; to: number }[] {
  if (!pins) return [];
  const low = Math.min(...pins.at.map(({ up }) => up));
  const row = pins.at.filter(({ up }) => up === low).map(({ x }) => x);
  row.sort((a, b) => a - b);
  return row.slice(1).map((to, i) => ({ from: row[i] as number, to }));
}
