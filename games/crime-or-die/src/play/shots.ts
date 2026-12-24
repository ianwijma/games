/**
 * The way a bullet goes: straight on, until something stops it. It is there at once, so whoever shoots hits
 * what they see. What it does to that is in `fight.ts`. No screen.
 */
import type { Box } from "../drive/car";
import type { Cart } from "../shops/carts";
import type { Walker } from "../traffic/people";
import type { Friend } from "./health";
import { APART } from "./height";
import { boxOfKerb, type Kerb } from "./nearby";
import { boxesOf, boxOfCart, type Loose } from "./town";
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
  /** It hit something hard, so there are sparks. */
  hard?: boolean;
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

/** The first thing on the way of a bullet. `friends`: the other players it can hit. */
export function trace<F extends Pick<Friend, "x" | "y" | "h">>(
  around: Pick<World, "near" | "flow" | "loose" | "town">,
  { x, y, h, dir }: Muzzle,
  reach: number,
  friends: readonly F[],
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
      meet(boxAhead(w, x, y, c, s), { hard: true });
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
    if (level(car.h) && about(car, car.long)) {
      meet(boxAhead(car, x, y, c, s), { car: () => car, hard: true });
    }
  }
  for (const b of flow.bodies) {
    if (!b.vehicle || !level(b.h) || !about(b, b.long)) continue;
    // A tram does not mind.
    const own = b.kind === "tram" ? {} : { car: () => town.outOfTraffic(b) };
    for (const box of boxesOf(b)) meet(boxAhead(box, x, y, c, s), { ...own, hard: true });
  }
  for (const walker of flow.people.walkers) {
    if (walker.state === "fly" || walker.state === "lie" || !level(walker.low)) continue;
    meet(roundAhead(walker, BROAD, x, y, c, s), { walker });
  }
  for (const friend of friends) {
    if (level(friend.h)) meet(roundAhead(friend, BROAD, x, y, c, s), { friend });
  }
  return best;
}
