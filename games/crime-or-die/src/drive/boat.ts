/**
 * How a boat goes over the water (row 467). The engine pushes at the stern and that is what steers it, the hull holds on to the
 * water sideways much more than forwards, a light one climbs on top of its own wave and flies off those of others. It answers
 * at once, as in an arcade: that is what the owner chose. Every kind has a hull of its own, so they do not all feel the same.
 * Where the numbers come from: docs/crime-or-die/research/52-boats-that-move.md. Always the same steps, no screen, no dice.
 */
import { type Boost, type Car, type Steering, turnTo } from "./car";
import { DRIVES } from "./vehicles/drives";
import type { Vehicle } from "./vehicles/kind";

const [G, WATER] = [9.81, 1025] as const;
const { abs, atan2, cos, exp, hypot, max, min, PI, sign, sin, sqrt } = Math;
const clamp = (v: number, lo: number, hi: number) => min(hi, max(lo, v));

export interface Hull {
  /** Metres of it in the water, and how deep. */
  line: number;
  draft: number;
  /** The push of its engine in newtons, standing still and at full speed. */
  push: number;
  drag: number;
  /** A light one gets on top of the water when it goes fast. The others always lie in it. */
  planes: boolean;
  /** Resistance while a light one still lies in the water, per (m/s)². */
  heavy: number;
  /** Square metres below the engine that steer as a rudder, and square metres of its side in the wind. */
  skeg: number;
  sail: number;
  /** Metres that its wake is high, at its highest. */
  wake: number;
  /** How tightly it can turn, and how soon it does what somebody asks. The Splashback is 1. */
  tight: number;
  soon: number;
  /** Which part of a wave it feels. A long and narrow bow cuts through them. */
  cuts?: number;
  /** A pump instead of a propeller: without gas there is hardly anything that steers. */
  jet?: boolean;
  /** Seconds in the air at nearly full speed until the wind gets below it, and it goes over backwards. */
  blows?: number;
}
/** One that never planes. `pull`: metres per second that it gets faster every second. */
const deep = (
  mass: number,
  line: number,
  draft: number,
  pull: number,
  [sail, wake, tight, soon]: readonly [number, number, number, number],
): Hull => {
  const push = (mass * pull) / FEEL.quick;
  const skeg = line * draft * 0.02;
  return {
    ...{ line, draft, push, drag: push * 0.45, planes: false, heavy: 0, skeg },
    ...{ sail, wake, tight, soon },
  };
};

/** What makes this an arcade, compared with a real boat: that is 1 everywhere, and `helps` 0. */
const FEEL = {
  /** How soon it goes fast: push and resistance together, so its top speed stays. And how far it glides. */
  quick: 3.2,
  glide: 0.42,
  /** How hard it holds on to the water sideways, how hard it steers, and the most it leans on the water in a turn, in m/s². */
  grip: 4,
  bite: 2,
  most: 24,
  /** From 0 to 1: how much it turns by itself to where somebody points. */
  helps: 0.8,
  waves: 1.25,
  /** Seconds until the engine does what somebody asks. */
  lag: 0.08,
  /** The fastest it turns, in radians per second, and how many seconds whoever steers looks ahead. */
  turns: 2.1,
  ahead: 0.12,
} as const;

