/**
 * Shop windows that break, and what comes in through them. Three things that you see:
 *
 * - **An explosion on the street** (feedback 273 to 275): every window within reach breaks, and the glass flies away from the blast. From the
 *   street that is into the shop, further when it is bigger. Whoever stands close behind that window is cut by it, and can die of it.
 * - **A bottle** against a window goes in, and burns on the other side.
 * - **Fire right before a shop,** of an explosion or of a wreck, goes in where its front is broken.
 *
 * Only the device that runs the town works this out, so it is the same for everybody, and whoever caused it gets the money. A window that
 * somebody breaks by hand, with a bullet or with a car is `cracks`, on their own page. How anything breaks, and what that pays, is
 * `play/town/rubble.ts`. No screen, and dice that always fall the same way.
 */
import { hash, hashText, unit } from "../../map/num";
import { companyOf } from "../../play/companyof";
import { crosses } from "../../play/detour";
import type { Guest } from "../../play/guest";
import type { Town } from "../../play/town";
import { clamp } from "../../play/town/rubble";
import { shopId } from "../../shops/company";
import { BLOWN, blownKey, type Piece, paysFor } from "../../shops/pieces";
import type { Point, Rect } from "../../shops/spots";
import type { Unit } from "../../shops/unit";
import { inUnit, onMapOf } from "../../shops/units";

/** Windows break within this part of how far an explosion throws everything. */
const PANES = 0.75;
/** Metres that the glass flies in: at least, and how many more for every metre that the blast still had left. */
const [LEAST, MORE] = [1, 0.55];
/** Seconds that a piece of it is in the air, to know how fast it goes. */
const AIR = 0.55;
/** So many panes of one explosion are seen to break. A phone would not keep up with the bits of all of them. */
const SHOWN = 10;
/** What it does to somebody right behind the glass, of the 100 they can take, and from how much on they feel it. */
const [CUTS, FEELS] = [120, 15];
/** Of that, how much is left for somebody who plays, and the most it can be: they can not see it coming. */
const [OWN, MOST_OWN] = [0.5, 60];
/** How likely an explosion right before a hole in the front lights the shop. At the edge of its reach a quarter of that. */
const LIGHTS = 0.75;
/** Metres from which a wreck or a tree that burns does the same, how likely in one look, and seconds from one to the next. */
const [REACHES, CATCHES, LOOKS] = [3.4, 0.01, 0.5];

/** A window that breaks now. In the measures of its shop: where it is, and which way its glass goes, for how many metres. */
interface Pane {
  u: Unit;
  p: Piece;
  mid: Point;
  da: number;
  db: number;
  far: number;
  into: number;
}
const middle = (r: Rect): Point => ({ a: (r.a0 + r.a1) / 2, b: (r.b0 + r.b1) / 2 });
const offOf = (r: Rect, { a, b }: Point) =>
  Math.hypot(Math.max(0, r.a0 - a, a - r.a1), Math.max(0, r.b0 - b, b - r.b1));
const idOf = (u: Unit): number => shopId(hashText(u.key));
const isFlat = (r: Rect): boolean => r.a1 - r.a0 > r.b1 - r.b0;
/** Which way is in, seen from a piece of the outside. */
const inward = (u: Unit, p: Rect, mid: Point): 1 | -1 =>
  (isFlat(p) ? mid.b < u.deep / 2 : mid.a < u.wide / 2) ? 1 : -1;

export class Glass {
  private thrown = 0;
  private rests = LOOKS;
  constructor(private readonly town: Town) {}

  private roll(): number {
    return unit(hash(this.thrown++, 31, 7, 613));
  }

