/**
 * What lies at the piers, on the town alone: where somebody can step into a boat, the closest ones, and the hatches and the buyers by the
 * water. The sea is made by hand: see `testsea.ts`.
 */
import { expect, test, vi } from "vitest";
import { vehicleOf } from "../../drive/vehicles";
import { denDoor, densOf } from "../../shops/den";
import { ashore } from "../afloat";
import { docksIn } from "../docks";
import type { Kerb } from "../kerb";
import { boxOfKerb } from "../nearby";
import { at, DIR, type Sea, start } from "./testsea";

vi.setConfig({ testTimeout: 60_000 });
const near6 = (n: number) => expect.closeTo(n, 6);

// --- Where somebody steps in ---

test("where somebody steps in is worked out once for each, until something of a pier changes", () => {
  const { town, ground, stands, berths, piece } = start();
  const looks = vi.spyOn(ground, "at");
  // Beside the pier, and out at sea.
  const [dry, wet] = [berths(20, -1.7), berths(26, -30)];
  const box = boxOfKerb(dry, vehicleOf("splashback"));
  looks.mockImplementation((x, y) => ({ water: ground.wet(x, y), grip: 1, drag: 0 }));
  const spot = ashore(box, ground, () => true);
  expect(spot.dry).toBe(true);
  const tries = () => {
    looks.mockClear();
    const all = [town.berth(dry), town.berth(wet)];
    expect(all).toEqual([{ x: spot.x, y: spot.y }, null]);
    return looks.mock.calls.length > 0;
  };
  expect([tries(), tries()]).toEqual([true, false]);
  expect([...town.berths.keys()]).toEqual([dry.key, wet.key]);
  stands.take(piece(2).key, 0, 0);
  expect(tries()).toBe(true);
});

/** Where somebody steps in is half a metre beside each boat, but for those that are named. */
function dryBeside(sea: Sea, ...none: Kerb[]) {
  const beside = (k: Kerb) => (none.includes(k) ? null : { x: k.x + 0.5, y: k.y - 0.5 });
  return vi.spyOn(sea.town, "berth").mockImplementation(beside);
}

test("the closest place at a pier with water under it, where somebody can step in", () => {
  const sea = start();
  const { town, ground, stands, berths } = sea;
  const { x, y } = at(20, 10);
  // One lies lower on the map than the closest, and one further to the left. But they count from where somebody is.
  const [far, last] = [berths(20, 4), berths(12, 12)];
  const best = berths(24, 12);
  const [gone, dry, high] = [berths(20, 11), berths(22, 10), berths(20, 13)];
  stands.taken.add(gone.key);
  dryBeside(sea, high);
  Object.assign(ground, { wet: (px: number, py: number) => px !== dry.x || py !== dry.y });
  const order = [...stands.moored];
  expect(town.mooringNear(x, y)).toBe(best);
  stands.taken.add(best.key);
  expect(town.mooringNear(x, y)).toBe(far);
  stands.taken.add(far.key);
  expect(town.mooringNear(x, y)).toBe(last);
  stands.taken.add(last.key);
  expect(town.mooringNear(x, y)).toBeUndefined();
  // The list of the city keeps its own order.
  expect(stands.moored).toEqual(order);
});

test("the closest boats that somebody can step into, so many of them", () => {
  const sea = start();
  const { town, stands, berths } = sea;
  const { x, y } = at(20, 10);
  const [third, first, high, gone, second] = [
    ...[berths(20, 3), berths(21, 10, { name: "bobber" }), berths(22, 10)],
    ...[berths(20, 10), berths(20, 13)],
  ] as [Kerb, Kerb, Kerb, Kerb, Kerb];
  stands.taken.add(gone.key);
  dryBeside(sea, high);
  const says = (k: Kerb) => {
    return { key: k.key, label: stands.vehicleAt(k).label, x: k.x + 0.5, y: k.y - 0.5 };
  };
  const all = [first, second, third].map(says);
  const order = [...stands.moored];
  expect([1, 2, 3, 9].map((most) => town.boatsNear(x, y, most))).toEqual([
    ...[all.slice(0, 1), all.slice(0, 2), all, all],
  ]);
  expect(new Set(all.map((o) => o.label)).size).toBe(2);
  expect(stands.moored).toEqual(order);
});