/** By the name of the vehicle. */
const HULLS: Record<string, Hull> = {
  bobber: {
    ...{ line: 4.1, draft: 0.26, push: 1500, drag: 760, planes: true, heavy: 16 },
    ...{ skeg: 0.03, sail: 2, wake: 0.12, tight: 1.25, soon: 1.3 },
  },
  splashback: {
    ...{ line: 5.9, draft: 0.4, push: 7200, drag: 4400, planes: true, heavy: 42 },
    ...{ skeg: 0.05, sail: 6, wake: 0.28, tight: 1, soon: 1 },
  },
  aquaholic: {
    ...{ line: 7.4, draft: 0.55, push: 14500, drag: 9900, planes: true, heavy: 110 },
    ...{ skeg: 0.1, sail: 16, wake: 0.5, tight: 0.62, soon: 0.5 },
  },
  "patrol-boat": {
    ...{ line: 6.7, draft: 0.42, push: 11000, drag: 6300, planes: true, heavy: 52 },
    ...{ skeg: 0.065, sail: 8, wake: 0.32, tight: 1, soon: 0.9 },
  },
  // Boats that race (row 470). Two narrow hulls with air between them, a long bow that cuts through waves, and two with a pump.
  "tunnel-vision": {
    ...{ line: 4.6, draft: 0.2, push: 3700, drag: 1750, planes: true, heavy: 15 },
    ...{ skeg: 0.032, sail: 3, wake: 0.16, tight: 1.4, soon: 1.7, blows: 0.62 },
  },
  "sea-ya": {
    ...{ line: 10, draft: 0.6, push: 18500, drag: 10800, planes: true, heavy: 95 },
    ...{ skeg: 0.11, sail: 9, wake: 0.44, tight: 0.62, soon: 0.65, cuts: 0.5 },
  },
  "shallow-grave": {
    ...{ line: 3.3, draft: 0.16, push: 4300, drag: 1500, planes: true, heavy: 14 },
    ...{ skeg: 0.02, sail: 2, wake: 0.13, tight: 1.75, soon: 2, jet: true },
  },
  "jet-lag": {
    ...{ line: 2.5, draft: 0.2, push: 2100, drag: 880, planes: true, heavy: 10 },
    ...{ skeg: 0.012, sail: 1, wake: 0.1, tight: 1.55, soon: 1.7, jet: true },
  },
  // Yachts: one that still planes, and one that pushes everything aside.
  "liquid-asset": {
    ...{ line: 14.4, draft: 0.95, push: 92000, drag: 64000, planes: true, heavy: 520 },
    ...{ skeg: 0.3, sail: 42, wake: 0.62, tight: 0.42, soon: 0.36, cuts: 0.6 },
  },
  "tax-haven": deep(780000, 50, 2.8, 1.25, [200, 0.7, 0.15, 0.17]),
  godmother: deep(620000, 56, 2.2, 4.4, [260, 0.62, 0.2, 0.24]),
  // Those that sail their round until somebody takes them: see `traffic/rounds.ts`. From small and slow to as long as a street.
  "knot-guilty": deep(5200, 8.6, 0.8, 1.7, [40, 0.16, 0.42, 0.5]),
  pushover: deep(42000, 11.6, 1.6, 2.6, [20, 0.6, 0.5, 0.45]),
  "reel-deal": deep(60000, 14.4, 1.5, 1.6, [30, 0.45, 0.34, 0.32]),
  ferrywell: deep(420000, 31, 1.9, 1.3, [120, 0.6, 0.17, 0.2]),
  "dead-weight": deep(900000, 35, 1.7, 0.6, [60, 0.34, 0.12, 0.13]),
  // Only for its wake. How it sails is in `play/afloat.ts`.
  debtor: deep(5200000, 100, 8, 0.4, [0, 0.7, 0.05, 0.05]),
};
export const hullOf = (v: Pick<Vehicle, "name">): Hull =>
  HULLS[v.name] ?? (HULLS.splashback as Hull);

/** How a boat lies in the water, and what its engine does. */
export interface Float {
  /** What the engine gives now, from -1 to 1, and where it points, from -1 (left) to 1. */
  gas: number;
  helm: number;
  /** Metres above where it lies on flat water, and metres per second up. */
  z: number;
  vz: number;
  /** Bow up and to the right, in radians. */
  pitch: number;
  vp: number;
  roll: number;
  vr: number;
  /** Seconds in the air, and how hard it came down in this step, in metres per second. */
  air: number;
  slam: number;
  /** How often it came down, and how hard that was the last time: for who only looks now and then. */
  hits: number;
  hard: number;
  /** From 0 in the water to 1 on top of it. */
  planes: number;
  /** Which part of a loop it made backwards: 0 when it lies as it should. And how often it went over. */
  over: number;
  loops: number;
  /** Seconds that it slides sideways over the water, because another boat hit it (feedback 299). */
  slips: number;
}
export const afloat = (): Float => ({
  ...{ gas: 0, helm: 0, z: 0, vz: 0, pitch: 0, vp: 0, roll: 0, vr: 0 },
  ...{ air: 0, slam: 0, hits: 0, hard: 0, planes: 0, over: 0, loops: 0, slips: 0 },
});

