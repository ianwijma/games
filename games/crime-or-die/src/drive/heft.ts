/**
 * The weight of a car: four springs, a body that leans, jumps, rolls over and lies on its roof. No screen.
 *
 * One rule comes before all others: on its wheels a car drives exactly as `drive()` in `car.ts` says. The springs
 * never touch where it goes or how it turns. Off its wheels only this moves it. Why, and all measurements:
 * docs/crime-or-die/car-physics.md.
 */
import { type Car, driveOf, STEP } from "./car";
import { CARGO, isBoat, type Vehicle } from "./vehicles";

type V3 = [number, number, number];
export type Turned = [number, number, number, number];
/** A piece of ground: how high, and how it slopes. */
interface Ground {
  z: number;
  gx: number;
  gy: number;
}
type Land = (x: number, y: number, h: number) => Ground | null;

export interface Heft {
  /** How it is turned in space, its nose included. */
  q: Turned;
  /** How fast it leans over, in radians per second round the axes of the map. Round itself is `spin`. */
  wx: number;
  wy: number;
  /** How high the middle of its weight is above the street, and the `h` of the car that belongs to that. */
  z: number;
  h: number;
  /** Wheels on the ground, and seconds without one. */
  down: number;
  air: number;
  /** Seconds that it does not move, and that it lies on its side or its roof. */
  still: number;
  lies: number;
  /** A blast threw it: nothing helps it to land well then. */
  blown: boolean;
  /** Which way it is rolled back now: 1, -1, or 0. */
  rolls: number;
}
export type Heavy = Car & { h: number; vh: number; heft: Heft | null };

const GRAVITY = 9.8;
/** How far the hardest corner takes a car on the way to tipping over. 1 is the edge. */
const LEAN = 0.55;
/** How quickly a car in the air turns towards the way it will land. */
const HELP = 3;
/** How steep a blast throws, in radians, how much of it turns the car, and the fastest it throws anything. */
const [STEEP, TWIST, FASTEST] = [0.9, 0.55, 9];
/** Metal over the street, and how much of a blow comes back. */
const [GRINDS, BOUNCE] = [0.5, 0.2];
/** Only what is higher than this can go over in a crash, and only from so many metres per second sideways. */
const [HIGH, TIPS] = [1.7, 6.5];
/** Where a bumper hits. */
const BUMPER = 0.55;

const { abs, atan2, cos, hypot, max, min, sin, sqrt } = Math;

/** What stays flat: what leans by itself, has no springs, hangs on something, or floats. */
const FLAT = new Set<Vehicle["drive"]>(["bike", "scooter", "tracks", "derailed", "towing"]);
export const hasHeft = (car: Pick<Car, "vehicle" | "trailer">): boolean =>
  !car.trailer && !FLAT.has(car.vehicle.drive) && !CARGO.includes(car.vehicle) && !isBoat(car);

interface Build {
  /** How high its weight lies, the room below it, and half of its length and width. */
  weight: number;
  clear: number;
  long: number;
  wide: number;
  high: number;
  stiff: number;
  /** For its springs: which part of the sideways force leans it. */
  lean: number;
  inertia: V3;
  /** Ahead, to the side, and which part of the weight each carries. */
  wheels: readonly (readonly [number, number, number])[];
  corners: readonly V3[];
}
const builds = new WeakMap<Vehicle, Build>();
/** Follows from what is known of every vehicle: its size and its axles. Averages of real cars, see the docs. */
export function buildOf(car: Car): Build {
  const { vehicle } = car;
  const old = builds.get(vehicle);
  if (old) return old;
  const { long: l, wide: w, high: h } = vehicle;
  const p = driveOf(car);
  const tall = h > 2.3;
  const weight = h * (tall ? 0.42 : 0.38);
  const clear = tall ? 0.4 : 0.2;
  const track = w * 0.86;
  const [front, back] = [p.axles * p.front, p.axles * (1 - p.front)];
  const tips = track / 2 / weight;
  const grip = max(p.gripFront, p.gripRear) / GRAVITY;
  const corners: V3[] = [];
  for (const i of [-1, 1])
    for (const j of [-1, 1])
      for (const k of [clear - weight, h - weight]) corners.push([(i * l) / 2, (j * w) / 2, k]);
  const made: Build = {
    ...{ weight, clear, long: l / 2, wide: w / 2, high: h, corners },
    stiff: 2 * Math.PI * (tall ? 1.5 : 1.9),
    lean: min(1, (LEAN * tips) / grip),
    inertia: [(w * w + h * h) / 12, (l * l + h * h) / 12, (l * l + w * w) / 12],
    wheels: [
      [front, track / 2, back / p.axles / 2],
      [front, -track / 2, back / p.axles / 2],
      [-back, track / 2, front / p.axles / 2],
      [-back, -track / 2, front / p.axles / 2],
    ],
  };
  builds.set(vehicle, made);
  return made;
}

