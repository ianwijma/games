/** How safehouses are laid out, in the usual city and in others: their doors, their floor and the side of their cars. See `den.test.ts`. */
import { describe, expect, test, vi } from "vitest";
import { parkedIn } from "../drive/parked";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import type { City } from "../map/types";
import { DENS } from "../shops/buildingsites";
import {
  across,
  arrivesAt,
  asksSide,
  CONTROL,
  denDoor,
  densOf,
  GO,
  inBay,
  isAtControl,
  isAtGo,
  isAtPig,
} from "../shops/den";
import { entrancesOf } from "../shops/entrances";
import { roomOf } from "../shops/floors";
import { Inside } from "../shops/inside";
import type { Unit } from "../shops/unit";
import { Flow } from "../traffic/flow";
import { chopsOf, garageOnRight } from "./chops";
import { homesOf } from "./homes";
import { World } from "./world";

vi.setConfig({ testTimeout: 120_000, hookTimeout: 60_000 });
const city: City = makeCity(defaults());
// Here they are asked for before there is a town.
asksSide(garageOnRight);
const ALL = densOf(city);

describe("the safehouses", () => {
  test("every one on the map can be entered, and no two look the same", () => {
    expect(ALL).toHaveLength(homesOf(city).length);
    expect(new Set(ALL.map((u) => u.mall?.den?.style)).size).toBe(ALL.length);
    for (const [k, u] of ALL.entries()) {
      const spot = homesOf(city)[k] as { x: number; y: number };
      expect(Math.hypot(u.house.x - spot.x, u.house.y - spot.y), u.title.name).toBeLessThan(2);
      // Whatever has to stand somewhere stays away from its door.
      expect(entrancesOf(city, u.house).map((e) => e.what)).toContain("safehouse");
    }
  });

  test("have the same floor and the same shops, in every theme and in other cities", () => {
    const every = ["other-37", "other-74"].flatMap((seed) =>
      densOf(makeCity({ ...defaults(), seed })),
    );
    expect(new Set([...ALL, ...every].map((u) => u.mall?.den?.style)).size).toBe(DENS.length);
    const [first] = ALL;
    // Or that floor the other way round, to the centimetre.
    const plan = (u: Unit) => {
      const { tills, wide, deep, door } = roomOf(u);
      const on = (a: number) => Math.round(across(u, a) * 100) / 100;
      const pays = tills.map((t) => [{ ...t.pay, a: on(t.pay.a) }, t.of?.title.name]);
      return { wide, deep, door: on(door), tills: pays };
    };
    for (const u of every) expect(plan(u), u.title.name).toEqual(plan(first as Unit));
  });

  test("you can walk from the door to everything in there", () => {
    for (const u of ALL) {
      const room = roomOf(u);
      const inside = new Inside(u, room);
      const door = { a: room.door, b: 1.2 };
      const at = (a: number, b: number) => ({ a: across(u, a), b });
      const go = at((GO.a0 + GO.a1) / 2, (GO.b0 + GO.b1) / 2);
      const goals = [
        go,
        at(20, 17.6),
        at(18, 2.6),
        ...room.tills.map((t) => t.pay),
        ...Array.from({ length: 8 }, (_, n) => arrivesAt(u, n)),
      ];
      for (const goal of goals) {
        const name = `${u.title.name}: ${goal.a.toFixed(1)}, ${goal.b.toFixed(1)}`;
        const way = room.grid.path(door, goal, () => true);
        expect(way, name).not.toBeNull();
        const stays = inside.push(goal, 0.3);
        expect(Math.hypot(stays.a - goal.a, stays.b - goal.b), name).toBeLessThan(0.05);
      }
      expect(isAtGo(u, go)).toBe(true);
      expect(isAtControl(u, at(20, CONTROL.b0 + 0.8))).toBe(true);
      expect(isAtPig(u, at(18, 2.6))).toBe(true);
    }
  });

  test("are as big outside as inside, more or less (feedback 254)", () => {
    for (const seed of ["one", "six", "seven"]) {
      for (const u of densOf(makeCity({ ...defaults(), seed }))) {
        expect(u.house.width * u.house.depth, u.title.name).toBeGreaterThan(u.wide * u.deep * 0.8);
      }
    }
  });

  test("have their cars on the side where the garage door is on the street (feedback 237)", () => {
    let [left, right, own] = [0, 0, 0];
    for (const seed of ["one", "two", "six"]) {
      const other = makeCity({ ...defaults(), seed });
      const { works } = new Flow(other, []);
      const dens = densOf(other);
      const doors = chopsOf(other, works).filter((c) => c.front === "den");
      expect(doors).toHaveLength(dens.length);
      for (const u of dens) {
        const { house: h } = u;
        const door = doors.find((c) => c.of === `${h.island}:${h.index}`);
        if (!door) throw new Error("no garage door");
        // Seen from the front door, along the front.
        const [x, y] = denDoor(u, 0);
        const out = (door.x - x) * u.ux + (door.y - y) * u.uy;
        const car = inBay(u, 1, { long: 4.5, wide: 1.8 });
        const inside = (car.a0 + car.a1) / 2 - roomOf(u).door;
        // A door in the wall behind the house can lie on either side of the middle.
        if (Math.abs(out) > 3) expect(Math.sign(inside), u.title.name).toBe(Math.sign(out));
        if (inside < 0) left++;
        else right++;
        if (Math.hypot(door.x - h.x, door.y - h.y) < Math.max(h.width, h.depth) * 0.75) own++;
      }
    }
    // Both ways round are there, and most of them have it in their own wall.
    expect(Math.min(left, right)).toBeGreaterThan(0);
    expect(own).toBeGreaterThan((left + right) * 0.7);
  });

  test("a new town says on which side that is, whatever was loaded before it", () => {
    asksSide(() => false);
    // The city of the other tests has all of them on the left.
    const made = makeCity({ ...defaults(), seed: "one" });
    const sidesOf = (other: City, towns: number) => {
      for (let n = 0; n < towns; n++) new World(new Flow(other, []), 0, 0, parkedIn);
      return densOf(other).map((u) => u.mall?.den?.flip);
    };
    const sides = sidesOf(made, 1);
    expect(sides).toEqual([false, false, true, false]);
    // Every page and the host have a town, so it is said more than once. A copy: nobody asked anything about it yet.
    expect(sidesOf({ ...made }, 2)).toEqual(sides);
  });
});
