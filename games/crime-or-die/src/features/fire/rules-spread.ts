/**
 * Fire in a building (feedback 203 and 221 to 224). It creeps over the floor, square by square, through every room and every
 * shop, and up the stairs. What stands on a square that burns turns to ash, and the walls along it wear down until they fall and
 * let it through. It ends when nothing is left, or when the fire brigade puts it out. Only the device that runs the town works it
 * out. No screen, and dice that always fall the same way.
 */
import type { House } from "../../map/finder";
import { hash, hashText, unit } from "../../map/num";
import { crosses } from "../../play/detour";
import { FLAME, type Pool } from "../../play/flying";
import type { Guest } from "../../play/guest";
import type { Town } from "../../play/town";
import { shopId } from "../../shops/company";
import { floorAt } from "../../shops/floors";
import { ashKey, frontKey, type Piece } from "../../shops/pieces";
import type { Lift } from "../../shops/room";
import { around } from "../../shops/sides";
import type { Point, Rect } from "../../shops/spots";
import { closestTo, type Hot, hotOf } from "../../shops/squares";
import type { Unit } from "../../shops/unit";
import { inUnit, onMapOf } from "../../shops/units";
import type { Blaze } from "../../traffic/brigade";

/** Seconds that one square burns: at least, and how many more at most. */
const [BURNS, MORE] = [18, 10];
/** Seconds between two looks, and how likely a square lights the one beside it in one look. */
const [LOOKS, CATCHES] = [0.5, 0.03];
/** So much of that is left as long as there is water on the building. */
const DAMP = 0.3;
/**
 * Seconds of fire beside it that something takes: at least, and how many more at most. A wall on the outside falls only here
 * and there. What is made of steel, and the outside of an upper floor, stands for ever.
 */
const TAKES = { boards: [3, 7], glass: [3, 9], inner: [12, 10], outer: [40, 90] } as const;
/** Seconds that it burns at the foot of the stairs before the floor above it burns, and the same for the shop next door. */
const [CLIMBS, THROUGH] = [8, 15];
/** Metres from a wall in which something lies against it. */
const AGAINST = 0.2;
/** Metres that the last flame of a floor still reaches to go on, before the fire there is out. */
const REACHES = 6;
/** The most squares that burn at the same time, in one building and in the whole city. After that it waits. */
const [IN_ONE, IN_ALL] = [60, 100];
/** With this part of its floor black, a shop or a ground floor has burnt down. */
const DOWN = 0.55;
/** So many things of one fire pay who lit it. Otherwise one bottle in a mall would pay for a whole day. */
const PAYS = 40;

/** Seconds until somebody calls the fire brigade for a building, and more squares than this take two engines. */
const [CALLS, LARGE] = [75, 20];
/**
 * Seconds of water out of one hose that put out one square, how long a building stays wet after that, and seconds for one square
 * when nobody is there to look.
 */
const [HOSED, WET, PUTS_OUT] = [2.2, 3, 1.6];
/** From so many squares on smoke comes through the whole roof, one column for every so many of them. */
const [SMOKES, COLUMN] = [10, 2];
/** A building lower than this burns up to its roof at once. And metres from one floor to the next. */
const [LOW, STOREY] = [9, 3.6];
/** Metres from the side of a square to where the street can begin: a wall can be thick, and a square stick out a bit. */
const OUT = [0, 0.4, 0.8, 1.3, 1.9] as const;
/** Without anybody within so many metres it goes out by itself, so many seconds after it began. */
const [NOBODY, ALONE] = [260, 120];

/** One square that burns. */
export interface Flame extends Pool {
  at: Hot;
  in: Unit;
  /** Seconds it burns already, and seconds of water out of a hose on it. */
  burnt: number;
  soaked: number;
}
/** Everything that burns in one building. */
interface Blazing {
  blaze: Blaze;
  /** How many squares burn now. */
  many: number;
  /** How many things it took. */
  took: number;
  /** Seconds without anybody there that did not put out anything yet, and until when the building is wet. */
  soaked: number;
  wet: number;
}
/** A spot on the street against a wall that burns: which way that looks, and how high the building is there. */
interface Side {
  x: number;
  y: number;
  out: number;
  top: number;
}
const middle = (r: Rect): Point => ({ a: (r.a0 + r.a1) / 2, b: (r.b0 + r.b1) / 2 });
/** Metres from a spot to something. */
const offOf = (r: Rect, { a, b }: Point) =>
  Math.hypot(Math.max(0, r.a0 - a, a - r.a1), Math.max(0, r.b0 - b, b - r.b1));
