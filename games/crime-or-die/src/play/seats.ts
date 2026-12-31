/**
 * Where somebody sits in a car or on a bike, for a bullet that goes through it (feedback 283): it hits whoever is on its way, and
 * nobody when it goes past them. In the measures of the car: metres from its middle to the front, and to its right. No screen.
 */
import type { Loose } from "./loose";

/** A line through a car: where it comes from, and which way it goes, seen from that car. */
export interface Line {
  a: number;
  b: number;
  way: number;
}
/** Metres from the middle of a seat that a bullet still hits who sits there. */
const [IN_CAR, ON_BIKE] = [0.44, 0.55];
/** Metres from one row to the next, and how far the front seats are from the nose of something long. */
const [ROW, NOSE] = [0.95, 1.7];

type Sits = Pick<Loose, "vehicle" | "long" | "wide">;
const isBike = ({ vehicle }: Pick<Loose, "vehicle">) => vehicle.family === "bike";

/** Number 0 has the wheel, on the left. Then who sits beside them, and the rows behind. */
export function seatOf(car: Sits, n: number): { a: number; b: number } {
  if (isBike(car)) return { a: n === 0 ? -0.2 : -0.8, b: 0 };
  const front = car.long > 6 ? car.long / 2 - NOSE : 0.15;
  const side = Math.min(0.75, car.wide * 0.23);
  return { a: front - Math.floor(n / 2) * ROW, b: n % 2 === 0 ? -side : side };
}
/** Which of so many seats a line goes through first, or -1. `first`: the number of the first one that is taken. */
export function seatHit(car: Sits, first: number, many: number, { a, b, way }: Line): number {
  const [c, s] = [Math.cos(way), Math.sin(way)];
  const wide = isBike(car) ? ON_BIKE : IN_CAR;
  let [best, least] = [-1, Number.POSITIVE_INFINITY];
  for (let k = 0; k < many; k++) {
    const seat = seatOf(car, first + k);
    const [da, db] = [seat.a - a, seat.b - b];
    const on = da * c + db * s;
    if (on < 0 || on >= least || Math.abs(db * c - da * s) > wide) continue;
    [best, least] = [k, on];
  }
  return best;
}
/** The same line as somebody on the street sees it: from that spot, that way. */
export function lineThrough(
  car: Pick<Loose, "x" | "y" | "dir">,
  from: { x: number; y: number; dir: number },
): Line {
  const [c, s] = [Math.cos(car.dir), Math.sin(car.dir)];
  const [dx, dy] = [from.x - car.x, from.y - car.y];
  const way = from.dir - car.dir;
  return { a: dx * c + dy * s, b: dy * c - dx * s, way: Math.atan2(Math.sin(way), Math.cos(way)) };
}
