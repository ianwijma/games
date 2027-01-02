/**
 * A small land 302.4 km east of the city, to try whether the game still works that far away: grass with one hill, a beach, termite mounds
 * and dead trees. **Only in a test build,** and it goes when there is a real land. It is also the example of a `LandMaker`: see `map/land.ts`.
 *
 * It is not in the world from the beginning, as a real land is, so a page knows it from its own press on the button. Loaded again there, or
 * brought there by somebody else? Then it is sea for that page until they press it too.
 */
import {
  type Land,
  type LandMaker,
  type LandPart,
  type LandPlan,
  SOILS,
  SQUARE,
} from "../map/land";
import { GRAIN, type Middle, middleBy } from "../map/middle";
import { atan2, clamp, cos, hash, sin, TAU, unit } from "../map/num";
import { SPOT } from "../map/types";

export const TEST_LAND: Land = {
  ...{ key: "test", seed: 726 },
  ...{ middle: { x: 360 * GRAIN, y: 0 }, reach: 880 },
};

/** The button that brings somebody there. `scripts/check-test-tools.mjs` looks for these words: a release may not have them. */
export const TO_TEST_LAND = "Test land, 302 km away";

interface TestPlan extends LandPlan {
  /** Metres from the middle to the water line, all round in equal turns. */
  readonly edge: Float64Array;
}

/** Points of the water line. */
const POINTS = 120;
/** From this part of the way to the water on it is beach, and so many metres out it is shallow. */
const [BEACH, SHALLOW] = [0.9, 90];
/** The hill: its middle, how far it reaches and how high it is. And metres between two heights. */
const HILL = { x: 90, y: -60, reach: 260, high: 22, cell: 16 };
const soilOf = (name: (typeof SOILS)[number]) => SOILS.indexOf(name);

/** How far a spot is on the way from the middle to the water line: 1 is right on it. And metres from the middle. */
function wayOut({ edge }: TestPlan, x: number, y: number): { part: number; far: number } {
  const far = Math.sqrt(x * x + y * y);
  const turn = ((atan2(y, x) / TAU + 1) % 1) * POINTS;
  const k = Math.min(POINTS - 1, Math.floor(turn));
  const at = (n: number): [number, number] => {
    const [angle, r] = [(n / POINTS) * TAU, edge[n % POINTS] as number];
    return [cos(angle) * r, sin(angle) * r];
  };
  const [[ax, ay], [bx, by]] = [at(k), at(k + 1)];
  const [ex, ey] = [bx - ax, by - ay];
  // The line from the middle through the spot meets the edge between two points.
  return { part: (x * ey - y * ex) / (ax * ey - ay * ex), far };
}

/** Collects what is in a part, in places that count from the middle of the land. */
class Builder {
  private readonly ground: number[] = [];
  private readonly soil: number[] = [];
  private readonly clear: number[] = [];
  private readonly spots: number[] = [];
  private readonly kinds: number[] = [];
  constructor(
    private readonly land: Land,
    private readonly from: Middle,
  ) {}
  private at(x: number, y: number): [number, number] {
    const { middle } = this.land;
    return [middle.x - this.from.x + x, middle.y - this.from.y + y];
  }
  quad(corners: [x: number, y: number, clear: number][], soil: number) {
    for (const order of [
      [0, 1, 2],
      [0, 2, 3],
    ]) {
      this.soil.push(soil);
      for (const k of order) {
        const [x, y, clear] = corners[k] as [number, number, number];
        this.ground.push(...this.at(x, y));
        this.clear.push(clear);
      }
    }
  }
  thing(x: number, y: number, angle: number, kind: number) {
    this.kinds.push(kind);
    this.spots.push(...this.at(x, y), cos(angle), sin(angle), 0);
  }
  done(): LandPart {
    return {
      from: this.from,
      ground: Float32Array.from(this.ground),
      soil: Uint8Array.from(this.soil),
      clear: Uint8Array.from(this.clear),
      spots: Float32Array.from(this.spots),
      spotKind: Uint8Array.from(this.kinds),
      ...{ plants: new Float32Array(0), plantKind: new Uint8Array(0) },
    };
  }
}

