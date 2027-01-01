/**
 * How a vehicle drives that somebody steers. Two axles, each with a limit to its grip: see
 * docs/crime-or-die/research/28-driving.md, section 4. Always the same steps, no screen and no dice, so a
 * host and a phone get the same answer.
 */
import { DRIVES, type Drive } from "./vehicles/drives";
import { HITCH, TRAILERS, type TrailerName, type Vehicle } from "./vehicles/kind";

/** Seconds per step. Never mix it with another one: the car would drive differently. */
export const STEP = 1 / 60;

export interface Steering {
  /** Where the car should go, in radians, and how far the thumb is pushed: 0 to 1. 0 is no thumb. */
  toward: number;
  push: number;
  /** Keys: gas, brake (or back) and left or right from -1 to 1. */
  gas: number;
  brake: number;
  turn: number;
  hand: boolean;
}
export const HANDS_OFF: Steering = { toward: 0, push: 0, gas: 0, brake: 0, turn: 0, hand: false };

export interface Help {
  /** Brakes for a sharp corner by itself. */
  corners: boolean;
  /** The way the street runs, to line up with. */
  street: number | null;
}

/** A box on the ground that can be pushed. */
export interface Box {
  x: number;
  y: number;
  /** Where it looks, in radians. */
  dir: number;
  vx: number;
  vy: number;
  spin: number;
  long: number;
  wide: number;
  /** Kilos. 0 is a wall: it never moves. */
  mass: number;
}

export interface Trailer extends Box {
  kind: TrailerName;
  /** Where its wheels pull it, without the slide of its tail. */
  line: number;
  out: number;
  /** Where the hitch was. */
  hx: number;
  hy: number;
}

export interface Car extends Box {
  vehicle: Vehicle;
  steer: number;
  /** It drives backwards. */
  back: boolean;
  /** Seconds it stands against something with gas on, and seconds it still backs away from it. */
  stuck: number;
  free: number;
  side: number;
  /** How far it slides, in radians, and whether its tyres leave marks. */
  slide: number;
  marks: boolean;
  braking: boolean;
  trailer: Trailer | null;
  /** 0 is new, 100 is a wreck. */
  damage: number;
  /** It drives on its rims. */
  flat: boolean;
}

/** What flat tyres leave of the grip of a car and of how fast it can go, and how much every second takes off above that. */
const [FLAT_GRIP, FLAT_TOP, RIMS] = [0.62, 0.5, 5];

const TAU = Math.PI * 2;
const { abs, atan2, cos, exp, hypot, max, min, sign, sin, sqrt } = Math;
const clamp = (v: number, lo: number, hi: number) => min(hi, max(lo, v));
export const turnTo = (from: number, to: number): number => {
  const d = (to - from) / TAU;
  return (d - Math.floor(d + 0.5)) * TAU;
};
/** Closer to zero, and never past it. */
const calm = (v: number, by: number) => (abs(v) <= by ? 0 : v - sign(v) * by);

interface Shape {
  /** From the middle to the front and to the rear axle. */
  a: number;
  b: number;
  /** The tightest circle of the rear axle, and how far the wheels turn for it. */
  least: number;
  lock: number;
}
const shapes = new WeakMap<Drive, Map<number, Shape>>();
function shapeOf(p: Drive, wide: number): Shape {
  let known = shapes.get(p);
  if (!known) {
    known = new Map();
    shapes.set(p, known);
  }
  const old = known.get(wide);
  if (old) return old;
  const r = max(p.circle / 2 - wide / 2, p.axles * 1.05);
  const made = {
    a: p.axles * p.front,
    b: p.axles * (1 - p.front),
    least: sqrt(r * r - p.axles * p.axles),
    lock: Math.asin(p.axles / r),
  };
  known.set(wide, made);
  return made;
}

export const driveOf = (car: Car): Drive =>
  car.trailer ? DRIVES.towing : DRIVES[car.vehicle.drive];
export const speedOf = (b: Box): number => hypot(b.vx, b.vy);
/** Metres per second forwards. Less than zero is backwards. */
export const forwards = (b: Box): number => b.vx * cos(b.dir) + b.vy * sin(b.dir);

