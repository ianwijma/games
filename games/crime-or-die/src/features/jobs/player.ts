/**
 * The job of the group, as one of them has it in their hands: what they see of it, a sack on their back, and what the button does. And who
 * has one for them where they stand. The jobs themselves: `rules.ts`. No screen.
 */
import { carOf } from "../../play/guest";
import type { Indoors } from "../../play/indoors";
import { Part } from "../../play/part";
import type { Wish } from "../../play/world";
import { isAtBoard } from "../../shops/den";
import { TALKS } from "./rules-givers";
import type { Giver, JobSight } from "./types";

export class Chores extends Part {
  /** What they see of the one they are in. */
  get job(): JobSight | null {
    return this.me.town.systems.jobs.sight(this.me);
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
      this.me.town.systems.jobs.does(this.me, "work", on);
    }
    if (on) this.me.hero.v = 0;
    return on;
  }
  /** Takes a sack, puts it in a car, or puts it down. */
  handles(): boolean {
    const can = this.me.job?.can ?? "none";
    if (can === "none" || can === "work" || carOf(this.me.hero)) return false;
    this.me.town.systems.jobs.does(this.me, can);
    return true;
  }
}
/** Who has a job for them here, or that table (row 402). */
export function offers(me: Indoors): Giver | "board" | null {
  const { inside, hero } = me;
  if (!me.talk || hero.down > 0 || carOf(hero)) return null;
  if (inside) {
    const at = inside.toRoom(hero.x, hero.y);
    return me.safe && isAtBoard(inside.unit, at) ? "board" : null;
  }
  if (me.aboard || me.hall || hero.swims) return null;
  const far = (g: Giver) => Math.hypot(g.x - hero.x, g.y - hero.y);
  return me.town.systems.jobs.givers.find((g) => far(g) < TALKS) ?? null;
}
export function talks(me: Indoors): boolean {
  const at = offers(me);
  if (at) me.talk?.(at === "board" ? at : at.id);
  return at !== null;
}
