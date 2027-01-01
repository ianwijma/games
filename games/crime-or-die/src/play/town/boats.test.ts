/**
 * What lies at the piers, on the town alone: where somebody can step into a boat, the closest ones, and the marinas. The sea is made by
 * hand: see `testsea.ts`.
 */
import { expect, test, vi } from "vitest";
import { vehicleOf } from "../../drive/vehicles";
import { ashore } from "../afloat";
import type { Kerb } from "../kerb";
import { boxOfKerb } from "../nearby";
import { at, type Sea, start } from "./testsea";

vi.setConfig({ testTimeout: 60_000 });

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
