/**
 * The way a bullet goes: straight on, until something stops it. It is there at once, so whoever shoots hits
 * what they see. What it does to that is in `fight.ts`. No screen.
 */
import { seatOf } from "../drive/boatseats";
import { type Box, inBox } from "../drive/car";
import { isBoat } from "../drive/vehicles";
import type { Friend } from "../people/health";
import type { Cart } from "../shops/carts";
import type { Inside } from "../shops/inside";
import type { Piece } from "../shops/pieces";
import type { Rect } from "../shops/spots";
import type { Unit } from "../shops/unit";
import { inUnit } from "../shops/units";
import type { Walker } from "../traffic/people";
import { isTank } from "./army";
import { boxesOf, boxOfCart } from "./boxes";
import { APART } from "./height";
import type { Loose } from "./loose";
import { boxOfKerb, CLOSE, type Kerb, type Wall } from "./nearby";
import { HELM, isShip } from "./vessel";
import type { World } from "./world";

/** What stopped it, and after how many metres. Nothing of all that: it flew on, or hit a wall. */
export interface Stop<F = Friend> {
  far: number;
  walker?: Walker;
  friend?: F;
  /** The car, which comes loose when it was parked or in the traffic. */
  car?: () => Loose | null;
  thing?: Kerb;
  cart?: Cart;
  /** Somebody in a shop, by their number. */
  person?: number;
  /** Something in a shop that can break, and what it flew over so low that it breaks too: the furthest one first. */
  piece?: Piece;
  grazed?: readonly Piece[];
  /** The shop those are in, when whoever shot is not in there themselves. */
  place?: Inside;
  /** It hit something hard, so there are sparks. */
  hard?: boolean;
  /** The wall of a building: on the street a shop window can be there. In a shop: it is a window. */
  glass?: boolean;
  /** Windows it went through on its way, and after how many metres: they break. */
  panes?: readonly number[];
  /** It left the shop they are in after so many metres, and all the rest happened on the street (feedback 344). */
  out?: number;
}

/** Metres from the middle of somebody that a bullet still hits. A bit more than they are wide. */
const BROAD = 0.45;
/** Thinner than this, and it goes past: a lamp post, a parasol. */
const THIN = 0.25;

/** How far along a line a box begins, or null when it goes past. `c, s`: which way, as one metre. */
export function boxAhead(b: Box, x: number, y: number, c: number, s: number): number | null {
  const [bc, bs] = [Math.cos(b.dir), Math.sin(b.dir)];
  const [dx, dy] = [x - b.x, y - b.y];
  let [from, to] = [0, Infinity];
  for (const [p, v, half] of [
    [dx * bc + dy * bs, c * bc + s * bs, b.long / 2],
    [dy * bc - dx * bs, s * bc - c * bs, b.wide / 2],
  ] as const) {
    if (Math.abs(v) < 1e-9) {
      if (Math.abs(p) > half) return null;
      continue;
    }
    const [one, two] = [(-half - p) / v, (half - p) / v];
    from = Math.max(from, Math.min(one, two));
    to = Math.min(to, Math.max(one, two));
  }
  return from <= to ? from : null;
}
/** The same for something round, `r` metres from its middle to its side. */
export function roundAhead(
  o: { x: number; y: number },
  r: number,
  x: number,
  y: number,
  c: number,
  s: number,
): number | null {
  const [dx, dy] = [o.x - x, o.y - y];
  const [on, off] = [dx * c + dy * s, dy * c - dx * s];
  if (on < 0 || Math.abs(off) > r) return null;
  return Math.max(0, on - Math.sqrt(r * r - off * off));
}

/** Where they shoot from. */
export interface Muzzle {
  x: number;
  y: number;
  h: number;
  dir: number;
}

/** Metres from the middle of a box to where it ends on that side. */
export function endOf(b: Pick<Box, "dir" | "long" | "wide">, dir: number): number {
  const [c, s] = [Math.abs(Math.cos(dir - b.dir)), Math.abs(Math.sin(dir - b.dir))];
  return Math.min(b.long / 2 / Math.max(1e-6, c), b.wide / 2 / Math.max(1e-6, s));
}
/** Metres from the middle of a tank to the end of its barrel. */
export const BARREL_ENDS = 5;
/**
 * The window that somebody in a car leans out of to shoot that way. On a bike they stay in the saddle, and in a boat in their
 * seat (feedback 312). `seat`: 0 is the one at the wheel.
 */