const nameOf = (h: House): string => `${h.island}:${h.index}`;

export class Spread {
  readonly all: Flame[] = [];
  /** By the name of the building. */
  private readonly fires = new Map<string, Blazing>();
  private readonly floors = new Map<string, { pieces: readonly Piece[]; hot: Hot[] }>();
  /** Seconds of fire that something stood already, by its name. */
  private readonly heat = new Map<string, number>();
  private rests = LOOKS;
  private thrown = 0;
  constructor(private readonly town: Town) {}

  private roll(): number {
    return unit(hash(this.thrown++, 23, 5, 907));
  }
  /** The buildings on fire, for the fire brigade. */
  get blazes(): Blaze[] {
    return [...this.fires.values()].map((f) => f.blaze);
  }
  /** Whether it burns anywhere in this building. */
  burnsIn(h: House): boolean {
    return this.fires.has(nameOf(h));
  }
  /**
   * Where smoke comes out of a building that burns well, for who is on the street: through the roof, and out of the windows
   * on every side. `h`: metres above the ground.
   */
  get smoke(): Pick<Pool, "x" | "y" | "h">[] {
    return [...this.fires.values()].flatMap(({ blaze: { house }, many }) => {
      if (!house || many < SMOKES) return [];
      const { x, y, ux, uy, width, depth, height, index } = house;
      return Array.from({ length: Math.ceil(many / COLUMN) }, (_, k) => {
        const dice = (n: number) => unit(hash(index, k, n, 67));
        const [p, q] = [(dice(5) - 0.5) * width * 0.92, (dice(6) - 0.5) * depth * 0.92];
        const [side, front] = [width / 2 + 0.7, depth / 2 + 0.7];
        const [a, b] = [
          [p, q],
          [p, -front],
          [side, q],
          [p, front],
          [-side, q],
        ][k % 5] as [number, number];
        const high = k % 5 === 0 ? height : 2.5 + dice(7) * (height - 2.5) * 0.8;
        return { x: x + a * ux - b * uy, y: y + a * uy + b * ux, h: high };
      });
    });
  }

  /**
   * Flames for who is on the street (feedback 266): against the outside of every wall that burns, and over the edge of the roof
   * when the building is low, or when much of it burns.
   */
  get walls(): Pick<Pool, "x" | "y" | "h" | "behind" | "out">[] {
    return this.all.flatMap((f) => {
      const { house, mall } = f.in;
      const { many = 0 } = this.fires.get(nameOf(house)) ?? {};
      return this.sides(f).flatMap(({ x, y, out, top }) => {
        const h = Math.min((mall?.level ?? 0) * STOREY, Math.max(0, top - 2));
        const roof = top < LOW || many >= SMOKES;
        return [
          { x, y, out, h, behind: "wall" as const },
          ...(roof ? [{ x, y, out, h: top, behind: "roof" as const }] : []),
        ];
      });
    });
  }
  private readonly known = new WeakMap<Hot, readonly Side[]>();
  /** Right outside of the walls that a square touches. A building can have corners and wings, and be lower there. */
  private sides({ at, in: u }: Flame): readonly Side[] {
    const own = this.known.get(at);
    if (own) return own;
    const town = around(this.town.flow.city);
    const { mid, past } = at;
    const list: Side[] = [];
    for (const p of past) {
      const far = Math.hypot(p.a - mid.a, p.b - mid.b);
      const [da, db] = [(p.a - mid.a) / far, (p.b - mid.b) / far];
      const beyond = (off: number) => onMapOf(u, p.a + da * (off - 1), p.b + db * (off - 1));
      // Behind the wall there is the street, or only another room without a floor for a fire.
      const off = OUT.find((o) => !town.built(...beyond(o)));
      if (off === undefined) continue;
      const [x, y] = beyond(off);
      const out = Math.atan2(da * u.uy + db * u.ux, da * u.ux - db * u.uy);
      list.push({ x, y, out, top: town.top(...beyond(-1)) || u.house.height });
    }
    this.known.set(at, list);
    return list;
  }

