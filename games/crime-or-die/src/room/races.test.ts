/** A boat race with friends: over the wire, with the town on the device of the owner. */
import { expect, test, vi } from "vitest";
import { speedOf } from "../drive/car";
import { vehicleOf } from "../drive/vehicles";
import { makeCity } from "../map/generate";
import { withQuays } from "../map/quays";
import { defaults } from "../map/settings";
import type { City } from "../map/types";
import { type Course, courseOf } from "../play/course";
import type { Loose } from "../play/loose";
import { type Page, TestRoom } from "./testroom";

vi.setConfig({ testTimeout: 90_000, hookTimeout: 60_000 });
const settings = {
  ...defaults(),
  ...{ traffic: 0, walkers: 0, "time-of-day": 14, "day-length": 0, weather: "clear" },
};
const city: City = withQuays(makeCity(settings));
const { start, dx, dy } = courseOf(city) as Course;

/** Everybody in a tunnel boat, side by side in the ring. */
function open(players: number) {
  const room = new TestRoom(city, settings, players);
  const pages = room.pages as Page[];
  room.run(1);
  pages.forEach((p, n) => {
    const v = room.live.guests.get(p.id);
    if (!v) throw new Error(`${p.id} is not here`);
    const b = (n - (players - 1) / 2) * 6;
    const [x, y] = [start.x - dy * b, start.y + dx * b];
    const { town } = room.live;
    const car = town.free(vehicleOf("tunnel-vision"), [200, 60, 50], 0.3, x, y, Math.atan2(dy, dx));
    Object.assign(car, { driven: false, h: -1.1 });
    for (const hero of [v.hero, p.me.hero]) Object.assign(hero, { x, y, h: 0, v: 0, z: 0 });
  });
  room.run(1.2);
  for (const p of pages) p.me.getIn();
  room.run(0.8);
  return { room, pages, at: (n: number) => (pages[n] as Page).me };
}

test("one asks, the other sees that and joins, and then it counts down for both", () => {
  const { room, at } = open(2);
  expect(at(0).hero.car?.vehicle.name).toBe("tunnel-vision");
  expect(at(0).canRace).toBe(true);
  at(0).enters();
  room.run(0.6);
  expect(at(0).race).toMatchObject({ phase: "asks", mine: true, by: "p0", of: 1 });
  expect(at(1).race).toMatchObject({ phase: "asks", mine: false, by: "p0" });
  expect(at(1).race?.time).toBeGreaterThan(12);
  at(1).enters();
  room.run(0.6);
  for (const k of [0, 1]) {
    // With two who play, three boats of the game come along.
    expect(at(k).race).toMatchObject({ phase: "counts", mine: true, of: 5 });
    const foes = at(k).race?.foes ?? [];
    expect(foes).toHaveLength(4);
    expect(foes.every((id) => at(k).town.numbered(id) !== null)).toBe(true);
  }
  // And off they go, at the same moment.
  for (const p of room.pages) p.wish = { push: 1, toward: Math.atan2(dy, dx) };
  room.run(1.5);
  expect(speedOf(at(0).hero.car as Loose)).toBeLessThan(1);
  room.run(4);
  for (const k of [0, 1]) {
    expect(at(k).race?.phase).toBe("on");
    expect(speedOf(at(k).hero.car as Loose)).toBeGreaterThan(15);
    expect(at(k).race?.time).toBeGreaterThan(1);
  }
});

test("nobody joins: after fifteen seconds it begins without them. And whoever sails off is out", () => {
  const { room, at } = open(2);
  at(0).enters();
  room.run(14);
  expect(at(0).race?.phase).toBe("asks");
  room.run(2.5);
  expect(at(0).race).toMatchObject({ phase: "counts", mine: true, of: 5 });
  expect(at(1).race).toBeNull();
  room.run(3);
  expect(at(0).asksRace("stop")).toBe(true);
  room.run(0.6);
  expect(at(0).race).toBeNull();
});
