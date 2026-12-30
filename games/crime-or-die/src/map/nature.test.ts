import { describe, expect, test, vi } from "vitest";
import { makeCity } from "./generate";
import { chooseNature, type Land, type Nature, settle, touch } from "./nature";
import { Rng } from "./num";
import { defaults } from "./settings";
import { type City, PARK } from "./types";

vi.setConfig({ testTimeout: 60_000 });

const DRY: Record<Nature, number> = {
  wetland: 0,
  grassland: 1,
  woodland: 1,
  savannah: 2,
  bushland: 2,
  "sandy-desert": 3,
  "red-desert": 3,
};
/** A made-up countryside: loose squares of about half a kilometre. */
function field(rng: Rng): Land[] {
  return Array.from({ length: 42 }, (_, block) => ({
    block,
    x: (block % 7) * 540 + rng.range(-60, 60),
    y: Math.floor(block / 7) * 540 + rng.range(-60, 60),
    size: rng.range(150_000, 330_000),
  }));
}
const wildLots = (city: City) =>
  city.islands.flatMap((i) => [...i.lotPark].filter((k) => k >= PARK.grassland));

describe("wild land", () => {
  test("neighbours differ by one step at most, and a farm counts as green", () => {
    let desert = 0;
    let wet = 0;
    for (let seed = 1; seed <= 150; seed++) {
      const rng = new Rng(seed, 1);
      const lands = field(rng);
      const settings = { ...defaults(), "wild-share": 40 + (seed % 7) * 10, "wild-climate": "all" };
      const nature = chooseNature(settings, lands, { index: seed % 3, x: 1600, y: 1300 }, rng);
      for (const a of lands) {
        const own = nature.get(a.block);
        if (own?.endsWith("desert")) desert++;
        if (own === "wetland") wet++;
        for (const b of lands) {
          if (a === b || !touch(a, b)) continue;
          const other = nature.get(b.block);
          const steps = Math.abs((own ? DRY[own] : 1) - (other ? DRY[other] : 1));
          expect(steps, `${own} beside ${other}`).toBeLessThan(2);
        }
      }
      // Gold and red sand never lie on one island.
      const kinds = new Set([...nature.values()].filter((n) => n.endsWith("desert")));
      expect(kinds.size).toBeLessThan(2);
    }
    expect(desert).toBeGreaterThan(200);
    expect(wet).toBeGreaterThan(100);
  });

  test("a desert in the middle of green land gives way", () => {
    const lands = field(new Rng(4, 4)).slice(0, 14);
    const step = new Map(lands.map((l, i) => [l.block, i === 3 ? 3 : 0]));
    settle(lands, step);
    expect(step.get(lands[3]?.block as number)).toBe(1);
  });

  test("you can leave nature out, or one kind of it", () => {
    const base = {
      ...defaults(),
      "island-count": 1,
      "countryside-share": 40,
      "wild-climate": "all",
      // One is nature all over, and the other has a golf course.
      "nature-island": false,
      "boat-islands": "none",
    };
    expect(wildLots(makeCity({ ...base, "wild-share": 0 }))).toHaveLength(0);
    const all = wildLots(makeCity({ ...base, "wild-share": 100 }));
    expect(new Set(all).size).toBeGreaterThan(4);
    const less = wildLots(
      makeCity({ ...base, "wild-share": 100, "wild-desert": 0, "wild-wetland": 0 }),
    );
    expect(less.length).toBeGreaterThan(5);
    for (const k of [PARK.sandy, PARK.red, PARK.wetland]) expect(less).not.toContain(k);
  });

  test("the main city stays green round its edge, whatever grows on the other islands", () => {
    const [main] = makeCity(defaults()).islands;
    const kinds = [...(main?.lotPark ?? [])].filter((k) => k >= PARK.grassland);
    expect(kinds.length).toBeGreaterThan(0);
    for (const k of [PARK.sandy, PARK.red]) expect(kinds).not.toContain(k);
  });
});
