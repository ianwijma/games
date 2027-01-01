/**
 * At the wheel of a boat: in which order the town is asked in one step, and two players with a boat each. All the rest of it stands in
 * `wheel.test.ts`, "at the wheel of a boat". How one sails: `town/boats.test.ts`.
 */
import { expect, test, vi } from "vitest";
import { HANDS_OFF } from "../../drive/car";
import { ROPE } from "../../drive/drift";
import { vehicleOf } from "../../drive/vehicles";
import { makeCity } from "../../map/generate";
import { defaults } from "../../map/settings";
import { PLAIN, testSpot } from "../../play/testspot";
import { asked, newcomer, sameStreet } from "../../play/teststreet";
import type { Wish } from "../../play/world";

vi.setConfig({ testTimeout: 60_000 });
const city = makeCity({ ...defaults(), ...PLAIN });
const HERE = testSpot(city);
const DIR = 2.2;
const street = sameStreet(city, HERE);

/** They sit at the wheel of a boat on a street. The town only writes down what it is asked for it, in that order. */
function start() {
  const own = street();
  const { me, town } = own;
  const boat = own.seat("splashback", DIR);
  boat.moor = null;
  const log: string[] = [];
  const notes = (what: string) => () => void log.push(what);
  const sails = vi.spyOn(town.systems.boats, "sails").mockImplementation(notes("sails"));
  vi.spyOn(town.systems.boats, "drifts").mockImplementation(notes("drifts"));
  const moors = vi.spyOn(town, "moors").mockImplementation((_, car, moor) => {
    log.push("moors");
    car.moor = moor;
  });
  vi.spyOn(me, "holdOn").mockImplementation(notes("holds on"));
  vi.spyOn(me, "hurt").mockImplementation(notes("hurt"));
  /** One step of theirs, and nothing of the town. */
  const step = (wish: Partial<Wish> = {}) => {
    log.length = 0;
    me.move({ ...HANDS_OFF, run: false, ...wish });
    return [...log];
  };
  return { ...own, me, town, boat, sails, moors, step };
}

test("it comes loose before it sails, in the same step, and only then they are thrown about", () => {
  const { boat, step } = start();
  expect(step({ gas: 1 })).toEqual(["sails", "holds on", "hurt"]);
  boat.moor = { x: 1, y: 2, rope: ROPE };
  expect(step()).toEqual(["drifts"]);
  expect(step({ gas: 1 })).toEqual(["moors", "sails", "holds on", "hurt"]);
});

test("whoever wants to go while a race counts down comes loose from the pier all the same, and is held there", () => {
  const { me, boat, sails, step } = start();
  vi.spyOn(me, "waitsForStart", "get").mockReturnValue(true);
  boat.moor = { x: 1, y: 2, rope: 0 };
  expect(step({ gas: 1 })).toEqual(["moors", "sails", "holds on", "hurt"]);
  expect(sails.mock.calls.at(-1)?.slice(1)).toEqual([{ ...HANDS_OFF, hand: true }, null]);
});

test("two with a boat each: each lets go of their own, and remembers their own", () => {
  const own = start();
  const { me, town, boat, moors, step } = own;
  const other = newcomer(own);
  town.guests.push(other);
  const theirs = town.free(vehicleOf("bobber"), [9, 9, 9], 0.4, HERE.x + 9, HERE.y, DIR);
  other.hero.car = theirs;
  const [mine, yours] = [
    { x: 1, y: 2, rope: 0 },
    { x: 3, y: 4, rope: ROPE },
  ];
  Object.assign(boat, { moor: mine });
  Object.assign(theirs, { driven: false, moor: yours });
  me.mooring.berth = { x: 1, y: 2, name: "Splashback" };
  other.mooring.berth = { x: 3, y: 4, name: "Bobber" };
  other.move({ ...HANDS_OFF, run: false, gas: 1 });
  expect(asked(moors, { me, other, boat, theirs })).toEqual([["other", "theirs", null]]);
  expect([boat.moor, theirs.moor]).toEqual([mine, null]);
  expect([me.mooring.berth?.name, other.mooring.berth]).toEqual(["Splashback", null]);
  expect(step()).toEqual(["drifts"]);
});