export function parked(
  vehicle: Vehicle,
  x: number,
  y: number,
  dir: number,
  trailer: TrailerName | null = null,
): Car {
  const car: Car = {
    vehicle,
    x,
    y,
    dir,
    vx: 0,
    vy: 0,
    spin: 0,
    long: vehicle.long,
    wide: vehicle.wide,
    mass: DRIVES[vehicle.drive].mass,
    steer: 0,
    back: false,
    stuck: 0,
    free: 0,
    side: 1,
    slide: 0,
    marks: false,
    braking: false,
    trailer: null,
    damage: 0,
    flat: false,
  };
  if (trailer) hang(car, trailer, dir);
  return car;
}

/** Hangs a trailer behind it that looks in a direction of its own. */
export function hang(car: Car, kind: TrailerName, dir: number) {
  const [hx, hy] = [car.x - cos(car.dir) * HITCH.behind, car.y - sin(car.dir) * HITCH.behind];
  car.trailer = {
    kind,
    x: hx - cos(dir) * HITCH.middle,
    y: hy - sin(dir) * HITCH.middle,
    dir,
    vx: 0,
    vy: 0,
    spin: 0,
    long: TRAILERS[kind].long,
    wide: HITCH.wide,
    mass: DRIVES.towing.mass - DRIVES.lorry.mass,
    line: dir,
    out: 0,
    hx,
    hy,
  };
}

/** Nitro that burns: how much harder it pulls, and how much faster it can go. */
export interface Boost {
  pull: number;
  top: number;
}
/**
 * One step of `STEP` seconds. `road` is 1 on a dry road, less on grass, in the rain and on snow. `boost`: nitro burns, so it pulls
 * and goes so many times as much, and with the gas all the way down.
 */
