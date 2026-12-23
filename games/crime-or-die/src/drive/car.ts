/**
 * One car, to feel what hills, water and weather do. Uphill is slower and downhill faster, a cliff or a
 * crest throws you into the air, rain and snow take your grip. Always the same steps, so a drive can be
 * played again.
 */
import { GRIP, type Sky } from "../map/index";
import { inside, type Tube, type World } from "./world";

export interface Steering {
  /** Forward is 1, brake and backwards -1. */
  gas: number;
  /** Right is 1. */
  turn: number;
  /** The way the car should go on the screen, for a thumb. Its length is how much gas. */
  toward?: [number, number] | null;
}

export interface Car {
  x: number;
  y: number;
  /** Metres above the sea. */
  z: number;
  vx: number;
  vy: number;
  vz: number;
  /** Radians, clockwise from east. */
  dir: number;
  /** How much the nose points up: metres per metre. */
  pitch: number;
  /** Seconds since the wheels left the ground, and where that was. */
  air: number;
  from: [number, number];
  /** Seconds under water. */
  wet: number;
  tunnel: { id: number; at: number; side: number } | null;
  /** Where it comes back after it sank. */
  safe: { x: number; y: number; dir: number };
}

export interface Jump {
  seconds: number;
  metres: number;
}

export const STEP = 1 / 120;
const GRAVITY = 9.81;
/** Slopes pull this many times harder than real ones. With an engine this strong you would not notice. */
const HILLY = 2;
/** Metres per second faster, every second. */
const ENGINE = 12;
/** Top speed on a level road, in metres per second. */
const TOP = 50;
/** The springs keep the wheels on the ground over a gap this big. */
const SPRING = 0.35;
const RADIUS = 1.3;
/** Shorter hops than this, in seconds, are only bumps. */
const HOP = 0.45;

export function park(world: World, x: number, y: number): Car | null {
  const spot = world.start(x, y);
  if (!spot) return null;
  return {
    ...spot,
    z: world.ground(spot.x, spot.y),
    vx: 0,
    vy: 0,
    vz: 0,
    pitch: 0,
    air: 0,
    from: [spot.x, spot.y],
    wet: 0,
    tunnel: null,
    safe: spot,
  };
}

/** The smallest turn from one direction to another. */
const turnTo = (from: number, to: number): number => {
  const d = (to - from) / (Math.PI * 2);
  return (d - Math.floor(d + 0.5)) * Math.PI * 2;
};
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export const speedOf = (car: Car): number => Math.hypot(car.vx, car.vy);

