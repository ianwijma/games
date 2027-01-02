/**
 * The tracks of the railway outside of its stations: down in the cutting, and on the bridge over the sea. A train does not
 * brake for who walks or drives there. In a station `features/transit/rules.ts` does this. No screen.
 */
import { harm, STEP, speedOf } from "../drive/car";
import type { Passes, Vehicles } from "../traffic/departures";
import type { Loose } from "./loose";

export type Trains = Pick<Vehicles, "over">;

/** Metres that a train can be higher or lower than somebody and still touch them. */
const TOUCHES = 3;
/** Metres per second below which it stands there like a wall, and the least difference that is a blow. */
const [STANDS, BLOW] = [1.5, 2.5];
/** Damage for every metre per second, how much faster than the train a car flies off, and how fast aside. */
const [HARM, FASTER, ASIDE] = [3.1, 1.08, 4.5];
/**
 * Metres of a train that are its nose, or its back: as far as somebody can be in it when they are found there, one step after they met. And
 * how far its round front comes before its side.
 */
const [NOSE, ROUND] = [2.6, 1.75];
/**
 * Along its side. Damage for every metre that it slides past them. Metres per second that it pulls them along in a second, how much of that
 * turns them, and how fast they turn at most. Which part of how fast they came they go back with, and how fast at least.
 */
const [RUBS, PULLS, TURNS, FASTEST, BACK, AWAY] = [0.25, 12, 0.4, 2.5, 0.2, 1.5];

/** The train at a spot, for who is there at this height above the street. */
export function trainAt(
  trains: Trains,
  x: number,
  y: number,
  h: number,
  time: number,
): Passes | null {
  const train = trains.over(x, y, time, "train");
  return train && Math.abs(train.high - h) < TOUCHES ? train : null;
}
export const isStanding = ({ vx, vy }: Passes): boolean => Math.hypot(vx, vy) < STANDS;

/**
 * A car touches the side of a train that drives by, with this spot of it: a wall that moves (feedback 363). Only how fast it drove into that
 * counts. Then it scrapes along it, is pulled along a bit, turns, and gets off on the side where it came from.
 */
function scrapes(train: Passes, car: Loose, x: number, y: number): number {
  const v = Math.hypot(train.vx, train.vy);
  const [ux, uy] = [train.vx / v, train.vy / v];
  const out = (car.y - train.y) * ux - (car.x - train.x) * uy < 0 ? -1 : 1;
  const [nx, ny] = [-uy * out, ux * out];
  const into = -(car.vx * nx + car.vy * ny);
  const slips = (train.vx - car.vx) * ux + (train.vy - car.vy) * uy;
  const pull = Math.sign(slips) * Math.min(Math.abs(slips), PULLS * STEP);
  const off = Math.max(-into, into * BACK, AWAY) + into;
  [car.x, car.y] = [car.x + nx * AWAY * STEP, car.y + ny * AWAY * STEP];
  [car.vx, car.vy] = [car.vx + nx * off + ux * pull, car.vy + ny * off + uy * pull];
  const turns = ((x - car.x) * uy - (y - car.y) * ux) * pull * TURNS;
  car.spin = Math.max(-FASTEST, Math.min(FASTEST, car.spin + turns));
  const rubs = Math.abs(slips) * STEP * RUBS * Math.min(1, 1800 / car.mass);
  car.damage = Math.min(100, car.damage + harm(into, car.mass, 0) + rubs);
  return into > BLOW ? into : 0;
}

/**
 * Whether a car that touches a train there touches its side. Its nose comes at who is slower than the train, and who is faster comes at its
 * back, or cuts across its nose. So there has to be more of the train on that side of them.
 */
function isSide(trains: Trains, train: Passes, car: Loose, x: number, y: number, time: number) {
  const v = Math.hypot(train.vx, train.vy);
  const [ux, uy] = [train.vx / v, train.vy / v];
  const isSlower = car.vx * ux + car.vy * uy <= v;
  // Asked on the middle of its track, because its edge is not quite straight.
  const along = (x - train.x) * ux + (y - train.y) * uy;
  return (isSlower ? [NOSE] : [-NOSE, ROUND]).every((far) => {
    const [mx, my] = [train.x + ux * (along + far), train.y + uy * (along + far)];
    return trainAt(trains, mx, my, car.h, time) !== null;
  });
}

/**
 * A train runs into a car, and takes it along, or the car drives into its side. How hard that is, in metres per second. 0: no train touches
 * it, or it only scrapes.
 */
export function takesAlong(trains: Trains, car: Loose, time: number): number {
  const [c, s] = [Math.cos(car.dir), Math.sin(car.dir)];
  let train: Passes | null = null;
  let [x, y] = [car.x, car.y];
  for (const part of [0, 0.42, -0.42]) {
    if (train) break;
    const off = car.long * part;
    [x, y] = [car.x + c * off, car.y + s * off];
    train = trainAt(trains, x, y, car.h, time);
  }
  if (!train) return 0;
  const { vx, vy } = train;
  if (isStanding(train)) {
    // Back to where it came from.
    const v = speedOf(car);
    [car.x, car.y] = [car.x - car.vx * 0.03, car.y - car.vy * 0.03];
    [car.vx, car.vy] = [-car.vx * 0.25, -car.vy * 0.25];
    return v > BLOW ? v : 0;
  }
  if (isSide(trains, train, car, x, y, time)) return scrapes(train, car, x, y);
  const hard = Math.hypot(vx - car.vx, vy - car.vy);
  // It is on its way already.
  if (hard < BLOW) return 0;
  const v = Math.hypot(vx, vy);
  // To the side that it looks at most, and it turns round.
  const side = c * vy - s * vx > 0 ? 1 : -1;
  car.vx = vx * FASTER - (vy / v) * side * ASIDE;
  car.vy = vy * FASTER + (vx / v) * side * ASIDE;
  car.spin += side * Math.min(5, hard * 0.2);
  car.vh = Math.max(car.vh, Math.min(3.5, hard * 0.12));
  car.damage = Math.min(100, car.damage + hard * HARM * Math.min(1, 1800 / car.mass));
  return hard;
}
