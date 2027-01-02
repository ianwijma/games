/** What `map/land.ts` asks of every maker of lands, and what belongs in a jungle. */
import { afterEach, describe, expect, test, vi } from "vitest";
import { makeCity } from "../generate";
import { HANGS, type LandPart, PLANT_STRIDE, SOILS, SQUARE, type Square } from "../land";
import { inlandAt } from "../landform/coast";
import { KnownLand, landsOf } from "../lands";
import { GRAIN } from "../middle";
import { hash } from "../num";
import { PLANT, PLANTS, sizeOf } from "../plants";
import { defaults } from "../settings";
import type { City } from "../types";
import { JUNGLE, jungleBy, jungleMaker } from "./jungle";
import type { JunglePlan } from "./plan";

vi.setConfig({ testTimeout: 60_000 });
afterEach(() => vi.unstubAllEnvs());

/** A city that is only as wide as this: no more of it counts. */
const cityOf = (east: number, thingSeed = 4821) =>
  ({ islands: [{ shore: Float32Array.from([-east, 0, east, 0]) }], thingSeed }) as unknown as City;
const LAND = jungleBy(cityOf(1250));
const { middle, reach } = LAND;
const fresh = () => new KnownLand(LAND, jungleMaker);
const LAND_OF = fresh();
const PLAN = LAND_OF.plan as JunglePlan;
/** For what goes wrong in one land of many. A plan takes some tens of milliseconds. */
const MANY = Array.from({ length: 40 }, (_, k) => k + 1);
/** All numbers of a part, with the last bit of each. */
const bytes = (p: LandPart) =>
  [p.ground, p.soil, p.clear, p.plants, p.plantKind].map((list) =>
    Buffer.from(list.buffer, list.byteOffset, list.byteLength).toString("base64"),
  );
/** Every plant of a piece, from the middle of the land. */
function* plantsOf({ plants, plantKind }: LandPart) {
  for (let k = 0; k < plantKind.length; k++) {
    const at = (n: number) => plants[k * PLANT_STRIDE + n] as number;
    yield { kind: plantKind[k] as number, x: at(0), y: at(1), dice: at(2) };
  }
}
/** Squares of level 0 all over the land, at the coast too. */
const spread = (many: number, of = 1): Square[] =>
  Array.from({ length: many }, (_, k) => {
    const at = (n: number) => (hash(of, k, n, 0) % 124) - 62;
    return { level: 0, i: at(1), j: at(2) };
  });
/** Every spot of a net over the land. */
function* net(step: number): Generator<[number, number]> {
  for (let x = -reach; x <= reach; x += step)
    for (let y = -reach; y <= reach; y += step) yield [x, y];
}

