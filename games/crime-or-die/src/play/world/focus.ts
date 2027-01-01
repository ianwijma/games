/**
 * Where the camera has to look for somebody: at themselves, at what they drive, or at what hangs on the crane they work. The town looks round
 * that spot too, for what is close to them. How the camera gets there is for the screen.
 */
import { carOf } from "../guest";
import { isShip, lookoutOf } from "../vessel";
import type { World } from "../world";

/** That spot, and how fast it moves. */
export function focus(me: World): { x: number; y: number; vx: number; vy: number } {
  const { hero, machines } = me;
  const { run } = machines;
  if (run) {
    const [x, y] = machines.spot();
    return { x, y, vx: run.vx, vy: run.vy };
  }
  const { x, y, dx, dy, v } = hero;
  const car = carOf(hero);
  if (car && isShip(car)) return lookoutOf(car);
  return car ? { x, y, vx: car.vx, vy: car.vy } : { x, y, vx: dx * v, vy: dy * v };
}
