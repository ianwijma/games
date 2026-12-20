/**
 * Effect and token animation state (plan C9). Driven by the scene's fx events and snapshot changes,
 * timed from the motion sheet (art/motion.ts), honouring reduced motion. The renderer only reads
 * `poses` and `effects`; nothing here draws.
 *
 * `clear()` forgets everything, called when the round copy was replaced (frame.restored), so a
 * restored game plays no old animation.
 */

import { type Anim, type Key, MOTION, prefersReducedMotion } from "../art/motion";
import { GUN_IDS, MELEE_IDS, type WeaponId } from "../art/sprites";
import type {
  AnimEffect,
  AnimView,
  EffectKind,
  FxEvent,
  Ring,
  Scene,
  SceneToken,
  TokenPose,
} from "./types";

const MAX_SEATS = 20;
const MAX_EFFECTS = 160;
const MAX_RINGS = 24;
const WALK_SPEED = 4;
const DEG = Math.PI / 180;
/** Below this speed (units a second) a token counts as standing. */
const MOVING = 0.6;

/** Weapon id by kind code: guns 0..4, melee 5..6. */
export const WEAPON_BY_KIND: readonly WeaponId[] = [...GUN_IDS, ...MELEE_IDS];

// -- easing and tracks -------------------------------------------------------

type Bezier = readonly [number, number, number, number];
const NAMED: Record<string, Bezier> = {
  linear: [0, 0, 1, 1],
  ease: [0.25, 0.1, 0.25, 1],
  "ease-in": [0.42, 0, 1, 1],
  "ease-out": [0, 0, 0.58, 1],
  "ease-in-out": [0.42, 0, 0.58, 1],
};
const parsed = new Map<string, Bezier>();

function bezierOf(name: string): Bezier {
  const hit = NAMED[name] ?? parsed.get(name);
  if (hit) return hit;
  const m = /cubic-bezier\(([^)]+)\)/.exec(name);
  const v = m?.[1]?.split(",").map(Number) ?? [0, 0, 1, 1];
  const b: Bezier = [v[0] ?? 0, v[1] ?? 0, v[2] ?? 1, v[3] ?? 1];
  parsed.set(name, b);
  return b;
}

/** CSS timing function: progress 0..1 in, eased 0..1 out. */
export function ease(name: string, t: number): number {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  const [x1, y1, x2, y2] = bezierOf(name);
  if (x1 === y1 && x2 === y2) return t;
  const cx = 3 * x1;
  const bx = 3 * (x2 - x1) - cx;
  const ax = 1 - cx - bx;
  const cy = 3 * y1;
  const by = 3 * (y2 - y1) - cy;
  const ay = 1 - cy - by;
  let s = t;
  for (let i = 0; i < 6; i++) {
    const x = ((ax * s + bx) * s + cx) * s - t;
    const d = (3 * ax * s + 2 * bx) * s + cx;
    if (Math.abs(x) < 1e-5 || Math.abs(d) < 1e-6) break;
    s -= x / d;
  }
  s = Math.min(1, Math.max(0, s));
  return ((ay * s + by) * s + cy) * s;
}

type Prop = "x" | "y" | "rot" | "scale" | "scaleX" | "alpha";

/**
 * Value of `prop` at `at` (0..1) on a keyframe track. A key that omits the property carries the
 * previous value forward; before the first and after the last key the nearest value holds.
 */
export function sample(
  keys: readonly Key[] | undefined,
  at: number,
  prop: Prop,
  easing: string,
): number | undefined {
  if (!keys) return undefined;
  let prev: Key | null = null;
  let next: Key | null = null;
  for (const k of keys) {
    if (k[prop] === undefined) continue;
    if (k.at <= at) prev = k;
    else {
      next = k;
      break;
    }
  }
  if (!prev) return next ? next[prop] : undefined;
  if (!next) return prev[prop];
  const span = next.at - prev.at;
  const f = span <= 0 ? 1 : ease(easing, (at - prev.at) / span);
  const a = prev[prop] as number;
  const b = next[prop] as number;
  return a + (b - a) * f;
}

const val = (v: number | undefined, d: number): number => (v === undefined ? d : v);

/** The animation to play: `reduced` when asked for and given, else `full`. */
function pick(m: { full: Anim; reduced: Anim | null }, reduced: boolean): Anim | null {
  return reduced ? m.reduced : m.full;
}

