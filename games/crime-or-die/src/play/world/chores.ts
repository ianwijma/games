/**
 * The job of the group, as one of them has it in their hands: what they see of it, a sack on their back, and what the button does. The jobs
 * themselves: `jobs.ts`. No screen.
 */
import { carOf } from "../guest";
import type { JobSight } from "../jobsight";
import { Part } from "../part";
import type { Wish } from "../world";



export class Chores extends Part {
  /** What they see of the one they are in. */
  get job(): JobSight | null {
    return this.me.town.jobOf(this.me);
  }
  /** They carry a sack. */
  get hauls(): boolean {
    const { hero } = this.me;
    return this.me.job?.carries === true && !carOf(hero) && hero.down <= 0 && !this.me.travels?.now;
  }
  /** They hold on to something, such as the door of a van. */
  works = false;
  /** For as long as they hold the button beside it. */
  pries(wish: Wish): boolean {
    const on = wish.help === true && this.me.job?.can === "work" && this.me.hero.down <= 0;
    if (on !== this.works) {
      this.works = on;
      this.me.town.jobDoes(this.me, "work", on);
    }
    if (on) this.me.hero.v = 0;
    return on;
  }
  /** Takes a sack, puts it in a car, or puts it down. */
  handles(): boolean {
    const can = this.me.job?.can ?? "none";
    if (can === "none" || can === "work" || carOf(this.me.hero)) return false;
    this.me.town.jobDoes(this.me, can);
    return true;
  }
}
