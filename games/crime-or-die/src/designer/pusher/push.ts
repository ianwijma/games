/**
 * The table of a coin pusher on the page of who plays: the real coins, and what the owner's device has to hear of them. It says
 * "one in", "three fell over the front" and "the watch did too". What all that is worth says `casino/pusher.ts`. No screen, so
 * a test can play it as well.
 */
import {
  type Engine,
  type Facts,
  type Kind,
  type Kit,
  type Side,
  STEPS,
  type Table,
} from "@games/chip-pusher";
import { type PrizeId, prizeOf } from "../../casino/prizes";
import {
  AT_ONCE,
  BLUE,
  chipAt,
  DROP,
  EACH,
  LOST,
  METER,
  outOf,
  TABLE,
  VALUES,
  WAITS,
  WINDOW,
  WON,
} from "../../casino/pusher";
import type { Machine, PusherView, Thing } from "../../casino/pusherview";

/** Things that are no card with a picture but a real box, in centimetres and grams. */
export const BOXES = [
  { id: "bullets", width: 4, long: 6, height: 3, weight: 40 },
  { id: "pistol", width: 6, long: 9, height: 2, weight: 60 },
  { id: "teddy", width: 6, long: 6, height: 3.4, weight: 60 },
] as const satisfies readonly ({ id: PrizeId } & Record<string, unknown>)[];

const kitOf = (machine: Machine): Kit => ({
  tray: true,
  // One row less than the game of its own has: the panel is not high.
  pins: 4,
  dispensers: ["left", "right"],
  prizes: machine === "coins" ? BOXES.map(({ id: _, ...size }) => size) : [],
});
const kindOf = (machine: Machine, what: number): Kind => {
  const box = machine === "coins" ? BOXES.findIndex((b) => b.id === prizeOf(what).id) : -1;
  return box < 0 ? "card" : box;
};
/** A piece says of itself which place it has with the owner's device, and what it is. */
const SPLIT = 64;
const tagOf = ([place, what]: Thing): number => place * SPLIT + what;
export const whatOf = (tag: number): number => tag % SPLIT;
const placeOf = (tag: number): number => Math.floor(tag / SPLIT);

/** The windows below the pins: from where to where over the width. */
export function windowsOf({ pins }: Pick<Facts, "pins">): { from: number; to: number }[] {
  if (!pins) return [];
  const low = Math.min(...pins.at.map(({ up }) => up));
  const row = pins.at
    .filter(({ up }) => up === low)
    .map(({ x }) => x)
    .sort((a, b) => a - b);
  return row.slice(1).map((to, n) => ({ from: row[n] as number, to }));
}

/** Steps from one drop to the next. */
export const APART = Math.ceil(WAITS * STEPS);
/** Steps that the slot takes there and back. Not the 240 of the shelf, or the two always meet at the same spot. */
const SWEEP = 270;
/** Centimetres that it stays away from the side walls. */
const MARGIN = 2;
/** Steps that a window stays lit when nothing comes through. */
const STAYS = 8 * STEPS;
/** Steps from one message with what fell to the next. */
const TELLS = 15;
/** Steps that all lamps are on, and that they take to go out again, before it comes. */
export const [ALL_ON, RUNS] = [36, 48] as const;

/** All that a page has to remember of a table when somebody stands up. */
export interface Kept {
  bytes: Uint8Array;
  /** How many went in, came out of the side, and how often all lamps were on, as far as this page did it. */
  dropped: number;
  gave: number;
  full: number;
  /** The last thing that lies on it. */
  nr: number;
  steps: number;
  outs: number[];
}
/** What happened in a step, for the screen and the speaker. */
export type News = "window" | "blue" | "full" | "thing" | "lost";

export interface Push {
  readonly table: Table;
  /** Where the slot is, so many steps ago. */
  slotAt(ago?: number): number;
  /** What waits in the slot. Null right after one fell. */
  readonly next: number | null;
  /** How many lamps are on: 3.5 is three, and one that is half on. And how long all of them are, and from where it comes. */
  readonly lamps: number;
  readonly full: { steps: number; from: Side } | null;
  /** The window that is lit. */
  readonly lit: number;
  /** One goes in. False: it was too soon, or they do not have the money. */
  drop(): boolean;
  hears(view: PusherView): void;
  /** One sixtieth of a second. */
  step(): News[];
  keep(): Kept;
}

/**
 * `say`: to the owner's device, false when that is not possible now. `dice`: for what is only looks, such as from which side
 * something comes.
 */
