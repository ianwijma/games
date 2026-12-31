/** Loose cars on the town alone, without a step: which one is tidied up, what falls on them, and when a trailer comes off. */
import { expect, test } from "vitest";
import { type Rgb, vehicleOf } from "../../drive/vehicles";
import { makeCity } from "../../map/generate";
import { defaults } from "../../map/settings";
import { policeTown } from "../testpolice";
import { PLAIN, testSpot } from "../testspot";

const city = makeCity({ ...defaults(), ...PLAIN });
const HERE = testSpot(city);
const RED: Rgb = [200, 60, 50];

function start() {
  const all = policeTown(city, HERE);
  const { town } = all;
  /** A car without anybody in it, so many metres to the side. */
  const make = (name: string, dx: number) => {
    const car = town.free(vehicleOf(name), RED, 0.5, HERE.x + dx, HERE.y, 0);
    return Object.assign(car, { driven: false, aboard: [] });
  };
  return { ...all, make };
}

test("one too many, and the one that stood still longest goes, but only when nobody is close", () => {
  const { town, make } = start();
  const close = Object.assign(make("cab", 10), { idle: 900 });
  const far = Array.from({ length: 23 }, (_, k) =>
    // The longest is somewhere in the middle, so neither the first nor the last one is right by chance.
    Object.assign(make("cab", 200 + k * 10), { idle: (k * 7) % 23 }),
  );
  expect(town.loose).toHaveLength(24);
  const last = make("cab", 600);
  const gone = far.filter((c) => !town.loose.includes(c));
  expect(gone.map((c) => c.idle)).toEqual([22]);
  expect(town.loose).toHaveLength(24);
  expect(town.loose).toEqual(expect.arrayContaining([close, last]));
});

test("a trailer comes off when the lorry stands still, and not at speed", () => {
  const { town, make } = start();
  const lorry = make("goliard", 20);
  town.hangs(lorry, "box");
  lorry.vx = 2.5;
  expect([town.uncouple(lorry), lorry.trailer?.kind, town.trailers]).toEqual([false, "box", []]);
  lorry.vx = 1.5;
  expect([town.uncouple(lorry), lorry.trailer]).toEqual([true, null]);
  expect(town.trailers.map((t) => t.kind)).toEqual(["box"]);
});

test("who drops a box did what is below it, but not to a car that somebody drives", () => {
  const { town, me, seat, make } = start();
  const driven = seat();
  const empty = make("merrow", 40);
  const beside = make("merrow", 80);
  for (const below of [driven, empty]) {
    const box = make("steelbox1", below.x - HERE.x);
    box.by = me;
    town.crush(box, 5);
    expect(below.damage).toBeGreaterThan(0);
  }
  expect([driven.by, empty.by, beside.by, beside.damage]).toEqual([null, me, null, 0]);
});
