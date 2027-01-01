/** A street without anybody on it, for the tests of the police: one player, and patrol cars where the test wants them. */
import { HANDS_OFF, STEP } from "../drive/car";
import { parkedIn } from "../drive/parked";
import { vehicleOf } from "../drive/vehicles";
import type { City } from "../map/types";
import { CREW, lookOf } from "../people/folk";
import { Flow } from "../traffic/flow";
import { Rides } from "../traffic/rides";
import type { Walker } from "../traffic/walker";
import { QUIET_BEAT } from "./law";
import type { Loose } from "./loose";
import { Patrol } from "./patrol";
import { testSpot } from "./testspot";
import type { Wish } from "./wish";
import { World } from "./world";

export function policeTown(
  city: City,
  spot: { x: number; y: number } = testSpot(city),
  downtown = false,
) {
  const rides = Rides.of(city);
  const flow = new Flow(city, rides.street());
  Object.assign(flow, { cars: 0, walkers: 0, hour: 14 });
  let world: World | null = null;
  const look = () => {
    const { x, y } = world?.hero ?? spot;
    return { x0: x - 60, y0: y - 45, x1: x + 60, y1: y + 45 };
  };
  flow.advance(100, look());
  const me = new World(flow, spot.x, spot.y, parkedIn);
  world = me;
  const { town } = me;
  const { police } = town;
  police.strength = "normal";
  // The spot lies downtown, and there they are stricter: see `beatOf`. All but one of the tests want the usual numbers.
  if (!downtown) Object.assign(police, { beat: () => QUIET_BEAT });
  let now = 100;
  const run = (seconds: number, wish: Partial<Wish> = {}, each?: () => void) => {
    for (let t = 0; t < seconds; t += STEP) {
      now += STEP;
      flow.advance(now, look());
      me.step({ ...HANDS_OFF, run: false, ...wish });
      each?.();
    }
  };
  /** Until something is true, and after how many seconds that was. */
  const until = (seconds: number, done: () => boolean, wish: Partial<Wish> = {}) => {
    for (let t = 0; t < seconds; t += 0.1) {
      if (done()) return t;
      run(0.1, wish);
    }
    return Number.POSITIVE_INFINITY;
  };
  /** A patrol car with two officers, `x` metres to the side. */
  const patrol = (x: number, y = 0, dir = 0) => {
    const car = town.free(vehicleOf("patrol"), [240, 240, 240], 0.4, spot.x + x, spot.y + y, dir);
    car.aboard = [1, 2].map((k) => lookOf(CREW.officer, k));
    const unit = new Patrol(police);
    unit.adopt(car);
    police.units.push(unit);
    return unit;
  };
  /** Somebody on the street, so many metres from the player. */
  const somebody = (x: number, y = 0): Walker => {
    const w = flow.people.join(spot.x + x, spot.y + y, lookOf(CREW.driver, 7));
    if (!w) throw new Error("no street");
    Object.assign(w, { state: "stand", left: 1e9 });
    return w;
  };
  /** The player sits in a car, on the spot itself. On foot they begin on the pavement beside it. */
  const seat = (name = "merrow", dir = 0): Loose => {
    const car = town.free(vehicleOf(name), [214, 70, 58], 0.4, spot.x, spot.y, dir);
    car.driven = false;
    me.hero.car = car;
    return car;
  };
  return { me, hero: me.hero, town, police, flow, run, until, patrol, somebody, seat };
}
