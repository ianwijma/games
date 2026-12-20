/** Taking and dealing damage. Health and armour travel in the snapshot, not in events. */
import { ASSIST_TICKS, rulesOf } from "./config";
import type { State } from "./types";
import { ARMOUR_REDUCTION } from "./weapons";
import { pl, q4 } from "./world";

/** A position to test a shot against; S4 passes rewound ones. */
export interface Target {
  seat: number;
  x: number;
  y: number;
}

/** Targets at their current positions: alive and not gliding. */
export function currentTargets(state: State): Target[] {
  const out: Target[] = [];
  state.players.forEach((p, seat) => {
    if (p.alive && !p.gliding) out.push({ seat, x: p.x, y: p.y });
  });
  return out;
}

/**
 * Applies weapon damage (armour reduces it, at least 1) from `attacker` to `victim`. Counts the
 * damage actually taken as dealt. A hit by another seat is remembered in the victim's `hitBy`; the
 * hit that takes the victim from above 0 to 0 or below is a knock-out for the attacker, and every
 * other seat that hit the victim within `ASSIST_TICKS` gets an assist. Returns the amount taken.
 */
export function dealDamage(
  state: State,
  victim: number,
  raw: number,
  attacker: number,
  tick: number,
): number {
  const v = pl(state, victim);
  if (!v.alive || v.gliding) return 0;
  const before = v.hp;
  const reduction = ARMOUR_REDUCTION[v.armour] ?? 0;
  // The room's damage setting scales weapons and melee (not the lid, which does not come here).
  const amount = Math.max(1, Math.round(raw * rulesOf(state).dmg * (1 - reduction)));
  const taken = Math.min(amount, Math.max(0, v.hp));
  v.hp = q4(v.hp - amount);
  if (attacker >= 0 && attacker !== victim) {
    const a = pl(state, attacker);
    a.dealt = q4(a.dealt + taken);
    // One entry per attacker, newest hit; older ones than the window can no longer count.
    v.hitBy = v.hitBy.filter(([seat, at]) => seat !== attacker && tick - at <= ASSIST_TICKS);
    v.hitBy.push([attacker, tick]);
    if (before > 0 && v.hp <= 0) {
      a.kos += 1;
      v.koAt = Math.max(1, tick); // 0 would read as "still alive"
      creditAssists(state, victim, tick, attacker);
    }
  }
  return taken;
}

/**
 * Gives an assist to each seat that hit `victim` within `ASSIST_TICKS` before `tick`, except
 * `killer`. With `killer` -1 (the lid took the last health) the seat that hit the victim last in
 * that window gets the knock-out instead, and is not also given an assist.
 */
export function creditAssists(state: State, victim: number, tick: number, killer: number): void {
  const recent = pl(state, victim).hitBy.filter(([, at]) => tick - at <= ASSIST_TICKS);
  let ko = killer;
  if (killer < 0) {
    let newest = -Infinity;
    for (const [seat, at] of recent) {
      if (at >= newest) {
        newest = at;
        ko = seat;
      }
    }
    if (ko >= 0) pl(state, ko).kos += 1;
  }
  for (const [seat] of recent) if (seat !== ko) pl(state, seat).assists += 1;
}
