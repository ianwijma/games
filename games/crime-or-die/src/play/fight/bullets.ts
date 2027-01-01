/**
 * The bullets of somebody who fights: for every weapon how many they have, with one pocket for those that use the same ones. What they came in
 * with, a gun they get, a box, and the cheat with which nothing runs out. What is in their hands is in `fight.ts`. No screen.
 */
import { ARMS, NONE, armOf, mostFor, numberOfArm, sharesWith, takesBullets, type ArmId, type Gear } from "../../people/arms";
import type { Fight } from "../fight";



  /** What they came in with, after a reload. */
  export function wear(fight: Fight, gear: Gear) {
    // Nobody carries the cannon of a tank, whatever they came in with.
    fight.bullets = ARMS.map((a, n) => (a.mounted ? NONE : (gear[n] ?? NONE)));
    ARMS.forEach((_, n) => {
      if (fight.has(n)) fight.put(n, pocket(fight, n));
    });
    if (!fight.has(fight.armed)) fight.armed = 0;
  }
  /** The bullets they have for this weapon, also when they only have another one that uses those. */
  function pocket(fight: Fight, number: number): number {
    return Math.max(0, ...sharesWith(number).map((n) => fight.bullets[n] ?? NONE));
  }
  /** So many are left, for this weapon and for all of theirs that use the same ones. */
  export function put(fight: Fight, number: number, left: number) {
    for (const n of sharesWith(number)) if (n === number || fight.has(n)) fight.bullets[n] = left;
  }
  export function never(fight: Fight, on: boolean) {
    fight.endless = on;
    if (!on) return;
    const { carry } = fight.me.town;
    fight.bullets = fight.bullets.map((left, n) => (left < 0 ? left : mostFor(n, carry)));
  }
  /**
   * Bullets for a gun, up to what they can carry. False when there is no room for a single one. A gun that is new to them
   * they get anyway.
   */
  function load(fight: Fight, number: number): boolean {
    const { gun } = armOf(number);
    const now = pocket(fight, number);
    const most = mostFor(number, fight.me.town.carry);
    if (!gun || (fight.has(number) && now >= most)) return false;
    fight.put(number, Math.min(most, now + gun.box));
    return true;
  }
  /** They get a gun, with bullets. When they had fists or a bat in their hands, it goes there. */
  export function give(fight: Fight, id: ArmId): boolean {
    const number = numberOfArm(id);
    const fresh = !fight.has(number);
    if (!load(fight, number)) return false;
    if (fresh && !fight.arm.gun) fight.take(number);
    return true;
  }
  /** A box of bullets: some for every gun they have, and once for those that share. */
  export function refill(fight: Fight): boolean {
    const own = ARMS.flatMap((a, n) => (takesBullets(a.gun) && fight.has(n) ? [n] : []));
    const first = own.filter((n) => own.find((o) => sharesWith(n).includes(o)) === n);
    return first.map((n) => load(fight, n)).some((done) => done);
  }
