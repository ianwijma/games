/** Draws what drives on the lines. Where all of it is comes from `traffic/rides.ts`. */
import type { Middle } from "../map/middle";
import { CARS, Rides } from "../traffic/rides";
import type { Leg } from "../traffic/routes";
import type { Service } from "../traffic/service";
import type { Bounds, Packer } from "./gl";
import { DARK } from "./palette";
import { coach, SUNK } from "./railway";
import { PATTERN, Solids } from "./solids";

/** The same, and a picture of all of them. */
export class DrawnRides extends Rides {
  private readonly out = new Solids();
  /** Trains down in the cutting of the railway. */
  private readonly low = new Solids();

  /** From where both lists count from now on. */
  countsFrom(middle: Middle) {
    this.out.countsFrom(middle);
    this.low.countsFrom(middle);
  }

  /** Every tram, train and bus on the screen, of the floors you ask for. `now` in seconds. */
  at(now: number, view: Bounds, wanted: (floor: number) => boolean): Packer {
    this.out.out.clear();
    this.low.out.clear();
    for (const s of this.services) {
      if (!wanted(s.floor)) continue;
      for (let k = 0; k < s.count; k++) {
        const [leg, at] = this.shown(s, k, now) ?? [];
        if (!leg || at === undefined) continue;
        const middle = this.spot(s, leg, at);
        if (!middle) continue;
        const [x, y] = middle;
        if (x < view.x0 - 50 || x > view.x1 + 50 || y < view.y0 - 50 || y > view.y1 + 50) continue;
        this.draw(s, leg, at);
      }
    }
    return this.out.out;
  }
  /** What of that lies below the street, in the cutting of the railway. */
  below(): Packer {
    return this.low.out;
  }

  private draw(s: Service, leg: Leg, at: number) {
    const { cars, long, wide, floor, high } = CARS[s.line.system];
    for (let k = 0; k < cars; k++) {
      const middle = at + (k - (cars - 1) / 2) * long;
      const p = this.spot(s, leg, middle - long * 0.36);
      const q = this.spot(s, leg, middle + long * 0.36);
      if (!p || !q) continue;
      const [dx, dy] = [q[0] - p[0], q[1] - p[1]];
      const len = Math.hypot(dx, dy) || 1;
      const m = this.lift(s, [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2]);
      const list = s.line.system === "train" && m.high < SUNK ? this.low : this.out;
      const o = list.at(m.x, m.y, dx / len, dy / len, m.high + floor);
      const half = long / 2 - 0.25;
      const w = wide / 2;
      coach(o, high, [-half, half], [-w, w], s.colour);
      if (k < cars - 1) continue;
      o.box([half - 1.2, half + 0.05], [-w + 0.1, w - 0.1], [1.1, high - 0.6], DARK);
      for (const c of [-w + 0.4, w - 0.4]) {
        o.box([half, half + 0.12], [c - 0.2, c + 0.2], [0.5, 0.9], [255, 240, 200], PATTERN.light);
      }
    }
  }
}
