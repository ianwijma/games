/** What `map/land.ts` asks of every maker of lands, and what belongs in a jungle. */
import { afterEach, describe, expect, test, vi } from "vitest";
import { makeCity } from "../generate";
import { HANGS, type LandPart, PLANT_STRIDE, SOILS, SQUARE, type Square } from "../land";
import { KnownLand, landsOf } from "../lands";
import { GRAIN } from "../middle";
import { PLANT, PLANTS, sizeOf } from "../plants";
import { defaults } from "../settings";
import type { City } from "../types";
import { JUNGLE, jungleBy, jungleMaker } from "./jungle";

vi.setConfig({ testTimeout: 60_000 });
afterEach(() => vi.unstubAllEnvs());

/** A city that is only as wide as this: no more of it counts. */
const cityOf = (east: number, thingSeed = 4821) =>
  ({ islands: [{ shore: Float32Array.from([-east, 0, east, 0]) }], thingSeed }) as unknown as City;
const LAND = jungleBy(cityOf(1250));
const { middle, reach } = LAND;
const fresh = () => new KnownLand(LAND, jungleMaker);
const squares: Square[] = [];
for (let i = -9; i < 9; i++) for (let j = -9; j < 9; j++) squares.push({ level: 0, i, j });
/** All numbers of a part, with the last bit of each. */
const bytes = (p: LandPart) =>
  [p.ground, p.soil, p.clear, p.plants, p.plantKind].map((list) =>
    Buffer.from(list.buffer, list.byteOffset, list.byteLength).toString("base64"),
  );
/** Every plant of a piece, from the middle of the land. */
function* plantsOf({ from, plants, plantKind }: LandPart) {
  for (let k = 0; k < plantKind.length; k++) {
    const at = (n: number) => plants[k * PLANT_STRIDE + n] as number;
    const [x, y] = [from.x - middle.x + at(0), from.y - middle.y + at(1)];
    yield { kind: plantKind[k] as number, x, y, dice: at(2) };
  }
}