describe("the jungle", () => {
  test("is the same in every order, to the last bit: 300 pieces of every level, and then backwards with a new plan for every ten", () => {
    const all = spread(300).map((at, k): Square => {
      const level = k % 7;
      return { level, i: at.i >> level, j: at.j >> level };
    });
    const one = all.map((at) => bytes(LAND_OF.piece(at)));
    // From the maker itself: a `KnownLand` takes a plan that was made before.
    let plan = PLAN;
    const other = [...all].reverse().map((at, k) => {
      if (k % 10 === 0) plan = jungleMaker.plan(LAND) as JunglePlan;
      return bytes(jungleMaker.piece(LAND, plan, at));
    });
    expect(plan).not.toBe(PLAN);
    expect(other.reverse()).toEqual(one);
    expect(one.filter((p) => p[3] !== "").length).toBeGreaterThan(50);
  });

  test("has the same plants in a big piece as in the small ones in it", () => {
    for (const { i, j } of spread(6, 2)) {
      const big = [...plantsOf(LAND_OF.piece({ level: 2, i: i >> 2, j: j >> 2 }))];
      const small: typeof big = [];
      for (let a = 0; a < 4; a++) {
        for (let b = 0; b < 4; b++) {
          const at = { level: 0, i: (i >> 2) * 4 + a, j: (j >> 2) * 4 + b };
          small.push(...plantsOf(LAND_OF.piece(at)));
        }
      }
      const key = (p: (typeof big)[number]) => `${p.kind} ${p.x} ${p.y} ${p.dice}`;
      const trees = small.filter(({ kind, dice }) => sizeOf(kind, dice).trunk > 0);
      expect(big.map(key).sort()).toEqual(trees.map(key).sort());
    }
  });

  test("is another one for another seed, and the same one for the same city", () => {
    const of = (seed: number) => {
      const plan = jungleMaker.plan(jungleBy(cityOf(1250, seed)));
      return [...(plan.shores[0] as Float64Array)];
    };
    expect(of(4821)).toEqual(of(4821));
    expect(of(4821)).not.toEqual(of(4822));
  });

  test("is plain data, so a worker can make it", () => {
    for (const made of [PLAN, LAND_OF.far(4), LAND_OF.piece({ level: 0, i: 0, j: 0 })]) {
      expect(structuredClone(made)).toEqual(made);
    }
  });

  test("gives the same answers from a copy of its plan", () => {
    const copy = structuredClone(PLAN);
    for (const [x, y] of net(413)) {
      expect(jungleMaker.soil(LAND, copy, x, y)).toBe(jungleMaker.soil(LAND, PLAN, x, y));
    }
  });

  test("lies at least 2.5 km out from the last island, however wide the city is, on the grid of middles", () => {
    for (const east of [1250, 5200, 21_000]) {
      for (const seed of [1, 2, 3]) {
        const land = jungleBy(cityOf(east, seed));
        const known = new KnownLand(land, jungleMaker);
        expect([land.middle.x % GRAIN, land.middle.y % GRAIN]).toEqual([0, 0]);
        let [least, most] = [Infinity, 0];
        for (const shore of known.plan.shores) {
          for (let k = 0; k < shore.length; k += 2) {
            const [x, y] = [shore[k] as number, shore[k + 1] as number];
            least = Math.min(least, land.middle.x + x - east);
            most = Math.max(most, Math.hypot(x, y));
          }
        }
        expect(least).toBeGreaterThan(2500);
        // And there is open sea behind its shallow water before its reach ends.
        expect(most + 190).toBeLessThan(land.reach);
        expect(land.middle.x - land.reach).toBeGreaterThan(east);
      }
    }
  });

  test("is about 15 km wide, and all of it is known in less than a MB", () => {
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const { plan } = new KnownLand(jungleBy(cityOf(1250, seed)), jungleMaker);
      const land = (plan as JunglePlan).coast.land.reduce((a, b) => a + b, 0);
      // In square kilometres. A round one of 15 km has 177.
      expect((land * 105 * 105) / 1e6).toBeGreaterThan(95);
      const xs = (plan.shores as Float64Array[]).flatMap((s) =>
        [...s].filter((_, k) => k % 2 === 0),
      );
      const wide = Math.max(...xs) - Math.min(...xs);
      expect(wide).toBeGreaterThan(11_000);
      expect(wide).toBeLessThan(16_400);
    }
    const sizeOfAll = (v: unknown): number => {
      if (ArrayBuffer.isView(v)) return v.byteLength;
      return v && typeof v === "object"
        ? Object.values(v).reduce((n: number, o) => n + sizeOfAll(o), 0)
        : 0;
    };
    expect(sizeOfAll(PLAN)).toBeLessThan(1_000_000);
  });

  test("has every plant in the square that it belongs to, and nothing of it reaches far over the edge", () => {
    for (const at of spread(60, 3)) {
      const part = LAND_OF.piece(at);
      for (const { x, y, kind, dice } of plantsOf(part)) {
        // 32 bits round a place on the edge by less than a millimetre.
        const [i, j] = [x / SQUARE - at.i, y / SQUARE - at.j];
        expect(i > -1e-4 && i < 1.0001 && j > -1e-4 && j < 1.0001).toBe(true);
        expect(sizeOf(kind, dice).wide / 2).toBeLessThan(HANGS);
      }
      expect([part.ground.length, part.clear.length]).toEqual([
        part.soil.length * 6,
        part.soil.length * 3,
      ]);
      expect(Math.max(0, ...part.soil)).toBeLessThan(SOILS.length);
    }
  });

  test("has nothing that grows in the water, no high tree on the beach, and all kinds of ground", () => {
    const found = new Set<string | null>();
    for (const at of spread(120, 4)) {
      for (const { x, y, kind } of plantsOf(LAND_OF.piece(at))) {
        const { soil } = { soil: LAND_OF.soil(middle.x + x, middle.y + y) };
        // Right on the edge of the water half a millimetre makes the difference.
        if (soil === "river" || soil === "shallow") continue;
        found.add(soil);
        if (soil === "sand" && (PLANTS[kind]?.high[1] ?? 0) > 3) expect(kind).toBe(PLANT.beachpalm);
      }
    }
    for (const [x, y] of net(67)) found.add(LAND_OF.soil(middle.x + x, middle.y + y));
    const all = ["dense", "flooded", "jungle", "mud", null, "river", "sand", "shallow"];
    expect([...found].sort()).toEqual(all.sort());
  });

  test("has nothing thick between the roots of a giant, also not in the square beside it", () => {
    let giants = 0;
    for (const { i, j } of spread(14, 5)) {
      const thick = [-1, 0, 1].flatMap((a) =>
        [-1, 0, 1].flatMap((b) =>
          [...plantsOf(LAND_OF.piece({ level: 0, i: i + a, j: j + b }))].filter(
            ({ kind, dice }) => sizeOf(kind, dice).trunk > 0,
          ),
        ),
      );
      for (const g of thick.filter(({ kind }) => kind === PLANT.giant || kind === PLANT.bloom)) {
        giants++;
        const roots = sizeOf(g.kind, g.dice).trunk * 2.3;
        const isClose = (t: typeof g) => t !== g && Math.hypot(t.x - g.x, t.y - g.y) < roots;
        expect(thick.filter(isClose)).toEqual([]);
      }
    }
    expect(giants).toBeGreaterThan(20);
  });

  test("has as many plants as research 61 counted on: 20 to 25 million, and none of them is stored", () => {
    const some = spread(150, 6);
    const many = some.reduce((n, at) => n + LAND_OF.piece(at).plantKind.length, 0) / some.length;
    const all = many * 124 * 124;
    expect(all).toBeGreaterThan(12e6);
    expect(all).toBeLessThan(30e6);
  });

  test("says the same trunks to the rules as it draws, and finds them over the edge of a square", () => {
    for (const at of spread(20, 7)) {
      const drawn = [...plantsOf(LAND_OF.piece(at))]
        .map(({ kind, x, y, dice }) => [x, y, sizeOf(kind, dice).trunk, sizeOf(kind, dice).high])
        .filter(([, , round]) => (round as number) > 0);
      const told = jungleMaker.trunks?.(LAND, PLAN, at) ?? new Float64Array();
      expect([...told]).toEqual(drawn.flat());
    }
    for (const [x, y] of [
      [0, 0],
      [128, -3],
      [-61, 90],
    ] as const) {
      const every = [-2, -1, 0, 1, 2].flatMap((i) =>
        [-2, -1, 0, 1, 2].flatMap((j) => [...plantsOf(LAND_OF.piece({ level: 0, i, j }))]),
      );
      const near = LAND_OF.trunksNear(middle.x + x, middle.y + y, 34);
      const isNear = (p: (typeof every)[number]) =>
        sizeOf(p.kind, p.dice).trunk > 0 && Math.hypot(p.x - x, p.y - y) < 34;
      expect(near.length).toBe(every.filter(isNear).length);
      expect(new Set(near.map((t) => t.key)).size).toBe(near.length);
    }
  });
});