test("the closest boat of one marina, and not of the next one", () => {
  const sea = start();
  const { town, stands, berths } = sea;
  const { x, y } = at(20, 10);
  const [far, high, gone, best, last] = [
    ...[berths(20, 3), berths(22, 10), berths(20, 10), berths(20, 13), berths(12, 12)],
  ] as [Kerb, Kerb, Kerb, Kerb, Kerb];
  berths(20, 10.5);
  stands.taken.add(gone.key);
  dryBeside(sea, high);
  const boats = [far, high, gone, best, last];
  const marina = { name: "Marina", boats, x: 0, y: 0 };
  const says = (k: Kerb) => ({ key: k.key, x: k.x + 0.5, y: k.y - 0.5 });
  expect(town.berthAt(marina, x, y)).toEqual(says(best));
  stands.taken.add(best.key);
  expect(town.berthAt(marina, x, y)).toEqual(says(far));
  stands.taken.add(far.key);
  expect(town.berthAt(marina, x, y)).toEqual(says(last));
  stands.taken.add(last.key);
  expect(town.berthAt(marina, x, y)).toBeNull();
  expect(boats).toEqual([far, high, gone, best, last]);
});

test("where many boats lie together is looked up once", () => {
  const { town, stands, berths } = start();
  for (let k = 0; k < 9; k++) berths(20 + k * 5, 10);
  for (let k = 0; k < 7; k++) berths(20 + k * 5, 400);
  const { marinas } = town;
  expect(marinas.map((m) => m.boats)).toEqual([stands.moored.slice(0, 9)]);
  berths(65, 10);
  expect(town.marinas).toBe(marinas);
});

// --- Hatches and buyers by the water ---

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
    Object.assign(town, { byWater: null });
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

/** One boat at a quay of which the edge is 2.5 metres from it. `dry`: which part of that quay is there, in metres along it. */
function atQuay(dry: (along: number) => boolean = () => true) {
  const sea = start();
  const { town, flow, ground, moored, thing } = sea;
  const k = thing(500, 0, { key: "moor:x:1", what: "car" });
  moored.push(k);
  const [nx, ny] = [Math.cos(1.1), Math.sin(1.1)];
  /** So many metres along the quay from the boat, and so many towards the land. */
  const spot = (along: number, deep: number) => ({
    ...{ x: k.x - ny * along + nx * deep, y: k.y + nx * along + ny * deep },
  });
  const isWet = (x: number, y: number) => {
    const [ex, ey] = [x - k.x, y - k.y];
    return ex * nx + ey * ny < 2.5 || !dry(ey * nx - ex * ny);
  };
  Object.assign(ground, { wet: isWet });
  vi.spyOn(ground, "at").mockImplementation((x, y) => ({ water: isWet(x, y), grip: 1, drag: 0 }));
  const berth = vi.spyOn(town, "berth").mockReturnValue(spot(0, 2));
  const clear = vi.spyOn(flow.works, "isClear").mockReturnValue(true);
  return { sea, k, spot, nx, ny, berth, clear };
}
const closeTo = ({ x, y }: { x: number; y: number }) => ({ x: near6(x), y: near6(y) });

test("who buys boats lies along the pier, and stands three metres from its edge", () => {
  const { sea, k, spot, nx, ny, berth, clear } = atQuay();
  // Eight metres from the boat that lies there. A usual boat has its side 1.2 metres from its middle, and 1.5 further it is dry.
  expect(docksIn(sea.town)).toEqual([
    { ...closeTo(spot(8, 0)), dx: near6(nx), dy: near6(ny), foot: closeTo(spot(8, 5.7)) },
  ]);
  expect(berth).toHaveBeenCalledWith(k);
  expect(clear.mock.calls.every(([, , far]) => far === 6)).toBe(true);
  // Not where a crane is at work.
  clear.mockImplementation((x, y) => Math.hypot(x - spot(8, 0).x, y - spot(8, 0).y) > 1);
  expect(docksIn(sea.town)).toMatchObject([closeTo(spot(-8, 0))]);
  clear.mockReturnValue(false);
  expect(docksIn(sea.town)).toEqual([]);
});

test("the edge is looked for along the whole of a usual boat, and without one nobody buys there", () => {
  // Only a quarter of its length from its middle there is a quay.
  const { sea, spot } = atQuay((along) => Math.abs(Math.abs(along - 8) - 1.9) < 0.3);
  const [dock] = docksIn(sea.town);
  expect(dock).toMatchObject(closeTo(spot(8, 0)));
  const foot = [6.25, 9.75].map((along) => spot(along, 5.7));
  const { x, y } = dock?.foot ?? { x: 0, y: 0 };
  expect(Math.min(...foot.map((p) => Math.hypot(p.x - x, p.y - y)))).toBeLessThan(1e-6);
  expect(docksIn(atQuay(() => false).sea.town)).toEqual([]);
});
