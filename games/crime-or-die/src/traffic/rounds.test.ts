import { describe, expect, test, vi } from "vitest";
import { defaults, Finder, holds, makeCity, PATH, type Poly, polyAt } from "../map/index";
import { Decks } from "./decks";
import { Rounds as Real } from "./rounds";

vi.setConfig({ testTimeout: 60_000 });
const city = makeCity(defaults());
const finder = new Finder(city);
class Rounds extends Real {
  constructor(of: typeof city) {
    super(of, finder, new Decks(of));
  }
}
const FAR = 1e5;
const all = (rounds: Rounds, now: number) => rounds.at(now, -FAR, -FAR, FAR, FAR);
const shores = city.islands.map(({ shore }): Poly => {
  const p: Poly = { x: [], y: [], tag: [] };
  for (let i = 0; i < shore.length; i += 2) {
    p.x.push(shore[i] as number);
    p.y.push(shore[i + 1] as number);
  }
  return p;
});

describe("tractors and boats", () => {
  test("there are some of both, always on the same spot at the same moment", () => {
    const rounds = new Rounds(city);
    const seen = all(rounds, 500);
    expect(seen.filter((r) => r.tractor).length).toBeGreaterThan(5);
    expect(seen.filter((r) => r.boat).length).toBeGreaterThan(30);
    expect(all(new Rounds(city), 500)).toEqual(seen);
  });

  test("they go on without a jump", () => {
    const rounds = new Rounds(city);
    let before = new Map(all(rounds, 0).map((r) => [r.id, r]));
    for (let t = 0.5; t < 240; t += 0.5) {
      const now = new Map(all(rounds, t).map((r) => [r.id, r]));
      for (const [id, r] of now) {
        const old = before.get(id);
        if (!old) throw new Error(`${id} came out of nowhere`);
        expect(Math.hypot(r.x - old.x, r.y - old.y), `${id} after ${t} s`).toBeLessThan(
          r.v * 0.5 + 0.5,
        );
      }
      before = now;
    }
  });

  test("tractors stay in their field, and sea boats off the land", () => {
    const rounds = new Rounds(city);
    let [ashore, count] = [0, 0];
    for (let t = 0; t < 4000; t += 97) {
      for (const r of all(rounds, t)) {
        const land = shores.some((s) => holds(s, r.x, r.y));
        if (r.tractor) expect(land, r.id).toBe(true);
        else if (r.boat !== "barge") {
          count++;
          if (land) ashore++;
        }
      }
    }
    // Only those on a river have land round them.
    expect(ashore / count).toBeLessThan(0.3);
  });

  test("nobody sails over a runway or a quay", () => {
    const rounds = new Rounds(city);
    const of = (...kinds: number[]) =>
      city.islands.flatMap(({ paths }) =>
        Array.from({ length: paths.kind.length }, (_, i) => i)
          .filter((i) => kinds.includes(paths.kind[i] as number))
          .map((i) => polyAt(paths, i)),
      );
    const dry = of(PATH.quay, PATH.taxi);
    // A river lies on top of the quay it was dug through.
    const river = of(PATH.river);
    let [over, count] = [0, 0];
    for (let t = 0; t < 4000; t += 61) {
      for (const r of all(rounds, t)) {
        if (!r.boat) continue;
        count++;
        const on = (list: Poly[]) => list.some((p) => holds(p, r.x, r.y));
        if (on(dry) && !on(river)) over++;
      }
    }
    expect(over / count).toBeLessThan(0.004);
  });

  test("a tractor that was taken is gone, and what it pulled is still there", () => {
    const rounds = new Rounds(city);
    const r = all(rounds, 10).find((o) => o.tractor);
    if (!r) throw new Error("no tractor");
    rounds.take(r);
    expect(all(rounds, 20).some((o) => o.id === r.id)).toBe(false);
    expect(rounds.left).toEqual([r]);
  });
});
