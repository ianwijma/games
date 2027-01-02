/**
 * How the boats of the game keep off everything (feedback 327 and 328). `Shoals` knows what is in the way: the shore, piers, walls,
 * quays and whatever lies there. `courseOf` leads a round about all of that. And `Timetable` lets every round start at a moment at
 * which its boats never meet those of another one, for ever: they all pass a spot in the same rhythm. No dice, so every page and
 * every device has the same ways.
 */
import { holds, type Poly } from "../map/poly";

const { abs, ceil, floor, hypot, max, min, round, sqrt } = Math;
export type Spot = [x: number, y: number];

/** Metres of a square in which sides are looked up. */
const CELL = 64;
const cellOf = (i: number, j: number) => (i + 5e4) * 1e5 + j + 5e4;
/** The square of such a number. */
const squareOf = (cell: number): Spot => [floor(cell / 1e5) - 5e4, (cell % 1e5) - 5e4];

/**
 * One number for every square that somebody asked for, in pages of 32 by 32. A search asks for squares beside each other, so nearly always for
 * one of the same page as before: that is a lot quicker than a map with a key for every square.
 */
class Sheet {
  private readonly pages = new Map<number, Float64Array>();
  /** The one that was asked for last. */
  private page: Float64Array = new Float64Array(0);
  private key = -1;
  /** `empty`: what stands in every square at first. */
  constructor(private readonly empty: number) {}
  get(i: number, j: number): number {
    return this.turn(i, j)[((i & 31) << 5) | (j & 31)] as number;
  }
  set(i: number, j: number, v: number) {
    this.turn(i, j)[((i & 31) << 5) | (j & 31)] = v;
  }
  private turn(i: number, j: number): Float64Array {
    const key = cellOf(i >> 5, j >> 5);
    if (key === this.key) return this.page;
    let page = this.pages.get(key);
    if (!page) {
      page = new Float64Array(1024).fill(this.empty);
      this.pages.set(key, page);
    }
    [this.key, this.page] = [key, page];
    return page;
  }
}

/** Everything that a boat has to keep away from. */
export class Shoals {
  /** Lines with the metres to keep from each: five numbers per line. */
  private readonly lines = new Map<number, number[]>();
  private readonly blocks = new Map<number, Poly[]>();

  /** `land`: whether there is an island below a spot. `ours`: whether boats of this island may come there. */
  constructor(
    private readonly land: (x: number, y: number) => boolean,
    private readonly ours: (x: number, y: number) => boolean = () => true,
  ) {}

