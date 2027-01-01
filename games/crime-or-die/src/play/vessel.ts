/**
 * A container ship you can walk on while it sails. This is its plan, in metres of its own: `a` along it to the bow, `b` to
 * the right. And how that plan lies on the map now: the deck that carries people, and the containers and railings that stop
 * them and stop bullets. See docs/crime-or-die/ships.md. No screen.
 */
import type { Car } from "../drive/car";
import type { Vehicle } from "../drive/vehicles";
import { hash, unit } from "../map/num";
import { boards, type Plan, planOf, type Slab } from "./decks";
import type { Ramp } from "./height";
import type { Wall } from "./kerb";

/** How long and wide it is, and how high its deck lies. The hull is straight up to `bow`, and gets narrow from there. */
export const SHIP = { long: 106, wide: 22, deck: 6, bow: 36, name: "debtor" } as const;
export const isShip = ({ vehicle }: { vehicle: Vehicle }): boolean => vehicle.name === SHIP.name;
/** What whoever steers it looks at: some water before the bow, and not the bridge they stand on. */
export function lookoutOf({ x, y, dir, vx, vy }: Car) {
  const far = 22;
  return { x: x + Math.cos(dir) * far, y: y + Math.sin(dir) * far, vx, vy };
}
/** Metres of a container, and how many of them can stand on top of each other. */
export const BOX = { long: 12.2, wide: 2.45, high: 2.6, most: 3 } as const;
/**
 * The tower with the bridge on top. Its door is on the side of the containers, and whoever steers stands there. It is lower
 * than a real one, or from above it would hide everybody who stands beside it.
 */
export const HOUSE = { a0: -45, a1: -35, b0: -8, b1: 8, high: 2.9 } as const;
export const HELM = { a: -33.2, b: 0 } as const;
/** A ladder on both sides close to the stern: where it is, and how wide the railing is open there. */
export const LADDER = { a: -49.5, open: 2.2 } as const;
/** Where somebody can stand guard, in metres of the ship, and which way they look: 0 is to the bow. */
export const POSTS = [
  [-47.5, 5.5, Math.PI / 2],
  [-31.5, -5.5, 0],
  [-15.8, 4.8, 0],
  [-1.4, -4.8, Math.PI],
  [12.9, 0.8, Math.PI],
  [30.5, 6.6, Math.PI / 2],
  [-47.5, -5.5, -Math.PI / 2],
  [-31.5, 6, 0],
  [12.9, -7, 0],
  [40, 0, 0],
] as const;
/** Metres from the foot of a ladder that somebody can grab it, and from the wheel. */
export const [GRABS, STEERS] = [5.5, 1.9] as const;

/** Containers on one spot of the deck. */
export interface Stack {
  a: number;
  b: number;
  high: number;
  /** For its colours. */
  dice: number;
}

/** Half of how wide the deck is there, and the hull below it: see `features/ships/draw-hull.ts`. */
export function halfAt(a: number): number {
  const half = SHIP.wide / 2;
  if (Math.abs(a) > SHIP.long / 2) return 0;
  const t = Math.max(0, (a - SHIP.bow) / (SHIP.long / 2 - SHIP.bow));
  return half * Math.sqrt(1 - t * t * 0.94);
}

/** Rows of containers along the ship, and five next to each other. Between them you can walk. */
const BAYS = [-23, -8.6, 5.8, 20.2] as const;
const COLUMNS = [-7.2, -2.5, 0, 2.5, 7.2] as const;
/** What stands on its deck. `dice`: 0 to 1, another one for every ship. */
export function stacksOf(dice: number): Stack[] {
  const out: Stack[] = [];
  const seed = Math.round(dice * 1e6);
  let k = 0;
  for (const a of BAYS) {
    for (const b of COLUMNS) {
      k++;
      const roll = unit(hash(seed, k, 0, 977));
      const outer = Math.abs(b) > 5;
      // Along the sides some are missing, so there is somewhere to go and something to hide behind.
      const steps = outer ? [0.3, 0.75, 1] : [0, 0.12, 0.6];
      const high = steps.filter((s) => roll >= s).length;
      if (high > 0) out.push({ a, b, high, dice: unit(hash(seed, k, 1, 977)) });
    }
  }
  return out;
}

/** How many levels are left of every stack once so many containers are gone. Those along the railing go first. */
export function leftOf(stacks: readonly Stack[], gone: number): Map<number, number> {
  const order = stacks.map((s, k) => ({ k, s })).sort((p, q) => edge(q.s) - edge(p.s));
  const left = new Map<number, number>();
  let more = gone;
  for (const { k, s } of order) {
    if (more <= 0) break;
    const off = Math.min(more, s.high);
    left.set(k, s.high - off);
    more -= off;
  }
  return left;
}
const edge = ({ a, b }: Stack): number => Math.abs(b) * 10 + a / 100;

