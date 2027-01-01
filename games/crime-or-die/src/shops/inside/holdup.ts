/** Who works at a till, when somebody points a gun at them: see `features/holdups/player.ts`. No screen. */
import { forget } from "../comings";
import type { Foe, Person } from "../person";
import type { Point } from "../spots";
import type { ThisShop } from "./shop";

/** Metres from who stands at a till to who works there. */
const CLERK = 4.5;

  /** Who works at the till that somebody stands at, on their feet. Null: nobody does now. */
  export function clerkAt(inside: ThisShop, at: Point): Person | null {
    let [best, least] = [null as Person | null, CLERK];
    for (const p of inside.people) {
      if (!p.post || p.down > 0) continue;
      const far = Math.hypot(p.a - at.a, p.b - at.b);
      if (far < least) [best, least] = [p, far];
    }
    return best;
  }
  /** Somebody points a gun at them: both hands in the air for so many seconds, and everybody else runs. */
  export function handsUp(inside: ThisShop, p: Person, at: Point, seconds: number, foe: Foe | null = null) {
    const far = Math.hypot(at.a - p.a, at.b - p.b) || 1;
    const looks = { da: (at.a - p.a) / far, db: (at.b - p.b) / far };
    forget(p);
    Object.assign(p, { up: seconds, rush: 0, v: 0, path: [], ...looks });
    // Who has the gun before their nose calls the police already.
    inside.panic(at, "gun", foe, "runs");
  }
