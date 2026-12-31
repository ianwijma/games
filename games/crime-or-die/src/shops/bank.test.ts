/** Every bank of several cities: you get in, you find a teller, and you get out again. */
import { describe, expect, it, vi } from "vitest";
import { finderOf, type House } from "../map/finder";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import { heightAt } from "../map/terrain";
import type { City } from "../map/types";
import { bankFloor, bankOf, bankRoom } from "./bank";
import { BANK_PLANS } from "./bankplans";
import { doorsOf, roomOf } from "./floors";
import { Inside } from "./inside";
import type { Point } from "./layout";
import { stretch } from "./plan";
import { around, onHouse } from "./sides";
import { onMapOf } from "./units";

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

const others = ["bank-1", "bank-2"].map((seed) => ({ ...defaults(), seed }));
const cities = [defaults(), ...others].map((s) => makeCity(s));
const housesOf = (city: City): House[] => {
  const homes = [...finderOf(city).everyHouse()];
  return city.islands.flatMap((i, n) =>
    i.places
      .filter((p) => p.kind === "bank")
      .flatMap((p) => homes.find((h) => h.island === n && h.index === p.building) ?? []),
  );
};
const all = cities.flatMap((city) =>
  housesOf(city).map((house) => {
    const bank = bankOf(city, house);
    const [unit] = bank ? bankFloor(bank) : [];
    return { city, house, bank, unit, room: unit ? bankRoom(unit) : null };
  }),
);
const banks = all.flatMap(({ city, house, bank, unit, room }) =>
  bank && unit && room ? [{ city, house, site: bank.bank?.site, unit, room }] : [],
);

/** Everywhere somebody gets on foot from a spot, in steps of a quarter of a metre. */
function flood(inside: Inside, from: Point): Point[] {
  const STEP = 0.25;
  const seen = new Map<string, Point>();
  const queue: Point[] = [from];
  for (let head = 0; head < queue.length; head++) {
    const p = queue[head] as Point;
    for (const [da, db] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      const q = { a: p.a + da * STEP, b: p.b + db * STEP };
      const key = `${Math.round(q.a / STEP)},${Math.round(q.b / STEP)}`;
      if (seen.has(key) || q.a < -1 || q.b < -1) continue;
      if (q.a > inside.room.wide + 1 || q.b > inside.room.deep + 1 || !inside.holds(q)) continue;
      const pushed = inside.push(q, 0.3);
      // Where the walls push them back they do not get.
      if (Math.hypot(pushed.a - q.a, pushed.b - q.b) > 0.12) continue;
      seen.set(key, q);
      queue.push(q);
    }
  }
  return [...seen.values()];
}

describe("the drawings", () => {
  it("are whole, and stretch to every size they are meant for", () => {
    for (const p of BANK_PLANS) {
      const wide = p.plan[0]?.length ?? 0;
      for (const line of p.plan) expect(line.length, `${p.style}: ${line}`).toBe(wide);
      const counter = p.plan.findIndex((line) => /[TGC]/.test(line));
      for (const w of [p.wide[0], wide, p.wide[1]]) {
        for (const d of [p.deep[0], p.deep[1]]) {
          const own = stretch(p.plan, w, d, counter);
          expect(own, `${p.style} ${wide}: ${w} x ${d}`).not.toBeNull();
          expect(own?.join("").match(/T/g)?.length).toBe(p.plan.join("").match(/T/g)?.length);
        }
      }
    }
  });
});

