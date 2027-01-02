/**
 * Officers in a station, who go after somebody, hold on to them or shoot. The guards of a hospital do the first of those too: see
 * `guards.ts`. How each of them walks is in `shift.ts`, and what a shot does to whoever plays in `features/police/player.ts`. No
 * screen.
 */
import { LIES } from "../duty";
import { GUN } from "../lawconsts";
import { hasDuty, type Person } from "../person";
import { ARM, isHunter, sendAfter } from "../shift";
import type { Point } from "../spots";
import { hasRoom, walled } from "../walled";
import type { ThisShop } from "./shop";

/** Metres from which an officer in a station sees what somebody does. */
const NOTICES = 14;
/** Seconds after which the slowest of them comes. */
const REACTS = 0.5;
/** Metres that those who go after the same one keep between them. */
const ELBOWS = 0.75;
/** And what each of them needs to a wall, when somebody pushes them that way. */
const SHOULDERS = 0.25;

/**
 * Somebody who plays does something wrong here, or is wanted already. Every officer who sees it goes after them, and of a `loud` thing also
 * who only hears it: as far as in a shop (decision 598). In a hospital somebody always shouts for the guards. How many that are.
 */
export function alert(inside: ThisShop, at: Point, loud = false): number {
  let count = 0;
  for (const p of inside.people) {
    if (!hasDuty(p) || !p.duty.here || p.down > 0 || !isHunter(p.duty.crew)) continue;
    if (LIES.has(p.pose)) continue;
    const far = Math.hypot(p.a - at.a, p.b - at.b);
    const knows = loud
      ? inside.shift.tender || inside.nerves.notices(p, "shot", at) !== null
      : far <= NOTICES && inside.sees(p, at);
    if (!knows) continue;
    sendAfter(p.duty, loud ? p.look.dice * REACTS : undefined);
    count++;
  }
  return count;
}
/** One of them holds on to who stands there. */
export function holdsOn(inside: ThisShop, at: Point): boolean {
  return inside.people.some(
    (p) =>
      hasDuty(p) &&
      p.duty.hunts > 0 &&
      p.duty.hold <= 0 &&
      p.down <= 0 &&
      Math.hypot(p.a - at.a, p.b - at.b) < ARM,
  );
}
/**
 * One step of `dt` seconds in which those who go after somebody shoot at them, as on the street (feedback 197): every one who sees them
 * from close enough, or the others would come to stand beside them as for an arrest (feedback 367). Which of them shoot now.
 */
export function shoots(inside: ThisShop, at: Point, dt: number): Person[] {
  inside.shift.range = GUN.keeps;
  const now: Person[] = [];
  for (const p of inside.people) {
    if (!hasDuty(p)) continue;
    const { duty } = p;
    const free = duty.hunts > 0 && duty.hold <= 0 && p.down <= 0;
    if (!free || Math.hypot(p.a - at.a, p.b - at.b) > GUN.far || !inside.sees(p, at)) {
      duty.aims = 0;
      continue;
    }
    [duty.aims, duty.shot] = [duty.aims + dt, duty.shot - dt];
    if (duty.aims < GUN.draws || duty.shot > 0) continue;
    duty.shot = GUN.every * (0.8 + inside.rng.next() * 0.5);
    now.push(p);
  }
  return now;
}
/** Nobody shoots any more. */
export function lowers(inside: ThisShop) {
  if (inside.shift.range === 0) return;
  inside.shift.range = 0;
  for (const { duty } of inside.people) if (duty) duty.aims = 0;
}
/** Back to work, everybody. */
export function calm(inside: ThisShop) {
  lowers(inside);
  for (const p of inside.people) if (p.duty) p.duty.hunts = 0;
}
/** Those who go after somebody do not stand in each other. */
export function apart(inside: ThisShop) {
  const all = inside.people.filter((p) => p.duty && p.duty.hunts > 0 && p.down <= 0);
  const { grid, walls } = inside.room;
  all.forEach((p, n) => {
    for (const q of all.slice(0, n)) {
      const [da, db] = [p.a - q.a, p.b - q.b];
      const far = Math.hypot(da, db);
      if (far >= ELBOWS) continue;
      // Whoever stands on the same spot goes to the side that is theirs.
      const [ua, ub] = far > 0.01 ? [da / far, db / far] : [Math.cos(n), Math.sin(n)];
      const by = Math.min(0.06, ELBOWS - far);
      const [a, b] = [p.a + ua * by, p.b + ub * by];
      // The floor knows a wall by the half metre. Beside a door that is too coarse, and they went into the post (feedback 366).
      const side = { a: a + ua * SHOULDERS, b: b + ub * SHOULDERS };
      if (!hasRoom(walls, p, { a, b }, side)) continue;
      // With a wall right behind them they are in its half metre, and have to get out of that.
      const leans = walled(walls, p, { a: p.a - ua * 0.5, b: p.b - ub * 0.5 }, true);
      if (leans || grid.at(grid.col(a), grid.row(b)) !== 1) [p.a, p.b] = [a, b];
    }
  });
}