/** One step of `STEP` seconds. Tells about a jump when it lands. */
export function drive(car: Car, steer: Steering, world: World, sky: Sky): Jump | null {
  const dt = STEP;
  if (car.wet > 0) return sink(car, world, dt);
  let { gas, turn } = steer;
  if (steer.toward) {
    const [x, y] = steer.toward;
    const much = Math.min(1, Math.hypot(x, y));
    const off = turnTo(car.dir, Math.atan2(y, x));
    gas = much * (Math.abs(off) > 1.9 ? 0.45 : 1);
    turn = much > 0.15 ? clamp(off * 2.4, -1, 1) : 0;
  }
  const [hx, hy] = [Math.cos(car.dir), Math.sin(car.dir)];
  if (car.tunnel) return crawl(car, gas, world, dt);

  const { high, what } = world.under(car.x, car.y, car.z);
  const contact = car.z - high < SPRING;
  const grip = GRIP[sky] * (what === "land" ? 0.75 : 1);
  let along = car.vx * hx + car.vy * hy;
  let across = car.vy * hx - car.vx * hy;

  if (contact) {
    const power = what === "land" ? 0.62 : what === "pavement" ? 0.88 : 1;
    const against = gas * along < 0;
    along += gas * (against ? 24 * Math.max(0.4, grip) : ENGINE * power) * dt;
    along -= along * Math.abs(along) * (ENGINE / (TOP * TOP)) * dt;
    along -= along * (what === "land" ? 0.22 : 0.035) * dt;
    if (gas === 0) along -= clamp(along, -1.6 * dt, 1.6 * dt);
    // The slope: straight ahead it slows you down or speeds you up, sideways it pulls on slippery ground.
    const reach = 2.4;
    const at = (a: number, b: number) =>
      world.under(car.x + hx * a - hy * b, car.y + hy * a + hx * b, car.z + 1).high;
    const up = (at(reach, 0) - at(-reach, 0)) / (2 * reach);
    const tilt = (at(0, reach) - at(0, -reach)) / (2 * reach);
    const still = Math.abs(along) < 0.4 && gas === 0 && Math.abs(up) < 0.35 * grip;
    if (!still) along -= (GRAVITY * HILLY * up * dt) / Math.sqrt(1 + up * up);
    across -= GRAVITY * tilt * Math.max(0, 0.85 - grip) * dt;
    // Straight up a cliff is a wall.
    if (up * Math.sign(along) > 1.1) along *= Math.exp(-9 * dt);
    const before = Math.abs(across);
    across *= Math.exp(-7.5 * grip * dt);
    // Most of what the tyres stop sideways goes on forwards, or every bend would feel like a brake.
    along += Math.sign(along) * (before - Math.abs(across)) * 0.35;
    const sharp = clamp(along / 8, -1, 1) / (1 + Math.abs(along) / 42);
    car.dir += turn * 2.9 * sharp * (0.55 + 0.45 * grip) * dt;
    car.pitch += (clamp(up, -1, 1) - car.pitch) * Math.min(1, 14 * dt);
  } else {
    // In the air you only turn a little, and the nose follows the fall.
    car.dir += turn * 0.5 * dt;
    const nose = clamp(car.vz / Math.max(8, Math.abs(along)), -0.8, 0.5);
    car.pitch += (nose - car.pitch) * Math.min(1, 3 * dt);
  }
  // The nose turns first, the car follows as fast as the tyres can pull it along: that is a skid.
  car.vx = hx * along - hy * across;
  car.vy = hy * along + hx * across;

  car.x += car.vx * dt;
  car.y += car.vy * dt;
  bump(car, world);
  const [ex, ey] = world.clamp(car.x, car.y, 2);
  if (ex !== car.x) car.vx *= -0.3;
  if (ey !== car.y) car.vy *= -0.3;
  [car.x, car.y] = [ex, ey];

  const below = world.under(car.x, car.y, car.z);
  const flying = car.z + car.vz * dt - (GRAVITY * dt * dt) / 2;
  car.vz -= GRAVITY * dt;
  let jump: Jump | null = null;
  if (flying <= below.high) {
    const rise = clamp((below.high - car.z) / dt, -30, 30);
    const hit = contact ? 0 : rise - car.vz;
    if (hit > 5) {
      // A hard landing costs speed.
      const keep = 1 - Math.min(0.45, (hit - 5) * 0.025);
      car.vx *= keep;
      car.vy *= keep;
    }
    if (car.air > HOP) {
      jump = {
        seconds: car.air,
        metres: Math.hypot(car.x - car.from[0], car.y - car.from[1]),
      };
    }
    car.air = 0;
    car.from = [car.x, car.y];
    car.vz = contact ? rise : Math.max(rise, 0);
    car.z = below.high;
  } else {
    car.z = flying;
    if (flying - below.high > SPRING) car.air += dt;
    else if (car.air === 0) car.from = [car.x, car.y];
  }

  const landed = car.z - below.high < 0.6;
  if (below.what === "water" && landed) car.wet = dt;
  else if (landed && (below.what === "road" || below.what === "bridge")) {
    const { safe } = car;
    // Some way back, so it does not start at the edge it fell off.
    if (Math.hypot(safe.x - car.x, safe.y - car.y) > 45) {
      car.safe = { x: car.x, y: car.y, dir: car.dir };
    }
    enter(car, world);
  }
  return jump;
}

/** Out of every wall it is in, and a bit back from where it came. */
function bump(car: Car, world: World) {
  for (const w of world.wallsAt(car.x, car.y)) {
    if (car.z > w.top - 1.2) continue;
    const [a, b] = inside(w, car.x, car.y);
    const [da, db] = [w.halfA + RADIUS - Math.abs(a), w.halfB + RADIUS - Math.abs(b)];
    if (da <= 0 || db <= 0) continue;
    const [na, nb] = da < db ? [Math.sign(a) || 1, 0] : [0, Math.sign(b) || 1];
    const deep = Math.min(da, db);
    const [nx, ny] = [na * w.ux - nb * w.uy, na * w.uy + nb * w.ux];
    car.x += nx * deep;
    car.y += ny * deep;
    const into = car.vx * nx + car.vy * ny;
    if (into >= 0) continue;
    car.vx = (car.vx - nx * into * 1.35) * 0.985;
    car.vy = (car.vy - ny * into * 1.35) * 0.985;
  }
}

