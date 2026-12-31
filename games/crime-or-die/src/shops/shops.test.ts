import { describe, expect, it, vi } from "vitest";
import { canWrite, onSheet } from "../draw/signs";
import { Finder } from "../map/finder";
import { makeCity } from "../map/generate";
import { defaults, ZONES } from "../map/settings";
import { BACK } from "./back";
import { BANK_SIGNS } from "./bank";
import { onBelt } from "./belt";
import { HOTEL_SIGNS } from "./hotel";
import { Inside } from "./inside";
import { type ShopKind, THING_SIZE } from "./kind";
import { SHOP_KINDS } from "./kinds";
import { doorOf, isFree, layoutOf, passes } from "./layout";
import { titleFor } from "./names";
import type { Room } from "./room";
import { around } from "./sides";
import { HIGH_END } from "./special";
import type { Unit } from "./unit";
import { floorOf, onMapOf, unitsOf } from "./units";

const backOnly = (id: string) => BACK.some((k) => k.id === id);

vi.setConfig({ testTimeout: 60_000 });

/** Rooms of several sizes for one kind, from the smallest it takes to the biggest. */
function rooms(kind: ShopKind, seeds: number): Room[] {
  const out: Room[] = [];
  for (let k = 0; k < seeds; k++) {
    const t = seeds > 1 ? k / (seeds - 1) : 0;
    const wide = kind.wide[0] + (kind.wide[1] - kind.wide[0]) * t;
    const deep = kind.deep[0] + ((kind.deep[1] - kind.deep[0]) * ((k * 7) % seeds)) / seeds;
    out.push(layoutOf(kind, wide, deep, 1000 + k));
  }
  return out;
}

