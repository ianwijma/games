/**
 * A car, or whatever else drives, that ends up in the water (feedback 357). It splashes in, slides off the edge, floats for a moment and
 * goes down with its nose first. Nobody drives it any more, but whoever plays stays in it until they get out: below the water there is
 * no air (`World.drowns`). For everybody who looks for one it is a wreck from the first moment: for a garage, a buyer, a job and the police.
 *
 * The owner's device says when one goes in and when it is gone. In between every page counts how far down it is for itself, as for the
 * wreck of a boat: see `sinking.ts`. No screen, no dice.
 */
import { type Box, STEP, speedOf } from "../drive/car";
import { isBoat } from "../drive/vehicles";
import type { Ground } from "./ground";
import { APART } from "./height";
import type { Dropped, Loose } from "./loose";
import { Patrol } from "./patrol";
import { bobs } from "./shipwreck";
import { fellIn, floatsFor, isSinking, sinks } from "./sinking";
import type { Town } from "./town";

const { cos, exp, hypot, max, sin } = Math;

/** How fast the water takes the speed out of it, and metres per second that it slides off the edge it hangs on. */
const [DRAG, SLIPS] = [1.5, 2.2];
/** Higher than this it is still in the air, in metres, and faster down than this in metres per second. */
const [DRY, FALLS] = [0.3, -2];
/** Seconds before the first one of those in it climbs out. */
const CLIMBS = 1.2;
/** From this speed on a lorry lets go of its trailer: it stays on the shore, or goes down by itself. */
const LETS_GO = 1.5;
/** Its four corners, in parts of its length and its width. */
const CORNERS = [
  [0.5, 0.5],
  [0.5, -0.5],
  [-0.5, 0.5],
  [-0.5, -0.5],
] as const;

/** One step of what floats: the water stops it, and what still hangs over the edge slides off it. Gives back how far it went. */
export function wades(c: Box, wet: Ground["wet"]): [x: number, y: number] {
  const less = exp(-DRAG * STEP);
  [c.vx, c.vy, c.spin] = [c.vx * less, c.vy * less, c.spin * less];
  const [k, s] = [cos(c.dir), sin(c.dir)];
  let [nx, ny] = [0, 0];
  for (const [i, j] of CORNERS) {
    const [ox, oy] = [k * i * c.long - s * j * c.wide, s * i * c.long + k * j * c.wide];
    if (!wet(c.x + ox, c.y + oy)) [nx, ny] = [nx - ox, ny - oy];
  }
  const far = hypot(nx, ny);
  // Something long has further to go.
  const slips = far > 0.01 ? (SLIPS * max(1, c.long / 6)) / far : 0;
  const [dx, dy] = [(c.vx + nx * slips) * STEP, (c.vy + ny * slips) * STEP];
  if (!wet(c.x + dx, c.y + dy)) {
    // The other shore.
    [c.vx, c.vy] = [0, 0];
    return [0, 0];
  }
  [c.x, c.y, c.dir] = [c.x + dx, c.y + dy, c.dir + c.spin * STEP];
  return [dx, dy];
}

export class Depths {
  constructor(private readonly town: Town) {}

  /** There is water right below it, and it is not in the air above that. */
  private isOver({ x, y, h, vh = 0 }: { x: number; y: number; h: number; vh?: number }): boolean {
    const { ground } = this.town;
    // What comes down lands first: at the edge of a quay it can still fall on somebody.
    if (h > DRY || vh < FALLS) return false;
    // By the metre: that is known already, and this is asked for every car in every step.
    if (!ground.wet(x, y)) return false;
    return ground.at(x, y, h < -APART, h).water;
  }

  /** It goes in, when there is water below it. True: it just did. */
  takes(car: Loose): boolean {
    if (isBoat(car) || bobs(car) || fellIn(car) || !this.isOver(car)) return false;
    const { police, systems } = this.town;
    // Their car is gone, so whoever they had in the back is free, and somebody else comes.
    const unit = police.unitOf(car);
    if (unit instanceof Patrol) unit.car = null;
    for (const f of systems.fire.all) if (f.car === car) f.left = 0;
    this.begins(car, car.damage < 100 || car.whole === true);
    car.next = CLIMBS;
    return true;
  }
  /** It hangs on a hook. A container is as good as new then, and a car stays a wreck, but in its own colour. */
  lifts(car: Loose) {
    if (fellIn(car)) delete car.sunk;
  }
  /** `whole`: it did not explode before, so it keeps its colour. */
  private begins(car: Loose, whole: boolean, sunk = 0) {
    const lost = { damage: 100, fuse: -2, doused: true, heft: null, burst: false };
    Object.assign(car, { ...lost, sunk, whole, h: 0, vh: 0 });
  }

  /** One step for whoever moves it: it floats on, and its trailer with it. */
  floats(car: Loose) {
    const [dx, dy] = wades(car, this.town.ground.wet);
    const { trailer: t } = car;
    if (!t) return;
    [t.x, t.y, t.hx, t.hy] = [t.x + dx, t.y + dy, t.hx + dx, t.hy + dy];
  }
  /** Then it lets go of that. Only for who decides about this car: whoever drives it, or the device of the owner. */
  parts(car: Loose) {
    if (car.trailer && speedOf(car) < LETS_GO) this.town.uncouple(car);
  }

  /** One step of a loose car, for the device of the owner. True: it is in the water, so nobody drives it. */
  step(car: Loose): boolean {
    if (!this.takes(car) && !fellIn(car)) return false;
    const { town } = this;
    const driver = town.driverOf(car);
    // Whoever sits at the wheel says where it is.
    if (!driver) {
      this.floats(car);
      this.parts(car);
    }
    // It stays there as long as somebody is in it.
    if (sinks(car) && !driver && !town.hasPassenger(car)) town.remove(car);
    return true;
  }
  /** The same for the trailers that nobody pulls. */
  drags() {
    const { trailers, ground } = this.town;
    for (const t of [...trailers]) {
      if (!this.lowers(t)) continue;
      wades(t, ground.wet);
      if ((t.sunk ?? 0) >= 1) trailers.splice(trailers.indexOf(t), 1);
    }
  }
  /** One step down of a trailer. False: it stands on dry land. */
  private lowers(t: Dropped): boolean {
    if (t.sunk === undefined && !this.isOver({ x: t.x, y: t.y, h: 0 })) return false;
    t.sunk = Math.min(1, (t.sunk ?? 0) + STEP / floatsFor(t));
    return true;
  }

  // --- On a page, where the owner's device says what goes in ---

  /** One step for everything that goes down there. */
  follows() {
    const { town } = this;
    const { loose, trailers } = town;
    for (const c of loose) {
      if (fellIn(c) && town.isHeld(c)) this.lifts(c);
      else if (isSinking(c) || fellIn(c)) sinks(c);
    }
    for (const t of trailers) this.lowers(t);
  }
  /**
   * The owner's device says how this car is, and there it can be in the water already. `was`: how much damage it had on this page before.
   * Null: it was not here yet, so nobody knows how long it floats there. Then `late` is how far down it is.
   */
  hears(car: Loose, at: { x: number; y: number; h: number }, was: number | null, late: number) {
    if (!car.doused || fellIn(car) || isBoat(car) || bobs(car)) return;
    if (this.town.isHeld(car) || !this.isOver(at)) return;
    const whole = was === null || was < 100 || car.whole === true;
    this.begins(car, whole, was === null ? late : 0);
  }
}
