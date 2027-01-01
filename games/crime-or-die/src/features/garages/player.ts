/**
 * The nitro in what they drive: whether there is any, letting go of it, what it does in a step, and how that wears off. What a tank is:
 * `rules-tank.ts`. What a step of it costs: `play/tuning.ts`. No screen.
 */
import { driveOf, STEP, speedOf } from "../../drive/car";
import type { Loose } from "../../play/loose";
import { Part } from "../../play/part";
import { BOOST, WILD } from "../../play/tuning";
import type { Wish } from "../../play/world";
import { Tank } from "./rules-tank";

/** What a car loses every second of what the nitro gave it, once that is gone. */
const FADES = 5;

export class Nitro extends Part {
  /** The tanks of the cars of the team, as this page knows them: whoever sits at the wheel lets go. */
  readonly tanks = new Map<string, Tank>();
  /** The car whose nitro burns because of them. */
  lit: Loose | null = null;
  private tankOf({ from }: Loose): Tank {
    const own = this.tanks.get(from) ?? new Tank();
    this.tanks.set(from, own);
    return own;
  }
  /** Everything they drive or sail has nitro that never runs out, for as long as they hold the button (feedback 315). A cheat. */
  wild = false;
  /** How full that of the car they drive is, from 0 to 1, whether it burns, and seconds to wait. Null: it has none. */
  get nitro(): { full: number; burns: boolean; wait: number } | null {
    const { car } = this.me.hero;
    if (this.wild && car) return { full: 1, burns: this.lit === car, wait: 0 };
    const tune = car && this.me.town.tuneOf(car);
    if (!car || !tune || tune.nitro === 0) return null;
    const tank = this.tankOf(car);
    return { full: tank.full(tune), burns: tank.left > 0, wait: Math.ceil(tank.wait) };
  }
  /** Lets go of it. False: they drive nothing that has any, or it is not full yet. */
  boosts(): boolean {
    const { car } = this.me.hero;
    if (!car || car.damage >= 100 || car.flat) return false;
    if (this.wild) return true;
    return this.tankOf(car).burst(this.me.town.tuneOf(car));
  }
  /** What it does in this step. Null: it does not burn. Whoever brakes stops it. */
  burns(car: Loose, wish: Wish): typeof BOOST | typeof WILD | null {
    const stops = wish.brake > 0 || wish.hand || car.damage >= 100 || car.back;
    if (this.wild) {
      if (stops || wish.special !== true) return null;
    } else {
      const tank = this.tanks.get(car.from);
      if (!tank || tank.left <= 0) return null;
      if (stops) {
        tank.stop();
        return null;
      }
    }
    this.me.shake = Math.max(this.me.shake, 0.05);
    this.lit = car;
    car.burst = true;
    return this.wild ? WILD : BOOST;
  }
  /** What it gave them wears off again, down to what the car can do by itself. */
  fades(car: Loose) {
    const [fast, { top }] = [speedOf(car), driveOf(car)];
    if (fast <= top) return;
    const k = Math.max(top, fast - FADES * STEP) / fast;
    [car.vx, car.vy] = [car.vx * k, car.vy * k];
  }
}
