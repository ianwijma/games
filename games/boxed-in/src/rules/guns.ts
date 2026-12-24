/**
 * Guns (plan S2): firing, projectiles, magazine and reload.
 *
 * A bullet is `[originX, originY, angle, bornTick, gun, owner]`. Its position is derived from its
 * age, so the saved state is tiny and exact: after `age` ticks it is `MUZZLE + speed * age / 30`
 * from the origin (the shooter's centre when it fired).
 *
 * Lag compensation (S4, see lagcomp.ts): `fireGun` takes the reported muzzle pose, the targets as
 * the shooter was shown them, and a `rewind` that flies each bullet through the targets of the
 * following ticks up to now (`sweepBullet` over spans of ages) before it flies normally.
 */
import type { Random } from "@games/game";
import type { Muzzle, ShotTiming } from "@games/realtime";
import { dealDamage, type Target } from "./damage";
import { rewindShot } from "./lagcomp";
import { type BulletRec, type Player, type Scratch, type State, TICK_RATE } from "./types";
import { GUNS, RULES } from "./weapons";
import {
  mapOf,
  pl,
  pointInPolygon,
  q3,
  segmentCircleHit,
  segmentWallHit,
  wrapAngle,
} from "./world";

function dirOf(a: number): [number, number] {
  return [Math.cos(a), Math.sin(a)];
}

/** Distance along the bullet's line at a given age. */
function travelled(gun: number, age: number): number {
  return RULES.muzzle + ((GUNS[gun]?.speed ?? 0) * age) / TICK_RATE;
}

/**
 * Resolves one span of a bullet's flight, from age `fromAge` to `toAge`, against `targets` and the
 * walls. Applies damage on a hit. Returns true when the bullet is spent (hit, wall, range, left the
 * board).
 */
export function sweepBullet(
  state: State,
  b: BulletRec,
  fromAge: number,
  toAge: number,
  targets: readonly Target[],
  tick: number,
): boolean {
  const spec = GUNS[b[4]];
  if (!spec) return true;
  const maxD = RULES.muzzle + spec.range;
  const d0 = travelled(b[4], fromAge);
  if (d0 >= maxD) return true;
  const d1 = Math.min(maxD, travelled(b[4], toAge));
  const [ux, uy] = dirOf(b[2]);
  const x0 = b[0] + ux * d0;
  const y0 = b[1] + uy * d0;
  const x1 = b[0] + ux * d1;
  const y1 = b[1] + uy * d1;
  const map = mapOf(state);
  const wallT = segmentWallHit(map, x0, y0, x1, y1);
  let best = wallT ?? Number.POSITIVE_INFINITY;
  let victim = -1;
  for (const t of targets) {
    if (t.seat === b[5]) continue;
    const h = segmentCircleHit(x0, y0, x1, y1, t.x, t.y, RULES.tokenRadius);
    if (h !== null && h < best) {
      best = h;
      victim = t.seat;
    }
  }
  if (victim >= 0) {
    dealDamage(state, victim, spec.damage, b[5], tick);
    return true;
  }
  if (wallT !== null) return true;
  if (d1 >= maxD) return true;
  return !pointInPolygon(map.outline, x1, y1);
}

/** Moves every bullet one tick (age = tick - born) and drops the spent ones. */
export function stepBullets(state: State, tick: number, targets: readonly Target[]): void {
  const keep: BulletRec[] = [];
  for (const b of state.bullets) {
    const age = tick - b[3];
    if (age < 1 || !sweepBullet(state, b, age - 1, age, targets, tick)) keep.push(b);
  }
  state.bullets = keep;
}

/**
 * Fires the active gun's shot (all pellets) from `from` (the shooter's centre and aim). Each pellet
 * first tries the segment from the centre to the muzzle against `targets` and walls (point blank);
 * the others become bullets in the state, oldest dropped past the cap. Returns every pellet fired.
 * Does not touch magazine or cooldown.
 */
