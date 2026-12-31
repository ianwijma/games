/**
 * The empty street of `testpolice.ts`, one for all tests of a file: making another one takes half a second and 40 MB, and a file with short
 * tests about one player wants a hundred. Each call puts it back as it was, without any spies, so only one of them is there at a time.
 */
import { vi } from "vitest";
import { STEP } from "../drive/car";
import { parkedIn } from "../drive/parked";
import type { City } from "../map/types";
import { policeTown } from "./testpolice";
import { testSpot } from "./testspot";
import { World } from "./world";

export function sameStreet(city: City, spot: { x: number; y: number } = testSpot(city)) {
  const make = () => {
    const own = policeTown(city, spot);
    own.police.strength = "off";
    own.run(STEP);
    return { own, hero: { ...own.hero }, now: own.town.now };
  };
  let made: ReturnType<typeof make> | null = null;
  return () => {
    vi.restoreAllMocks();
    made ??= make();
    const { own, hero, now } = made;
    const { me, town, flow } = own;
    for (const car of [...town.loose]) town.remove(car);
    town.trailers.length = 0;
    [flow.people.walkers, flow.bodies] = [[], []];
    [town.grip, town.now] = [1, now];
    // Everything of the player that a test may have changed.
    Object.assign(me.hero, hero);
    me.vitals.wake();
    Object.assign(me.law, { cuffs: false, heat: 0 });
    me.grab = 0;
    // Only the first one plays here, and somebody of a test before this one does not.
    town.guests.splice(0, town.guests.length, me);
    Object.assign(me, { arrested: false, givesIn: false, inside: null, stood: null, thrown: null });
    Object.assign(me, { friends: [], score: 0, shake: 0, hardest: 0, above: 0, wild: false });
    Object.assign(me, { tending: null, holdup: null, inBed: null, helmet: false });
    Object.assign(me, { travels: null, halls: [], time: 0 });
    town.trains = null;
    Object.assign(me, { hoist: null, lifting: null, seat: null, breaking: null, gown: null });
    Object.assign(me.machines, { run: null, holds: null });
    me.chores.works = false;
    me.style.sober = 0;
    me.climbs.climbing = null;
    me.mooring.berth = null;
    me.bottles.tanks.clear();
    me.was = { x: hero.x, y: hero.y };
    me.goes = [1, 0];
    // It only looks round again when they are somewhere else.
    me.near.x = Number.POSITIVE_INFINITY;
    me.near.look(hero.x, hero.y);
    return own;
  };
}
/**
 * What a spy was asked, with a word in the place of something big: `asked(brawl, { me })`. A player and a town have the whole city in them.
 * When a check with one of those is red, Vitest wants to print it, and the process has no memory left before it said what is wrong.
 */
export const asked = (
  { mock }: { mock: { calls: readonly (readonly unknown[])[] } },
  big: Readonly<Record<string, unknown>>,
): unknown[][] => {
  const named = (one: unknown) => Object.keys(big).find((name) => big[name] === one) ?? one;
  return mock.calls.map((all) => all.map(named));
};
/** Somebody who just came into that street, and did nothing yet: for what counts from the beginning on. Gone with the next test. */
export function newcomer({ flow, town, hero }: ReturnType<ReturnType<typeof sameStreet>>): World {
  return new World(flow, hero.x, hero.y, parkedIn, undefined, null, town);
}
