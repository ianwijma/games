/** You can get in everywhere: no fence before an entrance, and no door against a wall. */
import { describe, expect, test, vi } from "vitest";
import { defaults, finderOf, makeCity } from "../map/index";
import { Fences, fencesOf } from "../traffic/fences";
import { type Entrance, entrancesOf } from "./entrances";
import { around } from "./sides";

vi.setConfig({ testTimeout: 60_000 });

const city = makeCity(defaults());
const fences = fencesOf(city);
const all = [...finderOf(city).everyHouse()].flatMap((h) => entrancesOf(city, h));

/** Metres straight out of a door to the first panel that stands there. */
function firstPanel(e: Entrance): number {
  let first = Number.POSITIVE_INFINITY;
  for (const f of fences.near(e.x - 16, e.y - 16, e.x + 16, e.y + 16)) {
    const open = fences.open(f);
    const step = f.long / f.count;
    for (let at = 0; at <= f.long; at += 0.2) {
      const k = Math.min(f.count - 1, Math.floor(at / step));
      if (open.has(k)) continue;
      const [dx, dy] = [f.x + f.dx * at - e.x, f.y + f.dy * at - e.y];
      const out = dx * e.nx + dy * e.ny;
      if (out > -0.3 && Math.abs(dx * e.ny - dy * e.nx) < 0.5) first = Math.min(first, out);
    }
  }
  return first;
}

describe("entrances", () => {
  test("there are many, of every kind", () => {
    const count = (what: Entrance["what"]) => all.filter((e) => e.what === what).length;
    expect(count("shop")).toBeGreaterThan(2000);
    for (const what of ["mall", "hotel", "garage"] as const) {
      expect(count(what), what).toBeGreaterThan(5);
    }
  });

  test("nothing stands between a door and the street or alley it lies at", () => {
    const blocked = all.filter((e) => firstPanel(e) < e.way - 0.3);
    expect(blocked.map((e) => `${e.what} ${e.x.toFixed(0)}, ${e.y.toFixed(0)}`)).toEqual([]);
  });

  test("no shop door opens against a wall", () => {
    const town = around(city);
    const walled = all.filter(
      (e) => e.what === "shop" && [0.8, 2].some((d) => town.built(e.x + e.nx * d, e.y + e.ny * d)),
    );
    expect(walled).toEqual([]);
  });

  test("most of the fences still stand", () => {
    let [stand, gone] = [0, 0];
    for (const f of fences.all) {
      const open = fences.open(f).size;
      gone += open;
      stand += f.count - open;
    }
    expect(gone).toBeGreaterThan(200);
    expect(gone / (gone + stand)).toBeLessThan(0.1);
  });

  test("the openings are the same wherever somebody looks first", () => {
    const own = new Fences(city);
    const some = own.all.filter((_, i) => i % 7 === 0).reverse();
    for (const f of some) {
      const same = fences.all.find((o) => o.key === f.key);
      expect([...own.open(f)].sort()).toEqual([...fences.open(same as typeof f)].sort());
    }
  });
});