export function fireGun(
  state: State,
  seat: number,
  gun: number,
  from: Muzzle,
  targets: readonly Target[],
  random: Random,
  tick: number,
  rewind?: { age: number; targetsAtAge(a: number): readonly Target[] },
): BulletRec[] {
  const spec = GUNS[gun];
  if (!spec) return [];
  const fired: BulletRec[] = [];
  for (let i = 0; i < spec.pellets; i++) {
    const angle = Math.round(wrapAngle(from.aim + (random.next() - 0.5) * spec.spread) * 1e4) / 1e4;
    const b: BulletRec = [q3(from.x), q3(from.y), angle, tick, gun, seat];
    fired.push(b);
    // Age -1 .. 0 is the muzzle segment: from the centre (d = 0) to the muzzle (d = MUZZLE).
    if (sweepMuzzle(state, b, targets, tick)) continue;
    // Lag compensation: it was born `age` ticks ago (fractional); fly it through the targets of
    // that time.
    let spent = false;
    if (rewind && rewind.age > 0) {
      b[3] = Math.round((tick - rewind.age) * 1000) / 1000;
      // One tick of flight at a time; the last piece ends exactly at now (live targets).
      for (let from = 0; !spent && from < rewind.age; ) {
        const to = Math.min(from + 1, rewind.age);
        spent = sweepBullet(state, b, from, to, rewind.targetsAtAge(to), tick);
        from = to;
      }
    }
    if (!spent) state.bullets.push(b);
  }
  while (state.bullets.length > RULES.maxBullets) state.bullets.shift();
  return fired;
}

function sweepMuzzle(
  state: State,
  b: BulletRec,
  targets: readonly Target[],
  tick: number,
): boolean {
  const spec = GUNS[b[4]];
  if (!spec) return true;
  const [ux, uy] = dirOf(b[2]);
  const x1 = b[0] + ux * RULES.muzzle;
  const y1 = b[1] + uy * RULES.muzzle;
  const wallT = segmentWallHit(mapOf(state), b[0], b[1], x1, y1);
  let best = wallT ?? Number.POSITIVE_INFINITY;
  let victim = -1;
  for (const t of targets) {
    if (t.seat === b[5]) continue;
    const h = segmentCircleHit(b[0], b[1], x1, y1, t.x, t.y, RULES.tokenRadius);
    if (h !== null && h < best) {
      best = h;
      victim = t.seat;
    }
  }
  if (victim >= 0) {
    dealDamage(state, victim, spec.damage, b[5], tick);
    return true;
  }
  return wallT !== null;
}

// -- magazine and reload -----------------------------------------------------

export function activeGun(p: Player): [number, number] | null {
  return p.guns[p.slot];
}

/** Whether a reload could start now. */
export function canReload(p: Player): boolean {
  const g = activeGun(p);
  const spec = g ? GUNS[g[0]] : undefined;
  return !!g && !!spec && p.reloadAt === 0 && g[1] < spec.magazine && p.ammo > 0;
}

export function startReload(p: Player, tick: number): void {
  const g = activeGun(p);
  const spec = g ? GUNS[g[0]] : undefined;
  if (spec) p.reloadAt = tick + spec.reloadTicks;
  // Reloading takes over from a running heal (the bandage is not used).
  p.healAt = 0;
}

/** Completes a due reload. Returns true when it did. */
export function finishReload(p: Player, tick: number): boolean {
  if (p.reloadAt === 0 || tick < p.reloadAt) return false;
  p.reloadAt = 0;
  const g = activeGun(p);
  const spec = g ? GUNS[g[0]] : undefined;
  if (g && spec) {
    const take = Math.min(spec.magazine - g[1], p.ammo);
    g[1] += take;
    p.ammo -= take;
  }
  return true;
}

/**
 * One tick of the trigger for one seat. Returns the pellets fired (empty when nothing happened);
 * `emit` is called for HUD-relevant inventory changes (auto reload start).
 */
export function triggerStep(
  state: State,
  seat: number,
  wantsFire: boolean,
  targets: readonly Target[],
  random: Random,
  tick: number,
  onInventory: () => void,
  shot: ShotTiming | null = null,
  scratch?: Scratch,
): BulletRec[] {
  const p = pl(state, seat);
  if (!wantsFire || !p.alive || p.gliding || p.reloadAt !== 0) return [];
  const g = activeGun(p);
  if (!g) return [];
  const spec = GUNS[g[0]];
  if (!spec) return [];
  if (g[1] <= 0) {
    if (p.ammo > 0) {
      startReload(p, tick);
      onInventory();
    }
    return [];
  }
  if (tick < p.nextFire) return [];
  // Shooting cancels a running heal; the bandage is kept.
  if (p.healAt !== 0) {
    p.healAt = 0;
    onInventory();
  }
  g[1] -= 1;
  p.nextFire = tick + spec.cooldown;
  // The shot's own timing (S4); without one (or a malformed one) it fires from current positions.
  const lag = shot && scratch ? rewindShot(state, scratch, seat, shot, tick) : null;
  if (lag) return fireGun(state, seat, g[0], lag.pose, lag.targets, random, tick, lag);
  return fireGun(state, seat, g[0], { x: p.x, y: p.y, aim: p.aim }, targets, random, tick);
}