  line(ax: number, ay: number, bx: number, by: number, room: number) {
    const cell = (v: number) => floor(v / CELL);
    for (let i = cell(min(ax, bx) - room); i <= cell(max(ax, bx) + room); i++) {
      for (let j = cell(min(ay, by) - room); j <= cell(max(ay, by) + room); j++) {
        const key = cellOf(i, j);
        const list = this.lines.get(key);
        if (list) list.push(ax, ay, bx, by, room);
        else this.lines.set(key, [ax, ay, bx, by, room]);
      }
    }
  }
  /** All sides of something, and also what lies inside of it. */
  block(poly: Poly, room: number, filled = true) {
    const { x, y } = poly;
    for (let i = 0, j = x.length - 1; i < x.length; j = i++) {
      this.line(x[j] as number, y[j] as number, x[i] as number, y[i] as number, room);
    }
    if (!filled) return;
    const cell = (v: number) => floor(v / CELL);
    for (let i = cell(min(...x)); i <= cell(max(...x)); i++) {
      for (let j = cell(min(...y)); j <= cell(max(...y)); j++) {
        const list = this.blocks.get(cellOf(i, j));
        if (list) list.push(poly);
        else this.blocks.set(cellOf(i, j), [poly]);
      }
    }
  }
  /** Something long that lies there, such as a moored boat. */
  hull(x: number, y: number, dx: number, dy: number, long: number, wide: number, room: number) {
    const a = max(0, long - wide) / 2;
    this.line(x - dx * a, y - dy * a, x + dx * a, y + dy * a, room + wide / 2);
  }
  /** Whether the middle of a boat can be there. `more`: so many metres further from everything than it has to be. */
  free(x: number, y: number, more = 0): boolean {
    if (!this.isOff(x, y, more)) return false;
    const inside = this.blocks.get(cellOf(floor(x / CELL), floor(y / CELL)));
    if (inside?.some((poly) => holds(poly, x, y))) return false;
    return !this.land(x, y) && this.ours(x, y);
  }
  /** Only whether it is far enough from every line. */
  private isOff(x: number, y: number, more: number): boolean {
    const list = this.lines.get(cellOf(floor(x / CELL), floor(y / CELL)));
    if (list) {
      for (let k = 0; k < list.length; k += 5) {
        const [ax, ay] = [list[k] as number, list[k + 1] as number];
        const [ex, ey] = [(list[k + 2] as number) - ax, (list[k + 3] as number) - ay];
        const long = ex * ex + ey * ey;
        const t = long > 0 ? max(0, min(1, ((x - ax) * ex + (y - ay) * ey) / long)) : 0;
        const [px, py] = [x - ax - ex * t, y - ay - ey * t];
        const room = (list[k + 4] as number) + more;
        if (px * px + py * py < room * room) return false;
      }
    }
    return true;
  }
  private readonly costs = new Sheet(-1);
  /** What it costs to sail over a square of `SQUARE` metres: more beside something. Zero: nobody can. */
  cost(i: number, j: number): number {
    let c = this.costs.get(i, j);
    if (c < 0) {
      const [x, y] = [i * SQUARE, j * SQUARE];
      // It is free, so with more room only the lines can say something else.
      c = !this.free(x, y) ? 0 : this.isOff(x, y, WIDE) ? 1 : DEARER;
      this.costs.set(i, j, c);
    }
    return c;
  }
  /** Whether a boat can go straight from one spot to the other. */
  clear([ax, ay]: Spot, [bx, by]: Spot, more = 0): boolean {
    const steps = max(1, ceil(hypot(bx - ax, by - ay) / 4));
    for (let k = 0; k <= steps; k++) {
      const t = k / steps;
      if (!this.free(ax + (bx - ax) * t, ay + (by - ay) * t, more)) return false;
    }
    return true;
  }
}

/** Metres of one square in which a way is looked for, and the most of those for one detour. */
const [SQUARE, MOST] = [8, 24_000] as const;
/** How many of them it looks at in one go. */
const BITE = 700;
/** Metres that it rather keeps from everything, and how much longer a way may be for that. */
const [WIDE, DEARER] = [18, 1.6] as const;
const STEPS = [-1, 0, 1].flatMap((i) =>
  [-1, 0, 1].filter((j) => i !== 0 || j !== 0).map((j) => [i, j, sqrt(i * i + j * j)] as const),
);

const at = ([x, y]: Spot) => [round(x / SQUARE), round(y / SQUARE)] as const;
/** A pool of fewer squares than this that nothing leads out of is no place to sail to. */
const POOL = 1500;
/** Whether a spot lies in one of those: a basin that is shut, or water between a pier and the shore. */
function isShut(shoals: Shoals, spot: Spot): boolean {
  const first = at(spot);
  const seen = new Set([cellOf(...first)]);
  const all = [first];
  for (const [i, j] of all) {
    if (all.length > POOL) return false;
    for (const [a, b] of STEPS) {
      const key = cellOf(i + a, j + b);
      if (seen.has(key) || shoals.cost(i + a, j + b) === 0) continue;
      seen.add(key);
      all.push([i + a, j + b]);
    }
  }
  return true;
}

