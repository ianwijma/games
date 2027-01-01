/**
 * A car with friends of whoever a job robs. It comes over the road, stops close by, and they get out and shoot. After that it
 * is a car like every other. No screen and no dice of its own.
 */
import { HANDS_OFF, type Steering, speedOf } from "../../drive/car";
import { vehicleOf } from "../../drive/vehicles";
import { between, type Spot } from "../../play/between";
import { along, noHands, steer, stopsIn, type Way } from "../../play/chase";
import { takenBy } from "../../play/drivers";
import { type Guard, guardAt } from "../../play/guards";
import type { Loose } from "../../play/loose";
import type { Town } from "../../play/town";
import type { Line } from "../../traffic/line";
import { strollFrom, wayTo } from "../../traffic/ways";

/** Metres over the road that they come from, and from everybody who plays that nobody sees them appear. */
const [FROM, UNSEEN] = [230, 75] as const;
/** So many ways they look at, and metres of one that is short enough to take at once. */
const [TRIES, SHORT] = [10, 300] as const;
/** Metres per second. */
const FAST = 17;
/** Metres from where they want to be that are close enough, and seconds after which they get out where they are. */
const [THERE, NEVER] = [9, 42] as const;
/** Seconds in which they do not get any closer until they walk the rest, and metres they are ready to walk. */
const [STUCK, WALKS] = [4, 95] as const;

export class Rivals {
  /** Null: they got out, or never came. */
  car: Loose | null = null;
  readonly guards: Guard[] = [];
  wish: Steering = HANDS_OFF;
  private way: Way | null = null;
  private readonly hands = noHands();
  private readonly since: number;
  /** How close they were, and since when that did not get better. */
  private best = Number.POSITIVE_INFINITY;
  private better: number;

  /** So many of them. `to`: where they stop. `posts`: where they go from there. */
  constructor(
    private readonly town: Town,
    private readonly many: number,
    private readonly to: Spot,
    private readonly posts: readonly Spot[],
    private readonly dice: () => number,
  ) {
    [this.since, this.better] = [town.now, town.now];
    this.comes();
  }
  /** Somewhere down the road where nobody looks, by the shortest way there is. */
  private comes() {
    const { town, to, dice } = this;
    let line: Line | null = null;
    for (let k = 0; k < TRIES && (line?.long ?? Number.POSITIVE_INFINITY) > SHORT; k++) {
      const from = { ...to, dir: dice() * Math.PI * 2 };
      const there = strollFrom(town.flow, from, FROM, null, dice);
      if (!there) continue;
      const at = { x: 0, y: 0 };
      const far = Math.min(there.long, FROM);
      there.locate(far, at);
      if (town.guests.some(({ hero }) => between(hero, at) < UNSEEN)) continue;
      // Back is on the other side of the road.
      const [dx, dy] = there.way(far - 1);
      const back = wayTo(town.flow, { ...at, dir: Math.atan2(-dy, -dx) }, to);
      if (back && back.long < (line?.long ?? Number.POSITIVE_INFINITY)) line = back;
    }
    if (!line) return;
    const at = { x: 0, y: 0 };
    line.locate(0, at);
    const [dx, dy] = line.way(0);
    const car = town.free(vehicleOf("aldermere"), [30, 28, 36], dice(), at.x, at.y, 0);
    Object.assign(car, { dir: Math.atan2(dy, dx), driven: false, aboard: [] });
    Object.assign(car, { vx: dx * 12, vy: dy * 12 });
    this.car = car;
    this.way = { line, s: 0 };
  }
  /** One look of `dt` seconds, as long as they are on their way. */
  tick(dt: number) {
    const { town, car, to } = this;
    if (!car) return;
    if (!town.loose.includes(car) || car.damage >= 100) {
      this.car = null;
      return;
    }
    const far = between(car, to);
    // Along a road that goes round they are allowed to get further away.
    if (far < this.best - 1 || (this.way && speedOf(car) > 2)) {
      [this.best, this.better] = [Math.min(far, this.best), town.now];
    }
    const stuck = town.now - this.better > STUCK && far < WALKS;
    const late = town.now - this.since > NEVER;
    if (far < THERE || stuck || late || car.damage > 70) {
      this.wish = { ...HANDS_OFF, brake: speedOf(car) > 0.7 ? 1 : 0 };
      if (speedOf(car) > 1.5) return;
      if (far < WALKS) this.getsOut(car);
      this.car = null;
      return;
    }
    const free = takenBy(town, car, null);
    if (this.way && far > 22) {
      const { goal, want, done } = along(this.way, car, FAST);
      if (done) this.way = null;
      this.wish = steer(car, goal, want, this.hands, dt, free);
    } else {
      this.way = null;
      const slow = Math.min(FAST * 0.6, stopsIn(far - THERE + 2));
      this.wish = steer(car, to, Math.max(2.5, slow), this.hands, dt, free);
    }
  }
  private getsOut(car: Loose) {
    const { town, posts, dice, many } = this;
    const [c, s] = [Math.cos(car.dir), Math.sin(car.dir)];
    for (let k = 0; k < many; k++) {
      const side = k % 2 === 0 ? 1 : -1;
      const [on, off] = [0.6 - Math.floor(k / 2) * 1.4, side * (car.wide / 2 + 0.7)];
      const spot = { x: car.x + c * on - s * off, y: car.y + s * on + c * off };
      const post = posts[k % Math.max(1, posts.length)] ?? spot;
      const guard = guardAt(town, spot, post, Math.floor(dice() * 1e6), { low: car.h });
      if (guard) this.guards.push(guard);
    }
  }
}
