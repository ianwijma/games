import { expect, test, vi } from "vitest";
import { drivable } from "./bends";
import type { Point } from "./extras";
import { makeCity } from "./generate";
import { toPath } from "./lineends";
import { holds, polyAt } from "./poly";
import { defaults } from "./settings";
import { BUILDING, BUILDING_STRIDE } from "./types";

vi.setConfig({ testTimeout: 60_000 });

const cities = ["dusk-4821", "a", "c"].map((seed) =>
  makeCity({ ...defaults(), "transit-mix": "tram-and-express-and-metro", seed }),
);
const islands = cities.flatMap((c) => c.islands);

/** The radius of the tightest bend, measured over 8 metres of the line. */
function tightest(path: ArrayLike<number>): number {
  const spots: Point[] = [];
  for (let i = 0; i + 3 < path.length; i += 2) {
    const [ax, ay] = [path[i] as number, path[i + 1] as number];
    const [ex, ey] = [(path[i + 2] as number) - ax, (path[i + 3] as number) - ay];
    const parts = Math.max(1, Math.ceil(Math.hypot(ex, ey)));
    for (let k = 0; k < parts; k++) spots.push([ax + (ex * k) / parts, ay + (ey * k) / parts]);
  }
  let least = Infinity;
  for (let i = 4; i + 4 < spots.length; i++) {
    const [[px, py], [x, y], [qx, qy]] = [spots[i - 4], spots[i], spots[i + 4]] as Point[] as [
      Point,
      Point,
      Point,
    ];
    const [ax, ay, bx, by] = [x - px, y - py, qx - x, qy - y];
    const turn = Math.abs(Math.atan2(ax * by - ay * bx, ax * bx + ay * by));
    const long = (Math.hypot(ax, ay) + Math.hypot(bx, by)) / 2;
    if (turn > 0.01) least = Math.min(least, long / turn);
  }
  return least;
}

test("trams and elevated trains never take a corner without a real bend", () => {
  for (const { transit } of islands) {
    for (const { system, name, path } of transit.lines) {
      if (system !== "tram" && system !== "express") continue;
      const least = system === "tram" ? 6 : 11;
      expect(tightest(path), `${system} ${name}`).toBeGreaterThan(least);
    }
  }
});

test("two corners close to each other become one good bend", () => {
  const way = (points: Point[]) => points.map((at) => ({ at, half: 9 }));
  const drive = { spare: 1, least: 14, most: 34 };
  const flat = (points: Point[]) => points.flat();
  // Round a corner that the road takes in two steps, one metre apart.
  const corner = drivable(
    way([
      [0, 0],
      [100, 0],
      [101, 1],
      [101, 100],
    ]),
    drive,
  );
  expect(tightest(flat(corner))).toBeGreaterThan(20);
  // It still starts and ends where it did.
  expect([corner[0], corner[corner.length - 1]]).toEqual([
    [0, 0],
    [101, 100],
  ]);
  // Straight on stays straight on.
  const straight = drivable(
    way([
      [0, 0],
      [50, 0],
      [100, 0],
    ]),
    drive,
  );
  expect(straight.every(([, y]) => y === 0)).toBe(true);
});

test("nothing stands under an elevated loop, and its legs never in a street", () => {
  let loops = 0;
  for (const island of islands) {
    const { transit, buildings, blocks } = island;
    const shapes = Array.from({ length: blocks.kind.length }, (_, b) => polyAt(blocks, b));
    for (const { system, name, ends } of transit.lines) {
      if (system !== "express") continue;
      for (const end of ends) {
        if (end.kind !== "loop") continue;
        loops++;
        for (let b = 0; b < buildings.length; b += BUILDING_STRIDE) {
          const at = (k: number) => buildings[b + k] as number;
          const [x, y] = [at(BUILDING.x), at(BUILDING.y)];
          const near = Math.min(at(BUILDING.width), at(BUILDING.depth)) / 2 + 2;
          expect(toPath(end.path, x, y).off, `${name}: a house at ${x}, ${y}`).toBeGreaterThan(
            near,
          );
        }
        expect(end.legs.length).toBeGreaterThanOrEqual(12);
        for (let i = 0; i < end.legs.length; i += 4) {
          const [x, y] = [end.legs[i] as number, end.legs[i + 1] as number];
          expect(
            shapes.some((p) => holds(p, x, y)),
            `${name}: a leg at ${x}, ${y}`,
          ).toBe(true);
        }
      }
    }
  }
  expect(loops).toBeGreaterThan(3);
});