describe("banks", () => {
  it("are open in every building that is one, but on a hillside, in all four kinds", () => {
    expect(all.length).toBeGreaterThan(40);
    for (const { city, house: h, room } of all) {
      if (room) continue;
      const ground = [-0.5, 0.5].flatMap((u) =>
        [-0.5, 0.5].map((v) => heightAt(city.terrain, ...onHouse(h, u * h.width, v * h.depth))),
      );
      const what = `${h.island}:${h.index}, ${h.width.toFixed(1)} x ${h.depth.toFixed(1)}`;
      // Under it the ground may climb 0.8 metres.
      expect(Math.max(...ground) - Math.min(...ground), what).toBeGreaterThan(0.8);
    }
    // Wherever you are, there is one on your island.
    for (const city of cities) {
      const open = new Set(banks.filter((b) => b.city === city).map((b) => b.house.island));
      for (const [n, { places }] of city.islands.entries()) {
        if (places.some((p) => p.kind === "bank")) expect(open.has(n)).toBe(true);
      }
    }
    expect(new Set(banks.map((b) => b.site?.style)).size).toBe(4);
    const [first] = housesOf(cities[0] as City);
    expect(bankOf(cities[0] as City, first as House)?.title.name).toBe("Old Money Trust");
  });

  it("lets you walk from the door to an open teller within 12 metres, and to every way out", () => {
    for (const { unit, room } of banks) {
      const inside = new Inside(unit, room);
      inside.people.length = 0;
      const [front, ...others] = room.halls?.exits ?? [];
      if (!front) throw new Error("no door");
      const seen = flood(inside, { a: front.a, b: 1.4 });
      const near = (p: Point) => seen.some((q) => Math.hypot(p.a - q.a, p.b - q.b) < 0.5);
      const what = `${unit.title.name} ${unit.key}, ${unit.wide.toFixed(1)} x ${unit.deep.toFixed(1)}`;
      expect(room.tills.length, what).toBeGreaterThan(0);
      for (const t of room.tills) expect(near(t.pay), `a teller of ${what}`).toBe(true);
      const [close] = room.tills;
      expect(Math.hypot((close?.pay.a ?? 99) - front.a, close?.pay.b ?? 99)).toBeLessThan(12);
      // The lobby with the machines has only its own door.
      for (const e of others.filter((o) => o.db >= 0)) {
        const before = { a: e.a - e.da * 0.6, b: e.b - e.db * 0.6 };
        expect(near(before), `a way out of ${what}`).toBe(true);
      }
      // Nobody gets behind the glass, or into the vault.
      if (room.halls?.bank?.style !== "distrust") {
        for (const t of room.tills)
          expect(near(t.serve), `behind the counter, ${what}`).toBe(false);
      }
    }
  });

  it("nearly always has a second way out, and none ends against a wall", () => {
    let two = 0;
    for (const { city, unit, room } of banks) {
      const exits = room.halls?.exits ?? [];
      const back = exits.filter((e) => e.db >= 0);
      if (back.length > 0) two++;
      for (const e of exits) {
        const [x, y] = onMapOf(unit, e.a + e.da * 1.2, e.b + e.db * 1.2);
        if (e.db >= 0) expect(around(city).built(x, y), `${unit.key}`).toBe(false);
      }
    }
    expect(two / banks.length).toBeGreaterThan(0.9);
  });

  it("holds people who stay where they belong", () => {
    for (const { unit, room } of banks.slice(0, 20)) {
      const inside = new Inside(unit, room);
      expect(inside.people.filter((p) => p.staff).length).toBeGreaterThanOrEqual(room.tills.length);
      expect(inside.people.length).toBeLessThanOrEqual(30);
      for (let k = 0; k < 60 * 20; k++) inside.step(1 / 60, null);
      for (const p of inside.people) {
        if (p.staff || p.gone) continue;
        const { grid } = room;
        expect(grid.at(grid.col(p.a), grid.row(p.b)), `${unit.title.name} ${unit.key}`).not.toBe(1);
      }
    }
  });

  it("is the same behind the same door on every device", () => {
    const { city, house, room } = banks[3] as (typeof banks)[number];
    const [again] = doorsOf(city, house);
    // As numbers: the floor has functions of its own.
    expect(JSON.stringify(again && roomOf(again))).toBe(JSON.stringify(room));
  });
});
