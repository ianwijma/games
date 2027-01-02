/**
 * All of a `Flow` that needs nothing but its city: the roads, the harbour at work, the ferries and so on. On a big map that takes a good
 * part of a second. So whoever draws has it worked out a bit at a time, before the traffic is there, and the screen goes on meanwhile.
 *
 * Every `Flow` has its own, because it changes them. So these wait here for the next one of that city, and only for that one.
 */
import { baysOf } from "../map/beaches";
import { finish } from "../map/bites";
import { type Finder, finderOf } from "../map/finder";
import type { City } from "../map/types";
import { Carts } from "../shops/carts";
import { Decks } from "./decks";
import { Ferries } from "./ferries";
import { Hollows } from "./hollows";
import { Overpasses } from "./overpasses";
import { Roads } from "./roads";
import { Rounds } from "./rounds";
import { Works } from "./works";

export interface Ready {
  roads: Roads;
  finder: Finder;
  decks: Decks;
  highways: Overpasses;
  hollows: Hollows;
  works: Works;
  rounds: Rounds;
  ferries: Ferries;
  carts: Carts;
}
const waiting = new WeakMap<City, Ready>();

function* makes(city: City): Generator<void, Ready> {
  const roads = yield* Roads.inBites(city);
  const finder = finderOf(city);
  yield;
  const decks = new Decks(city);
  const highways = new Overpasses(city);
  const hollows = new Hollows(city);
  yield;
  const works = yield* Works.inBites(city, finder, hollows);
  const rounds = new Rounds(city, finder, decks);
  yield;
  const ferries = new Ferries(city);
  yield;
  // For the carts on the beach. It is remembered, and a bite by itself.
  baysOf(city);
  yield;
  const carts = yield* Carts.inBites(city, finder);
  return { roads, finder, decks, highways, hollows, works, rounds, ferries, carts };
}

/** Works it out for the next `Flow` of this city, a bit at a time. Who stops halfway leaves nothing behind. */
export function* readies(city: City): Generator<void> {
  if (!waiting.has(city)) waiting.set(city, yield* makes(city));
}

/** For one `Flow`: what was worked out before, or all of it now. */
export function readyFor(city: City): Ready {
  const own = waiting.get(city) ?? finish(makes(city));
  waiting.delete(city);
  return own;
}
