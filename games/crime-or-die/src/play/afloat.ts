/**
 * Boats that somebody can take: how one goes, what carries it, what stops it, and where you step off. For everybody else
 * it is a car like all others: see `FLOATS` in `drive/vehicles.ts`. See docs/crime-or-die/boats.md. No screen.
 */
import { afloat, sails } from "../drive/boat";
import { type Boost, type Box, type Car, collide, STEP, type Steering, turnTo } from "../drive/car";
import { DRIVES } from "../drive/vehicles";
import { type City, SPOT, SPOT_STRIDE } from "../map/index";
import type { Decks } from "../traffic/decks";
import type { Flow } from "../traffic/flow";
import { BOATS, type Rounder } from "../traffic/rounds";
import type { Ground } from "./ground";
import type { Sea } from "./sea";
import type { Loose } from "./town";
import { isShip } from "./vessel";

/**
 * How high a boat counts. The water lies a bit below the street, so you can step over from a pier and shoot at who stands
 * there. Under a bridge it is out of reach of everything on that bridge.
 */
export const [AFLOAT, BELOW] = [-1.1, -3] as const;
/** So many metres of water you jump over to get in a boat, on top of how far you reach a car. */
export const LEAPS = 1.7;
/**
 * Metres outside the box round all islands where the current begins, how much harder every metre makes it, from how many
 * metres on it gets no harder, and how fast it takes a boat back at most.
 */
const [EDGE, CURRENT, MOST_CURRENT, BACK] = [420, 0.35, 45, 7] as const;
/** Metres per second that a boat goes down a beach into the water. */
const SLIDES = 5;
/** The most metres in a step that the shore pushes a boat back. */
const SHOVE = 0.25;
/** Where a hull touches the shore: parts of its length and of its width. The bow is narrow. */
const RIM = [
  [0.5, 0],
  [0.36, -0.36],
  [0.36, 0.36],
  [0, -0.5],
  [0, 0.5],
  [-0.5, -0.45],
  [-0.5, 0.45],
] as const;
const AROUND = Array.from({ length: 8 }, (_, k) => {
  const way = (k / 8) * Math.PI * 2;
  return [Math.cos(way), Math.sin(way)] as const;
});

/** Whether the shore stops it here, and which way the water is from a dry spot. */
export function outward(wet: Ground["wet"], x: number, y: number): [number, number] | null {
  let [nx, ny] = [0, 0];
  for (const [c, s] of AROUND) {
    if (!wet(x + c * 1.6, y + s * 1.6)) continue;
    [nx, ny] = [nx + c, ny + s];
  }
  const len = Math.hypot(nx, ny);
  return len < 0.4 ? null : [nx / len, ny / len];
}

/** Of a ship the bow and the stern alone are too far apart: then there is one every eight metres along both sides too. */
const rims = new Map<number, readonly (readonly [number, number])[]>();
function rimOf(long: number): readonly (readonly [number, number])[] {
  if (long < 20) return RIM;
  let own = rims.get(long);
  if (!own) {
    const steps = Math.ceil(long / 8);
    const sides = Array.from({ length: steps + 1 }, (_, k) => {
      const i = k / steps - 0.5;
      // The same bow as in the picture: narrow from a third of its half on.
      const j = i < 0.34 ? 0.5 : 0.5 * Math.sqrt(Math.max(0, 1 - ((i - 0.34) / 0.16) ** 2 * 0.94));
      return [
        [i, j],
        [i, -j],
      ] as const;
    });
    own = [[0.5, 0], ...sides.flat()];
    rims.set(long, own);
  }
  return own;
}