/** The shortest way over the water from one free spot to another one. Null: there is none close by. */
export function* detour(
  shoals: Shoals,
  from: Spot,
  to: Spot,
): Generator<void, Spot[] | null, void> {
  const [[si, sj], [gi, gj]] = [at(from), at(to)];
  const cost = (i: number, j: number) =>
    shoals.cost(i, j) || ((i === gi && j === gj) || (i === si && j === sj) ? DEARER : 0);
  const rest = (i: number, j: number) => {
    const [a, b] = [abs(i - gi), abs(j - gj)];
    return max(a, b) + (Math.SQRT2 - 1) * min(a, b);
  };
  const best = new Sheet(Infinity);
  best.set(si, sj, 0);
  /** Of every square the one before it, as `cellOf`. */
  const back = new Sheet(-1);
  const lists: [number, number, number][][] = [];
  const add = (i: number, j: number, so: number) => {
    const n = floor(so + rest(i, j));
    const list = lists[n] ?? [];
    lists[n] = list;
    list.push([i, j, so]);
  };
  add(si, sj, 0);
  let looked = 0;
  for (let n = 0; n < lists.length; n++) {
    const list = lists[n];
    for (let one = list?.pop(); one; one = list?.pop()) {
      const [i, j, so] = one;
      if (so > best.get(i, j)) continue;
      if (i === gi && j === gj) {
        const cells: Spot[] = [];
        for (let c = back.get(i, j); c >= 0; ) {
          const [p, q] = squareOf(c);
          if (p === si && q === sj) break;
          cells.push([p * SQUARE, q * SQUARE]);
          c = back.get(p, q);
        }
        return tight(shoals, [from, ...cells.reverse(), to]);
      }
      if (++looked > MOST) return null;
      if (looked % BITE === 0) yield;
      const here = cellOf(i, j);
      for (const [a, b, long] of STEPS) {
        const [p, q] = [i + a, j + b];
        const c = cost(p, q);
        if (c === 0) continue;
        const next = so + long * c;
        if (next >= best.get(p, q) - 1e-9) continue;
        best.set(p, q, next);
        back.set(p, q, here);
        add(p, q, next);
      }
    }
  }
  return null;
}
/** Only the bends of a way: everything in between that it can pass straight is left out. */
function tight(shoals: Shoals, way: readonly Spot[]): Spot[] {
  const out: Spot[] = [way[0] as Spot];
  for (let k = 0; k < way.length - 1; ) {
    let to = k + 1;
    // Not too far at once, or it runs along everything at the least distance.
    for (let far = min(way.length - 1, k + 14); far > to; far--) {
      if (shoals.clear(way[k] as Spot, way[far] as Spot)) {
        to = far;
        break;
      }
    }
    out.push(way[to] as Spot);
    k = to;
  }
  return out;
}

/** Metres between two looks along a round, and how often it tries to go on further ahead when there is no way. */
const [LOOKS, TRIES] = [9, 10] as const;
/** The most metres that a bend cuts off a corner. */
const CUTS = 45;

/**
 * A closed round that keeps off everything, as close to the one it is given as it can. Null: there is none. In small bites, for who
 * has only a moment to spare.
 */
