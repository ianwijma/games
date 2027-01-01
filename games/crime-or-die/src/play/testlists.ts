/** For the tests of who of the police there is, `policelists*.test.ts`: a street with police who know nothing yet, and who of them is sent. */
import { vi } from "vitest";
import { type Rgb, vehicleOf } from "../drive/vehicles";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import { CREW, lookOf } from "../people/folk";
import type { Body } from "../traffic/body";
import { policeOf } from "./branches";
import type { Guest } from "./guest";
import { QUIET_BEAT, type Strength } from "./law";
import { Patrol } from "./patrol";
import { TICK } from "./patroltick";
import { PLAIN, testSpot } from "./testspot";
import { sameStreet } from "./teststreet";
import type { World } from "./world";

export const RED: Rgb = [200, 60, 50];

/** A street for one test file: call it once, at the top. `start` puts it back for each test. */
export function policeStreet() {
  const city = makeCity({ ...defaults(), ...PLAIN });
  const HERE = testSpot(city);
  const street = sameStreet(city, HERE);
  /** The same street every time, with police who know nothing of the test before this one. */
  function start() {
    const own = street();
    const { me, town } = own;
    const police = policeOf(town);
    // The spot lies downtown, and there they are stricter.
    Object.assign(police, { strength: "normal", beat: () => QUIET_BEAT });
    Object.assign(town, { police });
    // What a test put in the place of a method of theirs.
    for (const name of ["freed", "jailed", "cuffed"]) Reflect.deleteProperty(me, name);
    /** A patrol car with two officers, so many metres to the side. */
    const patrol = (x: number) => {
      const car = town.free(vehicleOf("patrol"), RED, 0.4, HERE.x + x, HERE.y, 0);
      car.aboard = [1, 2].map((k) => lookOf(CREW.officer, k));
      const unit = new Patrol(police);
      unit.adopt(car);
      police.units.push(unit);
      return unit;
    };
    return { ...own, police, patrol };
  }
  type Own = ReturnType<typeof start>;

  /** Somebody else who plays, so many metres further on. */
  function friend({ me, town }: Own, x: number): World {
    const hero = { ...me.hero, x: me.hero.x + x };
    const law = { ...me.law };
    const focus = () => hero;
    const other = { hero, law, focus, shop: 0, away: false, gone: false, helpless: false };
    town.guests.push(other as unknown as Guest);
    return other as unknown as World;
  }
  /**
   * The street, where every car that is sent comes from far away and never gets there. `came`: which ones were sent, for whom and after how
   * many seconds. `look`: so many looks of the police, in which they see everybody.
   */
  function sending(strength: Strength) {
    const own = start();
    const { town, police, flow } = own;
    police.strength = strength;
    vi.spyOn(police.blocks, "tick").mockImplementation(() => {});
    vi.spyOn(flow.rescue, "routeTo").mockReturnValue([] as never);
    vi.spyOn(Patrol.prototype, "tick").mockImplementation(() => {});
    const came: { name: string; at: number }[] = [];
    const began = town.now;
    vi.spyOn(flow, "dispatch").mockImplementation((name) => {
      came.push({ name, at: Math.round((town.now - began) * 10) / 10 });
      return { x: 1e6, y: 0, vehicle: vehicleOf(name) } as Body;
    });
    const look = (seconds: number, each?: () => void) => {
      for (let k = Math.round(seconds / TICK); k > 0; k--) {
        town.now += TICK;
        for (const who of town.guests)
          Object.assign(police.fileOf(who), { hidden: 0, circle: null });
        police.tick();
        each?.();
      }
    };
    return { ...own, came, look };
  }
  return { HERE, start, friend, sending };
}