describe("the shops", () => {
  it("have a name, a sign and prices of their own", () => {
    expect(new Set(SHOP_KINDS.map((k) => k.id)).size).toBe(SHOP_KINDS.length);
    expect(new Set(SHOP_KINDS.map((k) => k.name)).size).toBe(SHOP_KINDS.length);
    expect(SHOP_KINDS.length).toBeGreaterThan(65);
    for (const k of SHOP_KINDS) {
      expect(k.sign.length, k.name).toBeLessThanOrEqual(11);
      expect(canWrite(k.sign), k.sign).toBe(true);
      expect(k.goods.length, k.name).toBeGreaterThan(1);
      for (const g of k.goods) expect(g.price, g.name).toBeGreaterThan(0);
    }
  });

  it("have their sign on the sheet, and so do the hotels and the banks", () => {
    for (const sign of [...SHOP_KINDS.map((k) => k.sign), ...HOTEL_SIGNS, ...BANK_SIGNS]) {
      expect(canWrite(sign), sign).toBe(true);
      expect(onSheet(sign), sign).toBe(true);
    }
  });

  it("of one family each have a name of their own, that fits on the front", () => {
    const family = SHOP_KINDS.filter((k) => k.family);
    expect(family.length).toBeGreaterThanOrEqual(16);
    for (const kind of family) {
      const names = new Set<string>();
      for (let seed = 0; seed < 200; seed++) {
        const { name, slogan, sign } = titleFor(kind, seed);
        expect(titleFor(kind, seed).name).toBe(name);
        expect(name).not.toMatch(/[{}]/);
        expect(slogan.length, name).toBeGreaterThan(5);
        expect(sign.length, sign).toBeLessThanOrEqual(11);
        expect(canWrite(sign), sign).toBe(true);
        names.add(name);
      }
      expect(names.size, kind.name).toBeGreaterThan(11);
    }
  });

  it("can always be walked through, from the door to the till and the back", () => {
    for (const kind of SHOP_KINDS) {
      for (const room of rooms(kind, 24)) {
        expect(passes(room), `${kind.name} of ${room.wide} by ${room.deep}`).toBe(true);
        expect(room.tills.length).toBeGreaterThan(0);
      }
    }
  });

  it("have nothing that stands in something else or in a wall", () => {
    for (const kind of SHOP_KINDS) {
      for (const room of rooms(kind, 8)) {
        const all = [...room.things, ...room.counters];
        all.forEach((a, i) => {
          expect(a.a0, kind.name).toBeGreaterThan(0.29);
          expect(a.a1, kind.name).toBeLessThan(room.wide - 0.29);
          expect(a.b1, kind.name).toBeLessThan(room.deep - 0.29);
          for (const b of all.slice(i + 1)) {
            const over =
              Math.min(a.a1, b.a1) - Math.max(a.a0, b.a0) > 0.3 &&
              Math.min(a.b1, b.b1) - Math.max(a.b0, b.b0) > 0.3;
            const what = "thing" in a ? a.thing : "counter";
            expect(over, `${kind.name}: ${what} on ${"thing" in b ? b.thing : "counter"}`).toBe(
              false,
            );
          }
        });
      }
    }
  });

  it("are full enough to look like a shop, and differ from each other", () => {
    for (const kind of SHOP_KINDS) {
      const seen = new Set<string>();
      for (const room of rooms(kind, 8)) {
        const floor = room.wide * Math.min(room.split, room.deep);
        const taken = room.things
          .filter((t) => !t.behind)
          .reduce((sum, t) => sum + (t.a1 - t.a0) * (t.b1 - t.b0), 0);
        const part = taken / floor;
        expect(part, `${kind.name}, ${room.wide} by ${room.deep}`).toBeGreaterThan(0.018);
        expect(part, kind.name).toBeLessThan(0.6);
        expect(room.spots.length, kind.name).toBeGreaterThan(0);
        const one = layoutOf(kind, kind.wide[1], kind.deep[1], seen.size + 5);
        seen.add(JSON.stringify(one.things.map((t) => [t.thing, t.a0, t.b0])));
      }
      expect(seen.size, kind.name).toBe(8);
      const again = () => JSON.stringify(layoutOf(kind, kind.wide[0], kind.deep[1], 77).things);
      expect(again()).toBe(again());
    }
  });

  it("that are casinos have tables with dealers, many slots, and pits you see as such", () => {
    const TABLES = ["blackjack", "roulette", "craps", "poker", "sicbo", "baccarat"];
    const casinos = SHOP_KINDS.filter((k) => k.casino);
    expect(casinos.length).toBe(12);
    for (const kind of casinos) {
      for (const room of rooms(kind, 30)) {
        const name = `${kind.name}, ${room.wide} by ${room.deep}`;
        const tables = room.things.filter((t) => TABLES.includes(t.thing));
        const slots = room.things.filter((t) => t.thing === "slot" || t.thing === "bandit");
        expect(tables.length, name).toBeGreaterThan(1);
        // Also in the smallest one, beside a table of every game (row 492).
        expect(slots.length, name).toBeGreaterThan(5);
        expect(room.tables?.dealers.length, name).toBeGreaterThan(0);
        for (const d of room.tables?.dealers ?? []) {
          const on = (t: { a0: number; a1: number; b0: number; b1: number }) =>
            d.a > t.a0 + 0.1 && d.a < t.a1 - 0.1 && d.b > t.b0 + 0.1 && d.b < t.b1 - 0.1;
          expect(tables.some(on), `${name}: a dealer on a table`).toBe(false);
        }
      }
      const big = layoutOf(kind, kind.wide[1], kind.deep[1], 5);
      const many = big.things.filter((t) => TABLES.includes(t.thing)).length;
      expect(many, kind.name).toBeGreaterThan(kind.only ? 7 : 3);
    }
  });

  it("where you eat have a dining room: many tables, and a palace fewer than a burger place", () => {
    const TABLES = ["cafe", "linen", "booth", "grilltable", "longtable"];
    const perTen = (id: string) => {
      const kind = SHOP_KINDS.find((k) => k.id === id);
      if (!kind) throw new Error(`No ${id}`);
      const all = rooms(kind, 20).map((room) => {
        const tables = room.things.filter((t) => TABLES.includes(t.thing)).length;
        return (tables / (room.wide * room.split)) * 100;
      });
      return all.reduce((a, b) => a + b, 0) / all.length;
    };
    for (const id of ["pizzeria", "nonna", "curry", "pasta", "pleabargain", "burger", "thai"]) {
      expect(perTen(id), id).toBeGreaterThan(3);
    }
    expect(perTen("gruel")).toBeGreaterThan(1.5);
    expect(perTen("larceny")).toBeGreaterThan(1.8);
    expect(perTen("larceny")).toBeLessThan(perTen("burger") * 0.75);
  });

  it("with a sushi train come in many shapes, and the belt goes all the way round", () => {
    const shapes = new Set<string>();
    for (const kind of SHOP_KINDS.filter((k) => k.belt)) {
      let without = 0;
      for (const room of rooms(kind, 60)) {
        const { belt } = room;
        if (!belt) {
          without++;
          continue;
        }
        shapes.add(belt.shape);
        expect(belt.stools.length).toBeGreaterThan(5);
        const inIsland = (a: number, b: number) =>
          belt.cells.some((c) => a > c.a0 && a < c.a1 && b > c.b0 && b < c.b1);
        let last = onBelt(belt, 0);
        for (let t = 0.1; t <= belt.long + 0.1; t += 0.1) {
          const p = onBelt(belt, t);
          expect(Math.hypot(p.a - last.a, p.b - last.b)).toBeLessThan(0.11);
          // A hair aside, because it can be right between two rectangles.
          expect(inIsland(p.a + 0.01, p.b + 0.01), belt.shape).toBe(true);
          last = p;
        }
        for (const s of belt.stools) {
          expect(inIsland(s.a, s.b), `stool of ${belt.shape}`).toBe(false);
          // The belt is right before their nose.
          expect(inIsland(s.a + s.da * 0.8, s.b + s.db * 0.8)).toBe(true);
        }
      }
      expect(without, kind.name).toBeLessThan(6);
    }
    expect(shapes.size).toBeGreaterThanOrEqual(6);
  });

  it("that are toilets are used: one at a time, in a stall with an open door, right before the bowl", () => {
    const kind = SHOP_KINDS.find((k) => k.id === "toilet");
    if (!kind) throw new Error("No toilets");
    let [used, stalls] = [0, 0];
    for (const [k, room] of rooms(kind, 12).entries()) {
      const { wide, deep } = room;
      const place = { key: `t${k}`, house: {}, title: {}, face: "alley", x: 0, y: 0, ux: 1, uy: 0 };
      const unit = { ...place, kind, wide, deep, seed: 1000 + k } as unknown as Unit;
      const inside = new Inside(unit, room);
      const own = room.things.filter((t) => t.thing === "stall");
      stalls += own.length;
      /** The stall somebody stands in, or in the door of. */
      const stallOf = ({ a, b }: { a: number; b: number }, door = 0.15) =>
        own.find((t) => a > t.a0 - door && a < t.a1 + door && b > t.b0 - door && b < t.b1 + door);
      const users = new Set<unknown>();
      for (let t = 0; t < 240; t += 0.1) {
        inside.step(0.1, null);
        const now = inside.people.flatMap((p) => {
          const bowl = inside.relief(p);
          return bowl ? [{ p, bowl }] : [];
        });
        for (const { p, bowl } of now) {
          users.add(p);
          const stall = stallOf(bowl, 0);
          expect(stall, `${k}: no stall there`).toBeDefined();
          expect(isFree(stall?.dice ?? 1), `${k}: through a closed door`).toBe(true);
          expect(stallOf(p), `${k}: outside the stall`).toBeDefined();
          // They look at it, so it also ends up there.
          const far = Math.hypot(bowl.a - p.a, bowl.b - p.b);
          const ahead = (bowl.a - p.a) * p.da + (bowl.b - p.b) * p.db;
          expect(ahead / far, `${k}: past it`).toBeGreaterThan(0.95);
          expect(far).toBeLessThan(1.05);
        }
        expect(new Set(now.map(({ bowl }) => bowl)).size, `${k}: two in one`).toBe(now.length);
      }
      used += users.size;
    }
    expect(stalls).toBeGreaterThan(20);
    expect(used).toBeGreaterThan(8);
  });

  it("know the size of everything they use", () => {
    for (const [name, [long, deep]] of Object.entries(THING_SIZE)) {
      expect((long * 2) % 1, name).toBe(0);
      expect((deep * 2) % 1, name).toBe(0);
    }
  });

  it("open in a good part of the buildings of a city, inside the walls of that building", () => {
    const city = makeCity(defaults());
    const finder = new Finder(city);
    const kinds = new Map<string, number>();
    let open = 0;
    let several = 0;
    for (const house of finder.housesIn(-9000, -9000, 9000, 9000)) {
      const units = unitsOf(city, house);
      if (units.length > 1) several++;
      expect(new Set(units.map((u) => u.kind)).size).toBe(units.length);
      units.forEach((a, i) => {
        // Beside each other or back to back, never in each other, on whatever side they are.
        const p = floorOf(a);
        expect(p.u0).toBeGreaterThan(-house.width / 2 - 0.01);
        expect(p.u1).toBeLessThan(house.width / 2 + 0.01);
        expect(p.v1).toBeLessThan(house.depth / 2 + 0.01);
        for (const b of units.slice(i + 1)) {
          const q = floorOf(b);
          const wide = Math.min(p.u1, q.u1) - Math.max(p.u0, q.u0);
          const deep = Math.min(p.v1, q.v1) - Math.max(p.v0, q.v0);
          expect(Math.min(wide, deep), `${a.key} and ${b.key}`).toBeLessThan(0.02);
        }
      });
    }
    // Another device finds the same ones.
    const other = makeCity(defaults());
    for (const house of [...finder.everyHouse()].filter((h) => h.index % 9 === 0)) {
      expect(unitsOf(other, house)).toEqual(unitsOf(city, house));
    }
    expect(several).toBeGreaterThan(600);
    for (const unit of [...finder.everyHouse()].flatMap((h) => unitsOf(city, h))) {
      const { house } = unit;
      open++;
      kinds.set(unit.kind.id, (kinds.get(unit.kind.id) ?? 0) + 1);
      if (unit.face === "front") {
        expect(unit.wide).toBeLessThanOrEqual(house.width + 0.01);
        // An entrance may stand a bit before the front.
        expect(unit.deep).toBeLessThanOrEqual(house.depth * 1.12 + 0.01);
        expect(backOnly(unit.kind.id)).toBe(false);
      }
      expect(unit.wide).toBeGreaterThanOrEqual(unit.kind.wide[0] - 0.01);
    }
    expect(open).toBeGreaterThan(3000);
    // They go on round the corner, and some have their only door in an alley.
    const all = [...finder.everyHouse()].flatMap((h) => unitsOf(city, h));
    expect(all.filter((u) => u.face === "side").length).toBeGreaterThan(800);
    expect(all.filter((u) => u.corner).length).toBeGreaterThan(500);
    const behind = all.filter((u) => u.face === "alley");
    expect(behind.length).toBeGreaterThan(250);
    for (const { id } of BACK)
      expect(
        behind.some((u) => u.kind.id === id),
        id,
      ).toBe(true);
    // Before every one of those doors you can stand.
    const town = around(city);
    for (const u of behind) {
      const { door } = doorOf(u.kind, u.wide, u.seed);
      expect(town.built(...onMapOf(u, door, -1)), u.key).toBe(false);
      expect(town.inAlley(...onMapOf(u, door, -1.6)), u.key).toBe(true);
    }
    // A normal city has every kind, or nearly.
    expect(kinds.size / SHOP_KINDS.length).toBeGreaterThan(0.93);
    // Whoever sells handbags of three thousand does it where the money is.
    const rich = [...finder.everyHouse()]
      .flatMap((h) => unitsOf(city, h))
      .filter((u) => HIGH_END.some((k) => k.id === u.kind.id));
    expect(new Set(rich.map((u) => u.kind.id)).size).toBeGreaterThanOrEqual(12);
    const zones = rich.map(
      (u) => ZONES[city.islands[u.house.island]?.buildingZone[u.house.index] ?? -1],
    );
    const good = zones.filter((z) => z === "rich-side" || z === "downtown").length;
    expect(good / zones.length).toBeGreaterThan(0.85);
  });
});
