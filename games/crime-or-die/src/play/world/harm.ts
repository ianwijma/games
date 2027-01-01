/**
 * What hurts them, and what it is called when it is the last bit: a blow, a fall, and what burns them in every step. And how they were when
 * they come back to the game. What happens at zero: `Fallen`, in `features/health/player.ts`. How much something hurts: `people/health.ts`. No screen.
 */
import { STEP } from "../../drive/car";
import type { Gear } from "../../people/arms";
import { BURNS } from "../../people/health";
import { feltOf } from "../drink";
import { carOf } from "../guest";
import type { End } from "../lives";
import { Part } from "../part";
import { POOL_HURTS } from "../shells";

/** Seconds after something threw them in which that is why it hurts to come down. */
const FLIGHT = 3;

export class Harm extends Part {
  /** What was the last bit for them. */
  how: End = "other";
  thrown: { how: End; until: number } | null = null;
  /** This makes them fly: how they come down is because of that too. */
  throws(how: End) {
    this.thrown = { how, until: this.me.town.now + FLIGHT };
  }
  /** Something hurts them, so much. `how`: what it is called when it is the last bit. */
  hurt(much: number, how: End = "other") {
    if (!this.me.vitals.hurt(much * feltOf(this.me.drinks))) return;
    this.how = how;
    this.me.collapse();
  }
  /** What burns them in one step, as long as they are up: the fire on them, petrol on the ground, and oil. They can go down by each. */
  burns() {
    const { hero } = this.me;
    if (this.me.mess.burns(hero) && !hero.swims) this.me.hurt(BURNS * STEP, "fire");
    const walks = !carOf(hero) && !this.me.aboard && !this.me.safe && hero.z < 0.5;
    const { systems, friendlyFire } = this.me.town;
    const whose = friendlyFire ? null : this.me;
    if (walks && systems.shells.holds(hero.x, hero.y, hero.h, this.me.shop, whose)) {
      this.me.mess.ignite(hero, 2.5);
      this.me.hurt(POOL_HURTS * STEP, "fire");
    }
    const inBoat = carOf(hero) !== null;
    // Oil that burns hurts everybody, whoever lit it (row 485).
    const heat = this.me.away || hero.z > 1 ? 0 : this.me.town.systems.oil.heat(hero, inBoat);
    if (heat > 0) {
      if (!inBoat && !hero.swims) this.me.mess.ignite(hero, 2.5);
      this.me.hurt(heat * STEP, "fire");
    }
  }
  /** They were here before, and this is how they were and what they had. */
  comeBack(health: number, armour: number, gear: Gear) {
    this.me.vitals.resume(health, armour);
    this.me.fight.wear(gear);
    if (health <= 0) this.me.hero.down = 1;
  }
}
