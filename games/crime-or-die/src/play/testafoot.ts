/** For the tests of an officer on their feet, `patrolfoot*.test.ts`: officers out of their car, on a street on which nothing stands. */
import { expect, vi } from "vitest";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import type { Walker } from "../traffic/walker";
import type { shooterFor } from "./army";
import type { Hero } from "./guest";
import type { Officer } from "./officer";
import { Patrol } from "./patrol";
import { TICK } from "./patroltick";
import type { File } from "./policefile";
import { type Player, policeLooks } from "./testlooks";
import { PLAIN, testSpot } from "./testspot";

export const [SPRINT, TIRED, JOG, TROT, STROLL] = [7.6, 5.3, 4.2, 5.8, 1.9];
export type Spot = { x: number; y: number };
export const far = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.y - b.y);

/** A street for one test file: call it once, at the top. */
export function onTheirFeet() {
  const city = makeCity({ ...defaults(), ...PLAIN });
  const HERE = testSpot(city);
  const start = policeLooks(city, HERE);
  const on = (x: number, y = 0): Spot => ({ x: HERE.x + x, y: HERE.y + y });

  /** Officers out of their car on an open street, on which nothing stands. `car`: how far away that one is. Null: they have none. */
  function afoot(
    at: readonly (readonly [x: number, y?: number, is?: Partial<Walker>])[],
    { car = 30 as number | null, kind = "officer" as Parameters<typeof shooterFor>[0] } = {},
  ) {
    const own = start();
    vi.mocked(Patrol.prototype.tick).mockRestore();
    vi.spyOn(own.town, "around").mockReturnValue(null);
    const clear = vi.spyOn(own.police, "clear").mockReturnValue(true);
    const all = at.map(([x, y = 0, is = {}]) => own.someone(x, y, is, kind as "officer"));
    const unit = own.unit(...all);
    const theirs = car === null ? null : own.car("patrol", car);
    unit.car = theirs;
    const look = (times = 1) => {
      for (let k = 0; k < times; k++) {
        own.town.now += TICK;
        unit.tick();
      }
    };
    /** Metres that this one goes in one look. */
    const goes = (k = 0) => {
      const w = all[k] as Walker;
      const before = { x: w.x, y: w.y };
      look();
      const went = far(before, w);
      expect(w.v).toBeCloseTo(went / TICK, 6);
      return went;
    };
    const [w] = all as [Walker, ...Walker[]];
    const [o] = unit.officers as [Officer, ...Officer[]];
    return { ...own, all, unit, theirs, look, goes, w, o, clear };
  }
  /** The same after who plays, at the spot itself. */
  function hunts(
    at: Parameters<typeof afoot>[0],
    {
      heat = 1,
      is = {} as Partial<Player>,
      body = {} as Partial<Hero>,
      file = {} as Partial<File>,
      ...more
    }: {
      heat?: number;
      is?: Partial<Player>;
      body?: Partial<Hero>;
      file?: Partial<File>;
      car?: number | null;
      kind?: string;
    } = {},
  ) {
    const own = afoot(at, more);
    const who = own.player(0, 0, is, body);
    own.police.accuse(who, heat);
    const about = Object.assign(own.police.fileOf(who), file);
    own.unit.chase(about);
    return { ...own, who, file: about };
  }
  return { HERE, start, on, afoot, hunts };
}
