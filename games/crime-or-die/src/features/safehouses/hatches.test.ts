/**
 * The hatches of the safehouses, on the town alone: what of its houses, its streets and what stands there is in the way of one. The sea is made
 * by hand: see `play/town/testsea.ts`. Which boat and which spot it takes, on paper: `rules.test.ts`.
 */
import { expect, test, vi } from "vitest";
import type { Kerb } from "../../play/kerb";
import { at, DIR, start } from "../../play/town/testsea";
import { denDoor, densOf } from "../../shops/den";

vi.setConfig({ testTimeout: 60_000 });
const near6 = (n: number) => expect.closeTo(n, 6);

/** The first safehouse of the city, with one boat 40 metres from its door. Whoever steps off that one goes to one side of it. */
function byDen() {
  const sea = start();
  const { town, flow, ground, moored, thing } = sea;
  const [unit] = densOf(flow.city);
  if (!unit) throw new Error("no safehouse");
  const [dx, dy] = denDoor(unit);
  const k = thing(0, 0, { key: "moor:x:1", what: "car", x: dx + 40, y: dy });
  moored.push(k);
  const [c, s] = [Math.cos(DIR), Math.sin(DIR)];
  vi.spyOn(town, "berth").mockReturnValue({ x: k.x + 3 * c, y: k.y + 3 * s });
  Object.assign(ground, { wet: (x: number, y: number) => Math.hypot(x - k.x, y - k.y) < 1 });
  const houses = vi.spyOn(flow.finder, "housesIn").mockReturnValue(new Set() as never);
  const roads = vi.spyOn(flow.roads, "stretchesIn").mockReturnValue([]);
  /** Straight on is the first spot for a hatch. This is its corner that is furthest from the boat. */
  const hatch = { x: k.x + 5.2 * c, y: k.y + 5.2 * s };
  const corner = { x: hatch.x + 0.95, y: hatch.y + 0.95 };
  /** Whether the hatch still is there, with what stands around now. */
  const isFree = () => {
    Object.assign(town.systems.safehouses, { byWater: null });
    const door = town.waterDoors.find((d) => d.unit === unit);
    if (!door) throw new Error("no hatch at all");
    return Math.hypot(door.x - hatch.x, door.y - hatch.y) < 0.001;
  };
  return { ...sea, k, unit, houses, roads, hatch, corner, isFree };
}
/** So many metres further out than the corner of a hatch, so nothing else of it is closer. */
const out = ({ x, y }: { x: number; y: number }, far: number) => ({
  ...{ x: x + far * Math.SQRT1_2, y: y + far * Math.SQRT1_2 },
});

test("the hatch to a safehouse lies where they step off, and is looked up once", () => {
  const { town, k, unit, hatch, isFree } = byDen();
  expect(isFree()).toBe(true);
  const doors = town.waterDoors;
  const [ex, ey] = [k.x - hatch.x, k.y - hatch.y];
  expect(doors.find((d) => d.unit === unit)).toEqual({
    ...{ unit, x: near6(hatch.x), y: near6(hatch.y) },
    ...{ dx: near6(ex / 5.2), dy: near6(ey / 5.2) },
  });
  Object.assign(town.stands, { moored: [] });
  expect(town.waterDoors).toBe(doors);
});

test("a pier that breaks later moves no hatch, though where somebody steps in is asked anew", () => {
  const { town, k, stands, piece } = byDen();
  const doors = town.waterDoors;
  town.berths.set(k.key, null);
  stands.take(piece(2).key, 0, 0);
  expect(town.berths.size, "the break counted").toBe(0);
  expect(town.waterDoors).toBe(doors);
});

test("what stands there is in its way, as wide as it is and a bit more. A car is not", () => {
  const { kerbs, lays, corner, isFree } = byDen();
  const tries = (far: number, more: Partial<Kerb> = {}) => {
    kerbs.length = 0;
    // The first of the list is far away.
    lays(0, 0);
    lays(0, 0, { ...out(corner, far), ...more });
    return isFree();
  };
  expect([tries(0.79), tries(0.81)]).toEqual([false, true]);
  expect([tries(1.79, { round: 1.5 }), tries(1.81, { round: 1.5 })]).toEqual([false, true]);
  expect([tries(0.29, { round: 0 }), tries(0.31, { round: 0 })]).toEqual([false, true]);
  expect(tries(0, { what: "car" })).toBe(true);
  expect(tries(0, { what: "tree" })).toBe(false);
});

test("a house is in its way, up to 0.6 metres from its walls", () => {
  const { houses, corner, isFree } = byDen();
  const [u, v] = [
    [Math.SQRT1_2, Math.SQRT1_2],
    [-Math.SQRT1_2, Math.SQRT1_2],
  ] as const;
  const size = { width: 10, depth: 6 };
  const tries = (far: number, [ux, uy]: readonly [number, number]) => {
    const away = { ...at(0, 0), ux, uy, ...size };
    houses.mockReturnValue(new Set([away, { ...out(corner, far), ux, uy, ...size }]) as never);
    return isFree();
  };
  // With its side to it, and with its front.
  expect([tries(5.59, u), tries(5.61, u)]).toEqual([false, true]);
  expect([tries(3.59, v), tries(3.61, v)]).toEqual([false, true]);
  for (const [x0, y0, x1, y1] of houses.mock.calls) expect([x0, y0]).toEqual([x1, y1]);
  const [first] = houses.mock.calls;
  expect(Math.hypot((first?.[0] ?? 0) - corner.x, (first?.[1] ?? 0) - corner.y)).toBeLessThan(3);
});

test("a road is in its way, as far as it is wide", () => {
  const { roads, corner, isFree } = byDen();
  const line = (more: number) => ({
    nearest: (x: number, y: number) => ({ off: Math.hypot(x - corner.x, y - corner.y) + more }),
  });
  const tries = (off: number) => {
    roads.mockReturnValue([
      { half: 4, line: line(90) },
      { half: 4, line: line(off) },
    ] as never);
    return isFree();
  };
  expect([tries(3.99), tries(4.01)]).toEqual([false, true]);
  const [x0, y0, x1, y1] = roads.mock.calls[0] ?? [0, 0, 0, 0];
  expect([x1 - x0, y1 - y0]).toEqual([near6(120), near6(120)]);
  expect(Math.hypot((x0 + x1) / 2 - corner.x, (y0 + y1) / 2 - corner.y)).toBeLessThan(3);
});