/** How high the water is at a spot now, in metres. */
export type Water = (x: number, y: number) => number;
export const FLAT: Water = () => 0;
export type Wind = readonly [x: number, y: number];
export const CALM: Wind = [0, 0];

/** Metres per second at which it is right on top of its own wave: slower it lies in the water, faster it planes. */
const humpOf = (h: Hull): number => 0.5 * sqrt(G * h.line);
/** From 0 in the water to 1 on top of it, at this speed. */
function planing(h: Hull, u: number): number {
  if (!h.planes) return 0;
  const x = (abs(u) / humpOf(h)) ** 4;
  return x / (1 + x);
}
/** What the water takes off it at this speed, in newtons. */
function resistance(h: Hull, mass: number, top: number, u: number): number {
  const v = abs(u);
  if (!h.planes) return h.drag * (0.25 * (v / top) + 0.75 * (v / top) ** 2);
  const x = v / humpOf(h);
  const planes = planing(h, u);
  const weight = mass * G;
  // At its top speed that is exactly what the engine still gives.
  const rubs = (h.drag / weight - 0.06) / top ** 2;
  const hump = 0.05 * weight * exp(-(((x - 1) / 0.35) ** 2)) * min(1, x * x);
  return h.heavy * v * v * (1 - planes) + planes * weight * (0.06 + rubs * v * v) + hump;
}
/** How high the wake of a boat is at this speed: the highest right over the hump, and not at full speed. */
export function wakeOf(h: Hull, u: number): number {
  const x = abs(u) / humpOf(h);
  return (h.wake * min(1, x * x)) / (1 + 0.16 * max(0, x - 1.2));
}

/** How far the engine turns, in radians, how much of its push is left backwards, and how fast it goes then, as a part. */
const [LOCK, BACKWARDS, ASTERN] = [0.52, 0.45, 0.24] as const;
/** Along the boat, in parts of its length: where the water holds it, and how much of it each of them does. */
const HOLDS = [
  [0.32, 0.33],
  [0, 0.34],
  [-0.33, 0.33],
] as const;
/** From this damage on the engine gives less. */
const [HURT, LIMPS] = [25, 0.75] as const;

/** What somebody asks of the wheel and the engine, from a thumb that points somewhere or from keys. */
function asks(b: Car, w: Steering, u: number): { gas: number; helm: number } {
  // There are no brakes: the button for that is the engine the other way, until it lies still.
  const stops = w.hand && u > 0.4;
  if (w.push <= 0) {
    b.back = w.brake > 0 && u < 0.5;
    return { gas: stops ? -1 : w.brake > 0 ? -w.brake : w.gas, helm: w.turn };
  }
  let off = turnTo(b.dir, w.toward);
  // Backwards only from (almost) standing still, and until they point forwards again.
  if (!b.back && abs(u) < 1.5 && abs(off) > 2.3) b.back = true;
  else if (b.back && abs(off) < 1.2) b.back = false;
  if (b.back) {
    const behind = turnTo(b.dir + PI, w.toward);
    return { gas: -w.push, helm: clamp(b.spin * 0.6 - behind * 2, -1, 1) };
  }
  // Straight behind them: pick a side and keep it.
  if (abs(off) > 2.9) off = abs(off) * b.side;
  else if (off !== 0) b.side = sign(off);
  // It turns on for a while after the wheel is straight, so whoever steers looks ahead. Without that it goes to and fro.
  const { soon } = hullOf(b.vehicle);
  const helm = clamp((off - (b.spin * FEEL.ahead * (1 + abs(u) / 25)) / soon) * 2.6, -1, 1);
  // To turn on the spot the engine has to push. With some speed the water does it, and then they decide.
  const least = abs(off) > 0.6 && abs(u) < 2.5 ? 0.4 : 0;
  return { gas: stops ? -1 : w.hand ? 0 : max(w.push, least), helm };
}

