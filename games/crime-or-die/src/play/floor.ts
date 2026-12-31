/**
 * The floor of a shop for officers who come in after somebody (feedback 257 and 259): what they can see from where they stand,
 * the way from one spot to the next, and where they look. A shop lies on the map where its building is, so who walks in there
 * is somebody on the street with other walls round them. What they do in there is in `patrol.ts`. No screen.
 */
import { type Piece, shutIn } from "../shops/pieces";
import type { Exit, Lift, Room } from "../shops/room";
import type { Point, Rect } from "../shops/spots";
import type { Unit } from "../shops/unit";
import { inUnit, onMapOf } from "../shops/units";
import type { Indoors } from "../traffic/people";
import { IN_SHOP } from "./law";
import type { Stands } from "./nearby";
import { boxAhead } from "./shots";

export interface Spot {
  x: number;
  y: number;
  /** Metres above the street, of who plays and of the others. Only a station asks: a shop has one floor. */
  h?: number;
  low?: number;
}
/** A door in the wall, with a spot on both sides of it. */
export interface Door extends Spot {
  out: Spot;
  in: Spot;
}
/** Where officers go in after somebody: a shop, or a station (`stationfloor.ts`). */
export interface Premises extends Indoors {
  /** Metres they see in there, and at how many spots one of them looks before all of them give up. */
  readonly sight: number;
  readonly corners: number;
  /** Whether nothing as tall as they are stands between two spots. */
  clear(from: Spot, to: Spot): boolean;
  /** The door to the street that is closest to a spot. */
  door(at: Spot): Door;
  /** Whether this spot is in there. */
  holds(at: Spot): boolean;
  /** The way to a spot, or as close to it as they can get. Empty: there is none. */
  way(from: Spot, to: Spot): Spot[];
  /** Somewhere to look for somebody. `dice`: from 0 to 1. */
  corner(dice: number): Spot;
}
/** Metres: what is lower than this they see over, such as a counter. */
const TALL = 1.15;
/** Metres before the door and behind it, for who goes through. */
const [BEFORE, BEHIND] = [1.1, 1];
/** How likely an officer looks in the room behind the shop, every time they look somewhere. */
const BACK = 0.06;
/** Metres to each side that somebody needs, and between two looks at whether there is room. */
const [HALF, LOOK] = [0.32, 0.25];

export class Floor implements Premises {
  readonly sight = IN_SHOP.far;
  readonly corners = 3;
  constructor(
    readonly unit: Unit,
    /** The number of it: see `Company.id`. */
    readonly id: number,
    private readonly stands: Stands,
  ) {}
  private get room(): Room {
    return this.stands.roomIn(this.unit).room;
  }
  private get pieces(): readonly Piece[] {
    return this.stands.roomIn(this.unit).pieces;
  }

  /** What stands there now, and nobody walks through. */
  private there(p: Piece): boolean {
    return !this.stands.taken.has(p.key) && !p.rope;
  }
  /** Whether nothing as tall as they are stands between two spots. A window hides nobody. */
  clear(from: Spot, to: Spot): boolean {
    const [p, q] = [inUnit(this.unit, from.x, from.y), inUnit(this.unit, to.x, to.y)];
    const blocks = (o: Piece) => o.high >= TALL && !o.pane && this.there(o);
    return this.open(p, q, [...this.pieces.filter(blocks), ...shutIn(this.room)]);
  }
  private open(p: Point, q: Point, things: readonly Rect[]): boolean {
    const far = Math.hypot(q.a - p.a, q.b - p.b);
    if (far < 0.05) return true;
    const [c, s] = [(q.a - p.a) / far, (q.b - p.b) / far];
    return things.every(({ a0, a1, b0, b1 }) => {
      const still = { vx: 0, vy: 0, spin: 0, mass: 0 };
      const box = { x: (a0 + a1) / 2, y: (b0 + b1) / 2, dir: 0, long: a1 - a0, wide: b1 - b0 };
      const at = boxAhead({ ...box, ...still }, p.a, p.b, c, s);
      return at === null || at > far;
    });
  }

