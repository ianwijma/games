/**
 * The gun of a tank that the army drives (feedback 230). It turns slowly after whom they are after, holds still for a moment, and
 * then sends a shell to where they were. So whoever keeps moving is past it, and whoever is right beside the tank cannot be hit
 * at all. Where the tank drives is in `armyrules.ts`. No screen.
 */
import { turnTo } from "../drive/car";
import { CANNON, trains } from "./army";
import type { Guest } from "./guest";
import type { Loose } from "./loose";
import { TICK } from "./patroltick";
import type { Police } from "./police";
import { BARREL_ENDS } from "./shots";

/** Radians per second: a player who has one is more than twice as quick. */
const TURNS = 1;
/** Metres to who they shoot at, at least and at most. */
const [LEAST, MOST] = [8, 40];
/** Seconds that it holds still before the shell comes, and from one shell to the next. */
export const [HOLDS, RELOADS] = [0.8, 4.5];
/** Metres that a shell goes on behind the spot where they were. */
const PAST = 1;

/** What a patrol knows of it. Every patrol has one, and only in a tank it does something. */
export interface Gun {
  /** Every look. `goal`: where they see whom they are after, or null. Then it points to `last`, where they saw them last. */
  tick(
    car: Loose,
    who: Guest | null,
    goal: { x: number; y: number } | null,
    last?: { x: number; y: number } | null,
  ): void;
}

export class Turret implements Gun {
  /** Whom the shell that comes now is for, when, and how far away they were. */
  private lock: { who: Guest; at: number; far: number } | null = null;
  private loaded: number;
  constructor(private readonly police: Police) {
    this.loaded = police.now + RELOADS / 3;
  }

  tick(
    car: Loose,
    who: Guest | null,
    goal: { x: number; y: number } | null,
    last: { x: number; y: number } | null = null,
  ) {
    const { police, lock } = this;
    const { now } = police;
    car.locks = lock !== null;
    if (lock) {
      if (now >= lock.at) this.fires(car, lock);
      return;
    }
    // Nobody to shoot at: back to the front.
    const at = goal ?? last;
    const to = at ? Math.atan2(at.y - car.y, at.x - car.x) : car.dir;
    const dir = trains(car, to, TURNS * TICK);
    if (!goal || !who || now < this.loaded || Math.abs(turnTo(dir, to)) > 0.04) return;
    const far = Math.hypot(goal.x - car.x, goal.y - car.y);
    if (far < LEAST || far > MOST) return;
    this.lock = { who, at: now + HOLDS, far };
    car.locks = true;
  }
  private fires(car: Loose, { who, far }: { who: Guest; far: number }) {
    const { police } = this;
    const dir = car.dir + (car.arm ?? 0);
    const [c, s] = [Math.cos(dir), Math.sin(dir)];
    const from = { x: car.x + c * BARREL_ENDS, y: car.y + s * BARREL_ENDS, h: car.h, dir };
    police.town.bombards(who, CANNON, from, Math.max(1, far + PAST - BARREL_ENDS), car);
    this.lock = null;
    car.locks = false;
    this.loaded = police.now + RELOADS * (0.9 + police.dice() * 0.3);
  }
}