interface Slopes {
  /** Bow and right side up, and how much more the bow is turned that way than the stern. */
  up: number;
  across: number;
  twists: number;
  /** How hard it came down just now, in metres per second. */
  hit: number;
}
/** How it lies on the waves: higher or lower, and in the air. Metres per second forwards: `u`. */
function lies(b: Car, f: Float, h: Hull, u: number, dt: number, water: Water): Slopes {
  const [c, s] = [cos(b.dir), sin(b.dir)];
  const at = (a: number, d: number) => water(b.x + c * a - s * d, b.y + s * a + c * d);
  const [half, beam] = [h.line * 0.336, b.wide * 0.42];
  const [bowLeft, bowRight] = [at(half, -beam), at(half, beam)];
  const [sternLeft, sternRight] = [at(-half, -beam), at(-half, beam)];
  const [bow, stern] = [(bowLeft + bowRight) / 2, (sternLeft + sternRight) / 2];
  const up = (bow - stern) / (2 * half);
  const [tips, tails] = [(bowRight - bowLeft) / (2 * beam), (sternRight - sternLeft) / (2 * beam)];
  // The faster it goes the less of it is in the water, so the sooner it is out of it.
  const sits = h.draft * (1 - 0.5 * f.planes);
  const deep = clamp(((bow + stern) / 2 + sits - f.z) / sits, 0, 1.9);
  const flew = f.air;
  let lifts = G * (deep - 1);
  if (deep > 0) {
    // On the plane it only touches the water with a short flat piece, so a short wave is a ramp. In the water its whole
    // length lies over that wave, and hardly feels it.
    const slope = f.planes > 0.01 ? up + ((at(1, 0) - at(-1, 0)) / 2 - up) * f.planes : up;
    if (h.planes) lifts += 5.4 * clamp(u * slope, -3.5, 5.5) * FEEL.waves * (h.cuts ?? 1);
    // Water slows it down when it comes down on it, but does not hold a planing boat that goes up.
    lifts -= 4.6 * f.vz * (f.vz > 0 ? 1 - 0.8 * f.planes : 1);
  }
  // And it never pulls one down: at most the boat falls.
  f.vz += max(-G, lifts) * dt;
  f.z += f.vz * dt;
  f.air = deep <= 0 ? f.air + dt : 0;
  const hit = flew > 0.05 && deep > 0 ? max(0, -f.vz) : 0;
  // The hardest of all the small steps in one step of the game.
  f.slam = max(f.slam, hit);
  if (hit > 0.5) [f.hits, f.hard] = [f.hits + 1, hit];
  return { up, across: (tips + tails) / 2, twists: tips - tails, hit };
}
/** Seconds of a loop, metres per second it goes up with, from which part of its top speed that happens, and what it slows down. */
const LOOP = { lasts: 1.1, up: 5.2, from: 0.8, slows: 1.1 } as const;
/** One with a flat floor that flies too long goes over backwards, all the way round: it comes down on its floor again. */
function tumbles(b: Car, f: Float, h: Hull, u: number, dt: number) {
  if (f.over > 0) {
    f.over += dt / LOOP.lasts;
    if (f.over >= 1) f.over = 0;
    return;
  }
  const { top } = DRIVES[b.vehicle.drive];
  if (h.blows === undefined || f.air < h.blows || u < top * LOOP.from) return;
  [f.over, f.loops] = [dt / LOOP.lasts, f.loops + 1];
  f.vz = max(f.vz, LOOP.up);
}
/** How it looks: bow up over the hump, and leaning into a turn when it planes. */
function leans(b: Car, f: Float, h: Hull, u: number, dt: number, { up, across }: Slopes) {
  tumbles(b, f, h, u, dt);
  if (f.over > 0) {
    [f.pitch, f.vp, f.roll, f.vr] = [f.over * PI * 2, 0, f.roll * (1 - 3 * dt), 0];
    return;
  }
  // All the way round is where it began.
  if (f.pitch > PI) f.pitch -= PI * 2;
  const x = abs(u) / humpOf(h);
  const rises = h.planes ? 0.13 * exp(-(((x - 1.1) / 0.6) ** 2)) * max(0, f.gas) : 0;
  const bowUp = 0.02 + rises + 0.035 * f.planes;
  const wet = f.air <= 0;
  const settle = (value: number, speed: number, goal: number, hertz: number, damp: number) => {
    const next = speed + ((goal - value) * hertz * hertz - 2 * damp * hertz * speed) * dt;
    return [value + next * dt, next] as const;
  };
  // Something long and heavy takes its time.
  const quick = (wet ? 1 : 0.1) * min(1, 9 / h.line);
  // One that planes leans into a turn, as a bike does. One that lies in the water leans a bit the other way.
  const over = (f.planes > 0.4 ? -0.62 : 0.15) * atan2(u * b.spin, G) + atan2(across, 1) * 0.6;
  [f.pitch, f.vp] = settle(f.pitch, f.vp, wet ? bowUp + atan2(up, 1) : 0.05, 6 * quick, 0.55);
  [f.roll, f.vr] = settle(f.roll, f.vr, wet ? over : f.roll, 7 * quick, 0.5);
}