  /** All doors to the street: where they stand before one, and where they are when they went through. */
  doors(): Door[] {
    const { room, unit } = this;
    const own: Exit = { a: room.door, b: 0, da: 0, db: -1, half: room.half };
    const exits = room.halls?.exits ?? [];
    return (exits.length > 0 ? exits : [own]).map((e) => {
      const spot = (much: number): Spot => {
        const [x, y] = onMapOf(unit, e.a + e.da * much, e.b + e.db * much);
        return { x, y };
      };
      const [x, y] = onMapOf(unit, e.a, e.b);
      return { x, y, out: spot(BEFORE), in: spot(-BEHIND) };
    });
  }
  /** The one closest to a spot. */
  door(at: Spot): Door {
    const far = (d: Spot) => Math.hypot(d.x - at.x, d.y - at.y);
    const [best] = this.doors().sort((d, e) => far(d) - far(e));
    if (!best) throw new Error(`No door in ${this.unit.key}`);
    return best;
  }
  /** Which floor of the building it is, and the stairs and lifts from there to others. */
  get level(): number {
    return this.unit.mall?.level ?? 0;
  }
  get lifts(): readonly Lift[] {
    return this.room.halls?.lifts ?? [];
  }

  /** Whether somebody can walk straight on from one spot to another. */
  private walks(p: Point, q: Point): boolean {
    const { grid } = this.room;
    const far = Math.hypot(q.a - p.a, q.b - p.b);
    const steps = Math.ceil(far / LOOK);
    for (let k = 0; k <= steps; k++) {
      const t = steps === 0 ? 0 : k / steps;
      const [a, b] = [p.a + (q.a - p.a) * t, p.b + (q.b - p.b) * t];
      for (const [da, db] of [
        [HALF, HALF],
        [-HALF, HALF],
        [HALF, -HALF],
        [-HALF, -HALF],
      ] as const) {
        if (!grid.isOpen(a + da, b + db)) return false;
      }
    }
    return true;
  }
  passes(from: Spot, to: Spot): boolean {
    const { unit } = this;
    return this.walks(inUnit(unit, from.x, from.y), inUnit(unit, to.x, to.y));
  }
  /** Whether this spot is in there. */
  holds({ x, y }: Spot): boolean {
    const { a, b } = inUnit(this.unit, x, y);
    const { wide, deep } = this.room;
    return a > 0 && a < wide && b > 0 && b < deep;
  }
  /** The way to a spot, or as close to it as they can get. Empty: there is none. */
  way(from: Spot, to: Spot): Spot[] {
    const { unit, room } = this;
    const [p, q] = [inUnit(unit, from.x, from.y), inUnit(unit, to.x, to.y)];
    return this.straight(p, room.grid.path(p, q) ?? []);
  }
  /** The way to the first spot from where they see it, no more than so many metres away. Empty: there is none. */
  wayNear(from: Spot, to: Spot, far: number): Spot[] {
    const { unit, room } = this;
    const [p, q] = [inUnit(unit, from.x, from.y), inUnit(unit, to.x, to.y)];
    const sees = (o: Point) => {
      if (Math.hypot(o.a - q.a, o.b - q.b) > far) return false;
      const [x, y] = onMapOf(unit, o.a, o.b);
      return this.clear({ x, y }, to);
    };
    return this.straight(p, room.grid.pathTo(p, sees) ?? []);
  }
  /** From every spot straight on to the furthest one they can walk to, and not along the squares. */
  private straight(from: Point, line: readonly Point[]): Spot[] {
    const { unit } = this;
    const out: Point[] = [];
    let at = from;
    for (let k = 0; k < line.length; ) {
      let next = line.length - 1;
      while (next > k && !this.walks(at, line[next] as Point)) next--;
      at = line[next] as Point;
      out.push(at);
      k = next + 1;
    }
    return out.map(({ a, b }) => {
      const [x, y] = onMapOf(unit, a, b);
      return { x, y };
    });
  }
  /**
   * Somewhere to look for somebody. `dice`: from 0 to 1. Mostly between the shelves, and hardly ever in the room behind the
   * shop: that is a good place to hide.
   */
  corner(dice: number): Spot {
    const { room, unit } = this;
    const { spots, tills, split, deep, wide } = room;
    const back = split < deep - 1.5 && dice < BACK;
    const all: Point[] = [...spots, ...tills.map((t) => t.pay)];
    const some = all[Math.floor(((dice - BACK) / (1 - BACK)) * all.length)];
    const middle = { a: wide / 2, b: (back ? split + deep : Math.min(split, deep)) / 2 };
    const { a, b } = (back ? null : some) ?? middle;
    const [x, y] = onMapOf(unit, a, b);
    return { x, y };
  }
}