  /** The shop with this number, or on the street the one there that is open to it, and where in it that spot is. */
  private place(x: number, y: number, shop: number, reach: number): [Unit, Point] | null {
    const { stands } = this.town;
    // A safehouse never burns.
    if (stands.isDen(shop)) return null;
    const u = shop === 0 ? stands.openAt(x, y, reach) : stands.unitOf(shop, x, y);
    return u && [u, inUnit(u, x, y)];
  }
  private hot(u: Unit): Hot[] {
    const { room, pieces } = this.town.stands.roomIn(u);
    let own = this.floors.get(u.key);
    if (own?.pieces !== pieces) {
      own = { pieces, hot: hotOf(u, room, pieces) };
      this.floors.set(u.key, own);
    }
    return own.hot;
  }
  private fresh(s: Hot): boolean {
    return !this.town.stands.taken.has(s.key);
  }
  /** Whether a wall or a window that still stands is between two spots. */
  private walled(u: Unit, p: Point, q: Point): boolean {
    const { stands } = this.town;
    const [from, to] = [
      { x: p.a, y: p.b },
      { x: q.a, y: q.b },
    ];
    return stands.roomIn(u).pieces.some((w) => {
      // A bottle that broke against a wall lies in that one, so that is not in between.
      if (!w.wall || stands.taken.has(w.key) || offOf(w, p) < AGAINST) return false;
      const { a, b } = middle(w);
      const box = { x: a, y: b, dir: 0, long: w.a1 - w.a0, wide: w.b1 - w.b0 };
      return crosses(box, from, to, 0);
    });
  }

  /**
   * Fire at a spot in a shop: every square of the floor within so many metres of it may begin to burn, with these odds. `shop`:
   * its number, or 0 on the street, and then it is one that is open to the street.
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
    for (const s of this.hot(u)) {
      if (offOf(s, at) > reach || !this.fresh(s) || this.roll() >= odds) continue;
      if (!this.walled(u, at, s.mid)) this.begin(u, s, h, by);
    }
  }
  /** The same, but only the closest square that did not burn yet, and that one for sure. */
  catches(x: number, y: number, h: number, shop: number, reach: number, by: Guest | null) {
    const [u, at] = this.place(x, y, shop, reach) ?? [];
    if (u && at) this.jumps(u, at, h, reach, by);
  }
  private jumps(u: Unit, from: Point, h: number, reach: number, by: Guest | null): boolean {
    const [best] = this.hot(u)
      .filter((s) => offOf(s, from) < reach && this.fresh(s))
      .sort((s, t) => offOf(s, from) - offOf(t, from))
      .filter((s) => !this.walled(u, from, s.mid));
    return best !== undefined && this.begin(u, best, h, by);
  }

  /** The fire in this building, also when it only begins now. Whoever sees the smoke calls. */
  private fireIn(u: Unit, by: Guest | null): Blazing {
    const { flow, stands, police } = this.town;
    const { house } = u;
    let own = this.fires.get(nameOf(house));
    if (!own) {
      const ground = (u.mall && floorAt(u.mall, 0)) ?? u;
      const [x, y] = onMapOf(ground, stands.roomIn(ground).room.door, -2);
      police.crime(by, "wreck", x, y);
      const long = { left: Number.POSITIVE_INFINITY, water: 1, calls: CALLS, engines: 1 };
      const blaze = { x, y, h: 0, high: 3, size: 4, since: flow.now, house, ...long };
      own = { blaze, many: 0, took: 0, soaked: 0, wet: 0 };
      this.fires.set(nameOf(house), own);
    }
    return own;
  }
  /** False: there is no room for one more flame now. */
  private begin(u: Unit, at: Hot, h: number, by: Guest | null): boolean {
    const { many = 0 } = this.fires.get(nameOf(u.house)) ?? {};
    if (this.all.length >= IN_ALL || many >= IN_ONE) return false;
    this.fireIn(u, by).many++;
    // Not all of them exactly in a row.
    const seed = hashText(at.key);
    const [a, b] = [1, 2].map((k) => (unit(hash(seed, k, 3, 41)) - 0.5) * 0.9) as [number, number];
    const [x, y] = onMapOf(u, at.mid.a + a, at.mid.b + b);
    this.town.stands.take(at.key, x, y);
    const left = BURNS + this.roll() * MORE;
    const shop = shopId(hashText(u.key));
    this.all.push({ at, in: u, x, y, h, left, burnt: 0, soaked: 0, by, shop, wide: FLAME });
    return true;
  }

