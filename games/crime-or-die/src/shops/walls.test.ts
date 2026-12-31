/** Nobody walks through a wall or a window, in every kind of building with shops or guests (feedback 202). */
import { expect, test, vi } from "vitest";
import { Finder } from "../map/finder";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import type { City } from "../map/types";
import { bankOf } from "./bank";
import { levelsOf, roomOf } from "./floors";
import { hotelOf } from "./hotel";
import { Inside } from "./inside";
import { mallOf } from "./mall";
import type { Point, Side } from "./spots";
import type { Mall } from "./unit";
import { unitsOf } from "./units";

vi.setConfig({ testTimeout: 120_000 });
const city: City = makeCity(defaults());
const houses = [...new Finder(city).everyHouse()];

/** Whether a step from `p` to `q` goes through the middle of this wall. */
function through(w: Side, p: Point, q: Point): boolean {
  const flat = w.a1 - w.a0 > w.b1 - w.b0;
  const [mid, lo, hi] = flat ? [(w.b0 + w.b1) / 2, w.a0, w.a1] : [(w.a0 + w.a1) / 2, w.b0, w.b1];
  const [from, to] = flat ? [p.b - mid, q.b - mid] : [p.a - mid, q.a - mid];
  if (from * to >= 0) return false;
  const part = from / (from - to);
  const at = flat ? p.a + (q.a - p.a) * part : p.b + (q.b - p.b) * part;
  return at > lo && at < hi;
}

/** Who goes through what, in so many seconds in which something bangs now and then. */
function watch(inside: Inside, seconds: number): string[] {
  const { people, room, unit } = inside;
  const bad = new Set<string>();
  const dt = 1 / 20;
  for (let t = 0; t < seconds; t += dt) {
    const was = people.map(({ a, b }) => ({ a, b }));
    // Halfway they all run, and two of them are thrown over the floor.
    if (Math.abs(t - seconds / 2) < dt / 2) {
      inside.floor(0, 6, 2, false, false);
      inside.floor(people.length - 1, -6, 2, false, false);
      inside.panic(people[Math.floor(people.length / 2)] ?? { a: 5, b: 5 });
    }
    inside.step(dt, null, t, 12);
    for (const [n, p] of people.entries()) {
      const old = was[n] as Point;
      if (Math.abs(p.a - old.a) + Math.abs(p.b - old.b) > 1 || (p.a === old.a && p.b === old.b)) {
        continue;
      }
      for (const w of room.walls) {
        if (!through(w, old, p)) continue;
        const what = w.glass === undefined ? "wall" : "window";
        bad.add(`${unit.key}: ${p.staff ? "staff" : "guest"} ${n} through a ${what}`);
      }
    }
  }
  return [...bad];
}

const some = <T>(all: readonly T[], many: number): T[] => {
  const step = Math.max(1, Math.floor(all.length / many));
  return all.filter((_, k) => k % step === 0).slice(0, many);
};
const floors = (of: (c: City, h: (typeof houses)[number]) => Mall | null, many: number) =>
  some(
    houses.flatMap((h) => of(city, h) ?? []),
    many,
  ).flatMap((m) => levelsOf(m));

test("in malls", () => {
  const all = some(floors(mallOf, 12), 16);
  expect(all.length).toBe(16);
  expect(all.flatMap((u) => watch(new Inside(u, roomOf(u)), 60))).toEqual([]);
});
test("in hotels and banks", () => {
  const all = [...some(floors(hotelOf, 8), 8), ...some(floors(bankOf, 4), 4)];
  expect(all.length).toBe(12);
  expect(all.flatMap((u) => watch(new Inside(u, roomOf(u)), 60))).toEqual([]);
});
test("whoever stands on the spot of a customer steps aside, and does not fly out of the city", () => {
  const [u] = houses.flatMap((h) => unitsOf(city, h)).filter((o) => !o.mall && o.wide > 9);
  if (!u) throw new Error("No shop");
  const shop = new Inside(u, roomOf(u));
  const [q] = shop.people.filter((p) => !p.staff);
  if (!q) throw new Error("Nobody shops here");
  for (const off of [1e-9, 1e-6, 1e-3, 0.02, 0.3]) {
    const at = { a: q.a + off, b: q.b };
    const to = shop.push(at, 0.3);
    expect(Math.hypot(to.a - at.a, to.b - at.b), `${off}`).toBeLessThan(1.2);
  }
});
test("in shops on the street", () => {
  const kinds = new Map(houses.flatMap((h) => unitsOf(city, h)).map((u) => [u.kind.id, u]));
  expect(kinds.size).toBeGreaterThan(40);
  expect([...kinds.values()].flatMap((u) => watch(new Inside(u, roomOf(u)), 40))).toEqual([]);
});