// -- state -------------------------------------------------------------------

function newPose(): TokenPose {
  return {
    rot: 0,
    hop: 0,
    shakeX: 0,
    gunRot: 0,
    gunBob: 0,
    gunKick: 0,
    gunShake: 0,
    gunDip: 0,
    healGlow: 0,
    push: 0,
    walk: 0,
    flash: 0,
    flashRed: false,
    swing: false,
    swingKind: 5,
    swingRot: 0,
    swingAlpha: 0,
    koT: -1,
    frontScaleX: 1,
    frontAlpha: 1,
    backScaleX: 0,
    backAlpha: 0,
    backScale: 1,
    glide: false,
    riderScale: 1,
    riderLift: 0,
    shadowX: 0,
    shadowY: 0,
    shadowScale: 1,
    shadowAlpha: 0,
  };
}

interface SeatState {
  hasLast: boolean;
  lastX: number;
  lastY: number;
  speed: number;
  phase: number;
  walk: number;
  step: number;
  dustAt: number;
  shotAt: number;
  shotKind: number;
  swingAt: number;
  swingKind: number;
  hitAt: number;
  koAt: number;
  glideAt: number;
  wasGliding: boolean;
  hopAt: number;
}

function newSeat(): SeatState {
  return {
    hasLast: false,
    lastX: 0,
    lastY: 0,
    speed: 0,
    phase: 0,
    walk: 0,
    step: 0,
    dustAt: 0,
    shotAt: -1e9,
    shotKind: 0,
    swingAt: -1e9,
    swingKind: 5,
    hitAt: -1e9,
    koAt: -1,
    glideAt: -1,
    wasGliding: false,
    hopAt: -1e9,
  };
}

function newEffect(): AnimEffect {
  return {
    kind: "flash",
    start: 0,
    ms: 0,
    x: 0,
    y: 0,
    angle: 0,
    n: 0,
    len: 0,
    seat: 0,
    alpha: 0,
    scale: 1,
    scaleX: 1,
    rot: 0,
    ox: 0,
    oy: 0,
    alpha2: 0,
    scaleX2: 1,
  };
}

export interface Animator extends AnimView {
  /**
   * Advance to `now` with this frame's scene: reacts to `scene.events`, may append `step` events to
   * it, refreshes every pose and effect.
   */
  update(scene: Scene, now: number): void;
  /** A heard-not-seen ring (also with sound off). */
  addRing(ring: Ring, now: number): void;
  /** Forget everything: a restored game plays no old animation. */
  clear(): void;
  setReducedMotion(reduced: boolean): void;
}

