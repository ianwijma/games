/** Music in clubs, bars and shops: what plays where, how much of it comes outside, and when their own radio goes first. */
import { describe, expect, test, vi } from "vitest";
import { HANDS_OFF, STEP } from "../drive/car";
import { parkedIn } from "../drive/parked";
import { finderOf } from "../map/finder";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import type { City } from "../map/types";
import type { Wish } from "../play/wish";
import { World } from "../play/world";
import { doorOf } from "../shops/layout";
import { GROUPS, sortOf } from "../shops/sorts";
import type { Unit } from "../shops/unit";
import { onMapOf, unitsOf } from "../shops/units";
import { Flow } from "../traffic/flow";
import { Dial, type Plays } from "./dial";
import { musicIn, TASTES } from "./jukebox";
import { STATIONS } from "./songs";

vi.setConfig({ testTimeout: 60_000 });
const city: City = makeCity(defaults());
const units: Unit[] = [...finderOf(city).everyHouse()].flatMap((h) => unitsOf(city, h));
const one = (sort: string) => units.find((u) => sortOf(u) === sort && u.face === "front") as Unit;

/** Somebody so many metres before the door of a shop. */
function standAt(unit: Unit, metres: number) {
  const flow = new Flow(city);
  Object.assign(flow, { cars: 0, walkers: 0, hour: 22 });
  const { door } = doorOf(unit.kind, unit.wide, unit.seed);
  const [x, y] = onMapOf(unit, door, -metres);
  const world = new World(flow, x, y, parkedIn);
  const dial = new Dial();
  const run = (seconds: number, wish: Partial<Wish> = {}) => {
    for (let t = 0; t < seconds; t += STEP) world.step({ ...HANDS_OFF, run: false, ...wish });
  };
  run(0.1);
  // It lets them begin where nothing stands.
  Object.assign(world.hero, { x, y });
  /** Straight on, in through the door. */
  const goIn = () => run(2, { toward: Math.atan2(unit.ux, -unit.uy), push: 1 });
  return { world, dial, goIn, plays: () => dial.now(world, []) };
}

describe("music in a shop", () => {
  test("every word in the list is a shop that there is", () => {
    const words = GROUPS.flatMap(([, sorts]) => sorts);
    // Those of a whole building stand in no list.
    const whole = ["Motel", "Hotel", "Resort", "Grand hotel", "Shopping mall"];
    for (const [sort, { plays }] of Object.entries(TASTES)) {
      expect([...words, ...whole], sort).toContain(sort);
      for (const id of plays) expect(STATIONS.map((s) => s.id)).toContain(id);
    }
  });

  test("the same shop always plays the same, and a club is louder than a supermarket", () => {
    const [club, store] = [one("Nightclub"), one("Supermarket")];
    expect(musicIn(club)).toEqual(musicIn(club));
    expect(musicIn(club)?.loud).toBeGreaterThan((musicIn(store)?.loud ?? 0) * 3);
    expect(STATIONS[(musicIn(store)?.station ?? 0) - 1]?.name).toBe("The Lift");
    expect(musicIn(one("Pharmacy"))).toBeNull();
    // Not all clubs are the same.
    const clubs = units.filter((u) => sortOf(u) === "Nightclub");
    expect(new Set(clubs.map((u) => musicIn(u)?.station)).size).toBeGreaterThan(1);
  });

  test("before a club you hear it through the door, and further away nothing", () => {
    const club = one("Nightclub");
    const [close, further, gone] = [2, 9, 40].map((m) => standAt(club, m).plays()) as [
      Plays,
      Plays,
      Plays,
    ];
    expect(close.station).toBe(musicIn(club)?.station);
    expect(close.loud).toBeGreaterThan(0.3);
    expect(close.dull).toBeLessThan(600);
    expect(close.from).toBeNull();
    expect(further.loud).toBeLessThan(close.loud * 0.85);
    expect(gone.loud < 0.05 || gone.station === 0).toBe(true);
    // A bar keeps it inside.
    expect(standAt(one("Bar"), 2).plays().station === musicIn(one("Bar"))?.station).toBe(false);
  });

  test("inside it is loud and bright, and it is the same song", () => {
    const { world, goIn, plays } = standAt(one("Nightclub"), 1.5);
    const outside = plays();
    goIn();
    expect(world.inside).not.toBeNull();
    expect(plays()).toMatchObject({ station: outside.station, loud: 1, from: null });
    expect(plays().dull).toBeGreaterThan(10_000);
  });

  test("your own phone goes first", () => {
    const { world, dial, plays } = standAt(one("Nightclub"), 2);
    dial.pick(world, [], 4);
    expect(plays()).toMatchObject({ station: 4, from: "phone", dull: 20000 });
    dial.pick(world, [], 0);
    expect(plays().from).toBeNull();
  });
});