/** The railing: both sides with an opening at the ladders, the stern, and round the bow. */
function railsOf(): Slab[] {
  const [half, thin] = [SHIP.wide / 2 - 0.2, 0.3];
  const out: Slab[] = [];
  const stern = -SHIP.long / 2;
  const [open0, open1] = [LADDER.a - LADDER.open / 2, LADDER.a + LADDER.open / 2];
  for (const side of [-1, 1]) {
    for (const [from, to] of [
      [stern, open0],
      [open1, SHIP.bow],
    ] as const) {
      out.push({ a: (from + to) / 2, b: side * half, long: to - from, wide: thin, turn: 0 });
    }
    const steps = 6;
    const reach = SHIP.long / 2 - SHIP.bow;
    for (let k = 0; k < steps; k++) {
      const [p, q] = [SHIP.bow + (reach * k) / steps, SHIP.bow + (reach * (k + 1)) / steps];
      const [bp, bq] = [side * (halfAt(p) - 0.2), side * (halfAt(q - 0.01) - 0.2)];
      const turn = Math.atan2(bq - bp, q - p);
      const long = Math.hypot(q - p, bq - bp) + 0.3;
      out.push({ a: (p + q) / 2, b: (bp + bq) / 2, long, wide: thin, turn });
    }
  }
  out.push({ a: stern + 0.2, b: 0, long: thin, wide: SHIP.wide, turn: 0 });
  // The blunt nose.
  const nose = SHIP.long / 2 - 0.2;
  out.push({ a: nose, b: 0, long: thin, wide: halfAt(nose) * 2 + 0.4, turn: 0 });
  return out;
}
export const RAILS = railsOf();
const HOUSED: Slab = {
  a: (HOUSE.a0 + HOUSE.a1) / 2,
  b: (HOUSE.b0 + HOUSE.b1) / 2,
  long: HOUSE.a1 - HOUSE.a0,
  wide: HOUSE.b1 - HOUSE.b0,
  turn: 0,
};
export const STILL = { vx: 0, vy: 0, spin: 0, mass: 0 } as const;
/** The same for the container ship as for the others in `decks.ts`. */
const OF_SHIP: Plan = {
  ...{ long: SHIP.long, wide: SHIP.wide, deck: SHIP.deck, from: -SHIP.long / 2, to: SHIP.long / 2 },
  ...{ half: halfAt, solid: [HOUSED], rails: RAILS, helm: HELM, ladder: LADDER, bump: () => 0 },
};
/** What of a boat somebody can walk on. Null: nothing. */
export const deckFor = (vehicle: Vehicle): Plan | null =>
  isShip({ vehicle }) ? OF_SHIP : planOf(vehicle);

type Pose = { x: number; y: number; dir: number };
const mapped = ({ x, y, dir }: Pose, a: number, b: number): [number, number] => {
  const [c, s] = [Math.cos(dir), Math.sin(dir)];
  return [x + c * a - s * b, y + s * a + c * b];
};
const planned = ({ x, y, dir }: Pose, px: number, py: number): [number, number] => {
  const [c, s, ex, ey] = [Math.cos(dir), Math.sin(dir), px - x, py - y];
  return [ex * c + ey * s, ey * c - ex * s];
};
/** Where whoever steers it stands, on the map. */
export const helmOf = (ship: Pose): [number, number] => mapped(ship, HELM.a, HELM.b);
/** Somebody or something on its deck: it goes where the ship goes, and turns with it. */
export interface Rider {
  x: number;
  y: number;
  /** Where it was a step ago, to draw what lies in between. */
  px?: number;
  py?: number;
  /** Which way it looks. A car has that in radians. */
  dx?: number;
  dy?: number;
  dir?: number;
}

/** Something that carries who stands on it while it moves: a ship, or a loose part of a pier. */
export interface Floating {
  /** From its own plan to the map, and back. */
  toMap(a: number, b: number): [number, number];
  toOwn(x: number, y: number): [number, number];
  /** Which way it is turned. */
  readonly way: number;
}

/** Where somebody comes on board of one that lies there, from beside it. Null: it is too far. */
export function boardsAt(plan: Plan, pose: Pose, x: number, y: number): [number, number] | null {
  const at = boards(plan, ...planned(pose, x, y));
  return at && mapped(pose, at.a, at.b);
}
/** One ship that sails, or a boat big enough to walk on. */
export class Vessel implements Floating {
  readonly plan: Plan;
  /** Only on a container ship. */
  readonly stacks: Stack[];
  /** What stops people and bullets on its deck. The same boxes all the time, moved along with the ship. */
  readonly walls: Wall[] = [];
  /** The same without its railing. */
  readonly inner: readonly Wall[];
  readonly deck: Ramp;
  private readonly slabs: Slab[];
  /** Where it was when somebody last asked it to carry them. */
  private was: Pose;