// --- Turning ---

export function turned([w, i, j, k]: Turned, [x, y, z]: V3): V3 {
  const [tx, ty, tz] = [2 * (j * z - k * y), 2 * (k * x - i * z), 2 * (i * y - j * x)];
  return [x + w * tx + j * tz - k * ty, y + w * ty + k * tx - i * tz, z + w * tz + i * ty - j * tx];
}
const cross = (a: V3, b: V3): V3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
function rotate(f: Heft, x: number, y: number, z: number, dt: number) {
  const [a, i, j, k] = f.q;
  const h = dt / 2;
  const q: Turned = [
    a - (x * i + y * j + z * k) * h,
    i + (x * a + y * k - z * j) * h,
    j + (y * a + z * i - x * k) * h,
    k + (z * a + x * j - y * i) * h,
  ];
  const l = hypot(...q);
  f.q = [q[0] / l, q[1] / l, q[2] / l, q[3] / l];
}
/** 1 when it stands straight up, 0 on its side, -1 on its roof. */
export const upOf = ({ q }: Pick<Heft, "q">): number => 1 - 2 * (q[1] * q[1] + q[2] * q[2]);
/** What a turning push does to a body of one kilo. */
function spun(q: Turned, { inertia: I }: Build, torque: V3): V3 {
  const t = turned([q[0], -q[1], -q[2], -q[3]], torque);
  return turned(q, [t[0] / I[0], t[1] / I[1], t[2] / I[2]]);
}
/** Pushes at `r` from its middle, `j` in metres per second. */
function push(car: Heavy, f: Heft, b: Build, r: V3, j: V3, twist = 1) {
  car.vx += j[0];
  car.vy += j[1];
  car.vh += j[2];
  const s = spun(f.q, b, cross(r, j));
  f.wx += s[0] * twist;
  f.wy += s[1] * twist;
  car.spin += s[2] * twist;
}

/**
 * How high its weight lies above what it stands on, for the `h` of the car. On its wheels that is the ground below
 * its middle, also on a ramp. On its side or its roof it is what it lies on.
 */
export function baseOf(car: Car, q: Turned): number {
  const up = upOf({ q });
  const part = min(1, max(0, (up - 0.5) / 0.3));
  if (part >= 1) return buildOf(car).weight * up;
  return restOf(car, q) * (1 - part) + buildOf(car).weight * up * part;
}
/** How far its lowest corner or wheel lies below its weight. */
function restOf(car: Car, q: Turned): number {
  const { wheels, corners, weight } = buildOf(car);
  let low = 0;
  for (const [a, s] of wheels) low = max(low, -turned(q, [a, s, -weight])[2]);
  for (const c of corners) low = max(low, -turned(q, c)[2]);
  return low;
}

// --- Getting it and losing it ---

/** Gives a car its weight, as it stands there now. */
export function giveHeft(car: Heavy, q?: Turned): Heft {
  const own: Turned = q ?? [cos(car.dir / 2), 0, 0, sin(car.dir / 2)];
  const f: Heft = {
    ...{ q: own, wx: 0, wy: 0, z: car.h + baseOf(car, own), h: car.h, down: 4 },
    ...{ air: 0, still: 0, lies: 0, blown: false, rolls: 0 },
  };
  car.heft = f;
  return f;
}
/** It stands on its wheels and nothing moves. Then it needs none of this. */
export const isSettled = ({ heft: f }: Heavy): boolean =>
  !!f && f.still > 0.6 && f.down === 4 && upOf(f) > 0.98;