export const testMaker: LandMaker<TestPlan> = {
  plan({ seed }) {
    const edge = new Float64Array(POINTS);
    const shore = new Float64Array(POINTS * 2);
    const dice = (k: number) => unit(hash(seed, 1, k, 0)) * TAU;
    for (let k = 0; k < POINTS; k++) {
      const a = (k / POINTS) * TAU;
      const r =
        540 + 90 * sin(2 * a + dice(1)) + 45 * sin(3 * a + dice(2)) + 20 * sin(7 * a + dice(3));
      [edge[k], shore[k * 2], shore[k * 2 + 1]] = [r, cos(a) * r, sin(a) * r];
    }
    const { x, y, reach, high, cell } = HILL;
    const wide = Math.ceil((2 * reach) / cell) + 3;
    const [x0, y0] = [x - reach - cell, y - reach - cell];
    const up = new Float32Array(wide * wide);
    for (let j = 0; j < wide; j++) {
      for (let i = 0; i < wide; i++) {
        const [dx, dy] = [x0 + i * cell - x, y0 + j * cell - y];
        const t = clamp(1 - Math.sqrt(dx * dx + dy * dy) / reach, 0, 1);
        up[j * wide + i] = high * t * t * (3 - 2 * t);
      }
    }
    return { edge, shores: [shore], hills: { x: x0, y: y0, cell, wide, high: wide, up } };
  },

  soil(_, plan, x, y) {
    const { part, far } = wayOut(plan, x, y);
    if (part <= 1) return part > BEACH ? "sand" : "grass";
    return far - far / part < SHALLOW ? "shallow" : null;
  },

  far(land, { edge }, metres) {
    const out = new Builder(land, land.middle);
    const spot = (k: number, part: number, more: number): [number, number] => {
      const [a, r] = [(k / POINTS) * TAU, (edge[k % POINTS] as number) * part + more];
      return [cos(a) * r, sin(a) * r];
    };
    /** A ring, from one line round the land to the next one. */
    const ring = (
      [p, m, c]: [part: number, more: number, clear: number],
      [q, n, d]: [part: number, more: number, clear: number],
      soil: number,
    ) => {
      for (let k = 0; k < POINTS; k++) {
        const near: [number, number, number][] = [
          [...spot(k, p, m), c],
          [...spot(k + 1, p, m), c],
        ];
        out.quad([...near, [...spot(k + 1, q, n), d], [...spot(k, q, n), d]], soil);
      }
    };
    ring([1, 0, 215], [1, 25, 90], soilOf("shallow"));
    ring([1, 25, 90], [1, SHALLOW, 0], soilOf("shallow"));
    // The ground goes over the hill, so from close by it needs more corners.
    const rings = metres >= 4 ? 3 : 18;
    for (let k = 0; k < rings; k++) {
      const [p, q] = [(k / rings) * BEACH, ((k + 1) / rings) * BEACH];
      ring([p, 0, 255], [q, 0, 255], soilOf("grass"));
    }
    ring([BEACH, 0, 255], [1, 0, 255], soilOf("sand"));
    return out.done();
  },

  piece(land, plan, { level, i, j }) {
    const size = SQUARE * 2 ** level;
    const [x0, y0] = [i * size, j * size];
    const { middle, seed } = land;
    const out = new Builder(land, middleBy(middle.x + x0 + size / 2, middle.y + y0 + size / 2));
    // From further away nobody sees any of it.
    for (let k = 0; level === 0 && k < 12; k++) {
      const dice = (n: number) => unit(hash(hash(seed, 2, i, j), k, n, 0));
      const [x, y] = [x0 + dice(1) * size, y0 + dice(2) * size];
      const soil = this.soil(land, plan, x, y);
      if (soil !== "grass" && soil !== "sand") continue;
      const isTree = soil === "grass" && dice(3) < 0.5;
      if (!isTree) {
        const r = 1.6 + dice(4);
        const corner = (n: number): [number, number, number] => {
          const a = (n / 4 + dice(5)) * TAU;
          return [x + cos(a) * r, y + sin(a) * r, 255];
        };
        out.quad([corner(0), corner(1), corner(2), corner(3)], soilOf("rock"));
      }
      out.thing(x, y, dice(6) * TAU, isTree ? SPOT.deadtree : SPOT.termite);
    }
    return out.done();
  },
};