  constructor(readonly car: Car & { dice: number }) {
    this.plan = deckFor(car.vehicle) ?? OF_SHIP;
    this.stacks = isShip(car) ? stacksOf(car.dice) : [];
    const { deck: z, from: a0, to: a1, solid, rails } = this.plan;
    const { long: l, wide: w } = BOX;
    const boxes = this.stacks.map(({ a, b }) => ({ a, b, long: l, wide: w, turn: 0 }));
    this.slabs = [...boxes, ...solid, ...rails];
    for (const { long, wide } of this.slabs) {
      this.walls.push({ x: 0, y: 0, dir: 0, long, wide, ...STILL, h: z });
    }
    this.inner = this.walls.slice(0, -rails.length);
    const half = this.plan.wide / 2;
    this.deck = { x: 0, y: 0, dx: 1, dy: 0, a0, a1, z0: z, z1: z, half };
    this.was = { x: car.x, y: car.y, dir: car.dir };
    this.follow();
  }
  /** Moves everything on it to where the ship is now. */
  follow() {
    const { car, slabs, walls, deck } = this;
    slabs.forEach(({ a, b, turn }, k) => {
      const [x, y] = mapped(car, a, b);
      Object.assign(walls[k] as Wall, { x, y, dir: car.dir + turn });
    });
    Object.assign(deck, { x: car.x, y: car.y, dx: Math.cos(car.dir), dy: Math.sin(car.dir) });
  }
  toMap(a: number, b: number): [number, number] {
    return mapped(this.car, a, b);
  }
  toShip(x: number, y: number): [number, number] {
    return planned(this.car, x, y);
  }
  toOwn(x: number, y: number): [number, number] {
    return this.toShip(x, y);
  }
  get way(): number {
    return this.car.dir;
  }
  /** Whether that lies on its deck, or at most so many metres outside of it. */
  holds(x: number, y: number, more = 0): boolean {
    const [a, b] = this.toShip(x, y);
    const { from, to, half } = this.plan;
    if (a < from - more || a > to + more) return false;
    return Math.abs(b) < Math.max(0.5, half(a)) + more;
  }
  /** Whether somebody that high stands on its deck, or falls on it in a moment. */
  carries(h: number): boolean {
    const { deck } = this.plan;
    return h > deck - Math.min(1.5, deck * 0.55) && h < deck + 2;
  }
  /** Takes everybody along who stood on it before it moved on. Gives back how far it turned. */
  carry(riders: Iterable<Rider>): number {
    const { car, was } = this;
    const turned = car.dir - was.dir;
    for (const r of riders) {
      const [a, b] = planned(was, r.x, r.y);
      const [x, y] = mapped(car, a, b);
      if (r.px !== undefined && r.py !== undefined) [r.px, r.py] = [r.px + x - r.x, r.py + y - r.y];
      [r.x, r.y] = [x, y];
    }
    this.was = { x: car.x, y: car.y, dir: car.dir };
    return turned;
  }
  /** Whether somebody stood on it before it moved on. */
  held(x: number, y: number): boolean {
    const [a, b] = planned(this.was, x, y);
    const { long, wide } = this.plan;
    return Math.abs(a) < long / 2 + 0.3 && Math.abs(b) < wide / 2 + 0.3;
  }
  /** Where something lies now that lay there on its deck when the ship was at `then`. Null: it lay beside it. */
  since(then: Pose, x: number, y: number): [number, number] | null {
    const [a, b] = planned(then, x, y);
    const { long, wide } = this.plan;
    if (Math.abs(a) > long / 2 + 0.3 || Math.abs(b) > wide / 2 + 0.3) return null;
    return mapped(this.car, a, b);
  }
  /** The top of the closest ladder, when its foot is close enough to grab. Of a low deck: the spot right inside its railing. */
  ladder(x: number, y: number): { x: number; y: number } | null {
    if (!this.plan.ladder) {
      const at = boardsAt(this.plan, this.car, x, y);
      return at && { x: at[0], y: at[1] };
    }
    const [a, b] = this.toShip(x, y);
    const side = Math.sign(b) || 1;
    const far = Math.hypot(a - LADDER.a, b - side * (SHIP.wide / 2));
    if (far > GRABS || Math.abs(b) < SHIP.wide / 2 - 0.5) return null;
    const [mx, my] = this.toMap(LADDER.a, side * (SHIP.wide / 2 - 1.3));
    return { x: mx, y: my };
  }
  /** Whether they stand at the door of the bridge. */
  atHelm(x: number, y: number): boolean {
    const [a, b] = this.toShip(x, y);
    const { helm } = this.plan;
    return Math.hypot(a - helm.a, b - helm.b) < STEERS;
  }
}
