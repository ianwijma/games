/** The sea: waves that follow from the weather and the clock, shelter behind land, and the wakes that boats leave. */
import { describe, expect, test, vi } from "vitest";
import { afloat } from "../drive/boat";
import { type Car, HANDS_OFF, parked, STEP } from "../drive/car";
import { vehicleOf } from "../drive/vehicles";
import { makeCity } from "../map/generate";
import { jungleBy, jungleMaker } from "../map/jungle/jungle";
import { KnownLand, landsOf } from "../map/lands";
import { defaults } from "../map/settings";
import type { City } from "../map/types";
import { WEATHERS } from "../sky/weather";
import { sail } from "./afloat";
import type { Loose } from "./loose";
import { type Crest, fades, heightsOf, LASTS, Sea, Shelter, sizeOf } from "./sea";

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });
const city: City = makeCity(defaults());
/** An island of a hundred metres square, and nothing else. */
const ISLAND = {
  islands: [{ shore: new Float32Array([0, 0, 100, 0, 100, 100, 0, 100]) }],
} as unknown as City;
const everywhere = () => true;
const nobody = () => [];

describe("the waves", () => {
  test("a storm has high ones, fog hardly any, and they never jump when the weather changes", () => {
    const size = (name: keyof typeof WEATHERS) => sizeOf(WEATHERS[name]);
    expect(size("storm")).toBeGreaterThan(0.75);
    expect(size("rain")).toBeGreaterThan(size("clear") * 1.3);
    expect(size("fog")).toBeLessThan(size("clear"));
    // From one weather into the next every wave only gets a bit higher or lower.
    let last = heightsOf(0);
    for (let s = 0; s <= 0.8; s += 0.005) {
      const now = heightsOf(s);
      for (const [n, high] of now.entries()) {
        expect(Math.abs(high - (last[n] ?? 0))).toBeLessThan(0.006);
        expect(high).toBeGreaterThanOrEqual(0);
      }
      last = now;
    }
  });

  test("everybody has the same ones at the same moment, and they move", () => {
    const at = { x: 900, y: 900, dir: 0, vx: 0, vy: 0, long: 7, wide: 2.4 };
    const seas = [new Sea(ISLAND), new Sea(ISLAND)] as const;
    for (const s of seas) {
      s.blows(WEATHERS.storm);
      for (let t = 100; t < 101; t += STEP) s.step(t, [], everywhere, nobody, everywhere);
      s.step(101, [], everywhere, nobody, everywhere);
    }
    const [a, b] = seas.map((s) => s.round(at)(903, 901));
    expect(a).toBe(b);
    seas[0].step(102, [], everywhere, nobody, everywhere);
    expect(Math.abs(seas[0].round(at)(903, 901) - (b ?? 0))).toBeGreaterThan(0.01);
  });

  test("land keeps them away: nearly none at the shore and in a river, all of them out at sea", () => {
    const one = new Shelter(ISLAND);
    expect(one.at(50, 50)).toBeCloseTo(0.08);
    expect(one.at(-3, 50)).toBeLessThan(0.15);
    expect(one.at(-40, 50)).toBeGreaterThan(0.4);
    expect(one.at(-90, 50)).toBeCloseTo(1);
    expect(one.at(-900, 50)).toBe(1);
    // It never jumps from one spot to the next.
    for (let x = -120; x < 0; x++) {
      expect(Math.abs(one.at(x, 50) - one.at(x + 1, 50))).toBeLessThan(0.05);
    }
    // A whole city has one too, with rivers in it.
    expect(() => new Shelter(city)).not.toThrow();
    const rivers = city.islands.flatMap((i) => i.waters.filter((w) => w.kind === "river"));
    expect(rivers.length).toBeGreaterThan(0);
  });

  /** The jungle of a city with these dice, as the sea knows it: once asked how far its shore is, and once with all its shores filed. */
  function jungleSeas(of: Pick<City, "islands" | "thingSeed">) {
    const land = jungleBy(of);
    const { offShore: _, ...silent } = jungleMaker;
    const [told, filed] = [jungleMaker, silent].map((maker) => {
      const empty = { islands: [] };
      landsOf(empty).join(land, maker);
      return new Shelter(empty);
    }) as [Shelter, Shelter];
    /** Twice what is inside a line: above zero when it goes round one way, and below it the other way. */
    const areaOf = (shore: Float64Array) => {
      let sum = 0;
      for (let i = 0, j = shore.length - 2; i < shore.length; j = i, i += 2) {
        sum += (shore[j] as number) * (shore[i + 1] as number);
        sum -= (shore[i] as number) * (shore[j + 1] as number);
      }
      return sum;
    };
    const { shores } = new KnownLand(land, jungleMaker).plan;
    const biggest = shores.map(areaOf).reduce((a, b) => (Math.abs(b) > Math.abs(a) ? b : a));
    // A line that goes the other way lies round a pool of sea in the land.
    const isCoast = (shore: Float64Array) => areaOf(shore) * biggest > 0;
    return {
      ...{ told, filed, middle: land.middle },
      ...{ coasts: shores.filter(isCoast), pools: shores.filter((s) => !isCoast(s)) },
    };
  }

  test("a pool of sea in a land has some waves when it is wide, and is flat at its edge", () => {
    const { told, filed, middle, pools } = jungleSeas({ islands: [], thingSeed: 5 });
    let most = 0;
    for (const pool of pools) {
      for (let k = 0; k < pool.length; k += 8) {
        const [x, y] = [middle.x + (pool[k] as number), middle.y + (pool[k + 1] as number)];
        expect(told.at(x, y)).toBeLessThan(0.15);
        for (const [dx, dy] of [
          [70, 0],
          [-70, 0],
          [0, 70],
          [0, -70],
        ] as const) {
          most = Math.max(most, told.at(x + dx, y + dy) - filed.at(x + dx, y + dy));
        }
      }
    }
    expect(most).toBeGreaterThan(0.3);
  });

  test("a land that says how far its shore is has the same sea round it as when all its shores are filed", () => {
    const { told, filed, middle, coasts, pools } = jungleSeas(city);
    let [calm, between, open] = [0, 0, 0];
    for (const shore of coasts) {
      // At every so many points of the water line, from well inside to where the waves are whole again.
      for (let k = 0; k < shore.length; k += 62) {
        for (const off of [-140, -50, -7, -0.6, 0.6, 7, 50, 140]) {
          const [x, y] = [
            middle.x + (shore[k] as number) + off,
            middle.y + (shore[k + 1] as number) + off * 0.3,
          ];
          const [px, py] = [x - middle.x, y - middle.y];
          const isByPool = (pool: Float64Array) =>
            pool.some(
              (v, n) => n % 2 === 0 && Math.hypot(v - px, (pool[n + 1] as number) - py) < 150,
            );
          if (pools.some(isByPool)) continue;
          const much = told.at(x, y);
          expect(Math.abs(much - filed.at(x, y)), `${x} ${y}`).toBeLessThan(1e-9);
          if (much < 0.081) calm++;
          else if (much > 0.999) open++;
          else between++;
        }
      }
    }
    expect(Math.min(calm, between, open)).toBeGreaterThan(50);
  });
});