/** The shore stops a boat, and pushes it back into the water. Says how hard it was, in metres per second. */
export function bank(wet: Ground["wet"], b: Box): number {
  let hard = 0;
  for (const [i, j] of rimOf(b.long)) {
    const [c, s] = [Math.cos(b.dir), Math.sin(b.dir)];
    const [ox, oy] = [c * i * b.long - s * j * b.wide, s * i * b.long + c * j * b.wide];
    const [x, y] = [b.x + ox, b.y + oy];
    if (wet(x, y)) continue;
    const far = Math.hypot(ox, oy) || 1;
    const [nx, ny] = outward(wet, x, y) ?? [-ox / far, -oy / far];
    let deep = 0;
    while (deep < SHOVE && !wet(x + nx * deep, y + ny * deep)) deep += 0.05;
    [b.x, b.y] = [b.x + nx * deep, b.y + ny * deep];
    const into = (b.vx - b.spin * oy) * nx + (b.vy + b.spin * ox) * ny;
    if (into >= 0) continue;
    hard = Math.max(hard, -into);
    const arm = ox * ny - oy * nx;
    const [ia, ja] = [1 / b.mass, 12 / (b.mass * (b.long ** 2 + b.wide ** 2))];
    const much = (-1.2 * into) / (ia + arm * arm * ja);
    [b.vx, b.vy] = [b.vx + nx * much * ia, b.vy + ny * much * ia];
    b.spin = Math.min(3, Math.max(-3, b.spin + arm * much * ja));
  }
  return hard;
}

/** The closest water to a boat that lies on a beach, as a direction. Null: none, so somebody should not have put it there. */
export function seaward(wet: Ground["wet"], x: number, y: number): [number, number] | null {
  for (let far = 1.5; far < 40; far += 1.5) {
    const all = AROUND.filter(([c, s]) => wet(x + c * far, y + s * far));
    if (all.length === 0) continue;
    const [c, s] = [all.reduce((n, p) => n + p[0], 0), all.reduce((n, p) => n + p[1], 0)];
    const len = Math.hypot(c, s);
    return len < 0.4 ? [...(all[0] as readonly [number, number])] : [c / len, s / len];
  }
  return null;
}
/** What the current takes off its speed out of the world, along one axis. `past`: metres outside the box round all islands. */
function current(past: number, v: number): number {
  const over = Math.sign(past) * Math.min(MOST_CURRENT, Math.max(0, Math.abs(past) - EDGE));
  // Back in it does not push any faster than somebody rows.
  return over === 0 || v * Math.sign(over) < -BACK ? 0 : over * CURRENT * STEP;
}

const TAU = Math.PI * 2;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const eased = (v: number, by: number) => (Math.abs(v) <= by ? 0 : v - Math.sign(v) * by);
/** Metres per second from which the rudder does all it can. Slower than that only the engine turns it. */
const STEERS = 6;

/**
 * How a ship of a hundred metres goes. The bow turns first, and the rest follows a lot later: until then it slides sideways,
 * and that costs speed. No wave moves it. All smaller ones: see `drive/boat.ts`.
 */
