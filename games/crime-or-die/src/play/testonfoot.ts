/** For the tests of somebody on foot, `onfoot*.test.ts`: an empty street, where the test puts what stands in their way. */
import { expect, vi } from "vitest";
import type { Box } from "../drive/car";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import { PLAIN, testSpot } from "./testspot";
import { sameStreet } from "./teststreet";
import type { Wish } from "./world";

export const nothing = () => {};
export const none = () => [];
export const near = (n: number, digits = 9) => expect.closeTo(n, digits);
/** A box of this size, with its middle there. */
export const boxAt = (x: number, y: number, long = 4, wide = 2, dir = 0): Box => ({
  ...{ x, y, dir, long, wide },
  ...{ vx: 0, vy: 0, spin: 0, mass: 0 },
});

/** A street for one test file: call it once, at the top. `start` puts it back for each test. */
export function onFoot() {
  const city = makeCity({ ...defaults(), ...PLAIN });
  const HERE = testSpot(city);
  const HANDS: Wish = {
    ...{ gas: 0, brake: 0, turn: 0, push: 0, toward: 0, hand: false, run: false },
  };
  const street = sameStreet(city, HERE);

  /** On an empty floor without an end. `floor` and `water` say what lies under a spot. */
  const start = () => {
    const own = street();
    const { me, hero, town, flow } = own;
    Object.assign(hero, { x: HERE.x, y: HERE.y, h: 0, v: 0, dx: 1, dy: 0 });
    me.was = { x: hero.x, y: hero.y };
    Object.assign(me.near, { walls: [], kerbs: [], carts: [], panels: [], rails: [] });
    vi.spyOn(me.near, "look").mockImplementation(nothing);
    for (const what of ["haulers", "tractors", "planes"] as const) {
      vi.spyOn(town, what).mockImplementation(none);
    }
    vi.spyOn(me as unknown as { openShops(): void }, "openShops").mockImplementation(nothing);
    vi.spyOn(me.fight, "step").mockImplementation(nothing);
    const floor = vi
      .spyOn(town.floors, "at")
      .mockImplementation((_x, _y, h) => ({ z: h, gx: 0, gy: 0 }));
    const ground = vi.spyOn(town.ground, "at");
    const wets = (water: boolean) => {
      ground.mockReturnValue({ water, grip: 1, drag: 0 } as never);
    };
    wets(false);
    const shopAt = vi.spyOn(me, "shopAt").mockReturnValue(null);
    const bump = vi.spyOn(flow.people, "bump");
    bump.mockImplementation((x, y) => ({ x, y, bumped: null }));
    const fling = vi.spyOn(me, "fling").mockImplementation(nothing);
    const flash = vi.spyOn(town, "flash").mockImplementation(nothing);
    const walk = (wish: Partial<Wish> = {}) => me.move({ ...HANDS, ...wish });
    return { ...own, me, hero, town, flow, floor, ground, wets, shopAt, bump, fling, flash, walk };
  };
  return { HERE, HANDS, start };
}
