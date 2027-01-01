/** From the boat that they sit in over to the wheel of the one right beside it, also when that one still sails its round. No screen. */
import { type Box, inBox } from "../../drive/car";
import { isBoat, ON_ROUND, vehicleOf } from "../../drive/vehicles";
import { boxOfRound, LEAPS } from "../afloat";
import { carOf } from "../guest";
import type { Loose } from "../loose";
import { Part } from "../part";
import { isShip } from "../vessel";

/** Metres per second between two boats, and nobody jumps from the one to the other. */
const HOPS = 5;

export class Hopping extends Part {
  /** The boat right beside the one they sit in, when they could jump over to its wheel. */
  alongside(): { label: string; get: () => Loose } | null {
    const { hero, town } = this.me;
    const own = carOf(hero);
    if (!own || !isBoat(own) || isShip(own) || this.me.held || this.me.away) return null;
    const near = (b: Box): boolean => {
      // As fast as theirs, or nobody lands on it. And its side within reach of one of five spots of theirs.
      if (Math.hypot(b.vx - own.vx, b.vy - own.vy) > HOPS) return false;
      const [c, s] = [Math.cos(own.dir), Math.sin(own.dir)];
      return [-0.4, -0.2, 0, 0.2, 0.4].some((k) => {
        const a = k * own.long;
        return inBox(b, own.x + c * a, own.y + s * a, own.wide / 2 + LEAPS);
      });
    };
    for (const c of this.me.loose) {
      if (c === own || !isBoat(c) || isShip(c) || c.damage >= 100 || town.isHeld(c)) continue;
      if (town.driverOf(c) || town.crewed(c) || !town.hasSeat(c) || !near(c)) continue;
      return { label: c.vehicle.label, get: () => c };
    }
    for (const r of town.floaters(own.x, own.y)) {
      if (!near(boxOfRound(r))) continue;
      const { label } = vehicleOf(ON_ROUND[r.boat ?? ""] ?? "splashback");
      return { label, get: () => town.offRound(r) };
    }
    return null;
  }
  /** Where they land in a moment. First they let go of their own boat, and that has to be known everywhere. */
  private crossing: { get: () => Loose; in: number } | null = null;
  jumpsOver(): boolean {
    const to = this.me.alongside();
    if (!to) return false;
    this.crossing = { get: to.get, in: 3 };
    Object.assign(this.me.hero, { car: null, rides: null, v: 0, z: 0, vz: 0, h: 0, swims: true });
    return true;
  }
  crosses() {
    if (!this.crossing || --this.crossing.in > 0) return;
    const { get } = this.crossing;
    this.crossing = null;
    if (carOf(this.me.hero) || this.me.hero.down > 0) return;
    const car = get();
    if (car.damage < 100 && !this.me.town.driverOf(car)) this.me.drives(car);
  }
}
