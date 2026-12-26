/**
 * Which station whoever plays hears. The radio is in the car: who drives it turns the knob, and everybody in there listens to
 * that. Somebody on foot hears the radio of a friend who drives by, through the windows.
 */
import { carOf, type Loose } from "../play/town";
import type { World } from "../play/world";
import { hearFrom, hereOf } from "./around";
import { stationOf } from "./radio";
import { STATIONS } from "./songs";

/** Another player, as far as their radio goes. */
export interface Listener {
  x: number;
  y: number;
  state: string;
  shop: number;
  /** The number of the car they sit in, and the station that plays in it. Both 0: none. */
  car: number;
  radio?: number;
}
/** What to play now. `station` is its number, and 0 is nothing. */
export interface Plays {
  station: number;
  loud: number;
  dull: number;
  /** They hear it because they sit in that car, and whether the knob is theirs. */
  sits: boolean;
  own: boolean;
}
/** Metres from which they hear the radio of a friend outside, how loud it is there at most, and how dull. */
const [REACH, LOUD, DULL] = [26, 0.5, 620];
const OPEN = 20000;

/** Nobody hears a radio on a bike, in a boat or in a tank. */
const NONE: ReadonlySet<string> = new Set([
  ...(["bike", "scooter", "dinghy", "motorboat", "cruiser", "boxship"] as const),
  ...(["tank", "tracks", "armour", "derailed"] as const),
]);
export const hasRadio = (car: Loose | null): car is Loose =>
  car !== null && !NONE.has(car.vehicle.drive) && car.damage < 100;

export class Dial {
  /** What they picked, for every car they sat in: 0 is off. */
  private readonly picked = new WeakMap<Loose, number>();
  /** They turned it off in the last car, so the next one stays quiet too. */
  private off = false;

  /** The station of the car they sit in, as if nobody else is in it. */
  private ownOf(car: Loose): number {
    const picked = this.picked.get(car);
    if (picked !== undefined) return picked;
    const usual = stationOf(car.dice);
    return this.off || usual === null ? 0 : usual + 1;
  }
  /** What plays now. It also says so to the others in the room: `world.radio`. */
  now(world: World, mates: readonly Listener[]): Plays {
    const car = carOf(world.hero);
    const has = hasRadio(car);
    const drives = world.hero.car !== null;
    world.radio = has && drives ? this.ownOf(car) : 0;
    if (has) {
      const driver = drives ? null : this.driverOf(car, world, mates);
      const station = driver ? (driver.radio ?? 0) : this.ownOf(car);
      return { station, loud: 1, dull: OPEN, sits: true, own: driver === null };
    }
    let best: Plays = { station: 0, loud: 0, dull: DULL, sits: false, own: false };
    if (car || world.away) return best;
    const here = hereOf(world);
    for (const m of mates) {
      if (!m.radio || m.state !== "drive") continue;
      const loud = (hearFrom(here, m, REACH, LOUD)?.loud ?? 0) as number;
      if (loud > best.loud) best = { ...best, station: m.radio, loud };
    }
    return best;
  }
  /** The friend who drives the car they ride along in. */
  private driverOf(car: Loose, world: World, mates: readonly Listener[]): Listener | null {
    const { hero } = world;
    const near = (m: Listener) => Math.hypot(m.x - hero.x, m.y - hero.y) < 3;
    return mates.find((m) => m.state === "drive" && (m.car === car.id || near(m))) ?? null;
  }
  /** One station further, and after the last one it is off. False when the knob is not theirs. */
  turn(world: World, mates: readonly Listener[]): boolean {
    const plays = this.now(world, mates);
    return plays.own && this.pick(world, (plays.station + 1) % (STATIONS.length + 1));
  }
  /** This one, or 0 for off. */
  pick(world: World, station: number): boolean {
    const car = carOf(world.hero);
    if (!hasRadio(car)) return false;
    this.picked.set(car, station);
    this.off = station === 0;
    return true;
  }
}