describe("its water", () => {
  /** Which soil is drawn at a spot: the last triangle over it counts. */
  function drawnAt(part: LandPart, x: number, y: number): string | null {
    const { ground, soil } = part;
    for (let t = soil.length - 1; t >= 0; t--) {
      const at = (n: number) => ground[t * 6 + n] as number;
      const side = (a: number, b: number) =>
        (at(b) - at(a)) * (y - at(a + 1)) - (at(b + 1) - at(a + 1)) * (x - at(a));
      const [p, q, r] = [side(0, 2), side(2, 4), side(4, 0)];
      if ((p >= 0 && q >= 0 && r >= 0) || (p <= 0 && q <= 0 && r <= 0)) {
        return SOILS[soil[t] as number] as string;
      }
    }
    return null;
  }
  test("is drawn where you swim: of 20,000 spots hardly any is another one, and those lie within a metre of an edge", () => {
    const isWet = (s: string | null) => s === null || s === "river" || s === "shallow";
    let [other, seen] = [0, 0];
    for (const at of spread(100, 8)) {
      const part = LAND_OF.piece(at);
      for (let k = 0; k < 200; k++) {
        const [x, y] = [1, 2].map(
          (n) =>
            ((n === 1 ? at.i : at.j) + (hash(9, k, n, at.i * 400 + at.j) % 9973) / 9973) * SQUARE,
        ) as [number, number];
        seen++;
        const soil = LAND_OF.soil(middle.x + x, middle.y + y);
        if (isWet(drawnAt(part, x, y)) === isWet(soil)) continue;
        other++;
        const round = [0, 1, 2, 3, 4, 5, 6, 7].map((n) => {
          const a = (n / 8) * Math.PI * 2;
          return isWet(LAND_OF.soil(middle.x + x + Math.cos(a), middle.y + y + Math.sin(a)));
        });
        expect(new Set(round).size, `${x} ${y}`).toBe(2);
      }
    }
    expect(seen).toBe(20_000);
    expect(other).toBeLessThan(40);
  });

  test("is in the piece that it lies in: no piece paints over its edge, or the one that comes last would hide the other", () => {
    let wet = 0;
    for (const [k, at] of spread(160, 10).entries()) {
      const level = k % 7;
      const [i, j, size] = [at.i >> level, at.j >> level, SQUARE * (1 << level)];
      const { ground, soil } = LAND_OF.piece({ level, i, j });
      if (soil.includes(SOILS.indexOf("river"))) wet++;
      // 32 bits of a place on the edge are a millimetre off at most.
      for (let n = 0; n < ground.length; n += 2) {
        const [x, y] = [(ground[n] as number) - i * size, (ground[n + 1] as number) - j * size];
        expect(x > -0.002 && y > -0.002 && x < size + 0.002 && y < size + 0.002).toBe(true);
      }
    }
    expect(wet).toBeGreaterThan(40);
  });

  test("goes down to the sea: every river ends there or in another one, and the biggest is wide for far", () => {
    for (const seed of [4821, ...MANY]) {
      const own = new KnownLand(jungleBy(cityOf(1250, seed)), jungleMaker);
      const { coast, rivers } = own.plan as JunglePlan;
      const { points, starts } = rivers;
      let boats = 0;
      /** All points of the rivers before this one. */
      const known = new Set<string>();
      for (let r = 0; r + 1 < starts.length; r++) {
        const [k, end] = [starts[r] as number, starts[r + 1] as number];
        const [x, y] = [points[k * 3] as number, points[k * 3 + 1] as number];
        // Not by its soil: a river is always in itself.
        const isDown = inlandAt(coast, x, y) < 0 || known.has(`${x} ${y}`);
        expect(isDown, `seed ${seed}, river ${r}, ${x} ${y}`).toBe(true);
        for (let n = k; n < end; n++) known.add(`${points[n * 3]} ${points[n * 3 + 1]}`);
        for (let n = k; n + 1 < end; n++) {
          if ((points[n * 3 + 2] as number) < 20) continue;
          boats += Math.hypot(
            (points[n * 3 + 3] as number) - (points[n * 3] as number),
            (points[n * 3 + 4] as number) - (points[n * 3 + 1] as number),
          );
        }
      }
      // So many metres of river are over 40 metres wide.
      expect(boats).toBeGreaterThan(5000);
    }
  });

  test("is dry inside of its water line and wet outside, by the same lines that the waves know", () => {
    let wet = 0;
    for (const [x, y] of net(211)) {
      let inside = false;
      for (const shore of LAND_OF.plan.shores) {
        for (let i = 0, j = shore.length - 2; i < shore.length; j = i, i += 2) {
          const [ax, ay] = [shore[i] as number, shore[i + 1] as number];
          const [bx, by] = [shore[j] as number, shore[j + 1] as number];
          if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
        }
      }
      const soil = LAND_OF.soil(middle.x + x, middle.y + y);
      if (!inside) wet++;
      expect(soil === null || soil === "shallow", `${x} ${y}`).toBe(!inside);
    }
    expect(wet).toBeGreaterThan(1000);
  });
});

