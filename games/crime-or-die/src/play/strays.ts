/**
 * Dogs whose owner let go of the leash (feedback 172). They run off in all directions, with the leash behind them, and
 * are gone. Only to look at: every page lets them run by itself, and nobody can hit them. No screen.
 */
import { hash, unit } from "../map/index";
import type { Walker } from "../traffic/people";
import type { Flies } from "./solid";

export interface Stray extends Flies {
  /** Which dog it is, for its colour. */
  sort: number;
  /** How high the street is there, compared with the ground. */
  h: number;
  /** Metres it ran, for its legs, and which way it looks. */
  steps: number;
  dx: number;
  dy: number;
  /** Metres per second, and when it got loose. */
  fast: number;
  since: number;
}

/** Seconds until they are gone, and the least and the most metres per second. */
export const RUNS_FOR = 9;
const [SLOW, FAST] = [6, 8.5];
/** Never more than this many at the same time. */
const MOST = 40;

/** How many dogs somebody has with them. */
export const dogsOf = ({ look }: Pick<Walker, "look">): number =>
  look.item === "dog" ? 1 : look.item === "dogs" ? 5 : 0;

export class Strays {
  readonly all: Stray[] = [];

  /** So many dogs get loose at a spot. `vx, vy`: which way the blow came, so they run the same way, more or less. */
  loosen(
    at: { x: number; y: number; h: number; vx: number; vy: number; many: number; dice: number },
    now: number,
  ) {
    const { x, y, h, many, dice } = at;
    const away = Math.atan2(at.vy, at.vx);
    const seed = Math.round(dice * 255);
    for (let k = 0; k < many; k++) {
      const roll = (n: number) => unit(hash(seed, k, n, 61));
      // Five of them fan out, and one of them can go anywhere but back.
      const fan = ((k + 0.5) / many - 0.5) * 4.6;
      const turn = many > 1 ? fan + roll(1) * 0.7 : (roll(1) - 0.5) * 3.4;
      const [dx, dy] = [Math.cos(away + turn), Math.sin(away + turn)];
      const fast = SLOW + roll(2) * (FAST - SLOW);
      const own = { x: x + dx * 0.5, y: y + dy * 0.5, z: 0, vx: dx * fast, vy: dy * fast };
      const sort = many > 1 ? k : Math.floor(dice * 7);
      this.all.push({ ...own, sort, h, steps: 0, dx, dy, fast, since: now });
    }
    if (this.all.length > MOST) this.all.splice(0, this.all.length - MOST);
  }

  /** `move` lets one go on for a step, and bounce off what is in the way. */
  step(dt: number, now: number, move: (s: Stray, dt: number) => void) {
    for (let k = this.all.length - 1; k >= 0; k--) {
      const s = this.all[k] as Stray;
      if (now - s.since > RUNS_FOR || now < s.since) {
        this.all.splice(k, 1);
        continue;
      }
      move(s, dt);
      // What stopped it turned it round. It runs on that way, as fast as before.
      const v = Math.hypot(s.vx, s.vy);
      const [dx, dy] = v > 0.1 ? [s.vx / v, s.vy / v] : [-s.dy, s.dx];
      [s.vx, s.vy] = [dx * s.fast, dy * s.fast];
      const turn = Math.min(1, dt * 12);
      const [ax, ay] = [s.dx + (dx - s.dx) * turn, s.dy + (dy - s.dy) * turn];
      const len = Math.hypot(ax, ay) || 1;
      [s.dx, s.dy] = [ax / len, ay / len];
      s.steps += s.fast * dt;
    }
  }
}
