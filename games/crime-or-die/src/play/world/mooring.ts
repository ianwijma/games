/**
 * Tying a boat up and dropping its anchor (row 479): which boat they can do that with, and where they left theirs, for the maps. No screen.
 */
import { speedOf } from "../../drive/car";
import { ROPE } from "../../drive/drift";
import { isBoat } from "../../drive/vehicles";
import { ashore, LEAPS } from "../afloat";
import { carOf } from "../guest";
import type { Loose } from "../loose";
import { Part } from "../part";
import { isShip } from "../vessel";

/** Metres per second from which on nobody ties a boat up or drops its anchor. */
const MOORS = 2.5;

export class Mooring extends Part {
  /** Where they left their boat, for the maps: until they sail it again, or it turns out to be gone. */
  berth: { x: number; y: number; name: string } | null = null;
  get ownBoat(): { x: number; y: number; name: string } | null {
    const { berth } = this;
    const { hero } = this.me;
    if (!berth || Math.hypot(hero.x - berth.x, hero.y - berth.y) > 60) return berth;
    // This close they would see it.
    const there = this.me.loose.some(
      (c) => c.moor && c.damage < 100 && Math.hypot(c.x - berth.x, c.y - berth.y) < ROPE + 8,
    );
    if (!there) this.berth = null;
    return this.berth;
  }
  /** The boat they can tie up or let go: the one they steer, or one beside them that nobody does. */
  private moorable(): Loose | null {
    const { hero, town } = this.me;
    const { car } = hero;
    if (car) return isBoat(car) && !isShip(car) && car.damage < 100 ? car : null;
    if (carOf(hero) || hero.down > 0 || hero.z > 0 || this.me.away || this.me.held) return null;
    let [best, least] = [null as Loose | null, 2.2 + LEAPS];
    for (const c of this.me.loose) {
      if (!isBoat(c) || isShip(c) || c.damage >= 100 || town.driverOf(c) || c.driven) continue;
      const [dx, dy, k, s] = [hero.x - c.x, hero.y - c.y, Math.cos(c.dir), Math.sin(c.dir)];
      const far = Math.hypot(
        Math.max(0, Math.abs(dx * k + dy * s) - c.long / 2),
        Math.max(0, Math.abs(dy * k - dx * s) - c.wide / 2),
      );
      if (far < least) [best, least] = [c, far];
    }
    return best;
  }
  /** What they can do with it now. Null: there is no boat, or it goes too fast. */
  canMoor(): { does: "tie" | "anchor" | "free"; car: Loose } | null {
    const car = this.moorable();
    if (!car || this.me.race?.mine) return null;
    if (car.moor) return { does: "free", car };
    if (speedOf(car) > MOORS) return null;
    // A pier or a shore within reach, and otherwise there is the anchor. What floats itself holds nothing.
    const { rafts } = this.me.town.systems;
    const { dry } = ashore(car, this.me.town.ground, (x, y) => rafts.under(x, y) === null);
    return { does: dry ? "tie" : "anchor", car };
  }
  moors(): boolean {
    const can = this.me.canMoor();
    if (!can) return false;
    const { does, car } = can;
    const { x, y } = car;
    const moor = does === "free" ? null : { x, y, rope: does === "tie" ? 0 : ROPE };
    this.me.town.moors(this.me, car, moor);
    this.berth = moor && { x, y, name: car.vehicle.label };
    if (moor) [car.vx, car.vy, car.spin] = [0, 0, 0];
    return true;
  }
}
