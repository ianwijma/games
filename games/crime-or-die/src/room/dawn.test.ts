/** Another day: the city is whole again for everybody, and nothing of yesterday comes along. */
import { describe, expect, test, vi } from "vitest";
import { vehicleOf } from "../drive/vehicles";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import type { City } from "../map/types";
import type { Loose } from "../play/loose";
import { PLAIN, testSpot } from "../play/testspot";
import { type Page, TestRoom } from "./testroom";

vi.setConfig({ testTimeout: 60_000 });

const settings = { ...defaults(), ...PLAIN, "time-of-day": 14, "day-length": 0, weather: "clear" };
const city: City = makeCity(settings);
const HERE = testSpot(city);
const far = (o: { x: number; y: number }, p: { x: number; y: number }) =>
  Math.hypot(o.x - p.x, o.y - p.y);

function open(players: number): TestRoom {
  const room = new TestRoom(city, { ...settings, traffic: 0 }, players);
  room.pages.forEach(({ id }, i) => {
    const v = room.live.guests.get(id);
    if (v) Object.assign(v.hero, { x: HERE.x + i * 3, y: HERE.y - 7 });
  });
  room.run(1);
  return room;
}
/** A car for everybody, and who gets into it. */
function drive(room: TestRoom, page: Page): Loose {
  const { hero } = page.me;
  const car = room.live.town.free(vehicleOf("merrow"), [9, 9, 9], 0.4, hero.x + 1.6, hero.y, 1.57);
  car.driven = false;
  room.run(0.6);
  expect(page.me.within()).not.toBeNull();
  page.me.use();
  room.run(0.5);
  expect(room.live.guests.get(page.id)?.hero.car?.id).toBe(car.id);
  return car;
}

describe("another day", () => {
  test("everything that broke is whole again, for the town and on every page", () => {
    const room = open(2);
    const [a, b] = room.pages as [Page, Page];
    const lamp = b.me.near.kerbs.find((k) => k.what === "loose");
    if (!lamp) throw new Error("nothing to break here");
    b.mirror.smash(lamp, 4, 0);
    room.run(1);
    for (const p of [a, b]) expect(p.me.taken.has(lamp.key)).toBe(true);
    expect(room.live.town.stands.taken.has(lamp.key)).toBe(true);
    room.dawn();
    room.run(1);
    expect(room.live.town.stands.taken.has(lamp.key)).toBe(false);
    expect(room.live.log).toEqual([]);
    for (const p of [a, b]) {
      expect(p.me.taken.has(lamp.key), p.id).toBe(false);
      // The one that stood there before the map was made does not come back.
      expect(p.me.taken.size).toBe(room.live.town.stands.taken.size);
      expect(p.me.mess.poles).toEqual([]);
    }
  });

  test("who sat in a car stands at the beginning, well, without cash and with their gun", () => {
    const room = open(2);
    const [a, b] = room.pages as [Page, Page];
    drive(room, b);
    b.me.vitals.hurt(60);
    b.me.vitals.armour = 30;
    b.me.fight.give("pistol");
    b.wish = { gas: 1 };
    room.run(1.5);
    room.live.guests.get("p1")?.earned(400);
    room.run(0.5);
    expect(b.me.score).toBeGreaterThan(0);
    b.wish = {};
    room.dawn();
    room.run(1);
    for (const [i, p] of [a, b].entries()) {
      const known = room.live.guests.get(p.id);
      expect(far(p.me.hero, room.live.home), p.id).toBeLessThan(8);
      expect(known && far(known.hero, p.me.hero), p.id).toBeLessThan(0.3);
      expect(p.me.hero.car).toBeNull();
      expect(p.me.loose).toEqual([]);
      expect([p.me.score, known?.money]).toEqual([0, 0]);
      expect(p.others[1 - i]?.state).toBe("stand");
    }
    expect(b.me.vitals).toMatchObject({ health: 100, armour: 30, condition: "up" });
    expect(b.me.has("pistol")).toBe(true);
    expect(room.live.guests.get("p1")?.tally.earned).toBe(400);
  });

  test("whoever lay on the ground is up again, and what they do after it still arrives", () => {
    const room = open(2);
    const [, b] = room.pages as [Page, Page];
    b.me.hurt(500);
    room.run(0.6);
    expect(room.live.guests.get("p1")).toMatchObject({ health: 0, tally: { downs: 1 } });
    room.dawn();
    room.run(1);
    expect(b.me.vitals.condition).toBe("up");
    // The numbers of the reports go on: the first car of the new day is really theirs.
    const car = drive(room, b);
    b.wish = { gas: 1 };
    room.run(2);
    expect(far(car, room.live.home)).toBeGreaterThan(3);
    expect(far(car, b.me.hero)).toBeLessThan(3);
  });

  test("a buyer pays a bit more again for what they had enough of", () => {
    const room = open(1);
    const { sold } = room.live.town.systems.dealers;
    sold.set("merrow", 3).set("goliard", 1);
    room.dawn();
    expect([...room.live.town.systems.dealers.sold]).toEqual([["merrow", 2]]);
  });
});
