/**
 * All patrol cars, and who walks a beat: everybody who has their turn as a `Patrol`. The row of them is `police.units`, because who is sent,
 * who closes a bridge and who begins a beat puts one in there. What one of them does is in `play/patrol.ts`. No screen.
 */
import type { Branch } from "../../play/branch";
import type { Headquarters } from "../../play/headquarters";
import { FROM_CAR, ON_FOOT } from "../../play/law";
import type { Loose } from "../../play/loose";
import type { Patrol } from "../../play/patrol";
import type { Eye } from "../../play/policefile";

export class Patrols implements Branch {
  constructor(private readonly police: Pick<Headquarters, "units">) {}

  /** Who is gone goes out of the row, and who comes in the middle of it has their first turn in the next look. */
  tick() {
    const { units } = this.police;
    for (const u of [...units]) {
      u.tick();
      if (u.gone) units.splice(units.indexOf(u), 1);
    }
  }
  rest() {
    const { units } = this.police;
    for (const u of units) {
      for (const who of u.prisoners.splice(0)) who.freed?.();
      u.leaveCar();
      u.dismiss();
      if (u.car) u.car.by = null;
    }
    units.length = 0;
  }
  has(car: Loose): boolean {
    return this.police.units.some((u) => u.car === car && u.manned);
  }
  unitOf(car: Loose): Patrol | null {
    return this.police.units.find((u) => u.car === car) ?? null;
  }
  eyes(): Eye[] {
    const out: Eye[] = [];
    for (const u of this.police.units) {
      if (u.car && u.manned) {
        const { x, y, h, dir, arm = 0 } = u.car;
        // The crew of a tank looks where its turret points.
        out.push({ x, y, h, dir: dir + arm, sight: FROM_CAR });
      }
      for (const w of u.inShop(0)) {
        const dir = Math.atan2(w.dy, w.dx);
        out.push({ x: w.x, y: w.y, h: w.low, dir, sight: ON_FOOT });
      }
    }
    return out;
  }
}
