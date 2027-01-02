/**
 * What grows in a part of the jungle. **Every plant has a cell of its own in a grid,** and only the dice of that cell say whether it is there
 * and where. So nobody ever has to ask what grows next to it, it makes no difference which part comes first, and a big part has the very
 * same plants as the small ones in it.
 *
 * The one thing that looks further is the giants: nothing thick stands between their roots. A giant follows from its own cell too, so
 * whoever stands close by works it out again.
 */
import type { Land } from "../land";
import { PLANT, sizeOf } from "../plants";
import { dieOf, type JunglePlan, liesAt, type Region, regionAt, type Spot } from "./plan";

/** Metres from one side of a cell to the other, for each layer of the forest. They do not have to fit in a square. */
const [GIANTS, TREES, LOW, FLOOR] = [74, 7.2, 3.4, 3.1];
/** One in so many giants is in flower. */
const BLOOM = 7;
/** Metres that the edge of the forest creeps out over the beach. */
const CREEPS = 4.5;
/** Kinds of forest are so big that a few metres make no difference: it is asked once for every so many metres. */
const ASKS = 16;

export type Plant = (kind: number, x: number, y: number, dice: number) => void;
/** A square part of the land: its corner, and metres to a side. */
export interface Part {
  readonly x: number;
  readonly y: number;
  readonly size: number;
}
interface Giant {
  kind: number;
  x: number;
  y: number;
  dice: number;
  trunk: number;
}

/** The giant in this cell. Null: there is none. */
function giantIn(land: Land, plan: JunglePlan, i: number, j: number): Giant | null {
  const die = (k: number) => dieOf(land.seed, 20 + k, i, j);
  const [x, y] = [(i + 0.2 + die(1) * 0.6) * GIANTS, (j + 0.2 + die(2) * 0.6) * GIANTS];
  const region = regionAt(land.seed, x, y);
  const often = region === "giants" ? 1 : region === "high" ? 0.55 : 0.2;
  if (die(0) > often) return null;
  const { soil, river, inland } = liesAt(land, plan, x, y);
  if ((soil !== "jungle" && soil !== "dense") || river < 9 || inland < 9) return null;
  // In a forest of giants the big ones are the biggest.
  const dice = region === "giants" ? 0.45 + die(3) * 0.55 : die(3) * 0.8;
  const kind = Math.floor(die(4) * BLOOM) === 0 ? PLANT.bloom : PLANT.giant;
  return { kind, x, y, dice, trunk: sizeOf(kind, dice).trunk };
}
/** Every giant in this part, and those this close to it. */
export function giantsBy(
  land: Land,
  plan: JunglePlan,
  { x, y, size }: Part,
  more: number,
): Giant[] {
  const out: Giant[] = [];
  const cell = (v: number) => Math.floor(v / GIANTS);
  for (let i = cell(x - more); i <= cell(x + size + more); i++) {
    for (let j = cell(y - more); j <= cell(y + size + more); j++) {
      const giant = giantIn(land, plan, i, j);
      if (giant) out.push(giant);
    }
  }
  return out;
}
const isIn = ({ x, y, size }: Part, px: number, py: number) =>
  px >= x && px < x + size && py >= y && py < y + size;

/** Goes over the cells of a grid that have something in this part. A cell on its edge belongs to both, and each keeps what is in it. */
function cells(
  land: Land,
  plan: JunglePlan,
  part: Part,
  { size, channel }: { size: number; channel: number },
  each: (spot: Spot, x: number, y: number, die: (k: number) => number) => void,
) {
  for (let j = Math.floor(part.y / size); j * size < part.y + part.size; j++) {
    for (let i = Math.floor(part.x / size); i * size < part.x + part.size; i++) {
      const die = (k: number) => dieOf(land.seed, channel + k, i, j);
      const [x, y] = [(i + 0.1 + die(0) * 0.8) * size, (j + 0.1 + die(1) * 0.8) * size];
      if (!isIn(part, x, y)) continue;
      const spot = liesAt(land, plan, x, y);
      if (spot.soil && spot.soil !== "shallow" && spot.soil !== "river") each(spot, x, y, die);
    }
  }
}
/** The kind of forest at a spot. By squares on whole steps, so every part says the same. */
function regions({ seed }: Land): (x: number, y: number) => Region {
  const known = new Map<number, Region>();
  return (x, y) => {
    const [i, j] = [Math.floor(x / ASKS), Math.floor(y / ASKS)];
    const key = (i + 4096) * 8192 + j + 4096;
    let own = known.get(key);
    if (!own) {
      own = regionAt(seed, (i + 0.5) * ASKS, (j + 0.5) * ASKS);
      known.set(key, own);
    }
    return own;
  };
}

