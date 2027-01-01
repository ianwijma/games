/**
 * The tracks of the railway outside of its stations: down in the cutting, and on the bridge over the sea. A train does not
 * brake for who walks or drives there. In a station `features/transit/rules.ts` does this. No screen.
 */
import { speedOf } from "../drive/car";
import type { Passes, Vehicles } from "../traffic/departures";
import type { Loose } from "./loose";

export type Trains = Pick<Vehicles, "over">;

/** Metres that a train can be higher or lower than somebody and still touch them. */
const TOUCHES = 3;
/** Metres per second below which it stands there like a wall, and the least difference that is a blow. */
const [STANDS, BLOW] = [1.5, 2.5];
/** Damage for every metre per second, how much faster than the train a car flies off, and how fast aside. */
const [HARM, FASTER, ASIDE] = [3.1, 1.08, 4.5];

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

/** A train runs into a car, and takes it along. How hard that is, in metres per second. 0: no train touches it. */
export function takesAlong(trains: Trains, car: Loose, time: number): number {
  const [c, s] = [Math.cos(car.dir), Math.sin(car.dir)];
  let train: Passes | null = null;
  for (const part of [0, 0.42, -0.42]) {
    const off = car.long * part;
    train ??= trainAt(trains, car.x + c * off, car.y + s * off, car.h, time);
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
