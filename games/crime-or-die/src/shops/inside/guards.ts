/** The guards of a hospital: who of them is on their feet, hits, or comes to help. When they do is in `play/security.ts`. No screen. */
import { hasDuty, type Duty, type Person } from "../person";
import { sendAfter } from "../shift";
import type { Point } from "../spots";
import type { ThisShop } from "./shop";

/** Whoever has no hours at all only comes when somebody calls. */
const isReserve = ({ crew }: Duty): boolean => crew.when?.length === 0;

  function security(inside: ThisShop): (Person & { duty: Duty })[] {
    return inside.people.filter(hasDuty).filter((p) => p.duty.crew.who === "guard" && p.duty.here);
  }
  /** How many guards of this floor are on their feet, and how many are not. */
  export function guards(inside: ThisShop): { up: number; down: number } {
    const all = security(inside);
    const down = all.filter((p) => p.down > 0).length;
    return { up: all.length - down, down };
  }
  /**
   * One step of `dt` seconds in which those who go after somebody hit them. Who does now, one at a time. Not `free`: nobody
   * does yet.
   */
  export function strikes(inside: ThisShop, at: Point, dt: number, reach: number, every: number, free: boolean): Person | null {
    let now: Person | null = null;
    for (const p of inside.people.filter(hasDuty)) {
      const { duty } = p;
      duty.swung += dt;
      duty.shot = Math.max(0, duty.shot - dt);
      if (!free || now || duty.shot > 0 || duty.hunts <= 0 || duty.hold > 0 || p.down > 0) continue;
      if (Math.hypot(p.a - at.a, p.b - at.b) > reach || !inside.sees(p, at)) continue;
      [duty.shot, duty.swung] = [every * (0.9 + inside.rng.next() * 0.4), 0];
      now = p;
    }
    return now;
  }
  /** One more comes in, by the stairs or the door, and knows where to go. */
  export function callsHelp(inside: ThisShop) {
    const next = inside.people.filter(hasDuty).find(({ duty }) => isReserve(duty) && !duty.called);
    if (!next) return;
    next.duty.called = true;
    sendAfter(next.duty);
  }
  /** It is over. Who came to help goes home, and the others go on with their round. */
  export function dismiss(inside: ThisShop) {
    inside.calm();
    for (const p of inside.people) if (p.duty) p.duty.called = false;
  }
