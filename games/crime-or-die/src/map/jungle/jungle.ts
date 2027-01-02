/**
 * The jungle, as a land beside the city: what that is stands in `map/land.ts`, and how this one works in `docs/crime-or-die/lands.md`. Its
 * plan is in `plan.ts`, what lies flat in `flat.ts`, and what grows there in `planting.ts`.
 *
 * **Not in a release yet.** `landsOf` in `map/lands.ts` has it in a test build only, and there it lies in every world from the beginning.
 */
import { type Land, type LandMaker, type LandPart, SQUARE } from "../land";
import { GRAIN } from "../middle";
import { hash } from "../num";
import { sizeOf } from "../plants";
import type { City } from "../types";
import { groundOf } from "./flat";
import { CELLS, HALF } from "./net";
import { type JunglePlan, liesAt, planOf } from "./plan";
import { bushes, ferns, type Plant, trees } from "./planting";

/** What it is called, for ever. `scripts/check-test-tools.mjs` looks for it: a release may not have it. */
export const JUNGLE = "jungle-of-crime-or-die";
/** Metres of open sea between the last island of the city and its beach. */
const BETWEEN = 2500;
/** No beach lies further from its middle than this, and behind the shallow water there has to be open sea: see `reach` in `map/land.ts`. */
const [COAST, REACH] = [8170, 8380];
/**
 * How much there is in a piece of each level, of the plants. Bushes are some pixels wide up to the second one, and from the fourth on even
 * a crown is not: then the card paints them.
 */
const GROWS: readonly (readonly ((
  land: Land,
  plan: JunglePlan,
  part: Parameters<typeof trees>[2],
  plant: Plant,
) => void)[])[] = [[trees, bushes, ferns], [trees, bushes], [trees]];
const BARE = { plants: new Float32Array(0), plantKind: new Uint8Array(0) };
/** Squares of 128 m up to those of 8 km. */
const LEVELS = 7;

/** Where it lies for this city: to the east, and further out for a wider city. It follows from the seed of the city. */
export function jungleBy({ islands, thingSeed }: Pick<City, "islands" | "thingSeed">): Land {
  let east = 0;
  for (const { shore } of islands) {
    for (let k = 0; k < shore.length; k += 2) east = Math.max(east, shore[k] as number);
  }
  // Up to the next step of the grid of middles, so there is never less sea than that.
  const x = Math.ceil((east + BETWEEN + COAST) / GRAIN) * GRAIN;
  return { key: JUNGLE, seed: hash(thingSeed, 7, 0, 0), middle: { x, y: 0 }, reach: REACH };
}

export const jungleMaker: LandMaker<JunglePlan> = {
  levels: LEVELS,
  plan: planOf,
  soil: (land, plan, x, y) => liesAt(land, plan, x, y).soil,

  /** All of it on the net of the plan. You see it from so far away, or for a moment where a piece is not ready. */
  far(land, plan): LandPart {
    const own = groundOf(land, plan, [-HALF, -HALF], { size: HALF * 2, many: CELLS, roofed: true });
    return { from: land.middle, ...own, ...BARE };
  },

  flat(land, plan, { level, i, j }): LandPart {
    const size = SQUARE * (1 << level);
    // A map shows a big square as small as a phone is, and there every corner of its coast counts.
    const many = level > 3 ? 64 : 32;
    const own = groundOf(land, plan, [i * size, j * size], {
      ...{ size, many, roofed: true, isMap: true },
    });
    return { from: land.middle, ...own, ...BARE };
  },

  /** One middle for all pieces: that is exact to a millimetre, and no pattern of the ground ends where a piece does. */
  piece(land, plan, { level, i, j }): LandPart {
    const size = SQUARE * (1 << level);
    const [x, y] = [i * size, j * size];
    const grows = GROWS[level];
    // With only the trees in it you would look at the floor between them, and that is not what is there.
    const ground = groundOf(land, plan, [x, y], { size, roofed: level >= GROWS.length - 1 });
    const [plants, kinds]: [number[], number[]] = [[], []];
    for (const grow of grows ?? []) {
      grow(land, plan, { x, y, size }, (kind, px, py, dice) => {
        plants.push(px, py, dice);
        kinds.push(kind);
      });
    }
    return {
      ...{ from: land.middle, ...ground },
      ...{ plants: Float32Array.from(plants), plantKind: Uint8Array.from(kinds) },
    };
  },

  trunks(land, plan, { i, j }) {
    const out: number[] = [];
    trees(land, plan, { x: i * SQUARE, y: j * SQUARE, size: SQUARE }, (kind, x, y, dice) => {
      // 32 bits, as what is drawn: so nobody walks into a tree half a millimetre beside the one they see.
      const { trunk, high } = sizeOf(kind, Math.fround(dice));
      out.push(Math.fround(x), Math.fround(y), trunk, high);
    });
    return Float64Array.from(out);
  },
};