export function windowOf(car: Loose, dir: number, seat = 0): { x: number; y: number } {
  if (isBoat(car)) {
    const [c, s] = [Math.cos(car.dir), Math.sin(car.dir)];
    const { a, b } = isShip(car) ? HELM : seatOf(car.vehicle, seat);
    return { x: car.x + c * a - s * b, y: car.y + s * a + c * b };
  }
  const bike = car.vehicle.family === "bike";
  // In something long the seats are at the front.
  const a = bike ? -0.2 : car.long > 6 ? car.long / 2 - 1.7 : 0.1;
  const b = bike ? 0 : (Math.sin(dir - car.dir) < 0 ? -1 : 1) * (car.wide / 2 + 0.12);
  const [c, s] = [Math.cos(car.dir), Math.sin(car.dir)];
  return { x: car.x + c * a - s * b, y: car.y + s * a + c * b };
}
/**
 * A shot counts from the middle of a car, or whoever aims would miss by as much as the window is off. It looks
 * like this: out of the window, and to the same spot. Without a car it stays as it is.
 */
export function outOf(
  car: Loose | null,
  from: Muzzle,
  far: number,
  seat = 0,
): Muzzle & { far: number } {
  const { x, y, h, dir } = from;
  if (!car) return { x, y, h, dir, far };
  if (isTank(car)) {
    // Out of the end of the barrel, or before what that touches already.
    const at = Math.max(0, Math.min(BARREL_ENDS, far - 0.5));
    return { x: x + Math.cos(dir) * at, y: y + Math.sin(dir) * at, h, dir, far: far - at };
  }
  const w = windowOf(car, dir, seat);
  const [dx, dy] = [x + Math.cos(dir) * far - w.x, y + Math.sin(dir) * far - w.y];
  return { ...w, h, dir: Math.atan2(dy, dx), far: Math.hypot(dx, dy) };
}

/** Metres: something in a shop that is lower than this, such as a counter, a bullet goes over. */
const TALL = 1.15;
/** The same in a shop, on a floor of a mall or in a hotel. */
export function traceInside<F extends Pick<Friend, "x" | "y">>(
  inside: Inside,
  { x, y, dir }: Muzzle,
  reach: number,
  friends: readonly F[],
  /** Who came in from the street. */
  others: readonly Walker[] = [],
  /** Glass that does not stop it: all of it, when it comes from the street, or only that in the outside of the building. */
  through: "all" | "outer" | null = null,
): Stop<F> {
  const { unit, people } = inside;
  const from = inside.toRoom(x, y);
  const [mx, my] = [Math.cos(dir), Math.sin(dir)];
  // Which way it goes, seen from the shop.
  const [c, s] = [mx * unit.ux + my * unit.uy, my * unit.ux - mx * unit.uy];
  let best: Stop<F> = { far: reach };
  const meet = (far: number | null, what: Omit<Stop<F>, "far">) => {
    if (far !== null && far < best.far) best = { far, ...what };
  };
  const ahead = ({ a0, a1, b0, b1 }: Rect) => {
    const size = { long: a1 - a0, wide: b1 - b0, vx: 0, vy: 0, spin: 0, mass: 0 };
    const box = { x: (a0 + a1) / 2, y: (b0 + b1) / 2, dir: 0, ...size };
    return boxAhead(box, from.a, from.b, c, s);
  };
  for (const r of inside.shut) meet(ahead(r), { hard: true });
  const low: { piece: Piece; far: number }[] = [];
  const glass: number[] = [];
  for (const piece of inside.pieces) {
    if (piece.lock && inside.isOpen(piece.lock)) continue;
    const far = ahead(piece);
    if (far === null) continue;
    if (piece.high < TALL) low.push({ piece, far });
    else if (piece.pane && (through === "all" || (through && piece.outer))) glass.push(far);
    else if (piece.pane) meet(far, { hard: true, glass: true });
    else meet(far, { hard: true, piece });
  }
  people.forEach((p, person) => {
    if (p.down <= 0) meet(roundAhead({ x: p.a, y: p.b }, BROAD, from.a, from.b, c, s), { person });
  });
  for (const friend of friends) {
    const { a, b } = inside.toRoom(friend.x, friend.y);
    meet(roundAhead({ x: a, y: b }, BROAD, from.a, from.b, c, s), { friend });
  }
  for (const walker of others) {
    if (walker.state === "fly" || walker.state === "lie") continue;
    const { a, b } = inside.toRoom(walker.x, walker.y);
    meet(roundAhead({ x: a, y: b }, BROAD, from.a, from.b, c, s), { walker });
  }
  const panes = glass.filter((far) => far < best.far);
  if (panes.length > 0) best = { ...best, panes };
  const under = low.filter((l) => l.far < best.far).sort((p, q) => q.far - p.far);
  return under.length > 0 ? { ...best, grazed: under.map((l) => l.piece) } : best;
}

