/**
 * The jungle, as a land beside the city: what that is stands in `map/land.ts`, and how this one works in `docs/crime-or-die/lands.md`. Its
 * plan is in `plan.ts`, and what grows there in `planting.ts`.
 *
 * **Not in a release yet.** `landsOf` in `map/lands.ts` has it in a test build only, and there it lies in every world from the beginning.
 */
import { type Land, type LandMaker, type LandPart, SOILS, type Soil, SQUARE } from "../land";
import { GRAIN, middleBy } from "../middle";
import { cos, hash, sin, TAU } from "../num";
import { sizeOf } from "../plants";
import type { City } from "../types";
import { BANK, beachAt, type JunglePlan, liesAt, POINTS, planOf, SHALLOW } from "./plan";
import { low, trees } from "./planting";

/** What it is called, for ever. `scripts/check-test-tools.mjs` looks for it: a release may not have it. */
export const JUNGLE = "jungle-of-crime-or-die";
/** Metres from its middle to the water line, about. And of open sea between the last island of the city and its beach. */
const [SIZE, BETWEEN] = [360, 2500];
/** The coast goes in and out by so much at most, and behind the shallow water there has to be open sea: see `reach` in `map/land.ts`. */
const REACH = Math.ceil(SIZE * 1.23) + SHALLOW + 110;

/** Where it lies for this city: to the east, and further out for a wider city. It follows from the seed of the city. */
export function jungleBy({ islands, thingSeed }: Pick<City, "islands" | "thingSeed">): Land {
  let east = 0;
  for (const { shore } of islands) {
    for (let k = 0; k < shore.length; k += 2) east = Math.max(east, shore[k] as number);
  }
  // Up to the next step of the grid of middles, so there is never less sea than that.
  const x = Math.ceil((east + BETWEEN + SIZE * 1.23) / GRAIN) * GRAIN;
  return { key: JUNGLE, seed: hash(thingSeed, 7, 0, 0), middle: { x, y: 0 }, reach: REACH };
}

const numberOf = (soil: Soil) => SOILS.indexOf(soil);

type Corner = readonly [x: number, y: number, clear: number];
/** Collects what lies flat. What comes later lies on top. */
class Flat {
  readonly ground: number[] = [];
  readonly soil: number[] = [];
  readonly clear: number[] = [];
  quad(a: Corner, b: Corner, c: Corner, d: Corner, soil: number) {
    for (const three of [
      [a, b, c],
      [a, c, d],
    ]) {
      this.soil.push(soil);
      for (const [x, y, clear] of three) {
        this.ground.push(x, y);
        this.clear.push(clear);
      }
    }
  }
}

/** A band along the river, so many metres wider than the water on each side. */
function band(out: Flat, { river }: JunglePlan, more: number, soil: number) {
  const points = river.length / 3;
  const at = (k: number, n: number) =>
    river[Math.min(points - 1, Math.max(0, k)) * 3 + n] as number;
  const side = (k: number, s: number): Corner => {
    const [dx, dy] = [at(k + 1, 0) - at(k - 1, 0), at(k + 1, 1) - at(k - 1, 1)];
    const long = Math.sqrt(dx * dx + dy * dy) || 1;
    const half = (at(k, 2) + more) * s;
    // It runs out into the shallow water, and is gone there.
    const clear = k >= points - 1 ? 0 : k >= points - 3 ? 150 : 255;
    return [at(k, 0) - (dy / long) * half, at(k, 1) + (dx / long) * half, clear];
  };
  for (let k = 0; k + 1 < points; k++) {
    out.quad(side(k, -1), side(k + 1, -1), side(k + 1, 1), side(k, 1), soil);
  }
  // It begins round.
  const [x, y, r] = [at(0, 0), at(0, 1), at(0, 2) + more];
  for (let k = 0; k < 12; k++) {
    const on = (n: number): Corner => [
      x + cos((n / 12) * TAU) * r,
      y + sin((n / 12) * TAU) * r,
      255,
    ];
    out.quad([x, y, 255], on(k), on(k + 0.5), on(k + 1), soil);
  }
}

const NOTHING = { spots: new Float32Array(0), spotKind: new Uint8Array(0) };
const NO_PLANTS = { plants: new Float32Array(0), plantKind: new Uint8Array(0) };

export const jungleMaker: LandMaker<JunglePlan> = {
  plan: (land) => planOf(land, SIZE),

  soil: (land, plan, x, y) => liesAt(land, plan, x, y).soil,

  /** All that lies flat. The pieces bring what stands on it. */
  far(land, plan): LandPart {
    const out = new Flat();
    const { edge } = plan;
    /** Right round the land, so many metres further out than the water line. */
    const line = (k: number, more: (turn: number) => number, clear: number): Corner => {
      const turn = (k % POINTS) / POINTS;
      const r = Math.max(0, (edge[k % POINTS] as number) + more(turn));
      return [cos(turn * TAU) * r, sin(turn * TAU) * r, clear];
    };
    const ring = (
      [near, c]: [(turn: number) => number, number],
      [far, d]: [(turn: number) => number, number],
      soil: Soil,
    ) => {
      for (let k = 0; k < POINTS; k++) {
        const own = numberOf(soil);
        out.quad(line(k, near, c), line(k + 1, near, c), line(k + 1, far, d), line(k, far, d), own);
      }
    };
    const beach = (turn: number) => -beachAt(land.seed, turn);
    ring([() => 0, 215], [() => 25, 90], "shallow");
    ring([() => 25, 90], [() => SHALLOW, 0], "shallow");
    ring([beach, 255], [() => 0, 255], "sand");
    ring([() => -Infinity, 255], [beach, 255], "jungle");
    band(out, plan, BANK, numberOf("mud"));
    band(out, plan, 0, numberOf("river"));
    return {
      ...{ from: land.middle, ground: Float32Array.from(out.ground) },
      ...{ soil: Uint8Array.from(out.soil), clear: Uint8Array.from(out.clear) },
      ...NOTHING,
      ...NO_PLANTS,
    };
  },

  piece(land, plan, at): LandPart {
    const { middle } = land;
    const [x, y] = [(at.i + 0.5) * SQUARE, (at.j + 0.5) * SQUARE];
    const from = middleBy(middle.x + x, middle.y + y);
    const [ox, oy] = [middle.x - from.x, middle.y - from.y];
    const [plants, kinds]: [number[], number[]] = [[], []];
    const plant = (kind: number, px: number, py: number, dice: number) => {
      plants.push(px + ox, py + oy, dice);
      kinds.push(kind);
    };
    // From further away nobody sees any of it.
    if (at.level === 0) {
      trees(land, plan, at, plant);
      low(land, plan, at, plant);
    }
    return {
      ...{ from, ground: new Float32Array(0), soil: new Uint8Array(0), clear: new Uint8Array(0) },
      ...NOTHING,
      ...{ plants: Float32Array.from(plants), plantKind: Uint8Array.from(kinds) },
    };
  },

  trunks(land, plan, at) {
    const out: number[] = [];
    trees(land, plan, at, (kind, x, y, dice) => out.push(x, y, sizeOf(kind, dice).trunk));
    return Float64Array.from(out);
  },
};