export function createAnimator(options: { reducedMotion?: boolean } = {}): Animator {
  let reduced = options.reducedMotion ?? prefersReducedMotion();
  let lastNow = -1;
  const poses: TokenPose[] = Array.from({ length: MAX_SEATS }, newPose);
  const seats: SeatState[] = Array.from({ length: MAX_SEATS }, newSeat);
  const active: AnimEffect[] = [];
  const free: AnimEffect[] = [];
  let rings = 0;

  function spawn(
    kind: EffectKind,
    now: number,
    ms: number,
    x: number,
    y: number,
  ): AnimEffect | null {
    if (active.length >= MAX_EFFECTS) return null;
    const e = free.pop() ?? newEffect();
    e.kind = kind;
    e.start = now;
    e.ms = ms;
    e.x = x;
    e.y = y;
    e.angle = 0;
    e.n = 0;
    e.len = 0;
    e.seat = 0;
    e.alpha = 0;
    e.scale = 1;
    e.scaleX = 1;
    e.rot = 0;
    e.ox = 0;
    e.oy = 0;
    e.alpha2 = 0;
    e.scaleX2 = 1;
    active.push(e);
    if (kind === "ring") rings++;
    return e;
  }

  const seatOf = (i: number): SeatState | undefined => seats[i];

  function onEvent(ev: FxEvent, now: number): void {
    const s = seatOf(ev.seat);
    switch (ev.kind) {
      case "shot": {
        if (s) {
          s.shotAt = now;
          s.shotKind = ev.value;
        }
        if (!ev.seen) return;
        const id = WEAPON_BY_KIND[ev.value] ?? "pea-pistol";
        const fl = MOTION.muzzleFlash[id as keyof typeof MOTION.muzzleFlash];
        if (typeof fl === "object" && "ms" in fl) {
          const e = spawn("flash", now, reduced ? 60 : fl.ms, ev.x, ev.y);
          if (e) {
            e.angle = ev.angle;
            e.n = ev.value;
            e.seat = ev.seat;
          }
        }
        if (ev.value === 2) {
          const bm = pick(MOTION.scatterPellets, reduced) ?? MOTION.scatterPellets.full;
          const e = spawn("burst", now, bm.ms, ev.x, ev.y);
          if (e) {
            e.angle = ev.angle;
            e.n = ev.value;
          }
        }
        const tr = MOTION.tracerLife.byGun[id as keyof typeof MOTION.tracerLife.byGun];
        if (tr) {
          const e = spawn("tracer", now, tr.ms, ev.x, ev.y);
          if (e) {
            e.angle = ev.angle;
            e.len = tr.length;
            e.n = ev.value;
          }
        }
        return;
      }
      case "swing":
        if (s) {
          s.swingAt = now;
          s.swingKind = ev.value;
        }
        return;
      case "hit": {
        if (s) s.hitAt = now;
        if (!ev.seen) return;
        const m = pick(MOTION.hitFlash, reduced) ?? MOTION.hitFlash.full;
        const num = spawn("number", now, m.ms, ev.x, ev.y);
        if (num) num.n = Math.round(ev.value);
        if (!reduced) spawn("spark", now, MOTION.hitFlash.full.ms * 0.3, ev.x, ev.y);
        return;
      }
      case "ko":
        if (s) s.koAt = now;
        if (ev.seen) {
          const m = pick(MOTION.knockOutFlip, reduced) ?? MOTION.knockOutFlip.full;
          const e = spawn("dropcard", now, m.ms * (reduced ? 1 : 1.3), ev.x, ev.y);
          if (e) e.angle = ev.angle;
        }
        return;
      case "pickup": {
        if (!ev.seen) return;
        const m = pick(MOTION.pickupFlip, reduced) ?? MOTION.pickupFlip.full;
        const e = spawn("pickup", now, m.ms, ev.x, ev.y);
        if (e) e.n = ev.value;
        return;
      }
      case "hop": {
        if (s) s.hopAt = now;
        if (!ev.seen) return;
        const m = pick(MOTION.hopOff, reduced) ?? MOTION.hopOff.full;
        const e = spawn("hopcard", now, reduced ? m.ms : 600, ev.x, ev.y);
        if (e) e.angle = ev.angle;
        return;
      }
      default:
        return;
    }
  }

  function poseToken(
    t: SceneToken,
    p: TokenPose,
    s: SeatState,
    now: number,
    dt: number,
    scene: Scene,
  ): void {
    // Speed from the shown positions; a jump is a teleport (reappearing, host change), not speed.
    if (s.hasLast && dt > 0) {
      const d = Math.hypot(t.x - s.lastX, t.y - s.lastY);
      const v = d > 3 ? 0 : (d / dt) * 1000;
      s.speed += (v - s.speed) * Math.min(1, dt / 120);
    } else {
      s.speed = 0;
    }
    s.hasLast = true;
    s.lastX = t.x;
    s.lastY = t.y;
    const moving = t.alive && !t.gliding && s.speed > MOVING;
    const cycleMs = 700 * Math.min(2, Math.max(0.5, WALK_SPEED / Math.max(s.speed, 1)));
    if (moving) s.phase = (s.phase + dt / cycleMs) % 1000;
    s.walk += ((moving ? 1 : 0) - s.walk) * Math.min(1, dt / 120);
    p.walk = s.walk;

    // Walk wobble and gun sway: still in reduced motion.
    const frac = s.phase % 1;
    const wob = reduced ? null : MOTION.walkWobble.full;
    p.rot = wob ? val(sample(wob.tracks.body, frac, "rot", wob.easing), 0) * DEG * s.walk : 0;
    p.hop = wob ? val(sample(wob.tracks.body, frac, "y", wob.easing), 0) * s.walk : 0;
    const sway = pick(MOTION.gunSway, reduced);
    p.gunRot = sway ? val(sample(sway.tracks.gun, frac, "rot", sway.easing), 0) * DEG * s.walk : 0;
    p.gunBob = sway ? val(sample(sway.tracks.bob, frac, "y", sway.easing), 0) * s.walk : 0;

    // A footstep on every half cycle.
    const stepIdx = Math.floor(s.phase * 2);
    if (moving && stepIdx !== s.step) {
      scene.events.push({
        kind: "step",
        seat: t.seat,
        x: t.x,
        y: t.y,
        angle: t.aim,
        value: 0,
        seen: true,
        own: t.self,
        local: false,
      });
    }
    s.step = stepIdx;
    if (moving && !reduced && now - s.dustAt >= 233) {
      s.dustAt = now;
      const e = spawn("dust", now, 400, t.x, t.y);
      if (e) e.angle = t.aim;
    }

    // Recoil of the last shot.
    p.gunKick = 0;
    p.push = 0;
    const age = now - s.shotAt;
    const rid = WEAPON_BY_KIND[s.shotKind] ?? "pea-pistol";
    const rc = MOTION.recoil[rid];
    if (age >= 0 && age < rc.ms) {
      if (reduced) {
        if (age < 60) p.gunKick = rc.kick * 0.5 * (1 - age / 60);
      } else {
        const u = age / rc.ms;
        const f = u < 0.06 ? u / 0.06 : u < 0.3 ? 1 - (u - 0.06) / 0.24 : 0;
        p.gunKick = rc.kick * f;
        p.push = rc.push * f;
      }
    }

    // Reloading: the gun jitters and dips while the flag is on (deterministic from the clock).
    const rs = MOTION.reloadShake;
    p.gunShake = 0;
    p.gunDip = 0;
    if (t.alive && t.reloading) {
      const sec = now / 1000;
      const jolt = Math.sin(sec * rs.hz * Math.PI * 2);
      const burst = 0.55 + 0.45 * Math.sin(sec * rs.burstHz * Math.PI * 2);
      p.gunShake = reduced ? 0 : jolt * burst * rs.rotDeg * DEG;
      p.gunDip = reduced ? rs.dip : -jolt * burst * rs.dip;
    }

    // Healing: a green glow that pulses (steady in reduced motion).
    const hg = MOTION.healGlow;
    p.healGlow = 0;
    if (t.alive && t.healing) {
      p.healGlow = reduced
        ? hg.steady
        : hg.min + (hg.max - hg.min) * (0.5 + 0.5 * Math.sin((now / 1000) * hg.hz * Math.PI * 2));
    }

    // Melee swing.
    p.swing = false;
    const sa = now - s.swingAt;
    const mid = WEAPON_BY_KIND[s.swingKind] ?? "flick";
    const ms = MOTION.recoil[mid];
    if (sa >= 0 && ms.arc !== undefined) {
      const arc = ms.arc * DEG;
      if (reduced) {
        if (sa < 120 + 80) {
          p.swing = true;
          p.swingKind = s.swingKind;
          p.swingRot = arc / 2;
          p.swingAlpha = sa < 120 ? 1 : 1 - (sa - 120) / 80;
        }
      } else if (sa < ms.ms) {
        const u = sa / ms.ms;
        const wind = ms.windup ?? 0.2;
        let a: number;
        if (u < wind) a = (-arc / 2) * ease(ms.easing, u / wind);
        else if (u < 0.6) a = -arc / 2 + arc * ease(ms.easing, (u - wind) / (0.6 - wind));
        else a = (arc / 2) * (1 - ease("ease-out", (u - 0.6) / 0.4));
        p.swing = true;
        p.swingKind = s.swingKind;
        p.swingRot = a;
        p.swingAlpha = 1;
      }
    }

    // Hit flash and shake.
    p.flash = 0;
    p.shakeX = 0;
    p.flashRed = reduced;
    const ha = now - s.hitAt;
    const hm = pick(MOTION.hitFlash, reduced);
    if (hm && ha >= 0 && ha < hm.ms) {
      const u = ha / hm.ms;
      p.flash = val(sample(hm.tracks.flash, u, "alpha", hm.easing), 0);
      p.shakeX = val(sample(hm.tracks.shake, u, "x", hm.easing), 0);
    }

    // Knock-out flip: the front fades to the dark card back.
    if (t.alive) {
      p.koT = -1;
      s.koAt = -1;
      p.frontScaleX = 1;
      p.frontAlpha = 1;
      p.backAlpha = 0;
    } else {
      const km = pick(MOTION.knockOutFlip, reduced) ?? MOTION.knockOutFlip.full;
      const u = s.koAt < 0 ? 1 : Math.min(1, (now - s.koAt) / km.ms);
      p.koT = u;
      p.frontScaleX = val(sample(km.tracks.front, u, "scaleX", km.easing), 1);
      p.frontAlpha = val(sample(km.tracks.front, u, "alpha", km.easing), 1);
      p.backScaleX = val(sample(km.tracks.back, u, "scaleX", km.easing), 1);
      p.backAlpha = val(sample(km.tracks.back, u, "alpha", km.easing), 1);
      p.backScale = val(sample(km.tracks.back, u, "scale", km.easing), 0.92);
      if (u >= 1) {
        p.frontAlpha = 0;
        p.backAlpha = 1;
        p.backScaleX = 1;
        p.backScale = 0.92;
      }
    }

    // Gliding on a card, and hopping off it.
    p.glide = false;
    p.riderScale = 1;
    p.riderLift = 0;
    p.shadowAlpha = 0;
    if (t.gliding) {
      if (!s.wasGliding) s.glideAt = now;
      const gm = pick(MOTION.dropInGlide, reduced) ?? MOTION.dropInGlide.full;
      const u = Math.min(1, (now - s.glideAt) / gm.ms);
      p.glide = true;
      p.riderScale = val(sample(gm.tracks.rider, u, "scale", gm.easing), 1.25);
      p.riderLift = val(sample(gm.tracks.rider, u, "y", gm.easing), 0);
      p.shadowX = val(sample(gm.tracks.shadow, u, "x", gm.easing), 0.35);
      p.shadowY = val(sample(gm.tracks.shadow, u, "y", gm.easing), 0.5);
      p.shadowScale = val(sample(gm.tracks.shadow, u, "scale", gm.easing), 0.8);
      p.shadowAlpha = val(sample(gm.tracks.shadow, u, "alpha", gm.easing), 0.25);
    } else {
      const hm2 = pick(MOTION.hopOff, reduced) ?? MOTION.hopOff.full;
      const hu = (now - s.hopAt) / hm2.ms;
      if (hu >= 0 && hu < 1) {
        p.riderScale = val(sample(hm2.tracks.rider, hu, "scale", hm2.easing), 1);
        p.riderLift = val(sample(hm2.tracks.rider, hu, "y", hm2.easing), 0);
      }
    }
    s.wasGliding = t.gliding;
  }

  function stepEffect(e: AnimEffect, now: number): void {
    const u = Math.min(1, Math.max(0, (now - e.start) / e.ms));
    switch (e.kind) {
      case "flash": {
        if (reduced) {
          e.scale = 0.6;
          e.alpha = 1 - u;
          e.rot = 0;
          return;
        }
        const k = MOTION.muzzleFlash;
        e.scale = val(sample(k.keys, u, "scale", k.easing), 1);
        e.alpha = val(sample(k.keys, u, "alpha", k.easing), 0);
        e.rot = val(sample(k.keys, u, "rot", k.easing), 0) * DEG;
        return;
      }
      case "burst": {
        const m = pick(MOTION.scatterPellets, reduced) ?? MOTION.scatterPellets.full;
        e.ox = val(sample(m.tracks.pellet, u, "x", m.easing), 0);
        e.scale = val(sample(m.tracks.pellet, u, "scale", m.easing), 1);
        e.alpha = val(sample(m.tracks.pellet, u, "alpha", m.easing), 0);
        return;
      }
      case "tracer": {
        const k = MOTION.tracerLife;
        e.alpha = val(sample(k.keys, u, "alpha", k.easing), 0);
        return;
      }
      case "spark": {
        const m = MOTION.hitFlash.full;
        e.scale = val(sample(m.tracks.spark, u, "scale", m.easing), 1);
        e.alpha = val(sample(m.tracks.spark, u, "alpha", m.easing), 0);
        return;
      }
      case "number": {
        const m = pick(MOTION.hitFlash, reduced) ?? MOTION.hitFlash.full;
        e.oy = val(sample(m.tracks.number, u, "y", m.easing), 0);
        e.alpha = val(sample(m.tracks.number, u, "alpha", m.easing), 0);
        return;
      }
      case "ring": {
        const m = pick(MOTION.heardRing, reduced) ?? MOTION.heardRing.full;
        e.scale = val(sample(m.tracks.ring, u, "scale", m.easing), 1);
        e.alpha = val(sample(m.tracks.ring, u, "alpha", m.easing), 0);
        return;
      }
      case "pickup": {
        const m = pick(MOTION.pickupFlip, reduced) ?? MOTION.pickupFlip.full;
        e.alpha = val(sample(m.tracks.back, u, "alpha", m.easing), 0);
        e.scaleX = val(sample(m.tracks.back, u, "scaleX", m.easing), 1);
        e.scale = val(sample(m.tracks.back, u, "scale", m.easing), 1);
        e.alpha2 = val(sample(m.tracks.face, u, "alpha", m.easing), 0);
        e.scaleX2 = val(sample(m.tracks.face, u, "scaleX", m.easing), 1);
        if (!reduced)
          e.scale = Math.max(e.scale, val(sample(m.tracks.face, u, "scale", m.easing), 1));
        return;
      }
      case "dropcard": {
        const m = pick(MOTION.knockOutFlip, reduced) ?? MOTION.knockOutFlip.full;
        const ku = Math.min(1, ((now - e.start) / e.ms) * 1.3);
        e.ox = val(sample(m.tracks.loot, ku, "x", m.easing), 0.87);
        e.oy = val(sample(m.tracks.loot, ku, "y", m.easing), 0);
        e.rot = val(sample(m.tracks.loot, ku, "rot", m.easing), 12) * DEG;
        e.alpha =
          val(sample(m.tracks.loot, ku, "alpha", m.easing), 1) *
          (u > 0.75 ? 1 - (u - 0.75) / 0.25 : 1);
        return;
      }
      case "hopcard": {
        const m = pick(MOTION.hopOff, reduced) ?? MOTION.hopOff.full;
        e.ox = val(sample(m.tracks.card, u, "x", m.easing), 0);
        e.rot = val(sample(m.tracks.card, u, "rot", m.easing), 0) * DEG;
        e.alpha = val(sample(m.tracks.card, u, "alpha", m.easing), 1);
        return;
      }
      case "dust": {
        const m = MOTION.walkWobble.full;
        e.ox = val(sample(m.tracks.dust, u, "x", "ease-out"), 0);
        e.scale = val(sample(m.tracks.dust, u, "scale", "ease-out"), 1);
        e.alpha = val(sample(m.tracks.dust, u, "alpha", "ease-out"), 0);
        return;
      }
    }
  }

  const api: Animator = {
    poses,
    effects: active,
    get reduced() {
      return reduced;
    },
    update(scene, now) {
      const dt = lastNow < 0 ? 0 : Math.min(100, Math.max(0, now - lastNow));
      lastNow = now;
      // Events first; steps appended below must not be handled here again.
      const n = scene.events.length;
      for (let i = 0; i < n; i++) onEvent(scene.events[i] as FxEvent, now);
      let seenMask = 0;
      for (let i = 0; i < scene.tokens.length; i++) {
        const t = scene.tokens[i] as SceneToken;
        const s = seats[t.seat];
        const p = poses[t.seat];
        if (!s || !p) continue;
        seenMask |= 1 << t.seat;
        poseToken(t, p, s, now, dt, scene);
      }
      for (let i = 0; i < MAX_SEATS; i++) {
        if (!(seenMask & (1 << i))) (seats[i] as SeatState).hasLast = false;
      }
      for (let i = active.length - 1; i >= 0; i--) {
        const e = active[i] as AnimEffect;
        if (now - e.start >= e.ms) {
          if (e.kind === "ring") rings--;
          active[i] = active[active.length - 1] as AnimEffect;
          active.pop();
          free.push(e);
        } else {
          stepEffect(e, now);
        }
      }
    },
    addRing(ring, now) {
      if (rings >= MAX_RINGS) return;
      const m = pick(MOTION.heardRing, reduced) ?? MOTION.heardRing.full;
      const e = spawn("ring", now, m.ms, ring.x, ring.y);
      if (!e) return;
      e.angle = ring.angle;
      e.len = ring.strength;
      const r = MOTION.heardRing.radiusTw;
      e.n = r.near + (r.far - r.near) * ring.strength;
      stepEffect(e, now);
    },
    clear() {
      while (active.length) free.push(active.pop() as AnimEffect);
      rings = 0;
      for (let i = 0; i < MAX_SEATS; i++) {
        seats[i] = newSeat();
        poses[i] = newPose();
      }
      lastNow = -1;
    },
    setReducedMotion(r) {
      reduced = r;
    },
  };
  return api;
}