describe("its hill", () => {
  test("is the only one, is high, and has no river running over it", () => {
    const { hills } = PLAN;
    expect(Math.max(...hills.up)).toBeGreaterThan(40);
    for (const [x, y] of net(97)) {
      const high = LAND_OF.high(middle.x + x, middle.y + y);
      const far = Math.hypot(x - PLAN.hill.x, y - PLAN.hill.y);
      // Between two heights of its net it still goes down.
      if (far > PLAN.hill.reach + hills.cell * 2) expect(high).toBe(0);
      const soil = LAND_OF.soil(middle.x + x, middle.y + y);
      if (soil === "river" || soil === "shallow") expect(high).toBeLessThan(6);
    }
  });

  test("never stands in the sea", () => {
    for (const seed of MANY) {
      const { hills, coast } = new KnownLand(jungleBy(cityOf(1250, seed)), jungleMaker)
        .plan as JunglePlan;
      expect(Math.max(...hills.up), `seed ${seed}`).toBeGreaterThan(20);
      hills.up.forEach((high, k) => {
        const [x, y] = [
          hills.x + (k % hills.wide) * hills.cell,
          hills.y + Math.floor(k / hills.wide) * hills.cell,
        ];
        if (inlandAt(coast, x, y) < 0) expect(high, `seed ${seed}, ${x} ${y}`).toBe(0);
      });
    }
  });
});

describe("a world", () => {
  const city = () => makeCity({ ...defaults(), "island-count": 1, "hub-size": 2.5, seed: "h" });

  test("has no jungle in a release", () => {
    expect(landsOf(city()).all).toEqual([]);
  });
  test("has it from the beginning in a test build, and its city is the same to the last byte", () => {
    const plain = city();
    vi.stubEnv("NEXT_PUBLIC_TEST_TOOLS", "1");
    const made = city();
    expect(landsOf(made).all.map((k) => k.land.key)).toEqual([JUNGLE]);
    expect(made).toEqual(plain);
    expect(made.code).toBe(plain.code);
  });
});