/** Metres that the outside of a building can lie before the shop in it, as the street knows it. */
const FRONT = 0.8;
/**
 * Whether a line from the street goes into a shop (feedback 284 and 285): through a window, whole or broken, through its door,
 * or through a hole in it. Gives back after how many metres, or null when it ends against a wall. `pieces`: of the whole shop.
 */
export function entryOf(
  unit: Unit,
  pieces: readonly Piece[],
  gone: ReadonlySet<string>,
  { x, y, dir }: Muzzle,
  reach: number,
): number | null {
  const { a, b } = inUnit(unit, x, y);
  const [mx, my] = [Math.cos(dir), Math.sin(dir)];
  const [c, s] = [mx * unit.ux + my * unit.uy, my * unit.ux - mx * unit.uy];
  const still = { dir: 0, vx: 0, vy: 0, spin: 0, mass: 0 };
  const ahead = ({ a0, a1, b0, b1 }: Rect) => {
    const box = { x: (a0 + a1) / 2, y: (b0 + b1) / 2, long: a1 - a0, wide: b1 - b0, ...still };
    return boxAhead(box, a, b, c, s);
  };
  const far = ahead({ a0: 0, a1: unit.wide, b0: 0, b1: unit.deep });
  // Whoever stands in there already is no reason to look in from the street.
  if (far === null || far === 0 || far > reach) return null;
  const stops = pieces.some((p) => {
    if (!p.wall || p.pane || gone.has(p.key)) return false;
    const wall = ahead(p);
    return wall !== null && wall < far + FRONT;
  });
  return stops ? null : far;
}
/** How far along a line it comes out of a box that it begins in. Null: it does not begin in there. */
function boxPast(b: Box, x: number, y: number, c: number, s: number): number | null {
  if (!inBox(b, x, y, 0)) return null;
  const [bc, bs] = [Math.cos(b.dir), Math.sin(b.dir)];
  const [dx, dy] = [x - b.x, y - b.y];
  const side = (p: number, v: number, half: number) =>
    Math.abs(v) < 1e-9 ? Number.POSITIVE_INFINITY : ((v > 0 ? half : -half) - p) / v;
  return Math.min(
    side(dx * bc + dy * bs, c * bc + s * bs, b.long / 2),
    side(dy * bc - dx * bs, s * bc - c * bs, b.wide / 2),
  );
}
/** Metres that the wall of a building can be thick, at a slant, for what comes out of a shop. */
const THICK = 3;
/**
 * Whether a line from inside of a shop comes out on the street (feedback 344): through a window, whole or broken, through a door,
 * or through a hole in the wall. Gives back after how many metres it is really outside, or null when it does not get there.
 * `pieces`: of the whole shop. `walls`: of its building, as the street knows them.
 */
export function exitOf(
  unit: Unit,
  pieces: readonly Piece[],
  gone: ReadonlySet<string>,
  walls: readonly Wall[],
  { x, y, dir }: Muzzle,
  reach: number,
): number | null {
  const { wide, deep } = unit;
  const { a, b } = inUnit(unit, x, y);
  if (a <= 0 || a >= wide || b <= 0 || b >= deep) return null;
  const [mx, my] = [Math.cos(dir), Math.sin(dir)];
  const [c, s] = [mx * unit.ux + my * unit.uy, my * unit.ux - mx * unit.uy];
  const still = { vx: 0, vy: 0, spin: 0, mass: 0 };
  const room = { x: wide / 2, y: deep / 2, dir: 0, long: wide, wide: deep, ...still };
  const edge = boxPast(room, a, b, c, s);
  if (edge === null || edge >= reach) return null;
  const stops = pieces.some(({ wall, pane, key, a0, a1, b0, b1 }) => {
    if (!wall || pane || gone.has(key)) return false;
    const box = { x: (a0 + a1) / 2, y: (b0 + b1) / 2, dir: 0, long: a1 - a0, wide: b1 - b0 };
    const at = boxAhead({ ...box, ...still }, a, b, c, s);
    return at !== null && at < edge + 0.05;
  });
  if (stops) return null;
  // The outside of the building can lie a bit before the shop.
  let far = edge + 0.05;
  for (let k = 0; k < 4; k++) {
    const [px, py] = [x + mx * far, y + my * far];
    const more = walls.reduce((most, w) => {
      return w.low || w.bar ? most : Math.max(most, boxPast(w, px, py, mx, my) ?? 0);
    }, 0);
    if (more === 0) return far < reach ? far : null;
    far += more + 0.02;
    if (far > edge + THICK) return null;
  }
  return null;
}

