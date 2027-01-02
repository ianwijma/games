/**
 * A town that was worked out before, a bit at a time, is the same one: what stands there, who buys what you stole, and the boats. Also when
 * somebody stopped halfway, or asked for something in between. What the traffic needs of a city: `traffic/bites.test.ts`.
 */
import { describe, expect, test, vi } from "vitest";
import { parkedIn } from "../drive/parked";
import { finish } from "../map/bites";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import type { City } from "../map/types";
import { readiesAt } from "../room/arrival";
import { densOf } from "../shops/den";
import { Flow } from "../traffic/flow";
import { Rides } from "../traffic/rides";
import { chopsInBites, chopsOf, garageOnRight } from "./chops";
import { readiesTown } from "./ready";
import { PLAIN } from "./testspot";
import { Town } from "./town";

vi.setConfig({ testTimeout: 60_000 });

const city: City = makeCity({ ...defaults(), ...PLAIN });
/** The traffic of a city that nobody asked anything of yet. */
const begins = () => {
  const own = structuredClone(city);
  return new Flow(own, Rides.of(own).street());
};
const hub = city.islands[0] as City["islands"][0];
const HERE = [hub.x - 150, hub.y - 150, hub.x + 150, hub.y + 150] as const;

const boatsOf = (flow: Flow) =>
  flow.rounds
    .at(506, -1e6, -1e6, 1e6, 1e6)
    .map((r) => `${r.id} ${r.x} ${r.y}`)
    .sort();
/** What stands in this town, at every mat and every boat, and who buys there. */
function saysOf(town: Town) {
  const { all } = town.systems.dealers;
  const spots = [...all, ...town.stands.moored.slice(0, 20)];
  return {
    pads: all.map(({ what, name, x, y, dx, dy }) => [what, name, x, y, dx, dy]),
    moored: town.stands.moored.map((k) => [k.key, k.x, k.y]),
    stands: spots.map(({ x, y }) => town.stands.kerbsNear(x, y).map((k) => [k.key, k.x, k.y])),
    boats: boatsOf(town.flow),
  };
}
const whole = saysOf(new Town(begins(), parkedIn));

describe("a town in bites", () => {
  test("there is enough in it to tell", () => {
    const of = (what: string) => whole.pads.filter((p) => p[0] === what).length;
    expect(of("chop")).toBeGreaterThan(20);
    expect(of("dock")).toBeGreaterThan(0);
    expect(whole.stands.flat().length).toBeGreaterThan(200);
    expect(whole.boats.length).toBeGreaterThan(0);
  });

  test("is the same when it was worked out before", () => {
    const flow = begins();
    let bites = 0;
    for (const _ of readiesTown(flow, parkedIn)) bites++;
    expect(bites).toBeGreaterThan(100);
    const town = new Town(flow, parkedIn);
    for (const _ of readiesAt(town as never, hub.x, hub.y)) bites++;
    expect(saysOf(town)).toEqual(whole);
  });

  test("and when somebody stopped halfway, or made the town before it was done", () => {
    for (const bites of [1, 30, 120]) {
      const flow = begins();
      const work = readiesTown(flow, parkedIn);
      for (let k = 0; k < bites; k++) work.next();
      const town = new Town(flow, parkedIn);
      const at = readiesAt(town as never, hub.x, hub.y);
      for (let k = 0; k < bites; k++) at.next();
      expect(saysOf(town), `${bites} bites`).toEqual(whole);
      // Who goes on with it after that changes nothing.
      finish(work);
      finish(at);
      expect(saysOf(town), `${bites} bites, and the rest`).toEqual(whole);
    }
  });

  test("waits for one town only, and not for one with other cars or other dice", () => {
    const flow = begins();
    finish(readiesTown(flow, parkedIn));
    const [one, two] = [new Town(flow, parkedIn), new Town(flow, parkedIn)];
    // What breaks in the one is whole in the other.
    expect(one.stands).not.toBe(two.stands);
    const dice = () => 0.5;
    finish(readiesTown(flow, parkedIn));
    const other = new Town(flow, parkedIn, dice);
    const key = (t: Town) => t.stands.moored.map((k) => k.dice);
    expect(key(other)).toEqual(key(new Town(begins(), parkedIn, dice)));
  });
});

describe("who asks in between", () => {
  test("hears on which side the garage door of every safehouse is", () => {
    // In this one there is one on the right. While nobody knows it yet the answer is no for all of them.
    const other = makeCity({ ...defaults(), seed: "one" });
    const houses = densOf(other).map((u) => u.house);
    const sides = (own: City) => houses.map((h) => garageOnRight(own, h));
    const right = sides(structuredClone(other));
    expect(right).toContain(true);
    for (const bites of [1, 30]) {
      const { city: own, works } = new Flow(structuredClone(other));
      const work = chopsInBites(own, works);
      for (let k = 0; k < bites; k++) work.next();
      expect(sides(own), `${bites} bites`).toEqual(right);
      // Everybody has the same ones, also who was still busy with it.
      expect(finish(work)).toBe(chopsOf(own, works));
    }
  });

  test("keeps the mats that they got", () => {
    const { dealers } = new Town(begins(), parkedIn).systems;
    const work = dealers.finds();
    for (let k = 0; k < 20; k++) work.next();
    const before = dealers.all;
    expect(finish(work)).toBe(before);
    expect(dealers.all).toBe(before);
  });
});

test("the boats round one spot are worked out without those of the other islands", () => {
  const flow = begins();
  const { later } = flow.rounds as unknown as { later: unknown[] };
  const all = later.length;
  finish(flow.rounds.workAt(...HERE));
  const left = later.length;
  expect(left).toBeGreaterThan(0);
  expect(left).toBeLessThan(all);
  // Who looks there now has nothing to work out any more.
  flow.rounds.at(506, ...HERE);
  expect(later).toHaveLength(left);
  expect(boatsOf(flow)).toEqual(whole.boats);
});
