/**
 * The empty street of `testpolice.ts`, one for all tests of a file: making another one takes half a second and 40 MB, and a file with short
 * tests about one player wants a hundred. Each call puts it back as it was, without any spies, so only one of them is there at a time.
 */
import { vi } from "vitest";
import { STEP } from "../drive/car";
import type { City } from "../map/types";
import { policeTown } from "./testpolice";
import { testSpot } from "./testspot";

export function sameStreet(city: City, spot: { x: number; y: number } = testSpot(city)) {
  const make = () => {
    const own = policeTown(city, spot);
    own.police.strength = "off";
    own.run(STEP);
    return { own, hero: { ...own.hero } };
  };
  let made: ReturnType<typeof make> | null = null;
  return () => {
    vi.restoreAllMocks();
    made ??= make();
    const { own, hero } = made;
    const { me, town, flow } = own;
    for (const car of [...town.loose]) town.remove(car);
    town.trailers.length = 0;
    [flow.people.walkers, flow.bodies] = [[], []];
    town.grip = 1;
    // Everything of the player that a test may have changed.
    Object.assign(me.hero, hero);
    me.vitals.wake();
    me.law.cuffs = false;
    Object.assign(me, { arrested: false, givesIn: false, inside: null, stood: null, thrown: null });
    Object.assign(me, { friends: [], score: 0, shake: 0, hardest: 0, above: 0, wild: false });
    Object.assign(me, { tending: null, holdup: null, inBed: null, helmet: false });
    Object.assign(me, { travels: null, halls: [], time: 0 });
    town.trains = null;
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