export const lies = ({ heft }: Pick<Heavy, "heft">): boolean => heft !== null && upOf(heft) < 0.35;
/** For who hears about it from somewhere else. Null: it stands as good as straight. */
export const tiltOf = ({ heft }: Pick<Heavy, "heft">): Turned | null =>
  heft && upOf(heft) < 0.9975 ? heft.q : null;

/** Between two moments that were heard of. Null is standing straight, with its nose in that direction. */
export function tiltBetween(
  [a, from]: readonly [Turned | null, number],
  [b, to]: readonly [Turned | null, number],
  t: number,
): Turned | null {
  if (!a && !b) return null;
  const flat = (dir: number): Turned => [cos(dir / 2), 0, 0, sin(dir / 2)];
  const [p, q] = [a ?? flat(from), b ?? flat(to)];
  // The same turn can be written in two ways: take the one that is closest.
  const way = p[0] * q[0] + p[1] * q[1] + p[2] * q[2] + p[3] * q[3] < 0 ? -1 : 1;
  const m = p.map((v, i) => v + ((q[i] as number) * way - v) * t) as Turned;
  const l = hypot(...m) || 1;
  return [m[0] / l, m[1] / l, m[2] / l, m[3] / l];
}

// --- Every step ---

/** What happened to it in one step: how hard its wheels came down, and how hard its body hit something. */
export interface Jolt {
  landed: number;
  hit: number;
}

/**
 * One step of `STEP` seconds. `go` moves it over the ground on its wheels: the driving, or rolling out.
 * `steers`: which way whoever sits in it wants to roll it back, when it lies there.
 */