  /** One step of `dt` seconds. */
  step(dt: number) {
    if (this.all.length === 0) return;
    for (const f of [...this.all]) {
      f.left -= dt;
      f.burnt += dt;
      if (f.left <= 0) this.ends(f);
    }
    for (const [name, fire] of [...this.fires]) this.alone(name, fire, dt);
    this.rests -= dt;
    if (this.rests > 0) return;
    this.rests = LOOKS;
    for (const f of [...this.all]) {
      const fire = this.fires.get(nameOf(f.in.house));
      if (fire) this.creeps(f, fire);
    }
  }
  /** What one flame does to all that is round it. */
  private creeps(f: Flame, fire: Blazing) {
    const { stands, now } = this.town;
    const wet = fire.wet > now;
    if (!wet) for (const p of f.at.holds) this.wears(f, p, fire);
    for (const { to, walls } of f.at.next) {
      if (!this.fresh(to) || walls.some((w) => !stands.taken.has(w.key))) continue;
      if (this.roll() < CATCHES * (wet ? DAMP : 1)) this.begin(f.in, to, f.h, f.by);
    }
    if (wet) return;
    if (f.burnt > CLIMBS) for (const lift of f.at.stairs) this.climbs(f, lift);
    if (f.burnt > THROUGH) for (const p of f.at.past) this.goesNextDoor(f, p);
  }
  /** Up the stairs. Never down: whoever is below a fire has time to get out. */
  private climbs(f: Flame, lift: Lift) {
    const above = f.in.mall && floorAt(f.in.mall, lift.to);
    const top = above && closestTo(this.hot(above), lift.out);
    if (above && top && this.fresh(top)) this.begin(above, top, f.h, f.by);
  }
  /** Through the wall to another shop of the same building. */
  private goesNextDoor(f: Flame, p: Point) {
    if ((f.in.mall?.level ?? 0) !== 0) return;
    const [x, y] = onMapOf(f.in, p.a, p.b);
    for (const u of this.town.stands.unitsOf(f.in.house)) {
      const { a, b } = inUnit(u, x, y);
      if (u.key === f.in.key || a < 0 || b < 0 || a > u.wide || b > u.deep) continue;
      const s = closestTo(this.hot(u), { a, b });
      if (s && this.fresh(s) && offOf(s, { a, b }) < 1.5) this.begin(u, s, f.h, f.by);
    }
  }
  /** How many seconds of fire this one stands. */
  private holdsFor(p: Piece, u: Unit): number {
    const { name, breaks } = p.kind;
    const never = breaks === Number.POSITIVE_INFINITY || name === "metal" || p.steel === true;
    if (never) return Number.POSITIVE_INFINITY;
    const plain = p.wall && !p.pane && name === "wall";
    // Nobody falls out of the second floor.
    if (plain && p.outer && (u.mall?.level ?? 0) !== 0) return Number.POSITIVE_INFINITY;
    const [least, more] =
      TAKES[p.pane ? "glass" : plain ? (p.outer ? "outer" : "inner") : "boards"];
    return least + unit(hash(hashText(p.key), 7, 1, 53)) * more;
  }
  /** Something stands beside a flame. In the end it breaks. */
  private wears(f: Flame, p: Piece, fire: Blazing) {
    const { town } = this;
    const { stands } = town;
    if (stands.taken.has(p.key)) return;
    const heat = (this.heat.get(p.key) ?? 0) + LOOKS;
    this.heat.set(p.key, heat);
    if (heat < this.holdsFor(p, f.in)) return;
    this.heat.delete(p.key);
    const { a, b } = middle(p);
    const [x, y] = onMapOf(f.in, a, b);
    const by = fire.took++ < PAYS ? f.by : null;
    if (!p.wall) {
      stands.take(ashKey(p.key), x, y);
      town.tearDown(p.key, x, y, 0, 0, "ash", by);
      return;
    }
    // A hole in the outside: from now on everybody can see it burn from the street.
    if (p.outer && !p.pane && !stands.isOpen(f.in)) {
      town.tearDown(frontKey(f.in), x, y, 0, 0, "wall", by);
    }
    town.tearDown(p.key, x, y, 0, 0, p.pane ? "glass" : "wall", by);
  }

