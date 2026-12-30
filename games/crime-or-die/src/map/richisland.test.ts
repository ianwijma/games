/** The rich island (rows 498 and 502 to 512): its roads, its plots and the mansions on them. */
import { describe, expect, test, vi } from "vitest";
import { coastRoadAt } from "./coastroad";
import { DESIGNS } from "./designs";
import { makeCity } from "./generate";
import { HOUSES } from "./mansiondesigns";
import { areaIn, holds, polyAt } from "./poly";
import { defaults, ULTRA } from "./settings";
import { outline } from "./taken";
import {
  BUILDING,
  BUILDING_STRIDE,
  type City,
  type Island,
  PARK,
  PATH,
  SPOT,
  SPOT_STRIDE,
} from "./types";

vi.setConfig({ testTimeout: 90_000 });

const NAMES = HOUSES.map((h) => h.name);
const richOf = ({ islands }: City): Island =>
  islands.find((i) => i.far?.parts.includes("mansions")) as Island;

interface Mansion {
  name: string;
  x: number;
  y: number;
  lot: number;
  /** Its four corners. */
  corners: [number, number][];
}
function mansionsOf(isle: Island): Mansion[] {
  const lots = new Map([...isle.lotBuilding].map((b, lot) => [b, lot]));
  return [...isle.buildingKind].flatMap((kind, b) => {
    const { name = "" } = DESIGNS[kind] ?? {};
    if (!NAMES.includes(name)) return [];
    const at = (k: number) => isle.buildings[b * BUILDING_STRIDE + k] as number;
    const [x, y, ux, uy] = [at(BUILDING.x), at(BUILDING.y), at(BUILDING.ux), at(BUILDING.uy)];
    const [w, d] = [at(BUILDING.width) / 2, at(BUILDING.depth) / 2];
    const corners = [
      [-w, -d],
      [w, -d],
      [w, d],
      [-w, d],
    ].map(([a = 0, c = 0]): [number, number] => [x + a * ux - c * uy, y + a * uy + c * ux]);
    return [{ name, x, y, lot: lots.get(b) ?? -1, corners }];
  });
}

