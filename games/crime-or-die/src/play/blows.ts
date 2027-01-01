/**
 * What an explosion does to a building (feedback 359 and 361): what stands near it breaks, and the walls round it, further away
 * when it is bigger. Through a wall that it took it goes on into the shop next door, with less force. It runs outwards, so what is
 * closest goes first, and nobody hears of a whole street at once. Only the device that runs the town works it out. The windows are
 * in `features/glass/rules.ts`. No screen.
 */
import { hashText } from "../map/num";
import { shopId } from "../shops/company";
import { frontKey, type Piece, paysFor } from "../shops/pieces";
import type { Rect } from "../shops/spots";
import type { Unit } from "../shops/unit";
import { inUnit, onMapOf } from "../shops/units";
import { companyOf } from "./companyof";
import type { Guest } from "./guest";
import type { Town } from "./town";

/** Metres per second that it runs outwards: slow enough to see it go. */
const RUNS = 45;
/** Of how far it reaches: for a wall, and for what stands on the other side of a street. */
const [WALLS, OPEN_AIR] = [0.8, 0.5];
/** On the street a small one reaches this far at least, and steel holds from this far on. */
const [NEAR, STEEL] = [3.9, 2.5];
/** Metres that it loses in a wall to the shop next door, and through a hole that was there already. */
const [LOSES, HOLE] = [7, 2];
/** So many shops at most, so many pieces that pay, and so many that are seen to break: a phone would not keep up with more. */
const [MOST, PAID, SHOWN] = [6, 60, 24];
/** How far fire goes along with it, in metres. */
const LIGHTS = 9;

/** Metres within which an explosion of this size breaks what stands in a building. */
export const reachOf = (size: number): number =>
  size <= 7 ? size * 0.65 : 4.55 + (size - 7) * 0.6;

/** Something that breaks in a moment. */
interface Falls {
  at: number;
  name: string;
  made: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  by: Guest | null;
  shows: boolean;
}
const offOf = (r: Rect, a: number, b: number): number =>
  Math.hypot(Math.max(0, r.a0 - a, a - r.a1), Math.max(0, r.b0 - b, b - r.b1));
const idOf = (u: Unit): number => shopId(hashText(u.key));
/** On the floor of the street, so what goes on there can go on next door. */
const isLow = (u: Unit): boolean => (u.mall?.level ?? 0) === 0;

export class Blows {
  private readonly falls: Falls[] = [];
  constructor(private readonly town: Town) {}

  /** `size`: how far it throws everything. `shop`: the one it was in, or 0 for the street and for a shop that is open to it. */
  blast(x: number, y: number, h: number, shop: number, size: number, by: Guest | null) {
    const { stands, systems } = this.town;
    const at = shop === 0 ? this.shopAt(x, y) : stands.unitOf(shop, x, y);
    // A rocket against the front of a closed one is still on the street.
    const own = at && (shop !== 0 || stands.isOpen(at)) ? at : null;
    const all = reachOf(size);
    // In the open air most of it goes up.
    const left = own ? all : Math.max(Math.min(NEAR, size * 0.5), all * OPEN_AIR);
    // Officers who came in after somebody. The others in there are for the page of who did it.
    if (shop !== 0) this.town.throwsDown(x, y, shop, left + 1.5, by);
    systems.fire.spread.light(x, y, h, shop, Math.min(LIGHTS, left) + 1.2, 0.3, by);
    const todo = (own ? [own] : stands.unitsNear(x, y, left)).map((u) => ({ u, left }));
    const known = new Map<string, number>();
    const gone = new Set<string>();
    let paid = 0;
    let shown = 0;
    while (todo.length > 0) {
      todo.sort((a, b) => a.left - b.left);
      const { u, left: force } = todo.pop() as { u: Unit; left: number };
      if (u.mall?.den || (known.get(u.key) ?? 0) >= force) continue;
      if (!known.has(u.key) && known.size >= MOST) continue;
      const first = !known.has(u.key);
      known.set(u.key, force);
      const hits = this.hits(u, x, y, force);
      const holes = hits.some((p) => p.outer) || stands.isOpen(u);
      // Its walls hold, so nothing gets in there.
      if (u !== own && !holes) continue;
      // The windows are broken already: see `features/glass/rules.ts`.
      this.opens(u, hits, x, y, by);
      for (const p of hits) {
        if (gone.has(p.key) || stands.taken.has(p.key)) continue;
        gone.add(p.key);
        const [px, py] = onMapOf(u, (p.a0 + p.a1) / 2, (p.b0 + p.b1) / 2);
        const far = Math.hypot(px - x, py - y) || 1;
        this.falls.push({
          ...{ at: this.town.now + far / RUNS, name: p.key, made: p.kind.name, x: px, y: py },
          ...{ vx: ((px - x) / far) * 7, vy: ((py - y) / far) * 7 },
          // Whoever blows up a whole street gets a lot already.
          by: paid++ < PAID ? by : null,
          shows: shown++ < SHOWN,
        });
      }
      // Whoever is in the shop itself is for who sees it: `World.quake`. Next door nobody is watching.
      if (first && u !== own) this.throwsAll(u, x, y, force, by);
      if (!isLow(u)) continue;
      for (const [v, through] of this.beyond(u, x, y, force)) todo.push({ u: v, left: through });
    }
    this.falls.sort((a, b) => a.at - b.at);
  }

