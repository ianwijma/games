/**
 * Trailers: leaving one behind, backing onto one that stands there, and another kind on the same spot. Those that nobody pulls are in
 * `town.trailers`. No screen.
 */
import { couples, hang, speedOf, turnTo } from "../../drive/car";
import { HITCH, type TrailerName, vehicleOf } from "../../drive/vehicles";
import type { Dropped, Loose } from "../loose";
import type { Town } from "../town";

const TOW = vehicleOf("goliard");

  /** Leaves the trailer behind. Only when it stands still. */
  export function uncouple(town: Town, car: Loose): boolean {
    if (!car.trailer || speedOf(car) > 2) return false;
    const { dice, trailer } = car;
    town.trailers.push({ ...trailer, id: town.number(), vx: 0, vy: 0, spin: 0, dice, near: true });
    car.trailer = null;
    return true;
  }
  /** Something was put on its trailer, or taken off: then another kind hangs there, on the same spot. `dice`: how it looks. */
  export function hangs(town: Town, car: Loose, kind: TrailerName, dice = car.dice) {
    hang(car, kind, car.trailer?.dir ?? car.dir);
    car.dice = dice;
  }
  /** Backs onto a trailer that stands there. */
  export function couple(town: Town, car: Loose) {
    if (car.trailer || car.vehicle !== TOW) return;
    for (const t of town.trailers) {
      const far = Math.hypot(
        car.x - Math.cos(car.dir) * HITCH.behind - t.x - Math.cos(t.dir) * HITCH.middle,
        car.y - Math.sin(car.dir) * HITCH.behind - t.y - Math.sin(t.dir) * HITCH.middle,
      );
      if (far > 3) t.near = false;
      if (t.near || !couples(car, t)) continue;
      town.trailers.splice(town.trailers.indexOf(t), 1);
      hang(car, t.kind, t.dir);
      return;
    }
  }
  /** The bare back of a lorry fits under the front of a trailer. */
  export function fits(town: Town, car: Loose, t: Dropped): boolean {
    if (car.trailer || car.vehicle !== TOW) return false;
    const [dx, dy] = [car.x - t.x, car.y - t.y];
    const side = Math.abs(dy * Math.cos(t.dir) - dx * Math.sin(t.dir));
    return Math.abs(turnTo(car.dir, t.dir)) < 0.7 && side < 1.6;
  }