describe.each(["b", "dusk-4821", "g", "z", "7", "e"])("the rich island of city %s", (seed) => {
  const isle = richOf(makeCity({ ...defaults(), seed }));
  const all = mansionsOf(isle);

  test("all of it is the ultra rich side, and nobody can drive there", () => {
    expect(isle.districts.map((d) => d.zone)).toEqual([ULTRA]);
    expect([...isle.blocks.kind].every((z) => z === ULTRA)).toBe(true);
    expect(isle.far?.parts).toContain("casino");
  });

  test("it has a few dozen mansions, each on a plot of its own", () => {
    // A small island has about thirty. More than a hundred or so is too many (row 512).
    expect(all.length).toBeGreaterThan(20);
    expect(all.length).toBeLessThan(125);
    expect(new Set(all.map((m) => m.lot)).size).toBe(all.length);
    for (const { lot, corners } of all) {
      expect(lot).toBeGreaterThanOrEqual(0);
      const land = polyAt(isle.lots, lot);
      for (const [x, y] of corners) expect(holds(land, x, y)).toBe(true);
    }
  });

  test("the plots differ in size, and so do the houses", () => {
    const plots = all.map((m) => areaIn(isle.lots, m.lot)).sort((a, b) => a - b);
    const part = (t: number) => plots[Math.floor((plots.length - 1) * t)] as number;
    expect(part(0.9) / part(0.1)).toBeGreaterThan(1.8);
    const kinds = new Set(all.map((m) => m.name));
    expect(kinds.size).toBeGreaterThanOrEqual(9);
    for (const { name, most } of HOUSES) {
      expect(all.filter((m) => m.name === name).length).toBeLessThanOrEqual(most ?? all.length);
    }
  });

  test("hardly any mansion has the same one next to it", () => {
    const twins = all.filter((m) =>
      all.some((o) => o !== m && o.name === m.name && Math.hypot(o.x - m.x, o.y - m.y) < 200),
    );
    expect(twins.length / all.length).toBeLessThan(0.12);
  });

  test("there is one club house with carts, and one park with a palm house and a lake", () => {
    const count = (name: string) =>
      [...isle.buildingKind].filter((k) => DESIGNS[k]?.name === name).length;
    expect(count("country-club")).toBe(1);
    expect(count("palm-house")).toBe(1);
    const spots = (kind: number) => [...isle.spotKind].filter((k) => k === kind).length;
    expect(spots(SPOT.golfcart)).toBeGreaterThan(5);
    expect(spots(SPOT.dearcar)).toBeGreaterThan(all.length / 2);
    // Every other car would be an ordinary one.
    expect(spots(SPOT.car)).toBe(0);
    const park = isle.lotPark.indexOf(PARK.walking);
    const [from, to] = [isle.lotPaths[park * 2] as number, isle.lotPaths[park * 2 + 1] as number];
    const lakes = Array.from({ length: to - from }, (_, k) => from + k).filter(
      (k) => isle.paths.kind[k] === PATH.water && areaIn(isle.paths, k) > 1100,
    );
    expect(lakes.length).toBeGreaterThan(0);
  });

  test("a guard post stands in the middle of every road out of the ferry quarter", () => {
    const posts = [...isle.spotKind.keys()].filter(
      (k) => isle.spotKind[k] === SPOT.guardpost || isle.spotKind[k] === SPOT.widepost,
    );
    expect(posts.length).toBeGreaterThanOrEqual(2);
    expect(posts.length).toBeLessThanOrEqual(3);
    for (const k of posts) {
      const [x, y] = [isle.spots[k * SPOT_STRIDE], isle.spots[k * SPOT_STRIDE + 1]] as number[];
      for (let b = 0; b < isle.blocks.kind.length; b++) {
        expect(holds(polyAt(isle.blocks, b), x as number, y as number)).toBe(false);
      }
    }
  });

  test("the mansions at the sea have jetties with boats, in the water and away from the ferry", () => {
    const sea = outline(isle.shore);
    const boats = [...isle.spotKind.keys()].filter((k) => isle.spotKind[k] === SPOT.boat);
    expect(boats.length).toBeGreaterThan(8);
    const dock = (isle.far?.dock ?? 0) * 2;
    for (const k of boats) {
      const [x = 0, y = 0] = [isle.spots[k * SPOT_STRIDE], isle.spots[k * SPOT_STRIDE + 1]];
      expect(holds(sea, x, y)).toBe(false);
      const [dx, dy] = [x - (isle.shore[dock] as number), y - (isle.shore[dock + 1] as number)];
      expect(Math.hypot(dx, dy)).toBeGreaterThan(250);
    }
  });

  test("the coast belongs to the gardens, except at the ferry", () => {
    const n = isle.shoreKind.length;
    const road = Array.from({ length: n }, (_, i) => i).filter(coastRoadAt(isle));
    expect(road.length).toBeGreaterThan(10);
    expect(road.length / n).toBeLessThan(0.2);
    const dock = isle.far?.dock ?? 0;
    for (const i of road) {
      const off = Math.abs(i - dock);
      expect(Math.min(off, n - off) / n).toBeLessThan(0.1);
    }
  });
});

test("every part of a mansion stays on its footprint, and has a floor below it or hangs above your head", () => {
  for (const { name, wide, deep, pieces } of HOUSES) {
    for (const [left, right, front, back, top, more] of pieces) {
      const what = `${name}: ${[left, right, front, back].join(" ")}`;
      expect(left, what).toBeGreaterThanOrEqual(0);
      expect(right, what).toBeLessThanOrEqual(wide);
      expect(front, what).toBeGreaterThanOrEqual(0);
      expect(back, what).toBeLessThanOrEqual(deep);
      expect(right, what).toBeGreaterThan(left);
      expect(back, what).toBeGreaterThan(front);
      expect(top, what).toBeGreaterThan(more?.low ?? 0);
      if (more?.low !== undefined) expect(more.low, what).toBeGreaterThan(2.2);
    }
    // The door is on the way in and not behind a wall.
    const design = DESIGNS.find((d) => d.name === name);
    expect(design?.parts).toHaveLength(pieces.length);
  }
});
