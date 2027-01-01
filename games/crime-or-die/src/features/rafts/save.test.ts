/**
 * A part of a pier that floats, in the save of a city: what is written of it, and that it floats in the same place after a load. Beside it a
 * boat that somebody tied up, and a container ship. Saves of before are in `room/oldsave.test.ts`.
 */
import { expect, test } from "vitest";
import { type Rgb, vehicleOf } from "../../drive/vehicles";
import { defaults } from "../../map/settings";
import type { Loose } from "../../play/loose";
import { LiveCity } from "../../room/city";
import { readWorld } from "../../room/saved";
import { pierCity } from "../../room/testnear";

const RED: Rgb = [200, 60, 50];
const SETTINGS = { ...defaults(), traffic: 0, walkers: 0, "day-length": 0, weather: "clear" };
/** A pier of four pieces, each three metres long. Far from the shore, so nobody asks for more of it. */
const [X, Y] = [3100, 2100];
const city = pierCity(X, Y);
const KEYS = [0, 1, 2, 3].map((k) => `pier:0:0:${k}:0`);
const begins = () => new LiveCity(city, SETTINGS, 100);
/** As it goes through the browser. */
const written = (live: LiveCity): string => JSON.stringify(live.save());

function adrift() {
  const live = begins();
  const { town } = live;
  const part = KEYS.slice(1).flatMap((key) => town.ground.planks.of(key) ?? []);
  expect(part).toHaveLength(3);
  // As it goes when the first piece breaks: all of them are gone from the pier.
  for (const key of KEYS) town.stands.take(key, X, Y);
  const raft = town.systems.rafts.launch(part);
  raft.place({ x: X + 20.123, y: Y - 7.456, dir: 0.75 });
  Object.assign(raft, { vx: 0.2, vy: 0.1, spin: 0.01 });
  const ann = live.join("ann");
  const lies = (name: string, x: number): Loose => town.free(vehicleOf(name), RED, 0.5, x, Y, 1);
  const [own, ship] = [lies("bobber", X + 40), lies("debtor", X + 200)];
  for (const boat of [own, ship]) town.moors(ann, boat, { x: boat.x, y: boat.y, rope: 0 });
  return { live, raft, own, ship };
}

test("of a raft its pieces are written, where it is and how it is turned. Of how it moves nothing", () => {
  const { live, own, ship } = adrift();
  const save = JSON.parse(written(live));
  // The words in this order, as in every save that people have.
  expect(JSON.stringify(save.rafts)).toBe(
    JSON.stringify([{ keys: KEYS.slice(1), x: 3120.12, y: 2092.54, dir: 0.75 }]),
  );
  // A ship is on its round again after a load. A boat lies where it was, and is not tied up any more.
  expect(save.cars.map((c: { id: number; name: string }) => [c.id, c.name])).toEqual([
    [own.id, "bobber"],
  ]);
  expect(save.cars[0]).not.toHaveProperty("moor");
  expect(live.town.loose).toContain(ship);
});

test("after a load it floats there again, and the pier has a hole", () => {
  const { live: old, own } = adrift();
  const text = written(old);
  const live = begins();
  live.load(readWorld(JSON.parse(text)));
  const { town } = live;
  const [raft, ...others] = town.systems.rafts.all;
  expect(others).toEqual([]);
  expect(raft).toMatchObject({ id: 1, stamp: 1, x: 3120.12, y: 2092.54, dir: 0.75 });
  expect(raft).toMatchObject({ vx: 0, vy: 0, spin: 0 });
  expect([...(raft?.planks.keys() ?? [])]).toEqual(KEYS.slice(1));
  // Of the first one splinters float there, of the others only the posts still stand.
  expect([...town.systems.rafts.floated]).toEqual(KEYS.slice(1));
  expect([...town.ground.planks.holes.keys()]).toEqual(KEYS);
  // Somebody can stand on it, and not where it was.
  expect(town.systems.rafts.under(3120.12, 2092.54)).toBe(raft);
  expect(town.ground.planks.at(X + 7.5, Y + 1.5)).toBeNull();
  expect(town.loose.map((c) => [c.id, c.vehicle.name, c.moor ?? null])).toEqual([
    [own.id, "bobber", null],
  ]);
  // And the next save is the same one, letter by letter.
  expect(JSON.stringify(live.save().rafts)).toBe(JSON.stringify(JSON.parse(text).rafts));
});