export function drive(
  car: Car,
  input: Steering,
  road: number,
  drag = 0,
  help?: Help,
  boost: Boost | null = null,
) {
  const p = driveOf(car);
  const grip = car.flat ? road * FLAT_GRIP : road;
  const { a, b, least, lock } = shapeOf(p, car.wide);
  const { axles } = p;
  const dt = STEP;
  const [c, s] = [cos(car.dir), sin(car.dir)];
  let u = car.vx * c + car.vy * s;
  let v = -car.vx * s + car.vy * c;
  const speed = hypot(u, v);
  const thumb = input.push > 0;
  const handbrake = input.hand && !car.trailer;
  let { gas, brake } = thumb ? { gas: 1, brake: 0 } : input;
  let off = thumb ? turnTo(car.dir, input.toward) : 0;

  // Backwards only from standing still, and until you let go or point forwards again.
  if (thumb) {
    if (car.free > 0) car.free -= dt;
    else if (!car.back && speed < 1.5 && abs(off) > 2.1) car.back = true;
    else if (car.back && abs(off) < 1.05) car.back = false;
    const jammed = !car.trailer && !car.back && car.free <= 0 && speed < 0.5 && abs(off) > 0.6;
    car.stuck = jammed ? car.stuck + dt : 0;
    if (car.stuck > 0.4) [car.free, car.stuck] = [0.9, 0];
  } else {
    car.back = brake > 0 && u < 0.5;
    car.free = 0;
  }
  const back = car.back || car.free > 0;
  if (car.back && thumb) off = turnTo(car.dir + Math.PI, input.toward);
  // Straight behind you: pick a side and keep it.
  if (abs(off) > 2.88) off = abs(off) * car.side;
  else if (off !== 0) car.side = sign(off);

  const slide = u > 3 ? abs(atan2(v - b * car.spin, u)) : 0;
  car.slide = slide;
  // The handbrake lets go in a big slide, and so does the gas: the car catches itself.
  const hand = handbrake ? 1 - clamp((slide - 0.6) / 0.25, 0, 1) : 0;
  if (slide > 0.5) gas *= 1 - 0.8 * clamp((slide - 0.5) / 0.35, 0, 1);
  if (help && help.street !== null && !back && !handbrake && speed > 6) {
    const lean = turnTo(car.dir, help.street);
    const calmHand = thumb ? abs(turnTo(input.toward, help.street)) < 0.21 : input.turn === 0;
    if (abs(lean) < 0.21 && calmHand) off = lean * 0.6;
  }

  const au = max(abs(u), 1);
  const hold = min(p.gripFront, p.gripRear) * grip;
  let most = min(au / least, (0.95 * hold) / au);
  if (handbrake) most = min(au / least, max(most, p.steer * 0.5));
  const wish = !thumb && input.turn !== 0 ? input.turn * (back ? -most : most) : p.steer * off;
  const spin = clamp(wish, -most, most);
  const sharp = abs(off);
  if (thumb && help?.corners !== false && !handbrake && !back && sharp > 0.35) {
    const corner = sqrt(0.9 * hold * least * 1.6);
    const allowed = p.top + (corner - p.top) * sqrt(clamp((sharp - 0.35) / 0.9, 0, 1));
    if (u > allowed) {
      gas = 0;
      brake = max(brake, clamp((u - allowed) / 2, 0, 0.8));
    } else gas = min(gas, clamp((allowed - u) / 2, 0, 1));
  }

  let want: number;
  if (back && car.trailer) {
    // You choose where the tail of the trailer goes, and the lorry steers for that.
    const bend = turnTo(car.trailer.dir, car.dir);
    const tail = thumb ? -1.2 * turnTo(car.trailer.dir + Math.PI, input.toward) : input.turn * 0.5;
    want = atan2(axles * (sin(bend) / HITCH.axle + bend - clamp(tail, -0.6, 0.6)), 1);
  } else if (back) want = -atan2(axles * spin, au);
  // With a trailer it never slides, so it needs no help to countersteer.
  else if (car.trailer) want = atan2(axles * spin, au);
  else want = 0.9 * atan2(v + a * spin, au) + 0.1 * atan2(axles * spin, au);
  car.steer += clamp(clamp(want, -lock, lock) - car.steer, -p.steer * dt, p.steer * dt);

  // The tyres stop what goes sideways, but never harder than their grip.
  let vf = v + a * car.spin;
  let vr = v - b * car.spin;
  const bite = 1 - exp(-dt / p.bite);
  const slip = (side: number) => 1 - 0.2 * clamp((abs(side) / max(speed, 3) - 0.12) / 0.35, 0, 1);
  const [cw, sw] = [cos(car.steer), sin(car.steer)];
  const sideways = vf * cw - u * sw;
  const useF = (back ? 0 : brake) * 0.5;
  const useR = max(useF, p.loose * gas * clamp(1 - u / p.top, 0, 1));
  const capF = p.gripFront * grip * dt * slip(sideways) * sqrt(1 - useF * useF);
  const capR =
    p.gripRear * grip * dt * slip(vr) * sqrt(1 - useR * useR) * (1 + (p.hand - 1) * hand);
  const jf = clamp(-sideways * bite, -capF, capF);
  const jr = clamp(-vr * bite, -capR, capR);
  car.marks = speed > 4 && (abs(jr) > capR * 0.98 || (hand > 0 && speed > 5));
  const before = u * u + v * v;
  vf += jf * cw;
  vr += jr;
  u -= (jf * sw * b) / axles;
  v = (vf * b + vr * a) / axles;
  car.spin = (vf - vr) / axles;
  const after = u * u + v * v;
  if (gas > 0 && before > after && speed > 1) {
    const give = sqrt((after + before) / 2 / after);
    u *= give;
    v *= give;
  }

  // A worn car pulls less.
  const pull = p.pull * (car.damage > 25 ? 0.75 : 1) * (boost?.pull ?? 1);
  const top = p.top * (boost?.top ?? 1);
  if (boost && brake === 0) gas = 1;
  car.braking = back ? u > 0.5 : brake > 0.05 || hand > 0;
  if (back) {
    const goal = -(car.trailer ? 3 : min(8, p.top * 0.3)) * (thumb ? input.push : brake);
    if (u > goal) u -= min(u - goal, (u > 0 ? p.brake * grip : pull * 0.7) * dt);
  } else {
    const goal = top * (thumb && !boost ? input.push : 1) * (car.flat ? FLAT_TOP : 1);
    // Rims do not roll.
    if (car.flat && u > p.top * FLAT_TOP) u = calm(u, RIMS * dt);
    if (gas > 0 && u < goal) {
      const left = max(0, 1 - (max(u, 0) / (1.02 * top)) ** 2);
      u += min(goal - u, pull * gas * left * dt);
    }
    u = calm(u, p.brake * (brake + 0.35 * hand) * grip * dt);
    if (gas === 0 && brake === 0) u = calm(u, (1.5 + 0.06 * abs(u)) * dt);
  }
  u = calm(u, drag * dt);

  car.vx = c * u - s * v;
  car.vy = s * u + c * v;
  const [fromX, fromY] = [car.x, car.y];
  car.dir += car.spin * dt;
  car.x += car.vx * dt;
  car.y += car.vy * dt;
  if (car.trailer) follow(car, car.trailer, fromX, fromY, grip);
}