  /** The shop with this spot in it. Of a mall not the shops that are in there. */
  private shopAt(x: number, y: number): Unit | null {
    const { stands } = this.town;
    const isIn = (u: Unit): boolean => {
      const { a, b } = inUnit(u, x, y);
      if (a < 0 || a > u.wide || b < 0 || b > u.deep) return false;
      const others = stands.roomIn(u).room.halls?.others ?? [];
      return !others.some((r) => a > r.a0 && a < r.a1 && b > r.b0 && b < r.b1);
    };
    return stands.unitsNear(x, y, 0.01).find((u) => !u.mall?.den && isIn(u)) ?? null;
  }
  /** Everything of this shop that is within reach. */
  private hits(u: Unit, x: number, y: number, force: number): Piece[] {
    const { a, b } = inUnit(u, x, y);
    return this.town.stands.roomIn(u).pieces.filter((p) => {
      // Nobody falls out of the second floor of a mall.
      if (p.outer && !p.pane && !isLow(u)) return false;
      if (p.kind.breaks === Number.POSITIVE_INFINITY) return false;
      const wall = p.wall && !p.pane;
      const reach = wall ? force * WALLS : force;
      return offOf(p, a, b) < (p.steel ? Math.min(STEEL, reach) : reach);
    });
  }
  /** From now on it is a part of the street, when something of its outside goes. */
  private opens(u: Unit, pieces: readonly Piece[], x: number, y: number, by: Guest | null) {
    const { stands, police } = this.town;
    if (!isLow(u) || stands.isOpen(u) || !pieces.some((p) => p.outer)) return;
    this.town.tearDown(frontKey(u), x, y, 0, 0, "wall", by);
    police.crime(by, "wreck", x, y);
  }
  /** The shops behind the walls that go, or went before, and how much force is left there. */
  private *beyond(u: Unit, x: number, y: number, force: number): Generator<[Unit, number]> {
    const { stands } = this.town;
    const best = new Map<Unit, number>();
    // In a hotel and a mall there are shops with a door of their own on the street, behind a wall in the middle of it.
    const holds = (stands.roomIn(u).room.halls?.others ?? []).length > 0;
    for (const p of this.hits(u, x, y, force)) {
      if (!p.wall || !(p.outer || holds)) continue;
      const flat = p.a1 - p.a0 > p.b1 - p.b0;
      const [ma, mb] = [(p.a0 + p.a1) / 2, (p.b0 + p.b1) / 2];
      const [v, size] = flat ? [mb, u.deep] : [ma, u.wide];
      // Right behind it.
      for (const out of p.outer ? [v < size / 2 ? -1 : 1] : [-1, 1]) {
        const next = this.shopAt(...(flat ? onMapOf(u, ma, mb + out) : onMapOf(u, ma + out, mb)));
        if (!next || next.key === u.key) continue;
        const left = force - (stands.taken.has(p.key) ? HOLE : LOSES);
        if (left > (best.get(next) ?? 0)) best.set(next, left);
      }
    }
    yield* best;
  }
  /** Everybody in there goes down. They live on every page by themselves, so what happens to them goes by their number. */
  private throwsAll(u: Unit, x: number, y: number, force: number, by: Guest | null) {
    const { town } = this;
    const id = idOf(u);
    const place = companyOf(town, u, id);
    place.people.forEach((p, n) => {
      if (p.down > 0 || p.duty?.here === false || town.isFloored(id, n)) return;
      const [px, py] = place.toMap(p.a, p.b);
      const far = Math.hypot(px - x, py - y) || 1;
      if (far >= force) return;
      const push = 2 + 4 * (1 - far / force);
      const blow = { vx: ((px - x) / far) * push, vy: ((py - y) / far) * push };
      town.cut(place, n, 100, { ...blow, hurts: true, burns: far < force / 3 }, by);
    });
    for (const g of town.guests) {
      if (g.shop !== id || !town.reaches(by, g)) continue;
      const far = Math.hypot(g.hero.x - x, g.hero.y - y) || 1;
      if (far >= force) continue;
      const [dx, dy] = [(g.hero.x - x) / far, (g.hero.y - y) / far];
      g.mugged(90 * (1 - far / force) + 5, dx * 5, dy * 5, "blast");
    }
  }

  /** Every step of the town: what it got to by now breaks. */
  step() {
    const { town, falls } = this;
    while (falls.length > 0 && (falls[0] as Falls).at <= town.now) {
      const { name, x, y, vx, vy, made, by, shows } = falls.shift() as Falls;
      if (town.stands.taken.has(name)) continue;
      if (shows) town.tearDown(name, x, y, vx, vy, made, by);
      else {
        town.stands.take(name, x, y);
        town.rubble(by, name.slice(0, name.indexOf(":")), paysFor(name), x, y);
      }
    }
  }
}
