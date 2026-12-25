/**
 * Fire in a shop (feedback 203). From where a bottle broke it goes slowly from shelf to shelf, until nothing is left that
 * burns, and then the shop is a ruin that is open to the street. In a mall it stays in the shop it is in, as long as the walls
 * and the windows of that shop stand. Only the device that runs the town works it out. No screen, and dice that always fall the
 * same way.
 */
import { hash, hashText, unit } from "../map/index";
import type { Point, Rect } from "../shops/layout";
import { ashKey, frontKey, type Piece } from "../shops/pieces";
import { onMapOf, type Unit } from "../shops/units";
import { shopId } from "./company";
import { crosses } from "./detour";
import type { Guest, Town } from "./town";

/** Seconds that one thing burns: at least, and how many more at most. */
const [BURNS, MORE] = [10, 6];
/** Seconds between two looks, metres it can jump from one thing to the next, and how likely it does that in one look. */
const [LOOKS, JUMPS, CATCHES] = [0.5, 2.6, 0.03];
/** The last one that burns in a shop never goes out before it lit the next one, this far away at most. */
const REACHES = 14;
/** Metres from something that burns in which a window can burst, and how likely in one look. */
const [HOT, BURSTS] = [2.8, 0.03];
/** The most that burns at the same time, in one shop and in the whole city. After that it waits. */
const [IN_ONE, IN_ALL] = [14, 36];
/** With this part of all that burns gone, a shop has burnt down. */
const DOWN = 0.55;

/** One thing that burns. */
export interface Flame {
  piece: Piece;
  in: Unit;
  x: number;
  y: number;
  h: number;
  left: number;
  by: Guest | null;
  shop: number;
}
const burnsWell = (p: Piece) => p.kind.name === "boards";
/** Metres between the sides of two things. */
const between = (p: Rect, q: Rect) =>
  Math.hypot(Math.max(0, p.a0 - q.a1, q.a0 - p.a1), Math.max(0, p.b0 - q.b1, q.b0 - p.b1));
const middle = (r: Rect): Point => ({ a: (r.a0 + r.a1) / 2, b: (r.b0 + r.b1) / 2 });
const dot = ({ a, b }: Point): Rect => ({ a0: a, a1: a, b0: b, b1: b });

export class Spread {
  readonly all: Flame[] = [];
  private readonly names = new Set<string>();
  private rests = LOOKS;
  private thrown = 0;
  constructor(private readonly town: Town) {}

  private roll(): number {
    return unit(hash(this.thrown++, 23, 5, 907));
  }
  /** The shop with this number, or on the street the one there that is open to it, and where in it that spot is. */
  private place(x: number, y: number, shop: number, reach: number): [Unit, Point] | null {
    const { stands } = this.town;
    const u = shop === 0 ? stands.openAt(x, y, reach) : stands.unitOf(shop, x, y);
    if (!u) return null;
    const [dx, dy] = [x - u.x, y - u.y];
    return [u, { a: dx * u.ux + dy * u.uy, b: dy * u.ux - dx * u.uy }];
  }

  /**
   * Fire at a spot in a shop: what stands within so many metres of it may begin to burn, with these odds. `shop`: its number, or
   * 0 on the street, and then it is one that is open to the street.
   */
  light(
    x: number,
    y: number,
    h: number,
    shop: number,
    reach: number,
    odds: number,
    by: Guest | null,
  ) {
    const [u, at] = this.place(x, y, shop, reach) ?? [];
    if (!u || !at) return;
    for (const p of this.town.stands.roomIn(u).pieces) {
      if (between(dot(at), p) > reach || !this.fresh(p) || this.roll() >= odds) continue;
      if (!this.held(u, at, middle(p))) this.begin(u, p, h, by);
    }
  }
  /** The same, but only the closest thing that burns, and that one for sure. */
  catches(x: number, y: number, h: number, shop: number, reach: number, by: Guest | null) {
    const [u, at] = this.place(x, y, shop, reach) ?? [];
    if (u && at) this.next(u, dot(at), h, reach, by);
  }
  /** `own`: only in this shop of a mall. */
  private next(
    u: Unit,
    from: Rect,
    h: number,
    reach: number,
    by: Guest | null,
    own: Rect | null = null,
  ): boolean {
    let [best, least] = [null as Piece | null, reach];
    for (const p of this.town.stands.roomIn(u).pieces) {
      const far = between(from, p);
      if (far >= least || !this.fresh(p) || (own && this.stall(u, middle(p)) !== own)) continue;
      if (this.held(u, middle(from), middle(p))) continue;
      [best, least] = [p, far];
    }
    return best !== null && this.begin(u, best, h, by);
  }
  private fresh(p: Piece): boolean {
    return burnsWell(p) && !this.names.has(p.key) && !this.town.stands.taken.has(p.key);
  }
  /** Which of the shops in a mall that is. Null: the hall. Everywhere else there is only one. */
  private stall(u: Unit, { a, b }: Point): Rect | null {
    const { halls } = this.town.stands.roomIn(u).room;
    const within = ({ rect: r }: { rect: Rect }) =>
      a >= r.a0 && a <= r.a1 && b >= r.b0 && b <= r.b1;
    return halls?.stalls.find(within)?.rect ?? null;
  }
  /**
   * Whether a wall or a window that still stands keeps the fire from going from one spot to the other. In one and the same shop
   * nothing does: its own walls are only thin.
   */
  private held(u: Unit, p: Point, q: Point): boolean {
    const { stands } = this.town;
    const { room, pieces } = stands.roomIn(u);
    if (!room.halls) return false;
    const [own, other] = [this.stall(u, p), this.stall(u, q)];
    if (own && own === other) return false;
    const [from, to] = [
      { x: p.a, y: p.b },
      { x: q.a, y: q.b },
    ];
    return pieces.some((w) => {
      if (!w.wall || stands.taken.has(w.key)) return false;
      const { a, b } = middle(w);
      const box = { x: a, y: b, dir: 0, long: w.a1 - w.a0, wide: w.b1 - w.b0 };
      return crosses(box, from, to, 0);
    });
  }
  private full(shop: number): boolean {
    return this.all.length >= IN_ALL || this.all.filter((f) => f.shop === shop).length >= IN_ONE;
  }
  /** False: there is no room for one more fire now. */
  private begin(u: Unit, piece: Piece, h: number, by: Guest | null): boolean {
    const id = shopId(hashText(u.key));
    if (this.full(id)) return false;
    const { a, b } = middle(piece);
    const [x, y] = onMapOf(u, a, b);
    // Whoever sees the smoke calls.
    if (!this.all.some((f) => f.shop === id)) this.town.police.crime(by, "wreck", x, y);
    this.names.add(piece.key);
    this.all.push({ piece, in: u, x, y, h, left: BURNS + this.roll() * MORE, by, shop: id });
    return true;
  }

