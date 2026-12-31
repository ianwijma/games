/**
 * The seatbelt and the helmet: what they can put on now, and what a fall costs them with it. Which vehicle has which: `safety.ts`. No
 * screen.
 */
import { carOf } from "../guest";
import type { Loose } from "../loose";
import { Part } from "../part";
import { HELMET, type Safety, safetyOf } from "../safety";
import { fellIn } from "../sinking";

export class Wearing extends Part {
  /** The car they have their seatbelt on in. As soon as they get out it is off. */
  private belt: Loose | null = null;
  get belted(): boolean {
    return this.belt !== null && this.belt === this.me.hero.car;
  }
  /** They wear a helmet, also when they walk on with it. */
  helmet = false;
  /** How often one flew off, for who says so. */
  helmetsLost = 0;
  /** What they can put on now, or take off again. A helmet they can take off anywhere. Null: neither. */
  canWear(): { what: Safety; on: boolean } | null {
    const { hero, vitals } = this.me;
    const { helmet, belted } = this;
    if (vitals.condition !== "up" || hero.down > 0 || hero.z > 0) return null;
    const car = carOf(hero);
    const what = car && safetyOf(car.vehicle);
    // Who rides along in a car never flies out of it.
    if (what === "belt" && hero.car && !fellIn(hero.car)) return { what, on: belted };
    return what === "helmet" || (helmet && !car) ? { what: "helmet", on: helmet } : null;
  }
  wear(): boolean {
    const can = this.canWear();
    if (!can) return false;
    if (can.what === "belt") this.belt = can.on ? null : this.me.hero.car;
    else this.helmet = !can.on;
    return true;
  }
  /** What a fall costs them. */
  aches(much: number) {
    const { thrown } = this.me;
    const how = thrown && this.me.town.now < thrown.until ? thrown.how : "fall";
    this.me.hurt(much * (this.helmet ? HELMET.hurts : 1), how);
  }
}
