/** What more than one of the scenes indoors does: somebody gets into a shop, and stands somewhere in there. */
import type { City, Unit } from "../door";
import { type Door, EMPTY, PLAIN, type Stage } from "../kit";

/** The usual world of these scenes: the streets are empty, but in the shops there are people. */
export const QUIET = { ...PLAIN, ...EMPTY };

/** The first one that fits. */
export function first<T>(what: string, all: Iterable<T>, fits: (one: T) => boolean = () => true) {
  for (const one of all) if (fits(one)) return one;
  throw new Error(`There is no ${what}`);
}
/** Every shop on the streets of a city, house by house. Only as far as somebody looks: all of them takes a moment. */
export function* shopsOf(city: City, { Finder, unitsOf }: Door): Generator<Unit> {
  for (const h of new Finder(city).everyHouse()) yield* unitsOf(city, h);
}

/** What the dice in all casinos of a town begin with. In a session the game throws it before anybody can play. */
export function throwsSecret(on: Stage) {
  on.town.casinos.secret = 7919;
}

/** On their feet in there, at so many metres along the front and into it. */
export function stands(
  on: Stage,
  { goesIn, onMapOf }: Door,
  n: number,
  unit: Unit,
  at: { a: number; b: number },
) {
  on.put(n, ...onMapOf(unit, at.a, at.b));
  return goesIn(on.me(n), unit);
}