/** A trailer goes where its hitch pulls it, and never folds further than 80 degrees. */
function follow(car: Car, t: Trailer, fromX: number, fromY: number, grip: number) {
  const hx = car.x - cos(car.dir) * HITCH.behind;
  const hy = car.y - sin(car.dir) * HITCH.behind;
  const [before, was] = [t.line, t.dir];
  t.line += ((hy - t.hy) * cos(t.line) - (hx - t.hx) * sin(t.line)) / HITCH.axle;
  // Too fast through a bend: the tail slides out, and comes back by itself.
  const u = forwards(car);
  const turning = turnTo(before, t.line) / STEP;
  const pull = abs(u * turning) / (8 * grip);
  const goal = u > 5 ? sign(turning) * clamp((pull - 1) * 1.4, 0, 1) * 0.44 : 0;
  t.out += (goal - t.out) * (1 - exp(-STEP / (abs(goal) > abs(t.out) ? 0.35 : 0.5)));
  const bend = clamp(turnTo(t.line + t.out, car.dir), -1.4, 1.4);
  t.dir = car.dir - bend;
  t.line = t.dir - t.out;
  t.spin = clamp(turnTo(was, t.dir) / STEP, -6, 6);
  [t.hx, t.hy] = [hx, hy];
  t.x = hx - cos(t.dir) * HITCH.middle;
  t.y = hy - sin(t.dir) * HITCH.middle;
  t.vx = (car.x - fromX) / STEP + t.spin * sin(t.dir) * HITCH.middle;
  t.vy = (car.y - fromY) / STEP - t.spin * cos(t.dir) * HITCH.middle;
}

const inertia = (b: Box) => (b.long * b.long + b.wide * b.wide) / 12;
const reach = (b: Box, x: number, y: number) =>
  (abs(cos(b.dir) * x + sin(b.dir) * y) * b.long + abs(cos(b.dir) * y - sin(b.dir) * x) * b.wide) /
  2;
export const inBox = (b: Box, x: number, y: number, more = 0): boolean => {
  const [dx, dy, c, s] = [x - b.x, y - b.y, cos(b.dir), sin(b.dir)];
  return abs(dx * c + dy * s) <= b.long / 2 + more && abs(dy * c - dx * s) <= b.wide / 2 + more;
};

/** Which part of the speed they come back with, and how much they hold on to each other along the side. */
export interface Bounce {
  back: number;
  rubs: number;
}
const ON_LAND: Bounce = { back: 0.15, rubs: 0.25 };
/** Two hulls on the water: smooth, wet and nothing that holds them (feedback 299). */
export const ON_WATER: Bounce = { back: 0.5, rubs: 0.05 };
/**
 * Pushes two boxes out of each other. Each loses the speed it had into the other one, and spins when it
 * was hit off its middle. Along a wall it slides on. Says how hard it was, in metres per second.
 */