describe("a wake", () => {
  /** A boat that goes east at this speed for so many seconds, past a spot. */
  const passes = (name: string, v: number, seconds = 8) => {
    const sea = new Sea(ISLAND);
    const b: Car = Object.assign(parked(vehicleOf(name), 1000, 1000, 0), { vx: v });
    let t = 50;
    for (; t < 50 + seconds; t += STEP) {
      b.x += b.vx * STEP;
      sea.step(t, [b], everywhere, nobody, everywhere);
    }
    return { sea, b, t };
  };
  /** The highest it makes the water along a line across it, so many metres behind that boat. */
  const highest = ({ sea, b }: ReturnType<typeof passes>, behind: number) => {
    const at = { x: b.x - behind, y: 1000, dir: 0, vx: 0, vy: 0, long: 7, wide: 2.4 };
    const water = sea.round(at);
    let most = 0;
    for (let y = 980; y < 1020; y += 0.2) most = Math.max(most, water(at.x, y));
    return most;
  };

  test("lies behind a boat on both sides, gets lower, and is gone after a while", () => {
    const own = passes("aquaholic", 10);
    expect(highest(own, 15)).toBeGreaterThan(0.15);
    expect(highest(own, 60)).toBeLessThan(highest(own, 15));
    expect(highest(own, -15)).toBe(0);
    const { sea, b } = own;
    let { t } = own;
    b.vx = 0;
    for (const until = t + LASTS + 1; t < until; t += STEP) {
      sea.step(t, [b], everywhere, nobody, everywhere);
    }
    expect(sea.crests).toHaveLength(0);
    expect(fades(LASTS)).toBe(0);
  });

  test("a small boat makes a small one, and nobody holds on to what is gone", () => {
    const [small, big] = ["bobber", "aquaholic"].map((name) => highest(passes(name, 10), 12));
    expect(small).toBeLessThan((big ?? 0) * 0.6);
    const { sea } = passes("splashback", 20, 40);
    // Fifteen seconds of it, a metre and a half apart.
    expect(sea.crests.length).toBeLessThan(230);
    let [n, c] = [0, sea.crests.at(-1) ?? null] as [number, Crest | null];
    for (; c; c = c.before) n++;
    expect(n).toBeLessThanOrEqual(sea.crests.length + 1);
  });

  test("pushes a boat that crosses it, on a sea without any wind", () => {
    const { sea, b, t } = passes("aquaholic", 11, 6);
    const own = parked(vehicleOf("splashback"), b.x - 30, 985, Math.PI / 2) as Loose;
    Object.assign(own, { vy: 14, float: afloat() });
    const ground = { wet: () => true, out: () => ({ x: 0, y: 0 }) } as never;
    const decks = { over: () => null } as never;
    let [low, high] = [0, 0];
    for (let k = 0; k < 150; k++) {
      sea.step(t + k * STEP, [b, own], everywhere, nobody, everywhere);
      sail(own, { ...HANDS_OFF, gas: 0.6 }, { ground, decks, sea, manned: true });
      const z = own.float?.z ?? 0;
      [low, high] = [Math.min(low, z), Math.max(high, z)];
    }
    expect(own.y).toBeGreaterThan(1010);
    expect(high - low).toBeGreaterThan(0.12);
  });

  test("a clock that jumps, as after a save, begins with a clean sea", () => {
    const { sea, b } = passes("splashback", 12);
    expect(sea.crests.length).toBeGreaterThan(10);
    sea.step(5000, [b], everywhere, nobody, everywhere);
    expect(sea.crests.length).toBeLessThan(2);
  });
});