  /**
   * An explosion that throws everything within `size` metres. `shop`: the one it was in, or 0 for the street. `car`: it was no
   * weapon, so it hurts everybody, whoever began it.
   */
  blast(x: number, y: number, shop: number, size: number, by: Guest | null, car = false) {
    const { town } = this;
    const { stands } = town;
    const all = this.panes(x, y, shop, size * PANES);
    all.forEach(({ u, p, mid, da, db, into }, k) => {
      const [px, py] = onMapOf(u, mid.a, mid.b);
      const v = into / AIR;
      const [vx, vy] = [(da * u.ux - db * u.uy) * v, (da * u.uy + db * u.ux) * v];
      if (k < SHOWN) town.tearDown(p.key, px, py, vx, vy, "glass", by);
      else {
        stands.take(p.key, px, py);
        town.rubble(by, "glass", paysFor(p.key), px, py);
      }
    });
    // What a rocket does between the walls of a shop to who is in there, their own page knows: see `World.quake`.
    if (shop !== 0) return;
    for (const u of new Set(all.map((o) => o.u))) {
      const own = all.filter((o) => o.u === u && o.into >= LEAST);
      const deep = Math.round(Math.max(0, ...own.map((o) => o.into)));
      // So it still lies there for who comes in later.
      if (deep > 1) stands.take(blownKey(u, deep), u.x, u.y);
      if (own.length > 0) this.cuts(u, own, size, by, car);
    }
  }
  /** Every window that breaks, the closest first. */
  private panes(x: number, y: number, shop: number, reach: number): Pane[] {
    const { stands } = this.town;
    const own = shop === 0 ? null : stands.unitOf(shop, x, y);
    const units = shop === 0 ? stands.unitsNear(x, y, reach) : own ? [own] : [];
    return units
      .filter((u) => !stands.isDen(idOf(u)))
      .flatMap((u) => {
        const at = inUnit(u, x, y);
        const outside = at.a < 0 || at.a > u.wide || at.b < 0 || at.b > u.deep;
        return stands.roomIn(u).pieces.flatMap((p): Pane[] => {
          if (!p.pane || stands.taken.has(p.key)) return [];
          // A window between two shops of a mall is behind its outer wall.
          if (outside && !p.outer && !stands.isOpen(u)) return [];
          const far = offOf(p, at);
          return far < reach ? [{ u, p, far, ...this.flies(u, p, at, outside, reach - far) }] : [];
        });
      })
      .sort((o, q) => o.far - q.far);
  }
  /** Which way the glass goes and how far. `left`: metres that the blast still had left there. */
  private flies(u: Unit, p: Piece, at: Point, outside: boolean, left: number) {
    const mid = middle(p);
    const [ra, rb] = [mid.a - at.a, mid.b - at.b];
    const len = Math.hypot(ra, rb) || 1;
    const flat = isFlat(p);
    const through = flat ? rb : ra;
    const into = inward(u, p, mid);
    const way = outside && p.outer ? into : Math.sign(through) || into;
    // Mostly straight through the hole, and a bit on from where it came.
    const on = Math.max(0.6, Math.abs(through) / len) * way;
    const aside = ((flat ? ra : rb) / len) * 0.6;
    const v = Math.hypot(on, aside);
    const [da, db] = flat ? [aside / v, on / v] : [on / v, aside / v];
    // On the other side of the building it only falls out of its frame.
    if (outside && p.outer && through * way <= 0) return { mid, da, db, into: LEAST / 2 };
    const room = flat ? (way > 0 ? u.deep - mid.b : mid.b) : way > 0 ? u.wide - mid.a : mid.a;
    return { mid, da, db, into: Math.max(LEAST, Math.min(BLOWN, room - 0.6, LEAST + left * MORE)) };
  }

  // --- Who stands behind it ---

  /** What all that glass does to somebody there, and which way it pushes them. */
  private harm(u: Unit, own: readonly Pane[], q: Point, size: number) {
    let [much, da, db] = [0, 0, 0];
    for (const o of own) {
      const [ra, rb] = [q.a - o.mid.a, q.b - o.mid.b];
      const deep = ra * o.da + rb * o.db;
      const half = (isFlat(o.p) ? o.p.a1 - o.p.a0 : o.p.b1 - o.p.b0) / 2;
      if (deep < -0.4 || deep > o.into) continue;
      if (Math.abs(ra * o.db - rb * o.da) > half + 0.3 + deep * 0.3) continue;
      if (this.walled(u, { a: o.mid.a + o.da * 0.4, b: o.mid.b + o.db * 0.4 }, q)) continue;
      const hit = CUTS * (0.7 + size / 40) * (1 - Math.max(0, deep) / o.into);
      [much, da, db] = [much + hit, da + o.da * hit, db + o.db * hit];
    }
    const v = Math.hypot(da, db) || 1;
    const push = 1.5 + 4 * Math.min(1, much / 150);
    const [pa, pb] = [(da / v) * push, (db / v) * push];
    return { much, vx: pa * u.ux - pb * u.uy, vy: pa * u.uy + pb * u.ux };
  }
  /** Whether a wall that still stands is between two spots. Glass is no wall now, and nobody hides behind a shelf in time. */
  private walled(u: Unit, p: Point, q: Point): boolean {
    const { stands } = this.town;
    const [from, to] = [
      { x: p.a, y: p.b },
      { x: q.a, y: q.b },
    ];
    return stands.roomIn(u).pieces.some((w) => {
      if (!w.wall || w.pane || stands.taken.has(w.key)) return false;
      const { a, b } = middle(w);
      return crosses({ x: a, y: b, dir: 0, long: w.a1 - w.a0, wide: w.b1 - w.b0 }, from, to, 0);
    });
  }
  private cuts(u: Unit, own: readonly Pane[], size: number, by: Guest | null, car: boolean) {
    const { town } = this;
    const id = idOf(u);
    const place = companyOf(town, u, id);
    place.people.forEach((p, n) => {
      // Who is at home now is not in there, and who lies there already feels nothing.
      if (p.down > 0 || p.duty?.here === false || town.isFloored(id, n)) return;
      const { much, vx, vy } = this.harm(u, own, p, size);
      // Some are lucky.
      const felt = much * (0.75 + 0.5 * unit(hash(id, n, 3, 19)));
      if (felt >= FEELS) town.cut(place, n, felt, { vx, vy, hurts: true, burns: false }, by);
    });
    for (const w of [...town.flow.people.walkers]) {
      if (w.indoors?.id !== id) continue;
      const { much, vx, vy } = this.harm(u, own, inUnit(u, w.x, w.y), size);
      if (much >= FEELS) town.punch(w, much, vx, vy, by, true);
    }
    for (const g of town.guests) {
      if (g.shop !== id || (!car && !town.reaches(by, g))) continue;
      const { much, vx, vy } = this.harm(u, own, inUnit(u, g.hero.x, g.hero.y), size);
      if (much >= FEELS) g.mugged(Math.min(MOST_OWN, much * OWN), vx, vy, "blast");
    }
  }