describe("the jungle", () => {
  test("is the same in every order, to the last bit: 324 pieces, and a new land for each of them the second time", () => {
    const first = fresh();
    const one = squares.map((at) => bytes(first.piece(at)));
    const other = [...squares].reverse().map((at) => bytes(fresh().piece(at)));
    expect(other.reverse()).toEqual(one);
    expect(one.filter((all) => all[3] !== "").length).toBeGreaterThan(20);
  });

  test("is another one for another seed, and the same one for the same city", () => {
    const at = { level: 0, i: 0, j: 0 };
    const of = (seed: number) =>
      bytes(new KnownLand(jungleBy(cityOf(1250, seed)), jungleMaker).piece(at));
    expect(of(4821)).toEqual(of(4821));
    expect(of(4821)).not.toEqual(of(4822));
  });

  test("is plain data, so a worker can make it", () => {
    const land = fresh();
    for (const made of [land.plan, land.far(1), land.piece({ level: 0, i: 0, j: 0 })]) {
      expect(structuredClone(made)).toEqual(made);
    }
  });

  test("lies 2.5 km out from the last island, however wide the city is, on the grid of middles", () => {
    for (const east of [1250, 5200, 21_000]) {
      const land = jungleBy(cityOf(east));
      const known = new KnownLand(land, jungleMaker);
      expect([land.middle.x % GRAIN, land.middle.y % GRAIN]).toEqual([0, 0]);
      let least = Infinity;
      const [shore = new Float64Array()] = known.plan.shores;
      for (let k = 0; k < shore.length; k += 2) {
        least = Math.min(least, land.middle.x + (shore[k] as number) - east);
      }
      expect(least).toBeGreaterThan(2500);
      expect(least).toBeLessThan(2500 + GRAIN + 250);
      expect(land.middle.x - land.reach).toBeGreaterThan(east);
    }
  });

  test("stays within its reach, with open sea before that ends, and every plant is in the square that it belongs to", () => {
    const land = fresh();
    const [shore = new Float64Array()] = land.plan.shores;
    for (let k = 0; k < shore.length; k += 2) {
      expect(Math.hypot(shore[k] as number, shore[k + 1] as number) + 100).toBeLessThan(reach);
    }
    const { ground, soil, clear } = land.far(1);
    for (let k = 0; k < ground.length; k += 2) {
      expect(Math.hypot(ground[k] as number, ground[k + 1] as number)).toBeLessThan(reach);
    }
    expect([ground.length, clear.length]).toEqual([soil.length * 6, soil.length * 3]);
    expect(Math.max(...soil)).toBeLessThan(SOILS.length);
    for (const at of squares) {
      for (const { x, y, kind, dice } of plantsOf(land.piece(at))) {
        // 32 bits round a place on the edge by half a millimetre.
        const [i, j] = [x / SQUARE - at.i, y / SQUARE - at.j];
        expect(i > -1e-4 && i < 1.0001 && j > -1e-4 && j < 1.0001).toBe(true);
        expect(sizeOf(kind, dice).wide / 2).toBeLessThan(HANGS);
      }
    }
  });

  test("has nothing that grows in the water, no high tree on the beach, and all kinds of ground", () => {
    const land = fresh();
    const found = new Set<string | null>();
    for (const at of squares) {
      for (const { x, y, kind } of plantsOf(land.piece(at))) {
        const soil = land.soil(middle.x + x, middle.y + y);
        found.add(soil);
        expect(["sand", "jungle", "dense", "mud"]).toContain(soil);
        if (
          soil === "sand" &&
          PLANTS[kind]?.high[1] !== undefined &&
          (PLANTS[kind]?.high[1] ?? 0) > 3
        ) {
          expect(kind).toBe(PLANT.beachpalm);
        }
      }
    }
    for (let x = -reach; x < reach; x += 7) found.add(land.soil(middle.x + x, middle.y + 11));
    for (let y = -reach; y < reach; y += 7) found.add(land.soil(middle.x + 11, middle.y + y));
    expect([...found].sort()).toEqual(
      ["dense", "jungle", "mud", null, "river", "sand", "shallow"].sort(),
    );
  });

  test("has a giant here and there, and nothing thick between its roots", () => {
    const land = fresh();
    const all = squares.flatMap((at) => [...plantsOf(land.piece(at))]);
    const thick = all.filter(({ kind, dice }) => sizeOf(kind, dice).trunk > 0);
    const giants = thick.filter(({ kind }) => kind === PLANT.giant || kind === PLANT.bloom);
    expect(giants.length).toBeGreaterThan(15);
    for (const g of giants) {
      const roots = sizeOf(g.kind, g.dice).trunk * 2.3;
      // Also those in the square beside it.
      const close = thick.filter((t) => t !== g && Math.hypot(t.x - g.x, t.y - g.y) < roots);
      expect(close).toEqual([]);
    }
    // About what research 61 counted on: 2,400 plants on 125 x 125 m.
    const full = [...plantsOf(land.piece({ level: 0, i: 0, j: 0 }))].length;
    expect(full).toBeGreaterThan(1300);
    expect(full).toBeLessThan(3500);
  });

  test("says the same trunks to the rules as it draws", () => {
    const land = fresh();
    for (const at of squares.filter(({ i, j }) => Math.abs(i) < 3 && Math.abs(j) < 3)) {
      const drawn = [...plantsOf(land.piece(at))]
        .map(({ kind, x, y, dice }) => ({ x, y, round: sizeOf(kind, dice).trunk }))
        .filter(({ round }) => round > 0);
      const told = jungleMaker.trunks?.(LAND, jungleMaker.plan(LAND), at) ?? new Float64Array();
      expect(told.length).toBe(drawn.length * 3);
      drawn.forEach(({ x, y, round }, k) => {
        expect(told[k * 3]).toBeCloseTo(x, 2);
        expect(told[k * 3 + 1]).toBeCloseTo(y, 2);
        expect(told[k * 3 + 2]).toBeCloseTo(round, 4);
      });
    }
  });

  test("finds all trunks round a spot, also over the edge of a square, each once", () => {
    const land = fresh();
    const every = squares.flatMap((at) => [...plantsOf(land.piece(at))]);
    for (const [x, y] of [
      [0, 0],
      [128, -3],
      [-61, 90],
    ] as const) {
      const near = land.trunksNear(middle.x + x, middle.y + y, 34);
      const wanted = every.filter(
        (p) => sizeOf(p.kind, p.dice).trunk > 0 && Math.hypot(p.x - x, p.y - y) < 34,
      );
      expect(near.length).toBe(wanted.length);
      expect(new Set(near.map((t) => t.key)).size).toBe(near.length);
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
