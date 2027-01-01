/**
 * Every vehicle and every trailer as it is drawn, in many states: colour, damage, lamps, clock, steering, who sits on it, a load. In
 * `vehicles.json` stands for each how many calls that takes and a code for all of them.
 *
 * Whoever only moves this code changes none of them. When a change is meant, its new code goes into that file in the same commit: the
 * test says it, and for many at once see `map/testpins.ts`. A new vehicle gets a line in there too.
 */
import { expect, test } from "vitest";
import { FLEET, TRAILERS, type TrailerName } from "../drive/vehicles";
import { pinsIn } from "../map/testpins";
import { FOLK, lookOf } from "../people/folk";
import { codeOfStates, nth } from "./testcalls";
import { drawVehicle, hasShape } from "./vehicles";
import type { Dress, Sitter } from "./vehicles/dress";
import { drawTrailer } from "./vehicles/trailers";

const holds = pinsIn(new URL("./vehicles.json", import.meta.url));
/** What can matter to each other is in lists of other lengths, so that in 84 states it meets. */
const STATES = 84;
const sitter = (k: number): Sitter => ({
  look: lookOf(FOLK[k % FOLK.length] as (typeof FOLK)[number], k * 31 + 7),
  shoots: k % 2 === 1,
});
const dressed = (k: number): Dress => ({
  colour: nth(k, [200, 60, 40], [36, 36, 48], [214, 206, 190]),
  dice: (k * 0.618 + 0.13) % 1,
  braking: k % 2 === 1,
  dim: k % 11 === 3,
  plain: k % 13 === 5,
  moored: k % 9 === 4,
  arm: nth(k, 0, 1.1, -2.3),
  load: nth(k, 0, 0, 3, 9, 14),
  damage: nth(k, 0, 40, 84, 85, 92, 100, 130),
  steer: nth(k, 0, 0.5, -0.4, 0.01),
  // Five and three long: so each of them also holds a gun, sits alone, and sits on one that stands parked.
  rider: nth<boolean | Sitter>(k, false, true, sitter(k), sitter(k + 1), sitter(k + 1)),
  pillion: nth<boolean | Sitter>(k, false, true, sitter(k + 2)),
  // Not given: it stands parked.
  ...(k % 4 === 0 ? {} : { clock: (k * 7.31) % 60 }),
});

test("no vehicle is forgotten: one without a drawing looks like a Merrow, and nobody else says so", () => {
  // Every boat has a drawing of some kind: see `drawBoat`.
  const ashore = FLEET.filter((v) => v.family !== "boat");
  expect(ashore.filter((v) => !hasShape(v.name)).map((v) => v.name)).toEqual([]);
});

test("every vehicle is drawn as it was", () => {
  const now = FLEET.map((v) => [
    v.name,
    codeOfStates(STATES, (s, k) => drawVehicle(s.at(0, 0), v, dressed(k))),
  ]);
  holds("vehicles", Object.fromEntries(now));
});

test("every trailer is drawn as it was", () => {
  const now = (Object.keys(TRAILERS) as TrailerName[]).map((kind) => [
    kind,
    codeOfStates(STATES, (s, k) => drawTrailer(s.at(0, 0), kind, dressed(k))),
  ]);
  holds("trailers", Object.fromEntries(now));
});
