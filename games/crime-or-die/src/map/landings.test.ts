/** Where the ferry goes (rows 493 and 494): that every city has a line, that it is quicker than driving, and that nothing is in its way. */
import { describe, expect, test, vi } from "vitest";
import { makeCity } from "./generate";
import { SAILS, sharpest } from "./landings";
import { holds } from "./poly";
import { ferryOf, piersOf, quaysOf, withQuays } from "./quays";
import { defaults } from "./settings";
import type { City } from "./types";

vi.setConfig({ testTimeout: 90_000, hookTimeout: 60_000 });

const far = ([ax, ay]: readonly number[], [bx, by]: readonly number[]) =>
  Math.hypot((bx as number) - (ax as number), (by as number) - (ay as number));
/** A spot every so many metres along a line. */
function along(path: readonly (readonly [number, number])[], step: number): [number, number][] {
  return path.slice(1).flatMap((q, k) => {
    const p = path[k] as readonly [number, number];
    const many = Math.max(1, Math.ceil(far(p, q) / step));
    return Array.from({ length: many }, (_, n): [number, number] => {
      const t = n / many;
      return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
    });
  });
}
const isLand = (city: City, x: number, y: number) =>
  city.islands.some(({ shore }) => {
    const poly = { x: [] as number[], y: [] as number[], tag: [] };
    for (let i = 0; i < shore.length; i += 2) {
      poly.x.push(shore[i] as number);
      poly.y.push(shore[i + 1] as number);
    }
    return holds(poly, x, y);
  });

describe.each(["", "a", "b", "e", "k"])("the ferry of city %s", (seed) => {
  const bare = makeCity(seed ? { ...defaults(), seed } : defaults());
  const city = withQuays(bare);
  const ferry = ferryOf(city);
  if (!ferry) throw new Error("no ferry");
  const { landings, path } = ferry;
  const spots = along(path, 20);

  test("joins two islands, and beats a fast driver on a crossing of four minutes at most", () => {
    expect(landings[0].island).not.toBe(landings[1].island);
    const long = path.slice(1).reduce((sum, q, k) => sum + far(path[k] as [number, number], q), 0);
    expect(long / SAILS).toBeLessThan(240);
    expect(ferry.gain).toBeGreaterThan(20);
    // And it never has to turn round.
    expect(sharpest(path)).toBeGreaterThan(-0.35);
  });

  test("begins and ends at its landings, straight out to sea", () => {
    const ends = [path.slice(0, 2), path.slice(-2).reverse()];
    for (const [k, { x, y, dx, dy }] of landings.entries()) {
      const [p, q] = ends[k] as [[number, number], [number, number]];
      expect(far(p, [x, y])).toBeLessThan(0.01);
      const long = far(p, q);
      expect(((q[0] - p[0]) * dx + (q[1] - p[1]) * dy) / long).toBeGreaterThan(0.999);
    }
  });

  test("never crosses land or a bridge, and stays away from the harbours and the piers", () => {
    for (const [x, y] of spots.slice(2)) expect(isLand(city, x, y)).toBe(false);
    for (const { line } of city.bridges) {
      for (let k = 0; k < line.length; k += 3) {
        const at = [line[k] as number, line[k + 1] as number];
        expect(Math.min(...spots.map((p) => far(p, at)))).toBeGreaterThan(60);
      }
    }
    for (const { x, y } of quaysOf(city)) {
      expect(Math.min(...spots.map((p) => far(p, [x, y])))).toBeGreaterThan(150);
    }
    for (const { x, y } of piersOf(city)) {
      expect(Math.min(...spots.map((p) => far(p, [x, y])))).toBeGreaterThan(50);
    }
  });

  test("is the same one every time, and leaves the city as it was", () => {
    const again = withQuays(makeCity(seed ? { ...defaults(), seed } : defaults()));
    expect(ferryOf(again)?.path).toEqual(path);
    expect(city.code).toBe(bare.code);
    // Everything of a landing comes after what was there, so every number in a save still means the same thing.
    for (const { island } of landings) {
      const [old, now] = [bare.islands[island], city.islands[island]];
      const many = old?.spotKind.length ?? 0;
      expect(now?.spotKind.slice(0, many)).toEqual(old?.spotKind);
      expect(now?.spotKind.length).toBeGreaterThan(many);
    }
  });
});

test("a city without harbours has no ferry", () => {
  expect(ferryOf(makeCity(defaults()))).toBeNull();
});