export function* courseOf(
  ring: readonly Spot[],
  shoals: Shoals,
): Generator<void, Spot[] | null, void> {
  const spots: Spot[] = [];
  ring.forEach((p, k) => {
    const q = ring[(k + 1) % ring.length] as Spot;
    const steps = max(1, round(hypot(q[0] - p[0], q[1] - p[1]) / LOOKS));
    for (let i = 0; i < steps; i++) {
      spots.push([p[0] + ((q[0] - p[0]) * i) / steps, p[1] + ((q[1] - p[1]) * i) / steps]);
    }
  });
  const n = spots.length;
  const free: boolean[] = [];
  for (const [x, y] of spots) {
    free.push(shoals.free(x, y));
    if (free.length % 400 === 0) yield;
  }
  // What lies in a pool is no part of a round.
  for (let k = 0, first = 0; k <= n; k++) {
    if (k < n && free[k]) continue;
    if (k > first) {
      if (isShut(shoals, spots[first] as Spot)) free.fill(false, first, k);
      yield;
    }
    first = k + 1;
  }
  yield;
  const start = longest(free);
  if (start === null) return null;
  const of = (k: number) => spots[k % n] as Spot;
  const isFree = (k: number) => free[k % n] === true;
  const out: Spot[] = [of(start)];
  let k = 1;
  while (k <= n) {
    if (isFree(start + k)) {
      out.push(of(start + k));
      k++;
      continue;
    }
    // Round what is there, to where it is free again. That can be a pool that nothing leads to: then a bit further on.
    let way: Spot[] | null = null;
    let to = k;
    for (let t = 0; t < TRIES && !way; t++) {
      while (to <= n && !isFree(start + to)) to++;
      if (to > n) return null;
      way = yield* detour(shoals, out[out.length - 1] as Spot, of(start + to));
      yield;
      if (!way) while (to <= n && isFree(start + to)) to++;
    }
    if (!way) return null;
    out.push(...way.slice(1));
    k = to + 1;
  }
  // The last one is the first one again.
  out.pop();
  yield;
  const plain = simple(unfold(out, shoals));
  yield;
  const bends = yield* soft(plain, shoals);
  // What is left can be one bay instead of the whole island.
  return longOf(bends) > longOf(ring) / 2 && isOpen(bends, shoals) ? bends : null;
}
const longOf = (way: readonly Spot[]): number =>
  way.reduce((n, [x, y], k) => {
    const [px, py] = way.at(k - 1) as Spot;
    return n + hypot(x - px, y - py);
  }, 0);
/** Whether a whole round is free, and nearly as far from everything as it should be. */
const isOpen = (way: readonly Spot[], shoals: Shoals): boolean =>
  way.every((p, i) => shoals.clear(p, way[(i + 1) % way.length] as Spot, -3));

/** Metres to the left and to the right of the middle, and the least metres of a way that is worth it. */
const [LANE, LEAST] = [12, 900] as const;
/**
 * For an island that nobody can sail all round, because the next one is too close: there and back along every long part that is
 * free, as cars on a road.
 */