export function startPush(
  engine: Engine,
  first: PusherView,
  say: (what: number, much: number) => boolean,
  dice: () => number,
  kept?: Kept,
): Push {
  const { machine, seed } = first;
  const kit = kitOf(machine);
  const old = kept && engine.load(kept.bytes, { kit });
  let view = first;
  let [dropped, gave, fulls, nr, steps] = [first.round, first.gave, first.full, 0, 0];
  let outs = VALUES.map(() => 0);
  /** What comes out of the side next. */
  const coming: { kind: Kind; tag: number; big: boolean }[] = [];
  const things = first.lies.filter(([, , own]) => own > nr);
  let table: Table;
  if (kept && old) {
    table = old;
    ({ dropped, gave, full: fulls, nr, steps } = kept);
    outs = [...kept.outs];
  } else {
    // Cards can lie there from the start. A box comes a moment later.
    const flat = things.filter(([, what]) => kindOf(machine, what) === "card").slice(0, 3);
    table = engine.openPlayed({
      seed,
      chips: Array.from({ length: TABLE }, (_, n) => chipAt(machine, seed, 0, n)),
      cards: flat.map(tagOf),
      kit,
    });
    for (const t of things) {
      if (!flat.includes(t)) {
        coming.push({ kind: kindOf(machine, t[1]), tag: tagOf(t), big: false });
      }
    }
    nr = Math.max(0, ...things.map(([, , own]) => own));
  }
  const { facts } = table;
  const windows = windowsOf(facts);
  const reach = facts.halfWidth - MARGIN;

  let since = APART;
  let [lit, litSince] = [Math.floor(dice() * windows.length), 0];
  let full: Push["full"] = null;
  let from: Side = dice() < 0.5 ? "left" : "right";
  const other = () => {
    from = from === "left" ? "right" : "left";
  };
  let blue = blueOf(first);

  const throws = (big: boolean) => {
    const at = coming.findIndex((c) => c.big === big);
    const [own] = at < 0 ? [] : coming.splice(at, 1);
    if (!own) return false;
    const faceDown = own.kind === "card" && machine === "chips" && dice() < 0.3;
    table.dispense({ from, kind: own.kind, tag: own.tag, faceDown });
    return true;
  };
  const tells = () => {
    for (const [value, count] of outs.entries()) {
      const n = Math.min(count, AT_ONCE);
      if (n > 0 && say(outOf(value, n), 0)) outs[value] = count - n;
    }
  };

  const push: Push = {
    table,
    slotAt: (ago = 0) => Math.sin(((steps - ago) / SWEEP) * Math.PI * 2) * reach,
    get next() {
      return since > 5 ? chipAt(machine, seed, 1, dropped) : null;
    },
    get lamps() {
      return Math.min(METER, view.lit / EACH);
    },
    get full() {
      return full;
    },
    get lit() {
      return lit;
    },
    drop() {
      if (since < APART || !say(DROP, view.price)) return false;
      since = 0;
      table.drop(push.slotAt(), chipAt(machine, seed, 1, dropped++));
      return true;
    },
    hears(next) {
      view = next;
      for (const t of view.lies) {
        if (t[2] <= nr) continue;
        nr = t[2];
        coming.push({ kind: kindOf(machine, t[1]), tag: tagOf(t), big: t[3] === 1 });
      }
      for (; gave < view.gave; gave++) {
        coming.push({ kind: "chip", tag: chipAt(machine, seed, 2, gave), big: false });
      }
    },
    step() {
      const news: News[] = [];
      steps++;
      since++;
      table.step();
      for (const { x } of table.through) {
        if (windows.findIndex((w) => x >= w.from && x < w.to) !== lit) continue;
        say(WINDOW, 0);
        news.push("window");
        litSince = STAYS;
      }
      for (const { what, kind, tag } of table.fallen) {
        if (kind === "chip") {
          if (what === "front") outs[tag] = (outs[tag] ?? 0) + 1;
          continue;
        }
        news.push(what === "front" ? "thing" : "lost");
        say((what === "front" ? WON : LOST) + placeOf(tag), 0);
      }
      if (steps % TELLS === 0) tells();
      if (++litSince > STAYS) {
        // Another one, never the same.
        lit = (lit + 1 + Math.floor(dice() * (windows.length - 1))) % windows.length;
        litSince = 0;
      }

      // The half moon was full: everything is on, then the light runs to one side, and there it comes.
      if (full && ++full.steps >= ALL_ON + RUNS) {
        full = null;
        if (throws(true)) other();
      }
      if (view.full > fulls && !full) {
        fulls++;
        full = { steps: 0, from };
        news.push("full");
      }
      const now = blueOf(view);
      if (now > blue) news.push("blue");
      blue = now;
      // What came for a blue lamp, one after the other. All of one lamp come from one side.
      if (!full && steps % 8 === 0 && throws(false) && !coming.some((c) => !c.big)) other();
      return news;
    },
    keep: () => ({ bytes: table.save(), dropped, gave, full: fulls, nr, steps, outs: [...outs] }),
  };
  return push;
}
const blueOf = ({ lit }: PusherView): number => BLUE.filter((n) => lit >= n * EACH).length;
