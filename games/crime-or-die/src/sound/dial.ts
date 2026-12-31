/**
 * Which station whoever plays hears. There are two radios. The one in the car: who drives it turns the knob, and everybody in
 * there listens to that. And the one on their phone, which plays anywhere and nobody else hears. When that one is on, a car they
 * drive plays the same, so a song goes on when they get in and out. Somebody without music hears what plays in the shop they are
 * in (`jukebox.ts`), and the radio of a friend who drives by, through the windows.
 */
import { carOf } from "../play/guest";
import type { Loose } from "../play/loose";
import type { World } from "../play/world";
import { hearFrom, hereOf } from "./around";
import { houseMusic } from "./jukebox";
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
  /** What it comes out of: the car they sit in, or their phone. Null: a shop, or the car of somebody else. */
  from: "car" | "phone" | null;
  /** The knob is theirs. */
  own: boolean;
}
/** Metres from which they hear the radio of a friend outside, how loud it is there at most, and how dull. */
const [REACH, LOUD, DULL] = [26, 0.5, 620];
const OPEN = 20000;
/** How loud their phone is, compared with a car. They have to hear the street too. */
const PHONE = 0.8;

/** Nobody hears a radio on a bike, in a boat or in a tank. */
const NONE: ReadonlySet<string> = new Set([
  ...(["bike", "scooter", "dinghy", "motorboat", "patrolboat", "cruiser", "yacht"] as const),
  ...(["tug", "trawler", "ferry", "barge", "boxship"] as const),
  ...(["tunnel", "gofast", "sprint", "jetski", "motoryacht", "superyacht", "fastferry"] as const),
  ...(["tank", "tracks", "armour", "derailed"] as const),
]);
export const hasRadio = (car: Loose | null): car is Loose =>
  car !== null && !NONE.has(car.vehicle.drive) && car.damage < 100;

export class Dial {
  /** What they picked, for every car they sat in: 0 is off. */
  private readonly picked = new WeakMap<Loose, number>();
  /** They turned it off in the last car, so the next one stays quiet too. */
  private off = false;
  /** The station on their phone: 0 is off. */
  private phone = 0;

  /** The station of the car they sit in, as if nobody else is in it. */
  private ownOf(car: Loose): number {
    if (this.phone > 0) return this.phone;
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
    const sits = { loud: 1, dull: OPEN, from: "car" } as const;
    if (has) {
      const driver = drives ? null : this.driverOf(car, world, mates);
      if (!driver) return { ...sits, station: this.ownOf(car), own: true };
      // It is off in there: then they can put on their own.
      if (driver.radio) return { ...sits, station: driver.radio, own: false };
    }
    const mine: Plays = {
      ...{ station: this.phone, loud: PHONE, dull: OPEN, from: "phone", own: true },
    };
    if (this.phone > 0 || car) return mine;
    const here = hereOf(world);
    // What plays in the shop they are in, or in the club that they stand before.
    const house = houseMusic(world, here);
    let best: Plays = house ? { ...house, from: null, own: true } : mine;
    if (world.away) return best;
    for (const m of mates) {
      if (!m.radio || m.state !== "drive") continue;
      const loud = (hearFrom(here, m, REACH, LOUD)?.loud ?? 0) as number;
      const more = loud > (best.from ? 0 : best.loud);
      if (more) best = { station: m.radio, loud, dull: DULL, from: null, own: true };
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
    const { station, from } = this.now(world, mates);
    // That of a friend who drives by is not on their phone.
    const on = from ? station : 0;
    return this.pick(world, mates, (on + 1) % (STATIONS.length + 1));
  }
  /** This one, or 0 for off. */
  pick(world: World, mates: readonly Listener[], station: number): boolean {
    const { own, from } = this.now(world, mates);
    if (!own) return false;
    const car = carOf(world.hero);
    if (from !== "car" || !car) {
      this.phone = station;
      return true;
    }
    this.picked.set(car, station);
    this.off = station === 0;
    // The same song goes on when they get out, and so does the silence.
    if (this.phone > 0) this.phone = station;
    return true;
  }
}
