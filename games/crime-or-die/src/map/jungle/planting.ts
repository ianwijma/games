/**
 * What grows in one square of the jungle. **Every plant has a cell of its own in a grid,** and only the dice of that cell say whether it is
 * there and where. So a square never has to ask what grows in the one beside it, and it makes no difference which one comes first.
 *
 * The one thing that looks further is the giants: nothing thick stands between their roots. A giant follows from its own cell too, so
 * whoever stands close by works it out again.
 */
import type { Land, Square } from "../land";
import { SQUARE } from "../land";
import { PLANT, sizeOf } from "../plants";
import { BY_RIVER, dieOf, type JunglePlan, liesAt, type Reach, riverBy, type Spot } from "./plan";

/** Metres from one side of a cell to the other, for each layer of the forest. They do not have to fit in a square. */
const [GIANTS, TREES, LOW, FLOOR] = [74, 7.2, 3.4, 3.1];
/** One in so many giants is in flower. */
const BLOOM = 7;
/** Metres that the edge of the forest creeps out over the beach. */
const CREEPS = 4.5;

export type Plant = (kind: number, x: number, y: number, dice: number) => void;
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
  if (die(0) > 0.72) return null;
  const [x, y] = [(i + 0.2 + die(1) * 0.6) * GIANTS, (j + 0.2 + die(2) * 0.6) * GIANTS];
  const { soil, river, inland } = liesAt(land, plan, x, y);
  if ((soil !== "jungle" && soil !== "dense") || river < 9 || inland < 9) return null;
  const dice = die(3);
  const kind = Math.floor(die(4) * BLOOM) === 0 ? PLANT.bloom : PLANT.giant;
  return { kind, x, y, dice, trunk: sizeOf(kind, dice).trunk };
}
/** Every giant that is this close to the square, by their cells. */
function giantsBy(land: Land, plan: JunglePlan, at: Square, more: number): Giant[] {
  const out: Giant[] = [];
  const cell = (v: number) => Math.floor(v / GIANTS);
  for (let i = cell(at.i * SQUARE - more); i <= cell((at.i + 1) * SQUARE + more); i++) {
    for (let j = cell(at.j * SQUARE - more); j <= cell((at.j + 1) * SQUARE + more); j++) {
      const giant = giantIn(land, plan, i, j);
      if (giant) out.push(giant);
    }
  }
  return out;
}

const riverAt = (plan: JunglePlan, { i, j }: Square): Reach => {
  const [x, y] = [i * SQUARE, j * SQUARE];
  return riverBy(plan, [x, y, x + SQUARE, y + SQUARE], BY_RIVER);
};
/** Goes over the cells of a grid that have something in this square. A cell on the edge belongs to both, and each keeps what is in it. */
function cells(
  land: Land,
  plan: JunglePlan,
  at: Square,
  near: Reach,
  { size, channel }: { size: number; channel: number },
  each: (spot: Spot, x: number, y: number, die: (k: number) => number) => void,
) {
  const [x0, y0] = [at.i * SQUARE, at.j * SQUARE];
  for (let j = Math.floor(y0 / size); j * size < y0 + SQUARE; j++) {
    for (let i = Math.floor(x0 / size); i * size < x0 + SQUARE; i++) {
      const die = (k: number) => dieOf(land.seed, channel + k, i, j);
      const [x, y] = [(i + 0.1 + die(0) * 0.8) * size, (j + 0.1 + die(1) * 0.8) * size];
      if (x < x0 || x >= x0 + SQUARE || y < y0 || y >= y0 + SQUARE) continue;
      const spot = liesAt(land, plan, x, y, near);
      if (spot.soil && spot.soil !== "shallow" && spot.soil !== "river") each(spot, x, y, die);
    }
  }
}

/** Which tree grows there, if any. */
function treeOn({ soil, inland }: Spot, roll: number, pick: number): number | null {
  // Single palms, and more of them close to the forest.
  if (soil === "sand") return roll < (inland > -7 ? 0.2 : 0.07) ? PLANT.beachpalm : null;
  if (soil === "jungle") {
    if (roll > 0.93) return null;
    // The wind keeps it low behind a beach.
    if (inland < 14) return pick < 0.35 ? PLANT.palm : PLANT.slim;
    return pick < 0.1 ? PLANT.palm : pick < 0.24 ? PLANT.slim : PLANT.tree;
  }
  // Where a big one fell there is light, and there all of this could grow. So it is lower, and you see it from above.
  if (soil === "dense") {
    if (roll > 0.5) return null;
    return pick < 0.26 ? PLANT.palm : pick < 0.8 ? PLANT.slim : PLANT.tree;
  }
  return null;
}

/** All that has a trunk. */
export function trees(land: Land, plan: JunglePlan, at: Square, plant: Plant) {
  const giants = giantsBy(land, plan, at, 12);
  const isHere = ({ x, y }: Giant) =>
    Math.floor(x / SQUARE) === at.i && Math.floor(y / SQUARE) === at.j;
  for (const g of giants) if (isHere(g)) plant(g.kind, g.x, g.y, g.dice);
  cells(land, plan, at, riverAt(plan, at), { size: TREES, channel: 30 }, (spot, x, y, die) => {
    const kind = treeOn(spot, die(2), die(3));
    if (kind === null || spot.river < 4) return;
    // Nothing stands between the roots of a giant.
    const isBetween = (g: Giant) => {
      const [dx, dy, room] = [g.x - x, g.y - y, g.trunk * 2.3 + 1.5];
      return dx * dx + dy * dy < room * room;
    };
    if (giants.some(isBetween)) return;
    plant(kind, x, y, die(4));
  });
}

/** All that you walk through. */
export function low(land: Land, plan: JunglePlan, at: Square, plant: Plant) {
  const near = riverAt(plan, at);
  cells(land, plan, at, near, { size: LOW, channel: 40 }, ({ soil, river, inland }, x, y, die) => {
    const [roll, pick] = [die(2), die(3)];
    // The edge of the forest is a green wall, and it creeps out over the sand.
    const isEdge = inland > -CREEPS * die(5) && inland < 5;
    if (isEdge && soil !== "mud") {
      if (roll < 0.85) plant(pick < 0.5 ? PLANT.tangle : PLANT.bush, x, y, die(4));
    } else if (soil === "jungle" && roll < 0.3) {
      plant(pick < 0.45 ? PLANT.bigleaf : PLANT.bush, x, y, die(4));
    } else if (soil === "dense" && roll < 0.96) {
      plant(pick < 0.72 ? PLANT.tangle : pick < 0.86 ? PLANT.bigleaf : PLANT.bush, x, y, die(4));
    } else if (soil === "mud" && roll < 0.5 && river > 0.6) {
      plant(pick < 0.6 ? PLANT.bigleaf : PLANT.bush, x, y, die(4));
    }
  });
  cells(land, plan, at, near, { size: FLOOR, channel: 50 }, ({ soil }, x, y, die) => {
    const often = soil === "jungle" ? 0.66 : soil === "dense" ? 0.3 : soil === "mud" ? 0.4 : 0;
    if (die(2) < often) plant(PLANT.fern, x, y, die(4));
  });
}