export function* stretchesOf(
  ring: readonly Spot[],
  shoals: Shoals,
): Generator<void, Spot[][], void> {
  const spots: Spot[] = [];
  ring.forEach((p, k) => {
    const q = ring[(k + 1) % ring.length] as Spot;
    const steps = max(1, round(hypot(q[0] - p[0], q[1] - p[1]) / LOOKS));
    for (let i = 0; i < steps; i++) {
      spots.push([p[0] + ((q[0] - p[0]) * i) / steps, p[1] + ((q[1] - p[1]) * i) / steps]);
    }
  });
  const n = spots.length;
  const free: boolean[] = [];
  for (const [x, y] of spots) {
    free.push(shoals.free(x, y, LANE + 2));
    if (free.length % 400 === 0) yield;
  }
  const first = free.indexOf(false);
  if (first < 0) return [];
  const out: Spot[][] = [];
  let run: Spot[] = [];
  for (let k = 1; k <= n; k++) {
    if (free[(first + k) % n]) {
      run.push(spots[(first + k) % n] as Spot);
      continue;
    }
    if (run.length * LOOKS > LEAST) {
      const middle = run.filter((_, i) => i % 5 === 0);
      const lane = (which: number) =>
        middle.map(([x, y], i): Spot => {
          const [a, b] = [middle[max(0, i - 1)] as Spot, middle[i + 1] ?? (middle[i] as Spot)];
          const [ex, ey] = [b[0] - a[0], b[1] - a[1]];
          const long = hypot(ex, ey) || 1;
          return [x - (ey / long) * LANE * which, y + (ex / long) * LANE * which];
        });
      const way = yield* soft([...lane(1), ...lane(-1).reverse()], shoals);
      if (isOpen(way, shoals)) out.push(way);
      yield;
    }
    run = [];
  }
  return out;
}
/** Closer than so many metres to itself a round folds back: into a bay and out again. In that bay two boats would meet. */
const FOLDS = 52;
/** Without those bays: where it comes back to where it was, it goes on at once. */
function unfold(way: readonly Spot[], shoals: Shoals): Spot[] {
  // As close together everywhere, or a long straight part has no spot to come back to.
  const all = way.flatMap((p, k): Spot[] => {
    const q = way[(k + 1) % way.length] as Spot;
    const steps = max(1, ceil(hypot(q[0] - p[0], q[1] - p[1]) / 14));
    return Array.from({ length: steps }, (_, i): Spot => {
      return [p[0] + ((q[0] - p[0]) * i) / steps, p[1] + ((q[1] - p[1]) * i) / steps];
    });
  });
  const along = [0];
  all.forEach((p, k) => {
    const q = all[(k + 1) % all.length] as Spot;
    along.push((along[k] as number) + hypot(q[0] - p[0], q[1] - p[1]));
  });
  const long = along[all.length] as number;
  const cells = new Map<number, number[]>();
  const cell = (v: number) => floor(v / FOLDS);
  all.forEach(([x, y], k) => {
    const key = cellOf(cell(x), cell(y));
    cells.set(key, [...(cells.get(key) ?? []), k]);
  });
  const out: Spot[] = [];
  for (let k = 0; k < all.length; k++) {
    const p = all[k] as Spot;
    out.push(p);
    // The furthest spot on from here that it could go to straight, but not more than half the round.
    let to = k;
    for (let i = cell(p[0]) - 1; i <= cell(p[0]) + 1; i++) {
      for (let j = cell(p[1]) - 1; j <= cell(p[1]) + 1; j++) {
        for (const m of cells.get(cellOf(i, j)) ?? []) {
          if (m <= to) continue;
          const [on, q] = [(along[m] as number) - (along[k] as number), all[m] as Spot];
          if (on < FOLDS * 2.5 || on > long / 2) continue;
          if (hypot(q[0] - p[0], q[1] - p[1]) < FOLDS && shoals.clear(p, q)) to = m;
        }
      }
    }
    if (to > k) k = to - 1;
  }
  return out;
}
/** The middle of the longest free part of a round. */
function longest(free: readonly boolean[]): number | null {
  const n = free.length;
  const first = free.indexOf(false);
  if (first < 0) return 0;
  let [best, at, run] = [0, null as number | null, 0];
  for (let k = 1; k <= n; k++) {
    if (free[(first + k) % n]) run++;
    else run = 0;
    if (run > best) [best, at] = [run, (first + k - floor(run / 2)) % n];
  }
  return at;
}
/** Without the spots that lie on a straight line between two others. */
function simple(way: readonly Spot[]): Spot[] {
  return way.filter((p, k) => {
    const [a, b] = [way.at(k - 1) as Spot, way[(k + 1) % way.length] as Spot];
    const [ex, ey] = [b[0] - a[0], b[1] - a[1]];
    const long = hypot(ex, ey) || 1;
    const off = abs((p[0] - a[0]) * ey - (p[1] - a[1]) * ex) / long;
    return off > 0.05 || k === 0;
  });
}
/** Corners become bends, where there is room for that. */
function* soft(way: readonly Spot[], shoals: Shoals): Generator<void, Spot[], void> {
  let now = [...way];
  for (let round = 0; round < 3; round++) {
    const next: Spot[] = [];
    for (const [k, p] of now.entries()) {
      if (k % 200 === 0) yield;
      const [a, b] = [now.at(k - 1) as Spot, now[(k + 1) % now.length] as Spot];
      const towards = (q: Spot): Spot => {
        const t = min(0.25, CUTS / (hypot(q[0] - p[0], q[1] - p[1]) || 1));
        return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
      };
      const [q, r] = [towards(a), towards(b)];
      if (shoals.clear(q, r)) next.push(q, r);
      else next.push(p);
    }
    now = next;
  }
  yield;
  return now;
}