  /** Nothing burns on that square any more. */
  private ends(f: Flame) {
    const fire = this.fires.get(nameOf(f.in.house));
    const { town } = this;
    const last = !this.all.some((o) => o !== f && o.in.key === f.in.key);
    if (fire && last && fire.wet <= town.now) {
      // The last one never goes out before it lit another one, as long as there is one it can get to.
      const lit = this.jumps(f.in, f.at.mid, f.h, REACHES, f.by);
      if (!lit && (fire.many >= IN_ONE || this.all.length >= IN_ALL)) {
        // There is more here that burns, but too much burns already. It waits for that.
        f.left = 1;
        return;
      }
    }
    this.out(f);
  }
  private out(f: Flame) {
    const k = this.all.indexOf(f);
    if (k < 0) return;
    this.all.splice(k, 1);
    if (!this.all.some((o) => o.in.key === f.in.key)) this.ruins(f);
    const name = nameOf(f.in.house);
    const fire = this.fires.get(name);
    if (!fire || --fire.many > 0) return;
    this.fires.delete(name);
    if (this.fires.size === 0) {
      this.floors.clear();
      this.heat.clear();
    }
  }
  /** The fire in there is out. When most of a shop is gone its windows are too, and everybody can walk and drive in. */
  private ruins({ in: u, by, x, y }: Flame) {
    const { stands } = this.town;
    if ((u.mall?.level ?? 0) !== 0) return;
    const hot = this.hot(u);
    if (hot.filter((s) => !this.fresh(s)).length < hot.length * DOWN) return;
    if (!stands.isOpen(u)) this.town.tearDown(frontKey(u), x, y, 0, 0, "ash", by);
    for (const p of stands.roomIn(u).pieces) {
      if (p.pane && !stands.taken.has(p.key)) stands.take(p.key, x, y);
    }
  }

  // --- Water ---

  /** Everybody left. Then one square after the other goes out, as if the fire brigade was here when nobody looked. */
  private alone(name: string, fire: Blazing, dt: number) {
    const { blaze } = fire;
    const { now, guests, flow } = this.town;
    blaze.engines = fire.many > LARGE ? 2 : 1;
    const far = ({ x, y }: { x: number; y: number }) => Math.hypot(x - blaze.x, y - blaze.y);
    if (flow.now - blaze.since <= ALONE || guests.some((g) => far(g.hero) < NOBODY)) return;
    fire.wet = now + WET;
    fire.soaked += dt;
    while (fire.soaked > PUTS_OUT && fire.many > 0) {
      fire.soaked -= PUTS_OUT;
      let [next, least] = [null as Flame | null, Number.POSITIVE_INFINITY];
      for (const f of this.all) {
        if (nameOf(f.in.house) !== name || far(f) >= least) continue;
        [next, least] = [f, far(f)];
      }
      if (!next) return;
      this.out(next);
    }
  }
  /** Somebody stands before this flame with a hose, for so many seconds more: see `rules-hoses.ts`. */
  soak(f: Flame, dt: number) {
    const fire = this.fires.get(nameOf(f.in.house));
    if (!fire) return;
    fire.wet = this.town.now + WET;
    f.soaked += dt;
    if (f.soaked >= HOSED) this.out(f);
  }
  /** Water on it. What did not burn yet still stands. */
  quench(wet: (x: number, y: number) => boolean) {
    for (const f of this.all.filter((o) => wet(o.x, o.y))) this.out(f);
  }
}
