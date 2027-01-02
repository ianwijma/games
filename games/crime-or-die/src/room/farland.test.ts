/** Two players on a land 302.4 km from the city: what goes over the wire, and what a save keeps. */
import { beforeAll, expect, test, vi } from "vitest";
import { vehicleOf } from "../drive/vehicles";
import { makeCity } from "../map/generate";
import { landsOf } from "../map/lands";
import { withQuays } from "../map/quays";
import { defaults } from "../map/settings";
import type { City } from "../map/types";
import { PLAIN } from "../play/testspot";
import { TEST_LAND, testMaker } from "../tools/testland";
import { type Page, TestRoom } from "./testroom";

vi.setConfig({ testTimeout: 60_000, hookTimeout: 120_000 });

const { middle } = TEST_LAND;
const small = { ...PLAIN, "island-count": 1, "hub-size": 2.5, traffic: 0, walkers: 0 };
const settings = { ...defaults(), ...small };
let city: City;
beforeAll(() => {
  city = makeCity(settings);
});

test("they see each other walk there, to the centimetre, and a save brings them back", () => {
  const room = new TestRoom(city, settings, 2);
  landsOf(withQuays(city)).join(TEST_LAND, testMaker);
  const [ann, bo] = room.pages as [Page, Page];
  room.run(1);
  ann.me.send({ x: middle.x - 60, y: middle.y + 40, h: 0, z: 0 });
  bo.me.send({ x: middle.x - 52, y: middle.y + 44, h: 0, z: 0 });
  room.run(1);
  ann.wish = { toward: 0, push: 1 };
  room.run(2);
  ann.wish = {};
  room.run(1);

  const { hero } = ann.me;
  expect(hero.x - middle.x).toBeGreaterThan(-56);
  expect(hero.swims).toBe(false);
  // The owner's device and the other page have her where she is.
  const there = room.live.guests.get("p0")?.hero;
  expect(Math.hypot((there?.x ?? 0) - hero.x, (there?.y ?? 0) - hero.y)).toBeLessThan(0.01);
  const [seen] = bo.others;
  expect(Math.hypot((seen?.x ?? 0) - hero.x, (seen?.y ?? 0) - hero.y)).toBeLessThan(0.02);

  // A car of hers stands there, and that is in the save too.
  const car = room.live.town.free(vehicleOf("merrow"), [200, 60, 60], 0.4, hero.x + 9, hero.y, 1);
  const saved = room.save();
  expect(saved.kept.p0?.x).toBeCloseTo(hero.x, 2);
  const kept = saved.cars.find((c) => Math.abs(c.x - car.x) < 0.01);
  expect(kept?.y).toBeCloseTo(car.y, 2);
});
