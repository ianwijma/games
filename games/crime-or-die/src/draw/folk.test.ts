/**
 * People as they are drawn: every pose, every head, and everything that they carry, in many states. In `folk.json` stands for each how many
 * calls that takes and a code for all of them. How they hold a weapon has its own pins: `weapons.test.ts`.
 *
 * Whoever only moves this code changes none of them. When a change is meant, its new code goes into that file in the same commit: the
 * test says it, and for many at once see `map/testpins.ts`. A new pose, head or item is red in the types here until it has a line.
 */
import { expect, test } from "vitest";
import { pinsIn } from "../map/testpins";
import { FOLK, lookOf } from "../people/folk";
import type { Head, Item, Look } from "../people/look";
import { drawPerson } from "./folk";
import { drawStray } from "./folk/carried";
import { fleeOf } from "./folk/figure";
import { astride } from "./folk/low";
import type { Pose } from "./folk/pose";
import pins from "./folk.json";
import { codeOfStates, nth } from "./testcalls";

const holds = pinsIn(new URL("./folk.json", import.meta.url));
const STATES = 36;
const keysOf = <K extends string>(all: Record<K, unknown>): K[] => Object.keys(all) as K[];
// Only for their names: this is how the compiler sees that one is missing in there.
const POSES: Record<Pose["state"], string> = pins.poses;
const HEADS: Record<Head, string> = pins.heads;
const ITEMS: Record<Item, string> = pins.items;

const lookAs = (k: number, more: Partial<Look> = {}): Look => ({
  ...lookOf(FOLK[k % FOLK.length] as (typeof FOLK)[number], k * 31 + 7),
  ...more,
});
const posed = (k: number, state: Pose["state"]): Pose => ({
  ...{ x: 0, y: 0, dx: 1, dy: 0, z: nth(k, 0, 0, 1.4), state },
  ...{ steps: k * 1.37, pace: nth(k, 1.2, 0, 2.7, 5), clock: (k * 7.31) % 60 },
  ...{ part: nth(k, 0, 0.1, 0.3, 0.5, 0.7, 0.9, 1), plain: k % 11 === 4, out: k % 5 === 2 },
  flinch: nth(k, 0, 0, 0.6, 1, 0),
  blow: nth(k, null, { part: 0.2, side: 1 }, null, { part: 0.6, side: -1 }, { part: 0.9, side: 1 }),
  tool: nth(k, undefined, "fists", "knife", "bat", "cane", "pistol", "shotgun"),
  ...(k % 3 === 0 ? { blanket: [20, 80, 200] } : {}),
});

test("every pose is drawn as it was", () => {
  const now = keysOf(POSES).map((state) => [
    state,
    codeOfStates(STATES, (s, k) => drawPerson(s, lookAs(k), posed(k, state))),
  ]);
  holds("poses", Object.fromEntries(now));
});

/** Who walks, and now and then who stands. */
const walks = (k: number): Pose => ({
  ...posed(k, k % 4 ? "walk" : "stand"),
  tool: undefined,
  blow: null,
});
test("every head is drawn as it was", () => {
  const now = keysOf(HEADS).map((head) => [
    head,
    codeOfStates(12, (s, k) => drawPerson(s, lookAs(k, { head, item: "none" }), walks(k))),
  ]);
  holds("heads", Object.fromEntries(now));
});
test("every head is drawn as it was on a pillow: that is another drawing, and a bandage has one of its own", () => {
  const now = keysOf(HEADS).map((head) => [
    head,
    codeOfStates(12, (s, k) => drawPerson(s, lookAs(k, { head }), posed(k, "bed"))),
  ]);
  holds("heads on a pillow", Object.fromEntries(now));
});
test("everything that somebody carries is drawn as it was", () => {
  const now = keysOf(ITEMS).map((item) => [
    item,
    codeOfStates(12, (s, k) => drawPerson(s, lookAs(k, { item }), walks(k))),
  ]);
  holds("items", Object.fromEntries(now));
});

test("a dog that got loose, and somebody on a bike", () => {
  const now = {
    dog: codeOfStates(12, (s, k) => drawStray(s.at(0, 0), k, k * 1.37)),
    bike: codeOfStates(12, (s, k) => astride(s.at(0, 0), lookAs(k), k / 20, nth(k, null, 0.4))),
  };
  holds("alone", now);
});

test("most people wave their arms when they run away, but nobody who pushes or leads something", () => {
  const flees = (item: Item, dice: number) => fleeOf(lookAs(1, { item, dice }));
  const panics = keysOf(ITEMS).filter((item) =>
    Array.from({ length: 20 }, (_, k) => flees(item, k / 20)).includes("panic"),
  );
  expect(panics.sort()).toEqual([
    ...["backpack", "bags", "camera", "case", "cup", "foodbag", "icecream", "map", "none", "phone"],
    ...["skates", "towel"],
  ]);
  expect([0, 0.74, 0.75, 0.99].map((dice) => flees("none", dice))).toEqual([
    ...["panic", "panic", "run", "run"],
  ]);
});
