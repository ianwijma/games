/** The golf course of the rich island (rows 502 and 505): the holes fit on their land, whatever shape that has. */
import { describe, expect, test, vi } from "vitest";
import type { Point } from "./extras";
import { makeCity } from "./generate";
import { type Course, depthOf, far, lengthOf, planCourse } from "./golfplan";
import { cos, Rng, sin, TAU } from "./num";
import { area, holds, type Poly, polyAt } from "./poly";
import { defaults } from "./settings";
import { type Island, PARK, SPOT, SPOT_STRIDE } from "./types";

vi.setConfig({ testTimeout: 90_000 });

/** A piece of land with a point every so many metres, as the map makes them. */
function landOf(corners: Point[]): Poly {
  const out: Poly = { x: [], y: [], tag: [] };
  corners.forEach(([ax, ay], i) => {
    const [bx, by] = corners[(i + 1) % corners.length] as Point;
    const n = Math.ceil(Math.hypot(bx - ax, by - ay) / 12);
    for (let k = 0; k < n; k++) {
      out.x.push(ax + ((bx - ax) * k) / n);
      out.y.push(ay + ((by - ay) * k) / n);
      out.tag.push(0);
    }
  });
  return out;
}
const box = (w: number, d: number): Point[] => [
  [-w / 2, 0],
  [w / 2, 0],
  [w / 2, d],
  [-w / 2, d],
];
/** Round, with bays that cut in deep. */
const lobes = (r: number): Point[] =>
  Array.from({ length: 60 }, (_, k): Point => {
    const a = (k / 60) * TAU;
    const own = r * (1 + 0.28 * sin(a * 3));
    return [cos(a) * own, r + sin(a) * own];
  });

function check(land: Poly, { holes }: Course) {
  const inland = depthOf(land);
  for (const { line } of holes) {
    for (const [x, y] of line) expect(inland(x, y)).toBeGreaterThan(8);
  }
  // Hardly a hole that crosses another one: their greens and tees all lie apart.
  const ends = holes.flatMap(({ line }) => [line[0] as Point, line[line.length - 1] as Point]);
  for (let i = 0; i < ends.length; i++) {
    for (let j = i + 1; j < ends.length; j++) {
      expect(far(ends[i] as Point, ends[j] as Point)).toBeGreaterThan(18);
    }
  }
}

describe.each([
  ["a small piece", box(460, 330), 9],
  ["a long piece", box(620, 400), 9],
  ["a big square", box(760, 760), 18],
  ["land with bays", lobes(420), 18],
])("%s", (_, corners, many) => {
  const land = landOf(corners);
  const course = planCourse(land, [0, 4], [0, 1], new Rng(7, 1, 1));

  test(`gets ${many} holes that all fit`, () => {
    expect(course.holes).toHaveLength(many);
    expect(course.fault).toBeLessThan(9);
    check(land, course);
  });

  test("has short, middle and long holes, and never begins or ends with a short one", () => {
    for (let k = 0; k < many; k += 9) {
      const nine = course.holes.slice(k, k + 9);
      expect(nine.reduce((sum, h) => sum + h.par, 0)).toBe(36);
      expect(nine[0]?.par).not.toBe(3);
      expect(nine[8]?.par).not.toBe(3);
      const mean = (par: number) => {
        const own = nine.filter((h) => h.par === par).map((h) => lengthOf(h.line));
        return own.reduce((a, b) => a + b, 0) / own.length;
      };
      expect(mean(3)).toBeLessThan(mean(4));
      expect(mean(4)).toBeLessThan(mean(5));
    }
  });
});

test("the same dice always make the same course", () => {
  const land = landOf(lobes(400));
  const [a, b] = [1, 2].map(() => planCourse(land, [0, 4], [0, 1], new Rng(3, 1, 1)));
  expect(a).toEqual(b);
});

test.each(["b", "g", "7", "z", "e", "dusk-4821"])("the course of city %s", (seed) => {
  const { islands } = makeCity({ ...defaults(), seed });
  const isle = islands.find((i) => i.far?.parts.includes("mansions")) as Island;
  const lot = isle.lotPark.indexOf(PARK.golf);
  const land = polyAt(isle.lots, lot);
  // The small flags of the green to practise on stand at the club house.
  const flags = [...isle.spotKind.keys()].filter((k) => {
    const [x, y] = [isle.spots[k * SPOT_STRIDE], isle.spots[k * SPOT_STRIDE + 1]];
    return isle.spotKind[k] === SPOT.golfflag && holds(land, x as number, y as number);
  });
  expect(flags).toHaveLength(area(land) > 280_000 ? 18 : 9);
  // No mansion stands on it.
  const [stride, houses] = [isle.buildings.length / isle.buildingKind.length, isle.buildings];
  for (let b = 0; b < isle.buildingKind.length; b++) {
    expect(holds(land, houses[b * stride] as number, houses[b * stride + 1] as number)).toBe(false);
  }
});
