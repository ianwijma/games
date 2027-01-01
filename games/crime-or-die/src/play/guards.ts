/**
 * Guards of a job. They stand beside what they guard, turn to whoever comes for it, and shoot. They are people in the crowd
 * like everybody else, so all pages see them, and whatever hurts somebody on the street hurts them too. Those who know of
 * nothing yet only look around: somebody who comes from behind gets close. No screen.
 */
import { CREW, lookOf } from "../people/folk";
import type { Kind } from "../people/look";
import type { Walker } from "../traffic/walker";
import { carOf, type Guest } from "./guest";
import { APART } from "./height";
import type { Town } from "./town";
import { isShip } from "./vessel";

type Spot = { x: number; y: number };
/** Metres they shoot, and that they see somebody. Not further than a phone shows on foot. */
const [FAR, SEES] = [12, 26] as const;
/** Seconds to draw, and from one shot to the next. How likely the first ones hit somebody who stands still close by. */
const [DRAWS, EVERY, AIMS] = [0.7, 1.25, 0.42] as const;
/** So many of them shoot at the same one, at most. */
const AT_ONCE = 2;
/** Metres per second back to their spot. */
const JOG = 3.4;
/** Metres in which somebody calm notices who is before them, and who runs, and seconds that takes from the middle of that. */
const [NOTICES, HEARS, TAKES] = [10, 6, 1.1] as const;
/** Metres per second from which steps are loud. */
const LOUD_STEPS = 5;
/** Metres in which somebody calm sees that one of them lies there, and hears a shot. */
const [FINDS, BANGS] = [14, 45] as const;

/** What a group of them knows. Calm: nothing yet. */
export interface Minds {
  calm: boolean;
  /** Whatever they see or hear, they stay calm until somebody else says that something is wrong. */
  told?: boolean;
}
/** Where somebody is who can sit in a car. Whoever steers a container ship stands on its deck. */
const placeOf = ({ hero }: Guest): Spot => {
  const car = carOf(hero);
  return car && !isShip(car) ? car : hero;
};
/** Whether nothing stands between two spots. */
export type Clear = (a: Spot, b: Spot) => boolean;

