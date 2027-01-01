/** Drivers who react to a crash, seen by everybody who plays (feedback 205). */
import { describe, expect, test, vi } from "vitest";
import { speedOf } from "../drive/car";
import { vehicleOf } from "../drive/vehicles";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import type { City } from "../map/types";
import { numberOfArm } from "../people/arms";
import { FOLK, lookOf } from "../people/folk";
import { FULL } from "../people/health";
import type { Kind, Look } from "../people/look";
import { type Temper, type Tool, temperOf, toolOf } from "../people/temper";
import type { Loose } from "../play/loose";
import { PLAIN, testSpot } from "../play/testspot";
import { type Page, TestRoom } from "./testroom";

vi.setConfig({ testTimeout: 60_000 });
const settings = {
  ...{ ...defaults(), ...PLAIN, traffic: 0, walkers: 1 },
  ...{ "time-of-day": 14, "day-length": 0, weather: "clear" },
};
const city: City = makeCity(settings);
const HERE = testSpot(city);
const PASSER = FOLK.find((k) => k.name === "walker") as Kind;
function whoIs(temper: Temper, tool: Tool): Look {
  for (let k = 0; k < 256; k++) {
    const look = { ...lookOf(PASSER, 5), dice: k / 255 };
    if (temperOf(look) === temper && toolOf(look) === tool) return look;
  }
  throw new Error(`Nobody ${temper} with ${tool}`);
}
/** Two who play: the second one sits in a car, right behind somebody who is like that, and drives into them. */
function crash(look: Look) {
  const room = new TestRoom(city, settings, 2, 0.06);
  const [a, b] = room.pages as [Page, Page];
  room.pages.forEach(({ id }, i) => {
    const v = room.live.guests.get(id);
    if (v) Object.assign(v.hero, { x: HERE.x + i * 3, y: HERE.y - 7 });
  });
  room.run(1);
  const { town } = room.live;
  const own = town.free(vehicleOf("merrow"), [200, 60, 60], 0.4, HERE.x + 2, HERE.y, 0);
  own.driven = false;
  const other = town.free(vehicleOf("tamsin"), [60, 60, 200], 0.4, HERE.x + 16, HERE.y, 0);
  other.driven = false;
  room.run(0.5);
  for (let k = 0; k < 10 && b.me.within()?.label !== own.vehicle.label; k++) {
    const side = (k % 2 ? 1 : -1) * (own.wide / 2 + 0.6);
    Object.assign(b.me.hero, { x: own.x, y: own.y + side, h: 0, z: 0, down: 0, v: 0 });
    room.run(0.3);
  }
  expect(b.me.within()?.label, "beside the car").toBe(own.vehicle.label);
  expect(b.me.use()).toBe(true);
  const mine = b.me.hero.car as Loose;
  room.run(0.3);
  // Only now, or they would get out of a car that just stands there.
  Object.assign(other, { aboard: [look], driven: true, next: 9 });
  Object.assign(mine, { x: other.x - 8, y: other.y, vx: 10, vy: 0, dir: 0 });
  room.run(0.8);
  b.wish = { brake: 1 };
  room.run(1);
  b.wish = {};
  const seen = (p: Page) =>
    p.me.loose.find(
      (c) => c.vehicle === other.vehicle && Math.hypot(c.x - other.x, c.y - other.y) < 12,
    );
  const angry = (p: Page) => p.flow.people.walkers.find((w) => w.state === "fight");
  return { room, a, b, town, own, mine, other, seen, angry };
}

describe("drivers in a room", () => {
  test("somebody races off, and on every page they drive where they drive in the town", () => {
    const { room, a, b, other, seen, town } = crash(whoIs("runs", "bat"));
    if (town.systems.drivers.moodOf(other) === null) throw new Error("They got out: other dice");
    const from = { x: other.x, y: other.y };
    let fast = 0;
    const trail: { x: number; y: number }[] = [];
    for (let k = 0; k < 6; k++) {
      room.run(0.5, () => trail.push({ x: other.x, y: other.y }));
      fast = Math.max(fast, speedOf(other));
      for (const p of [a, b]) {
        const there = seen(p);
        expect(there, `${p.id} sees them`).toBeDefined();
        // A page is a bit behind, and they are quick: where they were less than half a second ago.
        const off = trail
          .slice(-15)
          .map(({ x, y }) => (there ? Math.hypot(there.x - x, there.y - y) : 99));
        expect(Math.min(...off)).toBeLessThan(0.8);
      }
    }
    expect(fast).toBeGreaterThan(11);
    expect(Math.hypot(other.x - from.x, other.y - from.y)).toBeGreaterThan(20);
  });

  test("somebody gets out with a bat: both see it, and the damage is there for who drives", () => {
    const { room, a, b, mine, own, angry } = crash(whoIs("fights", "bat"));
    const before = mine.damage;
    let both = false;
    room.run(8, () => {
      both ||= Boolean(angry(a) && angry(b));
    });
    expect(both).toBe(true);
    expect(own.damage).toBeGreaterThan(before + 5);
    expect(mine.damage).toBeCloseTo(own.damage, 0);
  });

  test("somebody you shoot at races off, or shoots back when they have a gun", () => {
    const room = new TestRoom(city, settings, 1, 0.06);
    const [a] = room.pages as [Page];
    const { town, guests } = room.live;
    for (const v of guests.values()) Object.assign(v.hero, { x: HERE.x, y: HERE.y });
    room.run(1);
    a.me.fight.give("pistol");
    a.me.fight.take(numberOfArm("pistol"));
    const moods = new Set<string>();
    for (let k = 0; k < 30 && moods.size < 2; k++) {
      const spot = { x: HERE.x, y: HERE.y, h: 0, z: 0, down: 0, v: 0, dx: 1, dy: 0 };
      Object.assign(a.me.hero, spot);
      a.me.vitals.health = FULL;
      // Through the boot: right behind the wheel it would kill them.
      const [x, y] = [HERE.x + 7, HERE.y + 1.4];
      const car = town.free(vehicleOf("tamsin"), [60, 60, 200], 0.4, x, y, 1.57);
      Object.assign(car, { aboard: [whoIs("stares", "fists")], driven: true, next: 9 });
      room.run(0.3);
      a.wish = { fire: true, aim: 0, exact: true };
      room.run(0.5, () => {
        const mood = town.systems.drivers.moodOf(car);
        if (mood) moods.add(mood);
      });
      a.wish = {};
      for (const c of [...town.loose]) town.remove(c);
      room.live.flow.people.walkers.length = 0;
      room.run(0.2);
    }
    expect([...moods].sort()).toEqual(["gets out", "races"]);
  });

  test("somebody with a knife leaves you with a flat tyre", () => {
    const { room, mine } = crash(whoIs("fights", "knife"));
    room.run(8);
    expect(mine.flat).toBe(true);
  });
});
