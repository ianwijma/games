/**
 * What hurts them, and how they go down: at zero they lie there, and when nobody can come or they do not want to wait they give up. What was
 * the last bit, and what they had on them, is remembered for the bill. How much something hurts: `people/health.ts`. No screen.
 */
import { feltOf } from "../drink";
import { carOf } from "../guest";
import { APART } from "../height";
import type { End, Past } from "../lives";
import { Part } from "../part";

/** Who goes down with this much heat wakes up in the prison (row 541). */
const SENTENCED = 5;
/** Seconds after something threw them in which that is why it hurts to come down. */
const FLIGHT = 3;

export class Harm extends Part {
  /** What they had on them when they went to the hospital. */
  lost = 0;
  /** What was the last bit for them, and the bill of the life that just ended. Null: nobody sent one. */
  how: End = "other";
  bill: Past | null = null;
  thrown: { how: End; until: number } | null = null;
  /** This makes them fly: how they come down is because of that too. */
  throws(how: End) {
    this.thrown = { how, until: this.me.town.now + FLIGHT };
  }
  /** Something hurts them, so much. `how`: what it is called when it is the last bit. */
  hurt(much: number, how: End = "other") {
    if (!this.me.vitals.hurt(much * feltOf(this.me.drinks))) return;
    this.how = how;
    this.collapse();
  }
  /** At zero they lie down, wherever they are. */
  collapse() {
    const { hero, vitals } = this.me;
    const car = carOf(hero);
    if (car && !this.me.getOut()) {
      Object.assign(hero, { car: null, rides: null, x: car.x, y: car.y, h: car.h });
    }
    this.me.machines.stop();
    [this.me.climbs.climbing, this.me.climbs.above, this.me.tending, this.me.inBed] = [
      null,
      0,
      null,
      null,
    ];
    Object.assign(hero, { v: 0, down: Math.max(hero.down, 1) });
    vitals.drop();
    // In the water, under a train, or without anybody else in the city, no help can come.
    const wet = !this.me.away && this.me.ground(hero.x, hero.y, hero.h < -APART, hero.h).water;
    const lost = wet || this.me.aboard || this.me.travels?.onRails === true;
    if (this.me.friends.length === 0 || lost) this.me.giveUp();
  }
  /**
   * They do not wait for help. All their cash stays there in a bag (row 342), and a moment later they are in the hospital. In
   * the back of a patrol car they do not wait for that either.
   */
  giveUp(): boolean {
    if (this.me.law.cuffs && !this.me.givesIn) {
      this.me.givesIn = true;
      this.me.town.systems.desk.yields();
      return true;
    }
    if (this.me.vitals.condition !== "down") return false;
    this.me.vitals.leave();
    this.me.sentenced = this.me.heat >= SENTENCED && this.me.cells !== undefined;
    const { x, y } = this.me.hero;
    this.me.lost = this.me.score;
    if (this.me.score > 0) this.me.town.systems.finds.leaveBag(this.me, this.me.score, x, y, true);
    this.me.score = 0;
    this.me.bill = null;
    this.me.town.ends(this.how);
    return true;
  }
}