  // --- Fire ---

  /** A bottle breaks against the front of a shop. When that is a window it goes in, and burns on the other side. */
  throughWindow(x: number, y: number, h: number, by: Guest | null) {
    if (Math.abs(h) > 1) return;
    const { town } = this;
    const { stands } = town;
    for (const u of town.nearTo(x, y)?.doors ?? []) {
      const [dx, dy] = [x - u.x, y - u.y];
      const [a, b] = [dx * u.ux + dy * u.uy, dy * u.ux - dx * u.uy];
      if (a < -1 || a > u.wide + 1 || b < -1 || b > u.deep + 1 || stands.isOpen(u)) continue;
      const pane = stands.roomIn(u).pieces.find((p) => {
        const [ea, eb] = [a - clamp(a, p.a0, p.a1), b - clamp(b, p.b0, p.b1)];
        return p.pane !== undefined && p.outer && Math.hypot(ea, eb) < 0.6;
      });
      if (!pane) continue;
      const mid = { a: (pane.a0 + pane.a1) / 2, b: (pane.b0 + pane.b1) / 2 };
      const [px, py] = onMapOf(u, mid.a, mid.b);
      if (!stands.taken.has(pane.key)) town.tearDown(pane.key, px, py, 0, 0, "glass", by);
      // A step further in, wherever that is from this side.
      const [ia, ib] = [clamp(a, 1.2, u.wide - 1.2), clamp(b, 1.2, u.deep - 1.2)];
      const [ix, iy] = onMapOf(u, ia, ib);
      town.systems.fire.spread.catches(ix, iy, h, idOf(u), 6, by);
      return;
    }
  }
  /**
   * Fire right before a shop goes in through a hole in its front. `most`: how likely that is when there is nothing in between.
   */
  lights(x: number, y: number, h: number, reach: number, by: Guest | null, most = LIGHTS) {
    const { stands, systems } = this.town;
    const { spread } = systems.fire;
    for (const u of stands.unitsNear(x, y, reach)) {
      if (stands.isDen(idOf(u)) || (most < LIGHTS && spread.burnsIn(u.house))) continue;
      const at = inUnit(u, x, y);
      let [hole, least] = [null as Piece | null, reach];
      for (const p of stands.roomIn(u).pieces) {
        if (!p.outer || !stands.taken.has(p.key)) continue;
        const far = offOf(p, at);
        if (far < least) [hole, least] = [p, far];
      }
      if (!hole || this.roll() >= most * (0.25 + 0.75 * (1 - least / reach))) continue;
      const mid = middle(hole);
      const [flat, way] = [isFlat(hole), inward(u, hole, mid) * 1.2];
      const [ix, iy] = onMapOf(u, mid.a + (flat ? 0 : way), mid.b + (flat ? way : 0));
      spread.catches(ix, iy, h, idOf(u), 6, by);
      // A tanker throws in more than one spark.
      if (reach > 8) spread.light(ix, iy, h, idOf(u), reach / 5, 0.35, by);
    }
  }
  /** One step of `dt` seconds: whatever burns on the street right before a shop. The fire asks it, in the middle of its own step. */
  litBy(dt: number, fires: readonly { x: number; y: number; h: number; by: Guest | null }[]) {
    this.rests -= dt;
    if (this.rests > 0) return;
    this.rests = LOOKS;
    for (const f of fires) this.lights(f.x, f.y, f.h, REACHES, f.by, CATCHES);
  }
}
