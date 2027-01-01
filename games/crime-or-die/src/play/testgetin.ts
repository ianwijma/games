/** For the tests of getting in and out, `getin*.test.ts`: somebody in an empty street, with what they can get in beside them. */
import { vi } from "vitest";
import { vehicleOf } from "../drive/vehicles";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import type { Loose } from "./loose";
import { PLAIN, testSpot } from "./testspot";
import { sameStreet } from "./teststreet";

export const nothing = () => {};
/** Which way everything here lies: no sine or cosine of it is 0 or 1. */
export const DIR = 2.2;

/** A street for one test file: call it once, at the top. `start` puts it back for each test. */
export function besideThem() {
  const city = makeCity({ ...defaults(), ...PLAIN });
  const HERE = testSpot(city);
  const street = sameStreet(city, HERE);
  const [C, S] = [Math.cos(DIR), Math.sin(DIR)];

  /** They stand at the spot, with nothing round them. */
  const start = () => {
    const own = street();
    const { me, hero, town, flow } = own;
    Object.assign(hero, { x: HERE.x, y: HERE.y, h: 0 });
    me.near.kerbs = [];
    const none = () => [];
    const lists = {
      tractors: vi.spyOn(town, "tractors").mockImplementation(none),
      floaters: vi.spyOn(town, "floaters").mockImplementation(none),
      haulers: vi.spyOn(town, "haulers").mockImplementation(none),
    };
    /** The middle of something of this size, with its long side so far from them. */
    const beside = ({ long, wide }: { long: number; wide: number }, far: number, along = 0) => {
      const [a, b] = [along * long, far + wide / 2];
      return { x: HERE.x + C * a - S * b, y: HERE.y + S * a + C * b };
    };
    const loose = (name: string, far: number, more: Partial<Loose> = {}) => {
      const car = town.free(vehicleOf(name), [9, 9, 9], 0.4, HERE.x, HERE.y, DIR);
      return Object.assign(car, beside(car, far), { driven: false }, more);
    };
    /** What they could get into, by name. */
    const could = () => me.within()?.label ?? null;
    return { ...own, me, hero, town, flow, lists, beside, loose, could };
  };
  return { HERE, C, S, start };
}
