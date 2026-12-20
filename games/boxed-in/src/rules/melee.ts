/**
 * Melee (plan S3). A swing is judged at once: every other token whose centre is inside the arc and
 * within reach is hit once and pushed away (walls stop the push). Flick is bare hands and always
 * available; Rulebook replaces it from the melee slot.
 */
import { GameError } from "@games/game";
import type { ShotTiming } from "@games/realtime";
import { dealDamage } from "./damage";
import { glidingAt, positionAt, shooterPose, shownTime } from "./lagcomp";
import { moveCircle } from "./movement";
import { KIND, type Scratch, SOUND, type State } from "./types";
import { MELEE, RULES } from "./weapons";
import { mapOf, pl, q3, segmentWallHit, wrapAngle } from "./world";

export function meleeSpec(kind: number) {
  return MELEE[kind - KIND.flick] ?? (MELEE[0] as (typeof MELEE)[number]);
}

/** Refuses (GameError) before anything changes when `seat` cannot swing now. */
export function checkSwing(state: State, seat: number, tick: number): void {
  const p = pl(state, seat);
  if (!p.alive) throw new GameError("You are out");
  if (p.gliding) throw new GameError("No swinging while gliding");
  if (tick < p.nextMelee) throw new GameError("Not ready");
}

/**
 * The swing itself. Call `checkSwing` first. Returns the seats hit. With `timing` (S4) it is judged
 * at the moment the swinger was shown: targets at their past positions, the swinger at the reported
 * pose when believable. The knock-back still moves the target from where it is now.
 */
export function swing(
  state: State,
  scratch: Scratch,
  seat: number,
  tick: number,
  timing: ShotTiming | null = null,
): number[] {
  const p = pl(state, seat);
  const spec = meleeSpec(p.melee);
  p.nextMelee = tick + spec.cooldown;
  // Swinging cancels a running heal; the bandage is kept. (The next inventory event syncs guests.)
  p.healAt = 0;
  const shown = timing ? shownTime(timing, tick) : null;
  const pose = shooterPose(state, scratch, seat, timing, tick);
  scratch.swings.push([seat, Math.round(pose.aim * 1000), tick, p.melee]);
  if (scratch.swings.length > 100) scratch.swings.shift();
  scratch.heard.push([
    tick,
    Math.round(pose.x * 32),
    Math.round(pose.y * 32),
    SOUND.swing,
    seat,
    Math.round(pose.aim * 1000),
  ]);
  const map = mapOf(state);
  const hit: number[] = [];
  state.players.forEach((o, i) => {
    if (i === seat || !o.alive) return;
    // Eligible as it was at the moment judged: a token that landed after it cannot be hit then.
    if (shown === null ? o.gliding : glidingAt(state, scratch, i, shown, tick)) return;
    const at = shown === null ? o : positionAt(state, scratch, i, shown, tick);
    const dx = at.x - pose.x;
    const dy = at.y - pose.y;
    const dist = Math.hypot(dx, dy);
    if (dist > spec.reach + RULES.tokenRadius) return;
    const off = dist < 1e-9 ? 0 : Math.abs(wrapAngle(Math.atan2(dy, dx) - pose.aim));
    if (off > spec.arc / 2) return;
    // A wall between the swinger and the position being judged (now, or rewound) stops the hit.
    if (segmentWallHit(map, pose.x, pose.y, at.x, at.y) !== null) return;
    dealDamage(state, i, spec.damage, seat, tick);
    hit.push(i);
    // Push away from the swinger (along the aim when exactly on top).
    const ux = dist < 1e-9 ? Math.cos(pose.aim) : dx / dist;
    const uy = dist < 1e-9 ? Math.sin(pose.aim) : dy / dist;
    const [nx, ny] = moveCircle(map, o.x, o.y, ux * spec.knockback, uy * spec.knockback);
    o.x = q3(nx);
    o.y = q3(ny);
  });
  return hit;
}
