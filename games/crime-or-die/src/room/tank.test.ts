/** A tank over the wire (feedback 230): everybody sees its turret turn, its shells, and the ones of the army hurt anybody. */
import { beforeEach, expect, test, vi } from "vitest";
import { vehicleOf } from "../drive/vehicles";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import type { City } from "../map/types";
import { CREW, lookOf } from "../people/folk";
import { CANNON, TANK } from "../play/army";
import type { Loose } from "../play/loose";
import { Patrol } from "../play/patrol";
import { testSpot } from "../play/testspot";
import { type Page, TestRoom } from "./testroom";

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

const settings = {
  ...defaults(),
  ...{ traffic: 0, walkers: 1, "time-of-day": 14, "day-length": 0, weather: "clear" },
};
const city: City = makeCity(settings);
const HERE = testSpot(city);
let room: TestRoom;
let [one, two]: [Page, Page] = [] as never;
let tank: Loose;
const still = { h: 0, z: 0, vz: 0, vx: 0, vy: 0, down: 0, v: 0, dx: 1, dy: 0 };
beforeEach(() => {
  room = new TestRoom(city, settings, 2);
  [one, two] = room.pages as [Page, Page];
  const { flow, town, guests } = room.live;
  Object.assign(flow, { services: [], bodies: flow.bodies.filter((b) => !b.service) });
  for (const v of guests.values()) Object.assign(v.hero, { x: HERE.x, y: HERE.y });
  tank = town.free(vehicleOf(TANK), [94, 104, 62], 0.4, HERE.x, HERE.y, 0);
  Object.assign(tank, { driven: false, aboard: [] });
  room.run(1);
  Object.assign(one.me.hero, { ...still, x: HERE.x, y: HERE.y - 2.4 });
  Object.assign(two.me.hero, { ...still, x: HERE.x, y: HERE.y + 9 });
  room.run(0.5);
});
const seenBy = (page: Page): Loose => {
  const car = page.me.town.loose.find((c) => c.vehicle.name === TANK);
  if (!car) throw new Error(`${page.id} sees no tank`);
  return car;
};

test("the other one sees its turret turn, and the shell that comes out of it", () => {
  expect(one.me.getIn()).toBe(true);
  room.run(0.6);
  expect(one.me.fight.armed).toBe(CANNON);
  one.wish = { aim: -Math.PI / 2, exact: true };
  room.run(1.5);
  expect(tank.arm).toBeCloseTo(-Math.PI / 2, 1);
  expect(seenBy(two).arm).toBeCloseTo(-Math.PI / 2, 1);
  const flies = vi.spyOn(two.me.town.systems.shells, "launch");
  const real = vi.spyOn(room.live.town.systems.shells, "shoots");
  one.wish = { aim: -Math.PI / 2, exact: true, tap: true };
  room.run(1 / 60);
  one.wish = {};
  room.run(0.6);
  expect(real).toHaveBeenCalledTimes(1);
  expect(flies).toHaveBeenCalledTimes(1);
  expect(flies.mock.calls[0]?.[1]).toBe(CANNON);
  // Nobody can say that they have a cannon when they sit in no tank.
  one.me.leave();
  room.run(0.6);
  const { x, y } = two.me.hero;
  two.me.town.systems.shells.shoots(two.me, CANNON, { x, y, h: 0, dir: 0 }, 20);
  room.run(0.5);
  expect(real).toHaveBeenCalledTimes(1);
});

test("one of the army says when it holds still, and its shell hurts without friendly fire", () => {
  const { town } = room.live;
  const [me] = [...room.live.guests.values()].filter((v) => v.id === two.id);
  if (!me) throw new Error("nobody");
  town.friendlyFire = false;
  tank.aboard = [1, 2].map((k) => lookOf(CREW.soldier, k));
  const unit = new Patrol(town.police);
  unit.adopt(tank);
  tank.locks = true;
  room.run(0.4);
  expect(seenBy(two).locks).toBe(true);
  tank.locks = false;
  room.run(0.4);
  expect(seenBy(two).locks).toBe(false);
  const blasted = vi.spyOn(two.me, "blasted");
  const { x, y } = two.me.hero;
  town.bombards(me, CANNON, { x: x - 14, y, h: 0, dir: 0 }, 14, tank);
  room.run(1);
  expect(blasted).toHaveBeenCalled();
  expect(two.me.vitals.health).toBeLessThan(100);
});
