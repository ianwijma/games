/** For the tests of what somebody can do in a building, `indoors*.test.ts`: a small city with its shops, a hotel and a casino looked up in it. */
import { expect } from "vitest";
import { levelOf } from "../casino/house";
import { placesOf } from "../casino/seats";
import { parkedIn } from "../drive/parked";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import type { City } from "../map/types";
import type { Friend } from "../people/health";
import { levelsOf, roomOf } from "../shops/floors";
import type { Inside } from "../shops/inside";
import type { Effect } from "../shops/kind";
import { withUse } from "../shops/odds";
import type { Point, Rect } from "../shops/spots";
import type { Unit } from "../shops/unit";
import { onMapOf, unitsOf } from "../shops/units";
import { Flow } from "../traffic/flow";
import { Rides } from "../traffic/rides";
import { PLAIN, testSpot } from "./testspot";
import { World } from "./world";

/** Where somebody is on their way with a tram, a train or a bus. */
export type Way = NonNullable<World["travels"]>["now"];
export const mid = ({ a0, a1, b0, b1 }: Rect): Point => ({ a: (a0 + a1) / 2, b: (b0 + b1) / 2 });
export function must<T>(what: string, one: T | null | undefined): T {
  if (one === null || one === undefined) throw new Error(`There is no ${what}`);
  return one;
}
export const payAt = (u: Unit) => must("till", roomOf(u).tills[0]).pay;

/** The floor of the closest hospital where somebody is patched up. */
export function ward(me: World) {
  const floors = levelsOf(must("hospital", me.hospitals[0]?.mall));
  const floor = must(
    "ward",
    floors.find((u) => roomOf(u).halls?.care?.beds.some((b) => b.mends)),
  );
  return { floor, beds: roomOf(floor).halls?.care?.beds ?? [] };
}
/** A friend who is right there in that shop. */
export const lies = (inside: Inside, { a, b }: Point, k: number, state = "bed"): Friend => {
  const [x, y] = inside.toMap(a, b);
  return { id: `f${k}`, name: "Al", x, y, h: 0, z: 0, state, shop: inside.id } as unknown as Friend;
};

/** A city for one test file: call it once, at the top. `start` puts somebody new on the street. */
export function indoorCity() {
  const city: City = makeCity({ ...defaults(), ...PLAIN });
  const HERE = testSpot(city);
  const rides = Rides.of(city);

  /** Somebody on the street, with nobody around. */
  function start() {
    const flow = new Flow(city, rides.street());
    Object.assign(flow, { cars: 0, walkers: 0, hour: 14 });
    const me = new World(flow, HERE.x, HERE.y, parkedIn, undefined, rides);
    me.town.police.strength = "off";
    /** In this shop at once, on their feet. */
    const goes = (unit: Unit, { a, b }: Point): Inside => {
      me.goesInto(unit);
      const [x, y] = onMapOf(unit, a, b);
      Object.assign(me.hero, { x, y, v: 0 });
      return me.inside as Inside;
    };
    return { me, hero: me.hero, town: me.town, goes };
  }
  type Me = ReturnType<typeof start>;
  const all = [...new Flow(city).finder.everyHouse()];
  const SHOPS = all.flatMap((h) => unitsOf(city, h)).filter((u) => !u.mall);
  const sells = (does: Effect) =>
    must(
      `shop with ${does}`,
      // A drink and a pair of number plates only get their use at the till.
      SHOPS.find(
        (u) => u.kind.goods.some((g) => withUse(g).does === does) && roomOf(u).tills.length > 0,
      ),
    );
  const HALL = must(
    "casino",
    SHOPS.find((u) => levelOf(u) !== null && placesOf(roomOf(u)).length > 0),
  );
  /** On a stool, before the first machine that is free. */
  function sits({ me, goes }: Me) {
    const at = must("stool", placesOf(roomOf(HALL))[0]?.stools[0]);
    goes(HALL, { a: at.a - at.da * 0.4, b: at.b - at.db * 0.4 });
    expect(me.play()).toBe(true);
  }
  /** What keeps somebody from doing nearly everything. Each gives back how it ends again. */
  const BUSY: Record<string, (t: Me) => () => void> = {
    "on the floor": ({ hero }) => {
      hero.down = 1;
      return () => {
        hero.down = 0;
      };
    },
    "in the lift": ({ me }) => {
      const on = must("floor", me.inside);
      me.hoist = { from: on, next: on, t: 0, long: 2 };
      return () => {
        me.hoist = null;
      };
    },
    "in bed": ({ me }) => {
      const [bed] = ward(me).beds;
      me.inBed = { shop: must("floor", me.inside), bed: must("bed", bed), t: 0, mends: null };
      return () => {
        me.inBed = null;
      };
    },
  };
  return { city, HERE, start, all, SHOPS, sells, HALL, sits, BUSY };
}