export function paddle(b: Car, input: Steering, dt: number, boost: Boost | null = null) {
  const own = DRIVES[b.vehicle.drive];
  const p = { ...own, top: own.top * (boost?.top ?? 1) };
  const [c, s] = [Math.cos(b.dir), Math.sin(b.dir)];
  let u = b.vx * c + b.vy * s;
  let v = b.vy * c - b.vx * s;
  const thumb = input.push > 0;
  let off = thumb ? turnTo(b.dir, input.toward) : 0;
  // Backwards only from standing still, and until you point forwards again.
  if (thumb) {
    if (!b.back && Math.abs(u) < 1.5 && Math.abs(off) > 2.3) b.back = true;
    else if (b.back && Math.abs(off) < 1.2) b.back = false;
    if (b.back) off = -turnTo(b.dir + Math.PI, input.toward);
  } else b.back = input.brake > 0 && u < 0.5;
  // Straight behind you: pick a side and keep it.
  if (Math.abs(off) > 2.9) off = Math.abs(off) * b.side;
  else if (off !== 0) b.side = Math.sign(off);
  const gas = boost ? 1 : thumb ? input.push : input.gas;
  const turn = thumb ? clamp(off * 1.8, -1, 1) : input.turn;

  const speed = Math.abs(u);
  const push = Math.max(gas, input.brake);
  const bites = Math.min(1, speed / STEERS + 0.35 * push) * (1 - 0.3 * Math.min(1, speed / p.top));
  const swing = turn * p.steer * bites * (u < -0.3 ? -1 : 1);
  b.spin += (swing - b.spin) * (1 - Math.exp(-dt / p.bite));

  // Five times as much of nearly nothing you would not notice on something this heavy.
  const pull = p.pull * (b.damage > 25 ? 0.75 : 1) * (boost ? boost.pull * 2 : 1);
  if (b.back) {
    const goal = -p.top * 0.24 * (thumb ? input.push : input.brake);
    if (u > goal) u -= Math.min(u - goal, (u > 0 ? p.brake : pull * 0.5) * dt);
  } else {
    if (gas > 0) u += pull * gas * Math.max(0, 1 - (Math.max(0, u) / p.top) ** 2) * dt;
    // On a phone the button of the handbrake is the only way to stop.
    const stops = gas > 0 ? 0 : Math.max(input.brake, input.hand ? 1 : 0);
    if (stops > 0) u = eased(u, p.brake * stops * dt);
  }
  // Something heavy glides on for much longer.
  const slows = Math.min(1, p.pull / 4) * (0.8 + 0.06 * speed + 0.008 * speed * speed);
  if (gas === 0 || u < 0) u = eased(u, slows * dt);
  v *= Math.exp(-dt * p.gripRear);

  b.vx = c * u - s * v;
  b.vy = s * u + c * v;
  b.slide = 0;
  b.steer = -turn * 0.5;
  b.braking = false;
  b.marks = false;
  b.dir += b.spin * dt;
  if (Math.abs(b.dir) > TAU * 8) b.dir %= TAU;
  b.x += b.vx * dt;
  b.y += b.vy * dt;
}

/** The water it sails on, and whether somebody has the wheel. */
interface Waters {
  ground: Ground;
  decks: Decks;
  sea: Sea;
  manned: boolean;
  /** Its nitro burns. */
  boost?: Boost | null;
}
/** One step on the water. `wish`: what whoever steers it wants. Says how hard it hit the shore. */
export function sail(car: Loose, wish: Steering, waters: Waters): number {
  const { ground, decks, sea, manned, boost = null } = waters;
  const { wet } = ground;
  // On a beach: somebody pushes it off first.
  const off = wet(car.x, car.y) ? null : seaward(wet, car.x, car.y);
  if (off) {
    [car.vx, car.vy, car.spin] = [off[0] * SLIDES, off[1] * SLIDES, 0];
    [car.x, car.y] = [car.x + car.vx * STEP, car.y + car.vy * STEP];
  } else if (isShip(car)) paddle(car, wish, STEP, boost);
  else {
    car.float ??= afloat();
    const wind = sea.windAt(car.x, car.y);
    sails(car, car.float, wish, STEP, sea.round(car), wind, manned, boost);
  }
  // Nobody sails out of the world.
  const past = ground.out(car.x, car.y);
  car.vx -= current(past.x, car.vx);
  car.vy -= current(past.y, car.vy);
  car.h = levelOf(car, decks);
  car.vh = 0;
  return off ? 0 : bank(wet, car);
}

/** How high it counts where it is now. Its bow goes under a bridge first. */
export function levelOf(b: Box, decks: Decks): number {
  const [c, s] = [Math.cos(b.dir), Math.sin(b.dir)];
  const under = [0, b.long / 2 + 2.5, -b.long / 2 - 2.5].some((a) =>
    Boolean(decks.over(b.x + c * a, b.y + s * a)),
  );
  return under ? BELOW : AFLOAT;
}

