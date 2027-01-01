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

/** In the middle of a floor before a kiosk of a station. */
export function stallIn(city: City) {
  for (const [island, { transit }] of city.islands.entries()) {
    for (const s of transit.stations) {
      for (const { kind, a, b, z } of s.things) {
        if (kind !== "kiosk") continue;
        const at = { a: (a[0] + a[1]) / 2, b: b[1] + 0.8 };
        const floor = s.floors.find((f) => {
          const holds = f.a[0] <= at.a && f.a[1] >= at.a && f.b[0] <= at.b && f.b[1] >= at.b;
          return Math.abs(f.z - z) < 0.4 && holds;
        });
        if (floor?.kind === "platform" || floor?.kind === "hall") {
          return { island, station: s, at, kind: floor.kind };
        }
      }
    }
  }
  throw new Error("There is no kiosk");
}

/** What the dice in all casinos of a town begin with. In a session the game throws it before anybody can play. */
export function throwsSecret(on: Stage, { secretOf }: Door) {
  secretOf(on.town, 7919);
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
