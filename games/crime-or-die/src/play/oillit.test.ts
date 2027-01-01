/**
 * Weapons that light the oil on the sea: a flamethrower and a burning bottle. Explosions and boats that burn: `town/blasts.test.ts`, and where
 * a flame ends: `town/fire.test.ts`.
 */
import { afterEach, describe, expect, test, vi } from "vitest";
import { HANDS_OFF } from "../drive/car";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import { ARMS, numberOfArm } from "../people/arms";
import { POOL } from "./shells";
import type { Patch } from "./slick";
import { PLAIN, testSpot } from "./testspot";
import { sameStreet } from "./teststreet";
import type { Vessel } from "./vessel";

const city = makeCity({ ...defaults(), ...PLAIN });
const HERE = testSpot(city);
const street = sameStreet(city, HERE);
const WAY = 0.6;
afterEach(() => vi.restoreAllMocks());

/** Somebody on open water, as far as these weapons know: nothing stands there. */
function start() {
  const { me, hero, town } = street();
  Object.assign(me.near, { kerbs: [], panels: [], carts: [] });
  vi.spyOn(me.near, "wallsAt").mockReturnValue([]);
  const { oil } = town.systems;
  oil.all.length = 0;
  const spill = (on: number, wide: number, more: Partial<Patch> = {}) => {
    const [x, y] = [HERE.x + Math.cos(WAY) * on, HERE.y + Math.sin(WAY) * on];
    return oil.spill(x, y, wide, { old: 18, ...more });
  };
  return { me, hero, town, oil, spill };
}

describe("a flamethrower", () => {
  const number = ARMS.findIndex((a) => a.gun?.shot === "flame");
  const { reach } = ARMS[number] as (typeof ARMS)[number];
  /** Where its flames end when somebody uses it for a second, in metres on the way they aim. */
  const ends = (spills: (on: ReturnType<typeof start>) => void, h = 0) => {
    const own = start();
    const { me, hero, town, oil } = own;
    Object.assign(hero, { ...HERE, h, z: 0, down: 0, rides: null, car: null });
    spills(own);
    const at: (readonly [far: number, h: number, shop: number, mine: boolean])[] = [];
    vi.spyOn(town, "kindles").mockImplementation((x, y, high, shop, by) => {
      at.push([Math.hypot(x - HERE.x, y - HERE.y), high, shop, by === me]);
    });
    me.fight.wear(ARMS.map((a) => (a.gun ? 200 : 0)));
    me.fight.take(number);
    Object.assign(me.fight, { rests: 0 });
    for (let k = 0; k < 60; k++) {
      me.fight.step({ ...HANDS_OFF, run: false, fire: true, aim: WAY, exact: true, far: 9 });
    }
    oil.all.length = 0;
    return at;
  };

  test("lights the oil a metre before the end of its reach, and up to a metre further", () => {
    const all = ends(({ spill }) => void spill(reach + 2 - 0.01, 2));
    expect(all.length).toBeGreaterThan(0);
    for (const [far, ...how] of all) {
      expect(far).toBeCloseTo(reach - 1, 6);
      expect(how).toEqual([0, 0, true]);
    }
    expect(ends(({ spill }) => void spill(reach + 2 + 0.01, 2))).toEqual([]);
    expect(ends(() => {})).toEqual([]);
  });

  test("not what burns already, and not from a bridge or a deck", () => {
    expect(ends(({ spill }) => void spill(reach, 4, { lit: 0 }))).toEqual([]);
    expect(ends(({ spill }) => void spill(reach, 4), 1.5)).toEqual([]);
    expect(ends(({ spill }) => void spill(reach, 4), 1.49).length).toBeGreaterThan(0);
  });
});

describe("a burning bottle", () => {
  /** It goes twelve metres. `deck`: they stand on a ship that reaches so far, and that is as high as they are. */
  const lands = (h: number, shop: number, deck = 0) => {
    const { me, town, oil } = start();
    vi.spyOn(town.systems.ships, "under").mockImplementation((x, y, high) => {
      return high === h && Math.hypot(x - HERE.x, y - HERE.y) < deck ? ({} as Vessel) : null;
    });
    const light = vi.spyOn(oil, "light").mockReturnValue(false);
    vi.spyOn(town, "closest").mockReturnValue(null);
    vi.spyOn(town.systems.fire.spread, "light").mockImplementation((() => {}) as never);
    vi.spyOn(town.systems.fire.spread, "catches").mockImplementation((() => {}) as never);
    const { shells } = town.systems;
    shells.launch(me, numberOfArm("molotov"), { ...HERE, h, dir: WAY }, 12, me.near, shop);
    for (let k = 0; k < 400 && shells.all.length > 0; k++) shells.step();
    const pool = shells.pools.pop();
    expect(shells.all).toEqual([]);
    return { calls: light.mock.calls, pool, me };
  };

  test("lights the oil as wide as it burns itself, where it lands", () => {
    const { calls, pool, me } = lands(0, 0);
    expect(calls).toEqual([[pool?.x, pool?.y, POOL, me]]);
  });

  test("but not in a shop, or up on a bridge", () => {
    expect(lands(0, 77).calls).toEqual([]);
    expect([lands(1.49, 0), lands(1.5, 0)].map(({ calls }) => calls.length)).toEqual([1, 0]);
  });

  test("off the deck of a ship it falls to the sea, and burns on that deck when it stays there", () => {
    const [beside, aboard] = [lands(6, 0, 11.9), lands(6, 0, 12.1)];
    expect([beside.pool?.h, beside.calls.length]).toEqual([0, 1]);
    expect([aboard.pool?.h, aboard.calls.length]).toEqual([6, 0]);
    // From a bridge, where there is no deck at all, it stays as high as it was.
    expect(lands(6, 0).pool?.h).toBe(6);
  });
});
