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

/** Every field with a number, a text, a yes or no, or nothing in it: also those that only its own class may see, such as a counter. */
const plainIn = (of: object) =>
  Object.fromEntries(
    Object.entries(of).filter(([, v]) => v === null || !["object", "function"].includes(typeof v)),
  );
/** The player, and all that is theirs: what has a `me` is a part of them. */
const allOf = (me: World): object[] => {
  const parts = Object.values(me).filter((o) => o?.me === me);
  return [me, me.hero, me.vitals, me.law, me.style, me.machines, ...parts];
};

export function sameStreet(city: City, spot: { x: number; y: number } = testSpot(city)) {
  const make = () => {
    const own = policeTown(city, spot);
    own.police.strength = "off";
    own.run(STEP);
    const plain = allOf(own.me).map((of) => [of, plainIn(of)] as const);
    const { now, depth } = own.town;
    return { own, plain, town: { now, depth, grip: 1, trains: null }, hour: own.flow.hour };
  };
  let made: ReturnType<typeof make> | null = null;
  return () => {
    vi.restoreAllMocks();
    made ??= make();
    const { own, plain } = made;
    const { me, hero, town, flow } = own;
    for (const car of [...town.loose]) town.remove(car);
    for (const list of [town.trailers, town.effects]) list.length = 0;
    town.mess.fires.clear();
    Object.assign(town, made.town);
    Object.assign(flow, { bodies: [], hour: made.hour });
    flow.people.walkers = [];
    // Only the first one plays here, and somebody of a test before this one does not.
    town.guests.splice(0, town.guests.length, me);
    // First whatever a test put in the place of nothing, and then the few things that are no plain value.
    for (const [of, was] of plain) Object.assign(of, was);
    Object.assign(me, { friends: [], halls: [], was: { x: hero.x, y: hero.y }, goes: [1, 0] });
    me.bottles.tanks.clear();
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
