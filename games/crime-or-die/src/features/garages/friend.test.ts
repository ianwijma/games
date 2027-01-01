/** Nitro in a car of the team, as a friend beside it sees it (rows 71, 135 and 148). */
import { expect, test, vi } from "vitest";
import { speedOf } from "../../drive/car";
import { vehicleOf } from "../../drive/vehicles";
import { makeCity } from "../../map/generate";
import { defaults } from "../../map/settings";
import { badgeOf, type Garage } from "../../play/garage";
import { testSpot } from "../../play/testspot";
import { type Page, TestRoom } from "../../room/testroom";

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

const settings = {
  ...defaults(),
  ...{ traffic: 0, walkers: 1, "time-of-day": 14, "day-length": 0, weather: "clear" },
};

test("a friend sees the flames, and nobody else has to know about the tank", () => {
  const city = makeCity(settings);
  const HERE = testSpot(city);
  const room = new TestRoom(city, settings, 2);
  const [a, b] = room.pages as [Page, Page];
  room.live.guests.forEach((v) => {
    Object.assign(v.hero, { x: HERE.x, y: HERE.y });
  });
  room.run(1);
  const tune = { nitro: 3, tyres: 0 };
  const places: Garage = [{ name: "thrumm", colour: [9, 9, 9], stands: "out", tune }, null, null];
  room.live.town.garage = { places, day: true };
  for (const p of [a, b]) p.mirror.garage = { places, day: true };
  const { town } = room.live;
  const car = town.free(vehicleOf("thrumm"), [9, 9, 9], 0.5, HERE.x + 3, HERE.y, 0, badgeOf(0));
  const still = { h: 0, z: 0, vz: 0, vx: 0, vy: 0, down: 0, v: 0, dx: 1, dy: 0 };
  room.run(0.5);
  Object.assign(a.me.hero, { x: HERE.x + 3, y: HERE.y + 1.8, ...still });
  Object.assign(b.me.hero, { x: HERE.x - 3, y: HERE.y - 3, ...still });
  room.run(0.4);
  expect(a.me.getIn()).toBe(true);
  room.run(0.8);
  expect(a.me.special()).toBe("Nitro");
  const theirs = () => b.mirror.loose.find((c) => c.from === badgeOf(0));
  expect(theirs()?.burst).toBe(false);
  a.wish = { gas: 1, special: true };
  room.run(0.7);
  expect(a.me.nitro?.burns).toBe(true);
  expect(car.burst).toBe(true);
  expect(theirs()?.burst).toBe(true);
  // Without anybody at the wheel nothing burns, also when the last news said that it did.
  a.wish = {};
  a.me.leave();
  room.run(0.6);
  expect(speedOf(car)).toBeGreaterThan(0);
  expect(theirs()?.burst).toBe(false);
  expect(b.me.nitro).toBeNull();
});