export class Guard {
  private aims = 0;
  private shot = 0;
  private at: Guest | null = null;
  /** How sure somebody calm is that somebody is there, from 0 to 1. */
  private doubt = 0;
  /** Which way they look when nothing is wrong. */
  private readonly faces: number;
  constructor(
    readonly w: Walker,
    /** Where they belong. */
    public post: Spot,
    readonly minds: Minds,
    faces: number,
  ) {
    this.faces = faces;
  }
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
    clear: Clear = (a, b) => town.police.clear(a, b),
  ) {
    const { w, minds } = this;
    if (w.hurt || !town.flow.people.walkers.includes(w)) {
      w.duty = false;
      return;
    }
    if (w.state !== "work" && w.state !== "fight") {
      // Back on their feet, and on with the work. Now they know.
      if (["back", "walk", "stand"].includes(w.state) && !w.dazed) {
        w.state = "work";
        if (!minds.told) minds.calm = false;
      } else return;
    }
    if (minds.calm) {
      if (minds.told && Math.hypot(this.post.x - w.x, this.post.y - w.y) > 0.4) this.returns(dt);
      else this.looks(town, minds.told ? [] : others, dt, clear);
      return;
    }
    const who = this.sees(town, others, busy, clear);
    if (!who) {
      [this.aims, this.at] = [0, null];
      w.state = "work";
      this.returns(dt);
      return;
    }
    if (who !== this.at) this.aims = 0;
    this.at = who;
    busy.set(who, (busy.get(who) ?? 0) + 1);
    const goal = placeOf(who);
    const far = Math.hypot(goal.x - w.x, goal.y - w.y) || 1;
    [w.dx, w.dy, w.v] = [(goal.x - w.x) / far, (goal.y - w.y) / far, 0];
    w.state = far < FAR ? "fight" : "work";
    if (far >= FAR) return;
    this.aims += dt;
    if (this.aims < DRAWS || town.now < this.shot) return;
    this.shot = town.now + EVERY * (0.8 + dice() * 0.5);
    [w.swings, w.swungAt] = [(w.swings + 1) & 255, town.flow.now];
    town.shootsAt({ x: w.x, y: w.y, h: w.low }, who, AIMS, "street");
  }
  /** Nothing is wrong yet: they look from side to side, and need a moment to be sure of what they see. */
  private looks(town: Town, others: readonly Guest[], dt: number, clear: Clear) {
    const { w, minds } = this;
    const way = this.faces + Math.sin(town.now * 0.55 + w.x) * 0.8;
    [w.state, w.v, w.dx, w.dy] = ["work", 0, Math.cos(way), Math.sin(way)];
    const { lastBang } = town;
    const heard = lastBang !== null && town.now - lastBang.at < 0.3;
    const near = heard && Math.hypot(lastBang.x - w.x, lastBang.y - w.y) < BANGS;
    if (near && !minds.told) minds.calm = false;
    let sure = 0;
    for (const g of others) {
      const { hero } = g;
      if (!this.canSee(town, g)) continue;
      const [ex, ey] = [hero.x - w.x, hero.y - w.y];
      const far = Math.hypot(ex, ey) || 1;
      const ahead = (ex * w.dx + ey * w.dy) / far > 0.25;
      const loud = (carOf(hero) !== null || Math.abs(hero.v) > LOUD_STEPS) && far < HEARS;
      if ((!loud && !(ahead && far < NOTICES)) || !clear(w, hero)) continue;
      sure = Math.max(sure, 1.6 - far / NOTICES);
    }
    this.doubt = sure > 0 ? this.doubt + (dt * sure) / TAKES : Math.max(0, this.doubt - dt * 0.4);
    if (this.doubt > 1) minds.calm = false;
  }
  /** Somebody calm sees that another one lies there. */
  finds(other: Guard, clear: Clear): boolean {
    const down = other.w.hurt || other.w.state === "lie" || other.w.state === "fly";
    if (!down || this === other || this.out || !this.minds.calm) return false;
    const far = Math.hypot(other.w.x - this.w.x, other.w.y - this.w.y);
    return far < FINDS && clear(this.w, other.w);
  }
  /** On the same floor, and there at all. */
  private canSee(town: Town, g: Guest): boolean {
    if (g.gone || g.helpless || Math.abs(g.hero.h - this.w.low) > APART) return false;
    return town.isOut(g);
  }
  /** The closest one they can see, whom not enough of them shoot at yet. */
  private sees(
    town: Town,
    others: readonly Guest[],
    busy: Map<Guest, number>,
    clear: Clear,
  ): Guest | null {
    const { w } = this;
    let [best, least] = [null as Guest | null, SEES as number];
    for (const g of others) {
      const { hero } = g;
      if ((busy.get(g) ?? 0) >= AT_ONCE || !this.canSee(town, g)) continue;
      const far = Math.hypot(hero.x - w.x, hero.y - w.y);
      if (far < least && clear(w, hero)) [best, least] = [g, far];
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

/**
 * Somebody in their uniform, on the street at this spot. `minds`: what they know, for one group together. `far`: metres to the
 * closest pavement at most, because everybody belongs to one. Null: there is no street here.
 */
export function guardAt(
  town: Town,
  spot: Spot,
  post: Spot,
  seed: number,
  {
    low = 0,
    minds = { calm: false } as Minds,
    faces = 0,
    far = 250,
    kind = CREW.courier as Kind,
  } = {},
): Guard | null {
  const w = town.flow.people.join(spot.x, spot.y, lookOf(kind, seed), undefined, far);
  if (!w) return null;
  Object.assign(w, { state: "work", duty: true, hired: true, low });
  [w.dx, w.dy] = [Math.cos(faces), Math.sin(faces)];
  return new Guard(w, post, minds, faces);
}
/** The job is over, and so is their shift. */
export function goHome(guards: readonly Guard[]) {
  for (const { w } of guards) {
    w.duty = false;
    if (w.state === "work" || w.state === "fight") w.state = "back";
  }
}
