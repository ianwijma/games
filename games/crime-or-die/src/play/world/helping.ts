/**
 * Helping up a friend who cannot get up alone: who that is, and kneeling there until it is done. No screen.
 */
import { STEP } from "../../drive/car";
import { BESIDE, type Friend } from "../../people/health";
import { carOf } from "../guest";
import { APART } from "../height";
import { aidOf } from "../upgrades";
import { Part } from "../part";
import type { Wish } from "../world";



export class Helping extends Part {
  /** Whom they help up now, and for how many seconds already. */
  tending: { id: string; t: number } | null = null;

  /** The friend beside them who cannot get up alone. */
  patient(): Friend | null {
    const { hero, vitals, shop, machines } = this.me;
    if (carOf(hero) || hero.down > 0 || hero.z > 0 || hero.swims || machines.run) return null;
    if (vitals.condition !== "up" || this.me.aboard || this.me.inBed || this.me.seat) return null;
    let [best, least] = [null as Friend | null, BESIDE];
    for (const f of this.me.friends) {
      if (f.state !== "down" || f.shop !== shop || Math.abs(f.h - hero.h) > APART) continue;
      const far = Math.hypot(f.x - hero.x, f.y - hero.y);
      if (far < least) [best, least] = [f, far];
    }
    return best;
  }
  /** Seconds they need for that. */
  get aids(): number {
    return aidOf(this.me.ups.aid);
  }
  /** Kneels beside a friend, until they can get up. */
  tend(wish: Wish): boolean {
    const patient = wish.help ? this.me.patient() : null;
    if (!patient) {
      this.me.tending = null;
      return false;
    }
    const { hero } = this.me;
    if (this.me.tending?.id !== patient.id) this.me.tending = { id: patient.id, t: 0 };
    const [dx, dy] = [patient.x - hero.x, patient.y - hero.y];
    const far = Math.hypot(dx, dy);
    hero.v = 0;
    if (far > 0.1) [hero.dx, hero.dy] = [dx / far, dy / far];
    this.me.tending.t += STEP;
    if (this.me.tending.t < this.me.aids) return true;
    this.me.town.helpUp(patient.id);
    this.me.tending = null;
    return true;
  }
}
