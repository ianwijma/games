/**
 * Leads somebody along the streets to a place, a spot of their own on the map, or a friend who moves (rows 281, 282).
 * It is for their own device alone. Whoever shows the world asks it a few times a second where to go: `look`.
 */
import { isBoat } from "../drive/vehicles";
import { carOf } from "./guest";
import { type JobPlace, placeOf } from "./jobplace";
import type { Spot } from "./places";
import { Streets } from "./streets";
import type { World } from "./world";

export interface Goal extends Spot {
  name: string;
  /** They have to go there by boat, so no street leads there. */
  sea?: boolean;
  /** It is what the job they are in is about now. It moves along with that, and is over when the job goes on. */
  job?: JobPlace["what"];
}
/** What it says after the last step. "taken": it was a bag, and somebody else has it now. */
export type News = { name: string; why: "there" | "gone" | "taken" };

/** Metres a bag has to be somewhere else before it moved: on the deck of a ship. Closer the page does not know it. */
const SHIFTS = 3;
/** Takes along a goal that can move: a friend, or a bag with cash. Gives back why it is over, or null when it goes on. */
export function follow(
  goal: Goal,
  world: Pick<World, "friends" | "town" | "job" | "hero">,
): News["why"] | null {
  const { friends, town } = world;
  if (goal.job !== undefined) {
    const next = placeOf(world);
    if (next?.what !== goal.job) return "gone";
    Object.assign(goal, { x: next.x, y: next.y });
  }
  if (goal.friend !== undefined) {
    const friend = friends.find((f) => f.id === goal.friend);
    if (!friend) return "gone";
    Object.assign(goal, { x: friend.x, y: friend.y, name: friend.name });
  }
  if (goal.bag !== undefined) {
    const bag = town.bags.find((b) => b.id === goal.bag);
    if (!bag) return "taken";
    const { x, y } = bag;
    if (Math.hypot(x - goal.x, y - goal.y) > SHIFTS) Object.assign(goal, { x, y });
  }
  return null;
}

/** Metres from the way before it looks for another one. The widest road is a bit wider than that. */
const LOST = 30;
/** Metres from the goal that count as there: on foot and in a car. */
const [FEET, WHEELS] = [8, 18];
/** A friend has to go so many metres, and so many seconds pass, before the way to them is worked out again. */
const [MOVED, AGAIN] = [35, 2.5];

type Knows = Pick<World, "hero" | "friends" | "travels" | "flow" | "town" | "job">;

/**
 * A spot they pointed at on the map (feedback 313): a pin on both maps, and no way that leads there. It goes away when they are
 * there, when they take it away, or when something leads them there after all.
 */
export class Waypoint {
  goal: Goal | null = null;
  constructor(private readonly world: Pick<Knows, "hero" | "friends" | "town" | "job">) {}
  /** Keeps what it gets, so whoever set it can see that it is still the same one. */
  set(goal: Goal | null) {
    this.goal = goal;
  }
  look() {
    const { goal, world } = this;
    if (!goal) return;
    const { hero } = world;
    const near = carOf(hero) ? WHEELS : FEET;
    const there = Math.hypot(goal.x - hero.x, goal.y - hero.y) < near;
    if (follow(goal, world) || (there && goal.friend === undefined)) this.goal = null;
  }
}

export class Guide {
  goal: Goal | null = null;
  /** The way from here, as x and y in pairs. Empty when no road goes there: then there is only the direction. */
  way: number[] = [];
  /** How many metres that is, or straight on when there is no way. */
  metres = 0;
  /** Why it stopped by itself, until the next goal. */
  news: News | null = null;
  private streets: Streets | null = null;
  private lead: ReturnType<Streets["to"]> = null;
  /** When the way to this goal was worked out, on the clock of `look`. */
  private since = Number.NEGATIVE_INFINITY;

  constructor(private readonly world: Knows) {}

  go(goal: Goal) {
    this.stop();
    this.goal = { ...goal };
  }
  stop() {
    [this.goal, this.lead, this.news] = [null, null, null];
    [this.way, this.metres, this.since] = [[], 0, Number.NEGATIVE_INFINITY];
  }
  private end(why: News["why"]) {
    const name = this.goal?.name ?? "";
    this.stop();
    this.news = { name, why };
  }

  /** Where they are now, and so what is left of the way. `now` in seconds. */
  look(now: number) {
    const { goal, world } = this;
    if (!goal) return;
    const { hero } = world;
    const over = follow(goal, world);
    if (over) return this.end(over);
    const straight = Math.hypot(goal.x - hero.x, goal.y - hero.y);
    const car = carOf(hero);
    const drives = car !== null;
    const sails = goal.sea === true || (car !== null && isBoat(car));
    if (sails && straight < WHEELS && goal.friend === undefined) return this.end("there");
    // On the water, in a train or in a station the streets do not matter: it goes on where they come out.
    if (sails || world.travels?.now) {
      [this.way, this.lead, this.metres] = [[], sails ? null : this.lead, straight];
      return;
    }
    this.plan(goal, drives, now);
    const near = drives ? WHEELS : FEET;
    // A spot in the middle of a block, or in a park: there is as far as the street goes.
    const off = this.lead?.door.off ?? 0;
    const at = this.lead?.door ?? goal;
    const there = straight < near || (off < 80 && Math.hypot(at.x - hero.x, at.y - hero.y) < near);
    if (there) {
      if (goal.friend === undefined) return this.end("there");
      [this.way, this.metres] = [[], straight];
      return;
    }
    if (!this.follow(hero.x, hero.y)) {
      this.way = this.lead?.from(hero.x, hero.y) ?? [];
      this.follow(hero.x, hero.y);
    }
    this.metres = this.way.length > 0 ? longOf(this.way) : straight;
  }

  /** Works out the way there, when it has to be another one than before. */
  private plan(goal: Goal, drives: boolean, now: number) {
    const { lead } = this;
    if (lead?.drives === drives) {
      const moved = Math.hypot(goal.x - lead.goal.x, goal.y - lead.goal.y);
      if (moved < MOVED || now - this.since < AGAIN) return;
    } else if (!lead && now - this.since < AGAIN) return;
    this.streets ??= new Streets(this.world.flow.city);
    this.lead = this.streets.to(goal.x, goal.y, drives);
    [this.way, this.since] = [[], now];
  }

  /** Takes off what they did already. False when they are not on the way any more. */
  private follow(x: number, y: number): boolean {
    const { way } = this;
    let [best, least, px, py] = [-1, LOST, 0, 0];
    for (let i = 0; i + 3 < way.length; i += 2) {
      const [ax, ay, bx, by] = way.slice(i, i + 4) as [number, number, number, number];
      const [ex, ey] = [bx - ax, by - ay];
      const on = ((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey || 1);
      const t = Math.min(1, Math.max(0, on));
      const off = Math.hypot(ax + ex * t - x, ay + ey * t - y);
      // On a corner both streets are as close. Then it is the one they still have to take.
      if (off < least + 0.01) [best, least, px, py] = [i, off, ax + ex * t, ay + ey * t];
    }
    if (best < 0) return false;
    this.way = [px, py, ...way.slice(best + 2)];
    return true;
  }
}

/** How long a way is, in metres. */
function longOf(way: readonly number[]): number {
  let sum = 0;
  for (let i = 2; i + 1 < way.length; i += 2) {
    sum += Math.hypot(
      (way[i] as number) - (way[i - 2] as number),
      (way[i + 1] as number) - (way[i - 1] as number),
    );
  }
  return sum;
}