/** The hulls that lie at the quays and never sail, as they are drawn: how long and how wide. */
const LIES: Partial<Record<number, readonly [number, number]>> = {
  [SPOT.ship]: [106, 17],
  [SPOT.tanker]: [124, 20],
  [SPOT.cruiser]: [184, 26],
  [SPOT.ferry]: [118, 22.8],
  [SPOT.trawler]: [25, 6.8],
  [SPOT.tug]: [23, 8.8],
  [SPOT.barge]: [43, 9.2],
  [SPOT.houseboat]: [20, 5.2],
};
const lying = new WeakMap<City, Box[]>();
function hullsOf(city: City): Box[] {
  const known = lying.get(city);
  if (known) return known;
  const out: Box[] = [];
  for (const { spots, spotKind } of city.islands) {
    for (let n = 0; n < spotKind.length; n++) {
      const size = LIES[spotKind[n] as number];
      if (!size) continue;
      const at = (k: number) => spots[n * SPOT_STRIDE + k] as number;
      const still = { vx: 0, vy: 0, spin: 0, mass: 0 };
      const dir = Math.atan2(at(3), at(2));
      out.push({ x: at(0), y: at(1), dir, long: size[0], wide: size[1], ...still });
    }
  }
  lying.set(city, out);
  return out;
}
/** A boat on its round, as something to run into. */
export function boxOfRound(r: Rounder): Box {
  const { long, wide } = BOATS[r.boat ?? "speedboat"];
  const moves = { vx: r.dx * r.v, vy: r.dy * r.v, spin: 0, mass: 0 };
  return { x: r.x, y: r.y, dir: Math.atan2(r.dy, r.dx), long, wide, ...moves };
}
/** What is in the way on the water: ships at the quay, and boats that sail their round. None of them gives way. */
export function hullsBy(flow: Flow, x: number, y: number): Box[] {
  const near = hullsOf(flow.city).filter((b) => Math.hypot(b.x - x, b.y - y) < b.long / 2 + 12);
  for (const r of flow.rounds.at(flow.time, x - 15, y - 15, x + 15, y + 15)) {
    if (r.boat) near.push(boxOfRound(r));
  }
  return near;
}
/** Runs into one of those. Says how hard. */
export const rams = (car: Loose, flow: Flow): number =>
  hullsBy(flow, car.x, car.y).reduce((most, b) => Math.max(most, collide(car, b)), 0);

/**
 * Where somebody gets out: on the closest dry spot they can step over to, or in the water beside it. `free`: nothing stands
 * there.
 */
export function ashore(
  b: Box,
  ground: Ground,
  free: (x: number, y: number) => boolean,
): { x: number; y: number; dry: boolean } {
  // By the centimetre, and a bit further than the edge, or they fall off it at once.
  const { x: mx, y: my } = b;
  const wet = (x: number, y: number) => {
    const far = Math.hypot(x - mx, y - my) || 1;
    const [ox, oy] = [((x - mx) / far) * 0.35, ((y - my) / far) * 0.35];
    return ground.at(x, y, true).water || ground.at(x + ox, y + oy, true).water;
  };
  const [c, s] = [Math.cos(b.dir), Math.sin(b.dir)];
  const spot = (a: number, d: number) => ({ x: b.x + c * a - s * d, y: b.y + s * a + c * d });
  // Closest to its side first, and along the whole of it.
  for (let off = 0.6; off <= 0.6 + LEAPS + 1; off += 0.45) {
    for (const part of [0, -0.25, 0.25, -0.5, 0.5]) {
      for (const side of [-1, 1]) {
        const at = spot(part * b.long, side * (b.wide / 2 + off));
        if (!wet(at.x, at.y) && free(at.x, at.y)) return { ...at, dry: true };
      }
    }
    for (const end of [1, -1]) {
      const at = spot(end * (b.long / 2 + off), 0);
      if (!wet(at.x, at.y) && free(at.x, at.y)) return { ...at, dry: true };
    }
  }
  return { ...spot(0, -(b.wide / 2 + 0.6)), dry: false };
}