/** Seconds between two boats at one spot. The same for all rounds, or twice that. */
export const RHYTHM = 100;
/** Seconds after which everything is as it was, only with every boat in the place of the next one. */
const AGAIN = RHYTHM * 2;
/** How many moments to start are tried, and metres of water between two hulls. */
const [MOMENTS, APART] = [25, 4] as const;

/** One boat of a round: in which place of the row it sails, and its size. */
export interface Sailor {
  slot: number;
  long: number;
  wide: number;
}
interface Hull {
  x: number;
  y: number;
  dx: number;
  dy: number;
  /** Half of how long it is without its round ends, and half of how wide. */
  a: number;
  r: number;
}
/** The way of a round in its rhythm: where whoever sails there is, and which way they look, `u` places on from its start. */
export type Way = (u: number, long: number) => { x: number; y: number; dx: number; dy: number };

/** All rounds of one island. Each new one starts so that it never meets those before it. */
export class Timetable {
  /** For every second of `AGAIN` who is where. */
  private readonly there: Hull[][] = Array.from({ length: AGAIN }, () => []);

  /**
   * When a round starts, as a part of the distance between two places. Null: at every moment somebody would run into somebody.
   * `every`: seconds between two of its boats, `RHYTHM` or twice that. `from`: which moment is tried first, 0 to 1.
   */
  add(way: Way, sailors: readonly Sailor[], every: number, from: number): number | null {
    // Between two places there are so many moments, and a start is always one of those. So every spot is worked out only once.
    const known = new Map<number, Hull>();
    const hullOf = ({ slot, long, wide }: Sailor, moment: number): Hull => {
      const u = (slot % sailors.length) * AGAIN + moment;
      let h = known.get(u);
      if (!h) {
        h = { ...way(u / AGAIN, long), a: max(0, long - wide) / 2, r: wide / 2 };
        known.set(u, h);
      }
      return h;
    };
    const steps = AGAIN / every;
    for (let k = 0; k < MOMENTS; k++) {
      const start = floor(((from + k / MOMENTS) % 1) * AGAIN);
      const now = (t: number) => sailors.map((s) => hullOf(s, start + t * steps));
      // Among themselves they always sail the same, whenever they start.
      if (k === 0) {
        for (let t = 0; t < every; t++) {
          const own = now(t);
          if (own.some((h, i) => own.some((o, j) => j > i && near(h, o)))) return null;
        }
      }
      let meets = false;
      for (let t = 0; t < AGAIN && !meets; t++) {
        const others = this.there[t] as Hull[];
        meets = others.length > 0 && now(t).some((h) => others.some((o) => near(h, o)));
      }
      if (meets) continue;
      this.there.forEach((others, t) => {
        others.push(...now(t));
      });
      return start / AGAIN;
    }
    return null;
  }
}
/** Whether there is hardly any water left between two boats. */
function near(p: Hull, q: Hull): boolean {
  const [ex, ey] = [q.x - p.x, q.y - p.y];
  const room = p.r + q.r + APART;
  const reach = p.a + q.a + room;
  if (ex * ex + ey * ey > reach * reach) return false;
  // Between two lines the least distance is at one of the four ends, or they cross.
  const ends = (h: Hull) => [-h.a, h.a].map((a): Spot => [h.x + h.dx * a, h.y + h.dy * a]);
  const off = (h: Hull, [x, y]: Spot) => {
    const along = (x - h.x) * h.dx + (y - h.y) * h.dy;
    const t = max(-h.a, min(h.a, along));
    return hypot(x - h.x - h.dx * t, y - h.y - h.dy * t);
  };
  if (ends(p).some((s) => off(q, s) < room) || ends(q).some((s) => off(p, s) < room)) return true;
  const side = (h: Hull, [x, y]: Spot) => (x - h.x) * h.dy - (y - h.y) * h.dx > 0;
  const [[a, b], [c, d]] = [ends(p) as [Spot, Spot], ends(q) as [Spot, Spot]];
  return side(q, a) !== side(q, b) && side(p, c) !== side(p, d);
}