  /** One step of `dt` seconds. */
  step(dt: number) {
    if (this.all.length === 0) return;
    for (const f of [...this.all]) {
      f.left -= dt;
      if (f.left <= 0 || this.town.stands.taken.has(f.piece.key)) this.ends(f);
    }
    this.rests -= dt;
    if (this.rests > 0) return;
    this.rests = LOOKS;
    const { stands } = this.town;
    for (const f of [...this.all]) {
      const here = middle(f.piece);
      for (const p of stands.roomIn(f.in).pieces) {
        const far = between(f.piece, p);
        if (p.pane && far < HOT && !stands.taken.has(p.key) && this.roll() < BURSTS) {
          const { a, b } = middle(p);
          const [x, y] = onMapOf(f.in, a, b);
          this.town.tearDown(p.key, x, y, x - f.x, y - f.y, "glass", f.by);
        }
        if (far > JUMPS || !this.fresh(p) || this.roll() >= CATCHES) continue;
        if (!this.held(f.in, here, middle(p))) this.begin(f.in, p, f.h, f.by);
      }
    }
  }
  /** Nothing is left of it but ash. */
  private ends(f: Flame) {
    const { town } = this;
    const { stands } = town;
    const own = this.stall(f.in, middle(f.piece));
    const others = this.all.filter((o) => o !== f && o.shop === f.shop);
    // In a hall between two shops it can go out. In a shop it goes on until nothing is left.
    const last = !others.some((o) => this.stall(o.in, middle(o.piece)) === own);
    const goes = last && (!f.in.mall || own !== null);
    if (goes && !this.next(f.in, f.piece, f.h, REACHES, f.by, own) && this.full(f.shop)) {
      // There is more here that burns, but too much burns already. It waits for that.
      f.left = 1;
      return;
    }
    this.all.splice(this.all.indexOf(f), 1);
    this.names.delete(f.piece.key);
    if (!stands.taken.has(f.piece.key)) {
      stands.take(ashKey(f.piece.key), f.x, f.y);
      town.tearDown(f.piece.key, f.x, f.y, 0, 0, "ash", f.by);
    }
    if (!this.all.some((o) => o.shop === f.shop)) this.ruins(f);
  }
  /** The fire is out. When most of a shop is gone its windows are too, and everybody can walk and drive in. */
  private ruins({ in: u, by, x, y }: Flame) {
    const { stands } = this.town;
    if (u.mall || stands.isOpen(u)) return;
    const wood = stands.roomIn(u).pieces.filter(burnsWell);
    const gone = wood.filter((p) => stands.taken.has(p.key)).length;
    if (gone < wood.length * DOWN) return;
    this.town.tearDown(frontKey(u), x, y, 0, 0, "ash", by);
    for (const p of stands.roomIn(u).pieces) {
      if (p.pane && !stands.taken.has(p.key)) stands.take(p.key, x, y);
    }
  }
  /** Water on it. What is put out in time still stands. */
  quench(wet: (x: number, y: number) => boolean) {
    for (const f of this.all.filter((o) => wet(o.x, o.y))) {
      this.all.splice(this.all.indexOf(f), 1);
      this.names.delete(f.piece.key);
    }
  }
}
