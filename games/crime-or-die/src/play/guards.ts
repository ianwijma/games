/**
 * Guards of a job. They stand beside what they guard, turn to whoever comes for it, and shoot. They are people in the crowd
 * like everybody else, so all pages see them, and whatever hurts somebody on the street hurts them too. No screen.
 */
import { CREW, lookOf } from "../traffic/folk";
import type { Walker } from "../traffic/people";
import { APART } from "./height";
import { carOf, type Guest, type Town } from "./town";

type Spot = { x: number; y: number };
/** Metres they shoot, and that they see somebody. Not further than a phone shows on foot. */
const [FAR, SEES] = [12, 26] as const;
/** Seconds to draw, and from one shot to the next. How likely the first ones hit somebody who stands still close by. */
const [DRAWS, EVERY, AIMS] = [0.7, 1.25, 0.42] as const;
/** So many of them shoot at the same one, at most. */
const AT_ONCE = 2;
/** Metres per second back to their spot. */
const JOG = 3.4;

export class Guard {
  private aims = 0;
  private shot = 0;
  private at: Guest | null = null;
  constructor(
    readonly w: Walker,
    /** Where they belong. */
    public post: Spot,
  ) {}
  /** Down for good, or not there any more. */
  get out(): boolean {
    return this.w.hurt || !this.w.duty;
  }
  /** One look of `dt` seconds. `others`: who is after what they guard. `busy`: how many shoot at each of them already. */
  tick(
    town: Town,
    others: readonly Guest[],
    busy: Map<Guest, number>,
    dt: number,
    dice: () => number,
  ) {
    const { w } = this;
    if (w.hurt || !town.flow.people.walkers.includes(w)) {
      w.duty = false;
      return;
    }
    if (w.state !== "work" && w.state !== "fight") {
      // Back on their feet, and on with the work.
      if (["back", "walk", "stand"].includes(w.state) && !w.dazed) w.state = "work";
      else return;
    }
    const who = this.sees(town, others, busy);
    if (!who) {
      [this.aims, this.at] = [0, null];
      w.state = "work";
      this.returns(dt);
      return;
    }
    if (who !== this.at) this.aims = 0;
    this.at = who;
    busy.set(who, (busy.get(who) ?? 0) + 1);
    const goal = carOf(who.hero) ?? who.hero;
    const far = Math.hypot(goal.x - w.x, goal.y - w.y) || 1;
    [w.dx, w.dy, w.v] = [(goal.x - w.x) / far, (goal.y - w.y) / far, 0];
    w.state = far < FAR ? "fight" : "work";
    if (far >= FAR) return;
    this.aims += dt;
    if (this.aims < DRAWS || town.now < this.shot) return;
    this.shot = town.now + EVERY * (0.8 + dice() * 0.5);
    [w.swings, w.swungAt] = [(w.swings + 1) & 255, town.flow.now];
    town.shootsAt({ x: w.x, y: w.y, h: w.low }, who, AIMS, null);
  }
  /** The closest one they can see, whom not enough of them shoot at yet. */
  private sees(town: Town, others: readonly Guest[], busy: Map<Guest, number>): Guest | null {
    const { w } = this;
    let [best, least] = [null as Guest | null, SEES as number];
    for (const g of others) {
      const { hero } = g;
      if (g.away || g.gone || g.helpless || Math.abs(hero.h - w.low) > APART) continue;
      if ((busy.get(g) ?? 0) >= AT_ONCE) continue;
      const far = Math.hypot(hero.x - w.x, hero.y - w.y);
      if (far < least && town.police.clear(w, hero)) [best, least] = [g, far];
    }
    return best;
  }
  private returns(dt: number) {
    const { w, post } = this;
    const [dx, dy] = [post.x - w.x, post.y - w.y];
    const far = Math.hypot(dx, dy);
    w.v = 0;
    if (far < 0.3) return;
    const step = Math.min(far, JOG * dt);
    [w.dx, w.dy, w.v] = [dx / far, dy / far, step / dt];
    [w.x, w.y, w.steps] = [w.x + w.dx * step, w.y + w.dy * step, w.steps + step];
  }
}

/** Somebody in their uniform, on the street at this spot. Null: there is no street here. */
export function guardAt(town: Town, spot: Spot, post: Spot, seed: number, low = 0): Guard | null {
  const w = town.flow.people.join(spot.x, spot.y, lookOf(CREW.courier, seed), undefined, 250);
  if (!w) return null;
  Object.assign(w, { state: "work", duty: true, hired: true, low });
  return new Guard(w, post);
}