/** Which tree grows there, if any. */
function treeOn({ soil, inland }: Spot, region: Region, roll: number, pick: number): number | null {
  const isPalms = region === "palms";
  // Single palms, and more of them close to the forest.
  if (soil === "sand") return roll < (inland > -7 ? 0.2 : 0.07) ? PLANT.beachpalm : null;
  if (soil === "flooded") {
    if (roll > 0.62) return null;
    return pick < 0.3 ? PLANT.palm : pick < 0.66 ? PLANT.slim : PLANT.tree;
  }
  if (soil !== "jungle" && soil !== "dense") return null;
  if (region === "bamboo") {
    // Culms in clumps, with a tree here and there.
    if (pick < 0.07) return PLANT.tree;
    return roll < (soil === "dense" ? 0.97 : 0.9) ? PLANT.bamboo : null;
  }
  if (soil === "jungle") {
    if (roll > (region === "giants" ? 0.72 : 0.93)) return null;
    // The wind keeps it low behind a beach.
    if (inland < 14) return pick < 0.35 ? PLANT.palm : PLANT.slim;
    if (isPalms) return pick < 0.62 ? PLANT.palm : pick < 0.8 ? PLANT.slim : PLANT.tree;
    return pick < 0.1 ? PLANT.palm : pick < 0.24 ? PLANT.slim : PLANT.tree;
  }
  // Where a big one fell there is light, and there all of this could grow. So it is lower, and you see it from above.
  if (roll > 0.5) return null;
  return pick < (isPalms ? 0.66 : 0.26) ? PLANT.palm : pick < 0.8 ? PLANT.slim : PLANT.tree;
}

/** All that has a trunk. */
export function trees(land: Land, plan: JunglePlan, part: Part, plant: Plant) {
  const giants = giantsBy(land, plan, part, 12);
  const regionOn = regions(land);
  for (const g of giants) if (isIn(part, g.x, g.y)) plant(g.kind, g.x, g.y, g.dice);
  cells(land, plan, part, { size: TREES, channel: 30 }, (spot, x, y, die) => {
    const kind = treeOn(spot, regionOn(x, y), die(2), die(3));
    if (kind === null || spot.river < 4) return;
    const isBetween = (g: Giant) => {
      const [dx, dy, room] = [g.x - x, g.y - y, g.trunk * 2.3 + 1.5];
      return dx * dx + dy * dy < room * room;
    };
    if (giants.some(isBetween)) return;
    plant(kind, x, y, die(4));
  });
}

/** What you walk through, and would hide in. */
export function bushes(land: Land, plan: JunglePlan, part: Part, plant: Plant) {
  const regionOn = regions(land);
  cells(land, plan, part, { size: LOW, channel: 40 }, ({ soil, river, inland }, x, y, die) => {
    const [roll, pick] = [die(2), die(3)];
    // The edge of the forest is a green wall, and it creeps out over the sand.
    const isEdge = inland > -CREEPS * die(5) && inland < 5;
    if (isEdge && soil !== "mud") {
      if (roll < 0.85) plant(pick < 0.5 ? PLANT.tangle : PLANT.bush, x, y, die(4));
    } else if (soil === "jungle") {
      // Under giants it is dark, and little grows.
      const often = regionOn(x, y) === "giants" ? 0.14 : 0.3;
      if (roll < often) plant(pick < 0.45 ? PLANT.bigleaf : PLANT.bush, x, y, die(4));
    } else if (soil === "dense" && roll < 0.96) {
      plant(pick < 0.72 ? PLANT.tangle : pick < 0.86 ? PLANT.bigleaf : PLANT.bush, x, y, die(4));
    } else if (soil === "flooded" && roll < 0.16) {
      plant(pick < 0.7 ? PLANT.bigleaf : PLANT.bush, x, y, die(4));
    } else if (soil === "mud" && roll < 0.5 && river > 0.6) {
      plant(pick < 0.6 ? PLANT.bigleaf : PLANT.bush, x, y, die(4));
    }
  });
}
/** What is so small that you only see it from close by. */
export function ferns(land: Land, plan: JunglePlan, part: Part, plant: Plant) {
  const often: Partial<Record<string, number>> = {
    jungle: 0.66,
    dense: 0.3,
    mud: 0.4,
    flooded: 0.05,
  };
  cells(land, plan, part, { size: FLOOR, channel: 50 }, ({ soil }, x, y, die) => {
    if (die(2) < (often[soil ?? ""] ?? 0)) plant(PLANT.fern, x, y, die(4));
  });
}
