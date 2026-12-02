/** Taking and dealing damage. Health and armour travel in the snapshot, not in events. */
import { rulesOf } from "./config";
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
 * damage actually taken as dealt. Returns the amount taken.
 */
export function dealDamage(state: State, victim: number, raw: number, attacker: number): number {
  const v = pl(state, victim);
  if (!v.alive || v.gliding) return 0;
  const reduction = ARMOUR_REDUCTION[v.armour] ?? 0;
  // The room's damage setting scales weapons and melee (not the lid, which does not come here).
  const amount = Math.max(1, Math.round(raw * rulesOf(state).dmg * (1 - reduction)));
  const taken = Math.min(amount, Math.max(0, v.hp));
  v.hp = q4(v.hp - amount);
  if (attacker >= 0 && attacker !== victim) {
    const a = pl(state, attacker);
    a.dealt = q4(a.dealt + taken);
  }
  return taken;
}