export function heave(car: Heavy, f: Heft, land: Land, go: () => void, steers = 0): Jolt {
  const b = buildOf(car);
  const dt = STEP;
  const jolt: Jolt = { landed: 0, hit: 0 };
  // Somebody put it somewhere else: a crane, a save or another device.
  if (abs(car.h - f.h) > 1e-6) f.z += car.h - f.h;
  const up = upOf(f);
  // What pushed it since the last step counts for the driving. What the springs do now never does.
  const { spin } = car;
  const fell = car.vh;
  car.vh -= GRAVITY * dt;
  const sag = GRAVITY / b.stiff ** 2;
  f.down = 0;
  const [px, py] = [car.x, car.y];
  if (up > 0.35) {
    for (const [a, s, share] of b.wheels) {
      const r = turned(f.q, [a, s, -b.weight]);
      const g = land(px + r[0], py + r[1], f.z + r[2]);
      if (!g) continue;
      const deep = g.z - (f.z + r[2]) + sag;
      if (deep <= 0) continue;
      f.down++;
      const v = cross([f.wx, f.wy, spin], r);
      const closing = (car.vx + v[0]) * g.gx + (car.vy + v[1]) * g.gy - (car.vh + v[2]);
      // Pressed in all the way they swallow the blow, or a car that falls off a roof would bounce back up.
      const slows = deep > 0.2 + sag ? 3 : 0.9;
      const lift = b.stiff ** 2 * min(deep, 0.35 + sag) + slows * b.stiff * closing;
      const j = min(max(0, lift * share), 160) * dt;
      push(car, f, b, r, [-g.gx * j, -g.gy * j, j]);
    }
  }
  car.spin = spin;
  if (f.down > 0 && f.air > 0.12) jolt.landed = max(0, -fell);
  f.air = f.down > 0 ? 0 : f.air + dt;

  if (f.down >= 2) {
    const [vx, vy] = [car.vx, car.vy];
    go();
    const force: V3 = [car.vx - vx, car.vy - vy, 0];
    const tip = spun(f.q, b, cross([0, 0, -b.weight * b.lean], force));
    f.wx += tip[0];
    f.wy += tip[1];
    if (f.down === 4 && hypot(f.wx, f.wy) < 0.3) f.blown = false;
  } else {
    car.x += car.vx * dt;
    car.y += car.vy * dt;
    if (f.air > 0.05 && up > 0.5 && !f.blown) aim(car, f, b, land);
  }
  f.lies = up < 0.35 && f.air < 9 ? f.lies + dt : 0;
  const back = steers !== 0 && (f.rolls !== 0 ? up < 0.9 : up < 0.35 && f.air > 0.2);
  if (back) rollBack(car, f, b, land, steers);
  else f.rolls = 0;

  jolt.hit = grind(car, f, b, land);
  f.z += car.vh * dt;

  if (f.down >= 2) {
    rotate(f, f.wx, f.wy, 0, dt);
    // The driving says where its nose points.
    const nose = turned(f.q, [1, 0, 0]);
    const off = car.dir - atan2(nose[1], nose[0]);
    rotate(f, 0, 0, atan2(sin(off), cos(off)), 1);
  } else {
    const fast = hypot(f.wx, f.wy, car.spin);
    const less = fast > 11 ? 11 / fast : 1;
    [f.wx, f.wy, car.spin] = [f.wx * less, f.wy * less, car.spin * less];
    rotate(f, f.wx, f.wy, car.spin, dt);
    const nose = turned(f.q, [1, 0, 0]);
    if (hypot(nose[0], nose[1]) > 0.2) car.dir = atan2(nose[1], nose[0]);
  }

  // The side of a drain or of a house stops it, whatever it lies on.
  const under = land(car.x, car.y, max(f.z - b.weight, f.z - restOf(car, f.q)));
  const steep = under !== null && hypot(under.gx, under.gy) > 1.6 && f.down > 0;
  if (!under || (steep && car.vx * under.gx + car.vy * under.gy > 0)) {
    jolt.hit = max(jolt.hit, hypot(car.vx, car.vy));
    [car.x, car.y] = [px, py];
    [car.vx, car.vy] = [-car.vx * 0.2, -car.vy * 0.2];
  }
  car.h = f.z - baseOf(car, f.q);
  // Its springs move all the time. For everybody else it simply stands on the ground.
  if (under && f.down >= 3 && abs(car.h - under.z) < 0.12) car.h = under.z;
  f.h = car.h;
  const slow = hypot(car.vx, car.vy, car.vh) < 0.12 && hypot(f.wx, f.wy, car.spin) < 0.12;
  f.still = slow ? f.still + dt : 0;
  return jolt;
}

/** Its body against the ground: roof, doors and bumpers. How hard, in metres per second. */
function grind(car: Heavy, f: Heft, b: Build, land: Land): number {
  let [hard, sunk] = [0, 0];
  // On four wheels nothing of the body gets that low.
  if (f.down === 4 && upOf(f) > 0.97) return 0;
  for (let n = 0; n < 3; n++) {
    for (const c of b.corners) {
      const r = turned(f.q, c);
      const g = land(car.x + r[0], car.y + r[1], f.z + r[2]);
      if (!g) continue;
      const deep = g.z - (f.z + r[2]);
      if (deep <= 0) continue;
      sunk = max(sunk, deep);
      const v = cross([f.wx, f.wy, car.spin], r);
      const at: V3 = [car.vx + v[0], car.vy + v[1], car.vh + v[2]];
      const l = hypot(g.gx, g.gy, 1);
      const nn: V3 = [-g.gx / l, -g.gy / l, 1 / l];
      const into = dot(at, nn);
      if (into >= 0) continue;
      hard = max(hard, -into);
      const weight = (d: V3) => 1 + dot(cross(spun(f.q, b, cross(r, d)), r), d);
      const j = (-into * (into < -1.5 ? 1 + BOUNCE : 1)) / weight(nn);
      push(car, f, b, r, [nn[0] * j, nn[1] * j, nn[2] * j]);
      const t: V3 = [at[0] - nn[0] * into, at[1] - nn[1] * into, at[2] - nn[2] * into];
      const slip = hypot(...t);
      if (slip < 1e-4) continue;
      const d: V3 = [t[0] / slip, t[1] / slip, t[2] / slip];
      const s = min(slip / weight(d), GRINDS * j);
      push(car, f, b, r, [-d[0] * s, -d[1] * s, -d[2] * s]);
    }
  }
  if (sunk > 0) f.z += sunk * 0.4;
  return hard;
}