function sink(car: Car, world: World, dt: number): null {
  car.wet += dt;
  car.vx *= Math.exp(-3 * dt);
  car.vy *= Math.exp(-3 * dt);
  car.x += car.vx * dt;
  car.y += car.vy * dt;
  car.z = world.ground(car.x, car.y) - car.wet * 0.9;
  if (car.wet < 1.4) return null;
  const { x, y, dir } = car.safe;
  Object.assign(car, { x, y, dir, vx: 0, vy: 0, vz: 0, pitch: 0, air: 0, wet: 0 });
  car.z = world.under(x, y, world.ground(x, y) + 60).high;
  car.from = [x, y];
  return null;
}

/** The road in a tunnel so many metres from its first mouth. */
export function inTube(tube: Tube, at: number): { x: number; y: number; z: number; dir: number } {
  let k = 0;
  while (k < tube.points.length - 2 && (tube.points[k + 1]?.[2] ?? 0) < at) k++;
  const [a, b] = [tube.points[k], tube.points[k + 1]] as [Tube["points"][0], Tube["points"][0]];
  const t = (at - a[2]) / (b[2] - a[2] || 1);
  return {
    x: a[0] + (b[0] - a[0]) * t,
    y: a[1] + (b[1] - a[1]) * t,
    z: tube.high[0] + ((tube.high[1] - tube.high[0]) * at) / tube.long,
    dir: Math.atan2(b[1] - a[1], b[0] - a[0]),
  };
}

function enter(car: Car, world: World) {
  world.tubes.forEach((tube, id) => {
    for (const end of [0, tube.long]) {
      const mouth = inTube(tube, end);
      const way = end === 0 ? 1 : -1;
      const [ux, uy] = [Math.cos(mouth.dir) * way, Math.sin(mouth.dir) * way];
      const [dx, dy] = [car.x - mouth.x, car.y - mouth.y];
      const [into, side] = [dx * ux + dy * uy, dy * ux - dx * uy];
      if (into < 0.5 || into > 6 || Math.abs(side) > tube.half) continue;
      if (Math.cos(car.dir) * ux + Math.sin(car.dir) * uy < 0.4) continue;
      car.tunnel = { id, at: end === 0 ? into : tube.long - into, side: side * way };
      return;
    }
  });
}

/** In a tunnel the road leads you: you only choose how fast. */
function crawl(car: Car, gas: number, world: World, dt: number): null {
  const { tunnel } = car;
  const tube = tunnel && world.tubes[tunnel.id];
  if (!tunnel || !tube) {
    car.tunnel = null;
    return null;
  }
  const here = inTube(tube, clamp(tunnel.at, 0, tube.long));
  const way = Math.cos(car.dir - here.dir) >= 0 ? 1 : -1;
  const grade = ((tube.high[1] - tube.high[0]) / tube.long) * way;
  let speed = (car.vx * Math.cos(here.dir) + car.vy * Math.sin(here.dir)) * way;
  speed += (gas * (gas * speed < 0 ? 24 : ENGINE) - GRAVITY * HILLY * grade) * dt;
  speed -= speed * Math.abs(speed) * (ENGINE / (TOP * TOP)) * dt;
  tunnel.at += speed * way * dt;
  tunnel.side *= Math.exp(-1.2 * dt);
  const next = inTube(tube, clamp(tunnel.at, 0, tube.long));
  car.dir = next.dir + (way > 0 ? 0 : Math.PI);
  car.x = next.x - Math.sin(next.dir) * tunnel.side;
  car.y = next.y + Math.cos(next.dir) * tunnel.side;
  car.z = next.z;
  car.vx = Math.cos(car.dir) * speed;
  car.vy = Math.sin(car.dir) * speed;
  car.vz = 0;
  car.pitch = grade;
  car.from = [car.x, car.y];
  if (tunnel.at <= 0 || tunnel.at >= tube.long) {
    car.tunnel = null;
    // Clear of the mouth, or it would be swallowed again when it turns round.
    car.x += Math.sign(speed) * Math.cos(car.dir) * 1.5;
    car.y += Math.sign(speed) * Math.sin(car.dir) * 1.5;
  }
  return null;
}
