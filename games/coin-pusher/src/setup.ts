import type { Facts, Kit } from "@games/chip-pusher";
import type { Rules } from "./game";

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
   * Lamps count what you win, and a prize comes when all of them are on. Off: the machine counts the
   * chips you drop and says nothing, as most real ones do.
   */
  lamps: boolean;
  /** One way through the pins is lit: a chip through there counts for more. Needs both. */
  lane: boolean;
  /** How hard it is to get a card over the edge. */
  level: Level;
}

export type Level = "easy" | "normal" | "hard";
export type Part = Exclude<keyof Setup, "level">;

/**
 * How often a card comes, and how many there are: that decides how often one falls. In test games of 700
 * chips, as fast as a finger on Drop gives them, one fell every 140 chips on easy, every 350 on normal and
 * every 560 on hard.
 */
export const LEVELS: Record<Level, { name: string } & Omit<Rules, "counts">> = {
  easy: { name: "Easy", each: 1, start: 3, most: 6 },
  normal: { name: "Normal", each: 2, start: 2, most: 2 },
  hard: { name: "Hard", each: 3, start: 1, most: 1 },
};

export const SETUP: Setup = {
  pins: true,
  sweep: true,
  dispensers: true,
  lamps: true,
  lane: true,
  level: "normal",
};

/** What the switches on the screen say about each part (`Switches.tsx`). */
export const SWITCHES: readonly {
  key: Part;
  name: string;
  /** It does nothing without these. */
  needs?: readonly Part[];
}[] = [
  { key: "sweep", name: "The slot moves by itself" },
  { key: "pins", name: "Board with pins" },
  { key: "dispensers", name: "Prizes come from the sides" },
  { key: "lamps", name: "Lamps count to the next prize" },
  { key: "lane", name: "Lit lane in the pins", needs: ["pins", "lamps"] },
];

export const isOn = (setup: Setup, key: Part): boolean =>
  setup[key] && (SWITCHES.find((s) => s.key === key)?.needs ?? []).every((k) => setup[k]);

const KEY = "games:coin-pusher:setup";
type Area = Pick<Storage, "getItem" | "setItem">;
const area = (): Area | null => {
  try {
    return globalThis.localStorage;
  } catch {
    return null;
  }
};

/** The choice on this device. What was never chosen is as in `SETUP`. */
export function readSetup(from: Area | null = area()): Setup {
  const setup = { ...SETUP };
  try {
    const kept = JSON.parse(from?.getItem(KEY) ?? "{}");
    for (const { key } of SWITCHES) if (typeof kept?.[key] === "boolean") setup[key] = kept[key];
    if (Object.hasOwn(LEVELS, kept?.level)) setup.level = kept.level;
  } catch {
    // As it was made.
  }
  return setup;
}

export function writeSetup(setup: Setup, to: Area | null = area()) {
  try {
    to?.setItem(KEY, JSON.stringify(setup));
  } catch {
    // Only for this visit.
  }
}

export const rulesOf = ({ lamps, level }: Setup): Rules => {
  const { each, start, most } = LEVELS[level];
  return { counts: lamps ? "wins" : "drops", each, start, most };
};

/** Rows of pins. */
const ROWS = 5;
/** Steps (60 a second) for the slot there and back. Not the 240 of the shelf, or they always meet. */
const SWEEP = 270;

/** The parts for the physics. */
export const kitOf = (setup: Setup): Kit => ({
  tray: true,
  pins: setup.pins ? ROWS : 0,
  dispensers: setup.dispensers ? ["left", "right"] : [],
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