/** Turns it a little in the air, so it comes down along the ground below instead of on its nose. */
function aim(car: Heavy, f: Heft, b: Build, land: Land) {
  const over = max(0, f.z - b.weight - (land(car.x, car.y, f.z)?.z ?? 0));
  const left = max(0.15, (car.vh + sqrt(max(0, car.vh ** 2 + 2 * GRAVITY * over))) / GRAVITY);
  const g = land(car.x + car.vx * left, car.y + car.vy * left, f.z) ?? { z: 0, gx: 0, gy: 0 };
  const l = hypot(g.gx, g.gy, 1);
  const off = cross(turned(f.q, [0, 0, 1]), [-g.gx / l, -g.gy / l, 1 / l]);
  // As much as it takes to be there in time, and no spin left over.
  const part = min(1, HELP * STEP);
  f.wx += (off[0] / left - f.wx) * part;
  f.wy += (off[1] / left - f.wy) * part;
}

/** Back onto its wheels: round its long side, over the edge that touches the ground. Heavy ones go slower. */
function rollBack(car: Heavy, f: Heft, b: Build, land: Land, steers: number) {
  if (f.rolls === 0) f.rolls = steers > 0 ? 1 : -1;
  const nose = turned(f.q, [1, 0, 0]);
  const rate = f.rolls * (b.high > 2.3 ? 1.5 : 2.4);
  f.wx += (nose[0] * rate - f.wx) * 0.2;
  f.wy += (nose[1] * rate - f.wy) * 0.2;
  car.spin += (nose[2] * rate - car.spin) * 0.2;
  const need = restOf(car, f.q) + (land(car.x, car.y, f.z)?.z ?? 0);
  if (f.z < need + 0.3) {
    f.z += (need + 0.02 - f.z) * 0.3;
    car.vh = max(car.vh, 0);
  }
  f.still = 0;
}

// --- What pushes it ---

/**
 * A blast at a spot, that reaches so many metres. It takes hold of the near side, low down, so that side goes up
 * first. Bigger ones throw harder, and what is heavy less far. False: it did not reach.
 */
export function blast(car: Heavy, x: number, y: number, reach: number): boolean {
  const b = buildOf(car);
  const [ex, ey] = [car.x - x, car.y - y];
  const [c, s] = [cos(car.dir), sin(car.dir)];
  const [a, d] = [-(ex * c + ey * s), -(ey * c - ex * s)];
  const near: V3 = [min(b.long, max(-b.long, a)), min(b.wide, max(-b.wide, d)), b.clear - b.weight];
  const far = hypot(a - near[0], d - near[1]);
  if (far >= reach) return false;
  const v = min(FASTEST, (6 + reach * 0.12) * (1 - far / reach) * sqrt(1500 / car.mass));
  const f = car.heft ?? giveHeft(car);
  f.blown = true;
  f.still = 0;
  const l = hypot(ex, ey) || 1;
  const flat = cos(STEEP) * v;
  push(car, f, b, turned(f.q, near), [(ex / l) * flat, (ey / l) * flat, sin(STEEP) * v], TWIST);
  return true;
}

/**
 * A crash changed its speed by this much. Only a high one goes over, and only from a hard blow against its side:
 * a bumper hits it lower than where its weight is.
 */
export function crashTips(car: Heavy, dvx: number, dvy: number) {
  if (car.vehicle.high < HIGH || !hasHeft(car)) return;
  const b = buildOf(car);
  const side = abs(dvy * cos(car.dir) - dvx * sin(car.dir));
  if (side < TIPS) return;
  const f = car.heft ?? giveHeft(car);
  const tip = spun(f.q, b, cross([0, 0, BUMPER - b.weight], [dvx, dvy, 0]));
  f.wx += tip[0];
  f.wy += tip[1];
  car.vh += min(2.5, side * 0.15);
  f.blown = true;
  f.still = 0;
}