export function collide(A: Box, B: Box, how: Bounce = ON_LAND): number {
  const far = hypot(A.long, A.wide) / 2 + hypot(B.long, B.wide) / 2;
  if (abs(A.x - B.x) > far || abs(A.y - B.y) > far) return 0;
  let deep = Infinity;
  let [nx, ny] = [0, 0];
  for (const dir of [A.dir, A.dir + TAU / 4, B.dir, B.dir + TAU / 4]) {
    const [x, y] = [cos(dir), sin(dir)];
    const apart = (A.x - B.x) * x + (A.y - B.y) * y;
    const over = reach(A, x, y) + reach(B, x, y) - abs(apart);
    if (over <= 0) return 0;
    if (over < deep) [deep, nx, ny] = [over, apart < 0 ? -x : x, apart < 0 ? -y : y];
  }
  // Where they touch: the middle of all corners that lie in the other one.
  let [px, py, count] = [0, 0, 0];
  for (const [p, q] of [
    [A, B],
    [B, A],
  ] as const) {
    for (const i of [-0.5, 0.5]) {
      for (const j of [-0.5, 0.5]) {
        const [along, side] = [i * p.long, j * p.wide];
        const x = p.x + cos(p.dir) * along - sin(p.dir) * side;
        const y = p.y + sin(p.dir) * along + cos(p.dir) * side;
        if (!inBox(q, x, y, 0.02)) continue;
        px += x;
        py += y;
        count++;
      }
    }
  }
  if (count === 0) [px, py, count] = [(A.x + B.x) / 2, (A.y + B.y) / 2, 1];
  px /= count;
  py /= count;
  const ia = A.mass > 0 ? 1 / A.mass : 0;
  const ib = B.mass > 0 ? 1 / B.mass : 0;
  if (ia + ib === 0) return 0;
  A.x += (nx * deep * ia) / (ia + ib);
  A.y += (ny * deep * ia) / (ia + ib);
  B.x -= (nx * deep * ib) / (ia + ib);
  B.y -= (ny * deep * ib) / (ia + ib);
  const [ax, ay, bx, by] = [px - A.x, py - A.y, px - B.x, py - B.y];
  const [vx, vy] = [
    A.vx - A.spin * ay - (B.vx - B.spin * by),
    A.vy + A.spin * ax - (B.vy + B.spin * bx),
  ];
  const into = vx * nx + vy * ny;
  if (into >= 0) return 0;
  const [ja, jb] = [ia / inertia(A), ib / inertia(B)];
  const push = (x: number, y: number, much: number) => {
    A.vx += x * much * ia;
    A.vy += y * much * ia;
    A.spin = clamp(A.spin + (ax * y - ay * x) * much * ja, -6, 6);
    B.vx -= x * much * ib;
    B.vy -= y * much * ib;
    B.spin = clamp(B.spin - (bx * y - by * x) * much * jb, -6, 6);
  };
  const weight = (x: number, y: number) =>
    ia + ib + (ax * y - ay * x) ** 2 * ja + (bx * y - by * x) ** 2 * jb;
  const j = (-(1 + how.back) * into) / weight(nx, ny);
  push(nx, ny, j);
  const [tx, ty] = [-ny, nx];
  const along = vx * tx + vy * ty;
  push(tx, ty, -clamp(along / weight(tx, ty), -how.rubs * j, how.rubs * j));
  return -into;
}

/** What the trailer hits pushes the lorry too: sideways it mostly swings round its hitch. */
export function collideTrailer(car: Car, other: Box): number {
  const t = car.trailer;
  if (!t) return 0;
  const { x, y, vx, vy } = t;
  const hard = collide(t, other);
  if (t.x === x && t.y === y) return hard;
  const [c, s] = [cos(t.dir), sin(t.dir)];
  const [dx, dy] = [t.x - x, t.y - y];
  const [along, side] = [dx * c + dy * s, dy * c - dx * s];
  t.dir -= (side * 0.7) / HITCH.middle;
  t.line = t.dir - t.out;
  const [mx, my] = [c * along - s * side * 0.3, s * along + c * side * 0.3];
  car.x += mx;
  car.y += my;
  t.hx += mx;
  t.hy += my;
  car.vx += (t.vx - vx) * 0.7;
  car.vy += (t.vy - vy) * 0.7;
  t.x = t.hx - cos(t.dir) * HITCH.middle;
  t.y = t.hy - sin(t.dir) * HITCH.middle;
  return hard;
}

/** How much a hit hurts. A wall counts as endlessly heavy. One hit never kills a car that was whole. */
export const harm = (hard: number, own: number, other: number): number =>
  hard < 4 ? 0 : min(90, (hard - 4) ** 2 * 0.35 * (other > 0 ? other / (own + other) : 1));
/** The same for a boat that is hit by another one: a hull is thin, so it counts sooner. */
export const harmAfloat = (hard: number, own: number, other: number): number =>
  hard < 2 ? 0 : min(90, (hard - 2) ** 1.7 * 1.5 * (other / (own + other)));

/** Whether the lorry stands right under the front of a loose trailer, to click it on. */
export function couples(car: Car, t: Box): boolean {
  const [hx, hy] = [car.x - cos(car.dir) * HITCH.behind, car.y - sin(car.dir) * HITCH.behind];
  const [dx, dy] = [hx - (t.x + cos(t.dir) * HITCH.middle), hy - (t.y + sin(t.dir) * HITCH.middle)];
  return hypot(dx, dy) < 1 && abs(turnTo(car.dir, t.dir)) < 0.44;
}