/** Whether what stopped it on the street is the front of the shop that it goes into there. */
export const atFront = (stop: Pick<Stop, "far" | "glass">, entry: number): boolean =>
  stop.far > entry + FRONT || (stop.glass === true && stop.far > entry - FRONT);

/**
 * The first thing on the way of a bullet. `friends`: the other players it can hit. `own`: the car it comes out
 * of, which it never hits. `past`: who on the street it does not hit either.
 */
export function trace<F extends Pick<Friend, "x" | "y" | "h">>(
  around: Pick<World, "near" | "flow" | "loose" | "town">,
  { x, y, h, dir }: Muzzle,
  reach: number,
  friends: readonly F[],
  own: Loose | null = null,
  past: (w: Walker) => boolean = () => false,
): Stop<F> {
  const { near, flow, loose, town } = around;
  const [c, s] = [Math.cos(dir), Math.sin(dir)];
  let best: Stop<F> = { far: reach };
  const level = (other: number) => Math.abs(other - h) <= APART;
  const meet = (far: number | null, what: Omit<Stop<F>, "far">) => {
    if (far !== null && far < best.far) best = { far, ...what };
  };
  /** Close enough to look at. */
  const about = (o: { x: number; y: number }, size: number) =>
    Math.hypot(o.x - x, o.y - y) < best.far + size;

  for (const w of near.wallsAt(h)) {
    // Over the low wall of a car park they shoot into the street.
    if (!w.low && !w.bar && about(w, w.long + w.wide)) {
      meet(boxAhead(w, x, y, c, s), { hard: true, glass: true });
    }
  }
  if (reach > CLOSE) {
    // Further than what stands round them is known. Of what is there only the buildings stop it.
    const [ex, ey] = [x + c * reach, y + s * reach];
    const [x0, x1] = [Math.min(x, ex), Math.max(x, ex)];
    const [y0, y1] = [Math.min(y, ey), Math.max(y, ey)];
    for (const house of flow.finder.housesIn(x0, y0, x1, y1)) {
      for (const w of town.stands.wallsOf(house)) {
        if (!w.low && !w.bar) meet(boxAhead(w, x, y, c, s), { hard: true });
      }
    }
  }
  for (const p of near.panels) {
    // Through a mesh and over a hedge it flies on.
    if (p.kind.heavy && Math.abs(h) < 1) meet(boxAhead(p, x, y, c, s), {});
  }
  for (const k of near.kerbs) {
    if (!level(k.h) || !about(k, 8)) continue;
    if (k.what === "car") {
      const box = boxOfKerb(k, town.stands.vehicleAt(k));
      meet(boxAhead(box, x, y, c, s), { car: () => town.unpark(k), hard: true });
    } else if (k.round && k.round >= THIN && !k.pole) {
      const thing = k.what === "loose" ? { thing: k } : {};
      meet(roundAhead(k, k.round, x, y, c, s), { ...thing, hard: k.what !== "tree" });
    }
  }
  for (const cart of near.carts) {
    if (Math.abs(h) < 1) meet(boxAhead(boxOfCart(cart), x, y, c, s), { cart });
  }
  for (const car of loose) {
    if (car !== own && level(car.h) && about(car, car.long)) {
      meet(boxAhead(car, x, y, c, s), { car: () => car, hard: true });
    }
  }
  for (const b of flow.bodies) {
    if (!b.vehicle || !level(b.h) || !about(b, b.long)) continue;
    // A tram does not mind.
    const it = b.kind === "tram" ? {} : { car: () => town.outOfTraffic(b) };
    for (const box of boxesOf(b)) meet(boxAhead(box, x, y, c, s), { ...it, hard: true });
  }
  for (const walker of flow.people.walkers) {
    if (walker.state === "fly" || walker.state === "lie" || !level(walker.low)) continue;
    if (past(walker)) continue;
    meet(roundAhead(walker, BROAD, x, y, c, s), { walker });
  }
  for (const friend of friends) {
    if (level(friend.h)) meet(roundAhead(friend, BROAD, x, y, c, s), { friend });
  }
  return best;
}