/** One that this device does not steer: it only goes up and down on the waves, wherever it is. */
export function bobs(b: Car, f: Float, dt: number, water: Water) {
  const h = hullOf(b.vehicle);
  const u = b.vx * cos(b.dir) + b.vy * sin(b.dir);
  f.slam = 0;
  f.planes = planing(h, u);
  f.gas = u > 2 ? 0.7 : 0;
  leans(b, f, h, u, dt, lies(b, f, h, u, dt, water));
}

/** Which part of its hold on the water a boat has lost right after another one hit it. */
const SLIPS = 0.8;
/** Another boat ran into it, so hard. `share`: which part of the weight of both was that other one. */
export function knocked(f: Float, hard: number, share: number) {
  if (hard > 1.5) f.slips = max(f.slips, min(2.2, hard * 0.32 * share));
}

/** Smaller steps than the rest of the game takes: a short wave under a fast boat is over in one of those. */
const PARTS = 2;
/** One step of `dt` seconds. `manned`: somebody is at the wheel. Without that no wave takes it away. */
export function sails(
  b: Car,
  f: Float,
  wish: Steering,
  dt: number,
  water: Water = FLAT,
  wind: Wind = CALM,
  manned = true,
  boost: Boost | null = null,
) {
  f.slam = 0;
  for (let k = 0; k < PARTS; k++) part(b, f, wish, dt / PARTS, water, wind, manned ? 1 : 0, boost);
  b.steer = -f.helm * 0.5;
  b.braking = false;
  b.marks = false;
  const [c, s] = [cos(b.dir), sin(b.dir)];
  const u = b.vx * c + b.vy * s;
  b.slide = u > 3 ? abs(atan2(b.vy * c - b.vx * s, u)) : 0;
  if (abs(b.dir) > PI * 16) b.dir %= PI * 2;
}
function part(
  b: Car,
  f: Float,
  wish: Steering,
  dt: number,
  water: Water,
  wind: Wind,
  manned: number,
  boost: Boost | null,
) {
  const h = hullOf(b.vehicle);
  const { mass, top: own } = DRIVES[b.vehicle.drive];
  // The push and what the water takes off grow together, or it would never stop getting faster.
  const [top, quick] = [own * (boost?.top ?? 1), FEEL.quick * (boost?.pull ?? 1)];
  const [c, s] = [cos(b.dir), sin(b.dir)];
  const u = b.vx * c + b.vy * s;
  const v = b.vy * c - b.vx * s;
  const want = asks(b, wish, u);
  if (boost) want.gas = 1;
  f.gas += (want.gas - f.gas) * (1 - exp((-dt * h.soon) / FEEL.lag));
  f.helm += clamp(want.helm - f.helm, -dt * 4.5, dt * 4.5);

  const slopes = lies(b, f, h, u, dt, water);
  const wet = f.air > 0 ? 0 : 1;

  // ---- Forces along it and across it
  const planes = planing(h, u);
  f.planes = planes;
  const thrust = h.push - (h.push - h.drag) * (max(0, u) / top);
  const astern = h.push * BACKWARDS * max(0, 1 + min(0, u) / (top * ASTERN));
  const pushes = f.gas >= 0 ? f.gas * max(0, thrust) : f.gas * astern;
  const push = pushes * quick * wet * (b.damage > HURT ? LIMPS : 1);
  const coasts = abs(want.gas) < 0.05 ? 1 / FEEL.glide : 1;
  // Backwards the flat stern goes first.
  const slows = resistance(h, mass, top, u) * quick * coasts * (u < 0 ? 3 : 1) * wet;
  const angle = f.helm * LOCK;
  const engine = h.line * 0.46;
  // The part below the engine is a rudder too, for as long as water flows past it.
  const past = v - engine * b.spin;
  const rudder = 0.5 * WATER * h.skeg * 3.2 * wet;
  const swings = -push * sin(angle) - rudder * (u * abs(u) * sin(angle) + abs(u) * past);
  let along = push * cos(angle) - sign(u) * min(slows, (abs(u) * mass) / dt);
  let side = swings * FEEL.bite;
  let twist = -engine * swings * FEEL.bite;

  // Hit by another boat it slides on sideways first, and the hull takes hold again little by little.
  const loose = min(1, f.slips);
  f.slips = max(0, f.slips - dt);
  const bites = 1 - SLIPS * loose;
  // It is higher in the water then, but the edges along its bottom bite.
  const draft = h.draft * (1 - 0.12 * planes);
  const lifts = 0.5 * WATER * PI * draft * draft;
  const blunt = 0.5 * WATER * 0.8 * h.line * draft;
  for (const [n, [where, share]] of HOLDS.entries()) {
    // On the plane the bow is out of the water, so it holds on further back: that keeps it straight.
    const much = share * (n === 0 ? 1 - 0.8 * planes : 1 + 0.4 * planes);
    const own = v + where * h.line * b.spin;
    const holds = -much * (lifts * abs(u) * own + blunt * abs(own) * own) * FEEL.grip * bites * wet;
    side += holds;
    twist += where * h.line * holds;
    // Holding on sideways costs speed.
    along += -sign(u) * (abs(holds) / FEEL.grip) * min(0.3, abs(own) / (abs(u) + 1)) * 0.6;
  }
  const turns = mass * (h.line ** 2 + b.wide ** 2) * 0.11;
  twist -= turns * b.spin * 0.35 * wet;

  // ---- Wind and waves. Something long lies over more than one of them, and what lies deep hardly minds.
  const feels = FEEL.waves * manned * min(1, 8 / h.line) * (h.planes ? 1 : 0.4);
  const [wx, wy] = [wind[0] - b.vx, wind[1] - b.vy];
  const blows = 0.6 * h.sail * (wy * c - wx * s) * hypot(wx, wy) * feels;
  side += blows * 0.5;
  twist += blows * 0.04 * h.line;
  // One that comes in from the side takes the bow first, and that turns it.
  twist -= mass * G * 0.16 * h.line * clamp(slopes.twists, -0.5, 0.5) * feels * wet;
  const ax = along / (mass * 1.05) - G * clamp(slopes.up, -0.5, 0.5) * feels * wet;
  const ay = side / (mass * 1.25) - G * clamp(slopes.across, -0.5, 0.5) * 0.45 * feels * wet;

  // Whoever steers does not pull harder than the hull can hold.
  const limit = h.tight * min(FEEL.turns, FEEL.most / max(abs(u), 1));
  b.spin += (twist / turns) * dt;
  if (wet) {
    const back = u < -0.5 || (f.gas < 0 && u < 0.5);
    const flows = abs(want.gas) > 0.05 ? 1 : h.jet ? 0.2 : min(1, abs(u) / 6);
    const goal = want.helm * limit * flows * (back ? -0.6 : 1);
    b.spin += (goal - b.spin) * (1 - exp(-dt * 9 * FEEL.helps * h.soon * bites));
  }
  if (abs(b.spin) > limit) {
    b.spin += (sign(b.spin) * limit - b.spin) * (1 - exp(-dt * 6 * bites));
  }

  b.vx += (ax * c - ay * s) * dt;
  b.vy += (ax * s + ay * c) * dt;
  // With its floor in the wind it hardly gets any further.
  if (f.over > 0) {
    const keeps = exp(-dt * LOOP.slows);
    [b.vx, b.vy] = [b.vx * keeps, b.vy * keeps];
  }
  // It comes down flat on the water: that costs speed.
  if (slopes.hit > 0.8) {
    const keeps = 1 - min(0.16, (slopes.hit - 0.8) * 0.04);
    [b.vx, b.vy] = [b.vx * keeps, b.vy * keeps];
  }
  b.dir += b.spin * dt;
  b.x += b.vx * dt;
  b.y += b.vy * dt;
  leans(b, f, h, u, dt, slopes);
}
