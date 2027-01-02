/**
 * Tractors that work a field, and boats that sail round the islands and over the rivers. Each goes round
 * the same way for ever, so where one is follows from the clock alone: nobody has to keep it up to date,
 * and what nobody sees costs nothing.
 */

import { vehicleOf } from "../drive/vehicles";
import { finish } from "../map/bites";
import type { Finder } from "../map/finder";
import { mooringsOf } from "../map/moorings";
import { hash, Rng, squareKey, unit } from "../map/num";
import { centroid, extent, holder, holds, type Poly, polyAt, spanAt } from "../map/poly";
import { Stream } from "../map/stream";
import { type City, PATH } from "../map/types";
import { courseOf, RHYTHM, Shoals, stretchesOf, Timetable } from "./courses";
import type { Decks } from "./decks";
import { hullsOf } from "./lying";

export type Implement = "plough" | "drill" | "sprayer" | "mower" | "cart";
export type BoatName = "speedboat" | "sailboat" | "trawler" | "ferry" | "barge" | "tug" | "boxship";

/** What each does: metres it works at once, and metres per second. */
const WORK: Record<Implement, [wide: number, speed: number]> = {
  plough: [5, 2.9],
  drill: [6, 3.2],
  sprayer: [18, 4.2],
  mower: [7, 3.6],
  cart: [9, 2.2],
};
export const BOATS: Record<BoatName, { long: number; wide: number; speed: number }> = {
  speedboat: { long: 7, wide: 2.5, speed: 13 },
  sailboat: { long: 10, wide: 3.2, speed: 3.5 },
  trawler: { long: 16, wide: 5, speed: 5 },
  ferry: { long: 34, wide: 10, speed: 7 },
  barge: { long: 38, wide: 7.5, speed: 3.5 },
  tug: { long: 13, wide: 5, speed: 5 },
  /** Full of containers, and with a deck you can walk on: see `play/vessel.ts`. */
  boxship: { long: 106, wide: 22, speed: 4.6 },
};

/** The paint of the fast ones and of the sails. */
export const PAINTS: readonly (readonly [number, number, number])[] = [
  [226, 228, 234],
  [44, 82, 142],
  [186, 54, 50],
  [40, 104, 100],
  [232, 176, 66],
];
export const paintOf = ({ dice }: { dice: number }): readonly [number, number, number] =>
  PAINTS[Math.floor(dice * PAINTS.length)] ?? (PAINTS[0] as readonly [number, number, number]);

/** A closed way, as points with the metres up to each. */
interface Loop {
  xy: number[];
  at: number[];
  long: number;
}
/** Somebody who goes round, at one moment. */
export interface Rounder {
  id: string;
  x: number;
  y: number;
  dx: number;
  dy: number;
  /** Metres per second. */
  v: number;
  dice: number;
  tractor: Implement | null;
  boat: BoatName | null;
}
interface Actor {
  id: string;
  /** Where on its way it is when the clock begins, as a part of that. */
  start: number;
  /** For how it looks. */
  dice: number;
  /** Where it can be, so most are skipped without a second look. */
  box: [number, number, number, number];
  speed: number;
  tractor: Implement | null;
  boat: BoatName | null;
  loop: () => Loop | null;
}

/** The closed way of one of them, in metres. */
export interface Course {
  long: number;
  at: (now: number) => number;
  spot: (s: number) => [x: number, y: number];
}

/** Paths that are water, so a boat may go there. And what somebody built over that, also over a river. */
const WET = new Set<number>([PATH.water, PATH.basin, PATH.river, PATH.puddle]);
const JETTY = new Set<number>([PATH.planks, PATH.rock]);
const BUILT = new Set<number>([...JETTY, PATH.quay, PATH.taxi]);
interface Built {
  sea: { poly: Poly; box: Actor["box"] }[];
  jetties: Poly[];
}
/** Metres a boat keeps from what is built in the water, with room for a ship that lies there. */
const ROOM = 34;
const AROUND = [
  [0, 0],
  [1, 0],
  [0.7, 0.7],
  [0, 1],
  [-0.7, 0.7],
  [-1, 0],
  [-0.7, -0.7],
  [0, -1],
  [0.7, -0.7],
] as const;
/** Metres round an island where its boats can be. */
const REACH = 700;
/** One in so many fields has somebody at work. */
const WORKED = 0.34;
/** How many paths of an island are looked at in one go. */
const BITE = 100;
/** Metres between two big ships. */
const SHIP_GAP = 2600;
/** Metres per second of the boats at sea, and of those on a river. */
const [AT_SEA, ON_RIVER] = [4.6, 3.4] as const;
/** The rounds about an island: how many metres out, how many seconds between two boats, and which ones sail there. */
const SEAWAYS: readonly { out: number; every: number; kinds: readonly BoatName[] }[] = [
  { out: 95, every: RHYTHM, kinds: ["speedboat", "speedboat", "sailboat", "sailboat"] },
  { out: 210, every: RHYTHM * 2, kinds: ["trawler", "ferry", "tug", "sailboat"] },
];
const RIVER_BOATS: readonly BoatName[] = ["speedboat", "barge", "barge", "tug"];
/** Metres from the outermost shores to where the big ships sail: outside everybody who goes round one island. */
const OFFSHORE = 340;
/**
 * Metres that the middle of a boat keeps from a pier, a wall or a quay, from the shore, from what lies there, and from the way of the
 * big ships. A ferry of 34 metres swings out a bit in a bend.
 */
const KEEPS = { built: 16, shore: 24, hull: 12, ships: 70 } as const;
/** The same on a river, where nothing is that wide. */
const NARROW = { built: 7, hull: 5 } as const;
/** So many metres closer to its own island than to any other one, or two islands would have ways that cross. */
const OWN = 18;

const TOOLS: Partial<Record<number, readonly Implement[]>> = {
  [PATH.soil]: ["plough", "plough", "drill"],
  [PATH.crops]: ["sprayer"],
  [PATH.wheat]: ["sprayer", "mower"],
  [PATH.rapeseed]: ["sprayer"],
  [PATH.maize]: ["sprayer"],
  [PATH.hay]: ["mower"],
  [PATH.tulips]: ["cart"],
};

/**
 * The first one of every city. Who goes round where follows from the city alone, and working that out takes a good part of
 * a second, so all others of that city go on with the same rounds. What was taken each one keeps for itself.
 */
const first = new WeakMap<City, Rounds>();

const touches = (box: Actor["box"], x0: number, y0: number, x1: number, y1: number): boolean =>
  box[2] >= x0 && box[0] <= x1 && box[3] >= y0 && box[1] <= y1;

export class Rounds {
  private readonly actors: Actor[] = [];
  /** Tractors somebody drove off with. */
  readonly taken = new Set<string>();
  /** The machines that stayed behind in the field. */
  readonly left: Rounder[] = [];

  /** Islands nobody came near yet. Working all of them out at once would take seconds on a big map. */
  private readonly later: { box: Actor["box"]; work: Generator<void> }[] = [];

  constructor(
    private readonly city: City,
    private readonly finder: Finder,
    private readonly decks: Decks,
  ) {
    const old = first.get(city);
    if (old) {
      this.actors = old.actors;
      this.later = old.later;
      this.known = old.known;
      this.lane = old.lane;
      return;
    }
    first.set(city, this);
    const shores = city.islands.map((i) => shoreOf(i.shore));
    city.islands.forEach((_, n) => {
      // A runway in the sea can push the boats a good way out.
      const { box } = shores[n] as Shore;
      const wide: Actor["box"] = [box[0] - REACH, box[1] - REACH, box[2] + REACH, box[3] + REACH];
      this.later.push({ box: wide, work: this.island(n, shores) });
    });
    // Also outside of what sticks out into the sea.
    const piers = city.islands.flatMap(({ paths }) => {
      const out: [number, number][] = [];
      paths.kind.forEach((kind, i) => {
        if (!BUILT.has(kind)) return;
        const { x, y } = polyAt(paths, i);
        x.forEach((v, k) => {
          out.push([v, y[k] as number]);
        });
      });
      return out;
    });
    this.lane = roundAll([...shores.flatMap((s) => s.points), ...piers]);
    this.convoy(this.lane, hash(city.thingSeed, 0, 3, 409));
  }
  /** The way of the big ships. */
  private readonly lane: Loop | null;
  private readonly known = new Map<number, Built>();
  /** What people built on one island: quays, piers and runways out in the sea, and jetties that can lie over a river. */
  private *builtOf(n: number, onLand: (x: number, y: number) => boolean): Generator<void, Built> {
    const old = this.known.get(n);
    if (old) return old;
    const { city, finder } = this;
    const out: Built = { sea: [], jetties: [] };
    const { paths } = city.islands[n] as City["islands"][0];
    for (let i = 0; i < paths.kind.length; i++) {
      if (i % BITE === 0) yield;
      if (WET.has(paths.kind[i] as number)) continue;
      // Most lie on land. A few points are enough to know, and looking at all of them is slow.
      const poly = polyAt(paths, i);
      const wet = (k: number) => {
        const [x, y] = [poly.x[k] as number, poly.y[k] as number];
        // In this order: the shore is quick, and nearly everything lies within it.
        return !onLand(x, y) && finder.blockAt(x, y) === null;
      };
      const every = Math.max(1, poly.x.length >> 2);
      let sticks = false;
      for (let k = 0; k < poly.x.length && !sticks; k += every) sticks = wet(k);
      if (sticks) out.sea.push({ poly, box: boxOf(poly) });
      else if (JETTY.has(paths.kind[i] as number)) out.jetties.push(poly);
    }
    this.known.set(n, out);
    return out;
  }

  /** All that is left to work out, in small bites for who has a moment to spare. */
  *work(): Generator<void> {
    for (let next = this.later[0]; next; next = this.later[0]) {
      yield* next.work;
      // Somebody can have come near in between, and then it is gone already.
      if (this.later[0] === next) this.later.shift();
    }
  }
  /** The same, but only for the islands that `at` would work out for this rectangle. */
  *workAt(x0: number, y0: number, x1: number, y1: number): Generator<void> {
    const near = this.later.filter(({ box }) => touches(box, x0, y0, x1, y1));
    for (const one of near) {
      yield* one.work;
      const k = this.later.indexOf(one);
      if (k >= 0) this.later.splice(k, 1);
    }
  }

  /** Everybody of one island. */
  private *island(n: number, shores: Shore[]): Generator<void> {
    const { city, finder } = this;
    const island = city.islands[n] as City["islands"][0];
    const shore = shores[n] as Shore;
    const onLand = holder(shore.poly);
    const { sea: built, jetties } = yield* this.builtOf(n, onLand);
    const { paths } = island;
    for (let i = 0; i < paths.kind.length; i++) {
      if (i % BITE === 0) yield;
      const tools = TOOLS[paths.kind[i] as number];
      const seed = hash(city.thingSeed, n, i, 407);
      if (!tools || unit(seed) > WORKED) continue;
      const rng = new Rng(seed, 1);
      const tool = tools[rng.int(tools.length)] as Implement;
      const field = polyAt(paths, i);
      // The same bare earth lies under the heaps of the harbour.
      if (finder.blockAt(...centroid(field))?.zone !== "countryside") continue;
      const dice = rng.next();
      this.add(`tractor:${n}:${i}`, dice, dice, boxOf(field), tool, null, WORK[tool][1], () =>
        rowsOver(field, WORK[tool][0]),
      );
    }
    const solid = (x: number, y: number, room = ROOM) =>
      built.some(
        ({ poly, box }) =>
          x > box[0] - room &&
          x < box[2] + room &&
          y > box[1] - room &&
          y < box[3] + room &&
          AROUND.some(([dx, dy]) => holds(poly, x + dx * room, y + dy * room)),
      );
    const others = shores.filter((s) => s !== shore);
    const { box } = shore;
    const isNear = (x: number, y: number) =>
      x > box[0] - REACH && x < box[2] + REACH && y > box[1] - REACH && y < box[3] + REACH;
    // Everything that lies in the water, whether somebody can take it or not.
    const lies = [
      ...hullsOf(city).map(({ x, y, dir, long, wide }) => {
        return { x, y, dx: Math.cos(dir), dy: Math.sin(dir), long, wide };
      }),
      ...mooringsOf(city).map(({ name, ...at }) => {
        const { long, wide } = vehicleOf(name);
        return { ...at, long, wide };
      }),
    ].filter(({ x, y }) => isNear(x, y));
    yield;
    const table = new Timetable();
    // First those round the island: whoever comes down a river waits for them.
    const sea = new Shoals(onLand, closerTo(shore, others));
    sea.block(shore.poly, KEEPS.shore, false);
    yield;
    for (const { poly } of built) sea.block(poly, KEEPS.built);
    yield;
    // A pier of the island next to it can come this far too.
    for (const [m, o] of shores.entries()) {
      if (m === n || o.box[0] > box[2] + REACH * 2 || o.box[2] < box[0] - REACH * 2) continue;
      if (o.box[1] > box[3] + REACH * 2 || o.box[3] < box[1] - REACH * 2) continue;
      const theirs = yield* this.builtOf(m, holder(o.poly));
      for (const b of theirs.sea) if (isNear(b.box[0], b.box[1])) sea.block(b.poly, KEEPS.built);
    }
    for (const o of lies) sea.hull(o.x, o.y, o.dx, o.dy, o.long, o.wide, KEEPS.hull);
    yield;
    if (this.lane) {
      const { xy } = this.lane;
      for (let i = 0; i + 3 < xy.length; i += 2) {
        const [ax, ay, bx, by] = xy.slice(i, i + 4) as [number, number, number, number];
        sea.line(ax, ay, bx, by, KEEPS.ships);
      }
    }
    yield;
    for (const [k, { out, every, kinds }] of SEAWAYS.entries()) {
      const ring = roundIsland(shore, others, out, solid);
      yield;
      if (!ring) continue;
      const way = yield* courseOf(ring, sea);
      const ways = way ? [way] : yield* stretchesOf(ring, sea);
      yield;
      for (const [p, one] of ways.entries()) {
        const seed = hash(city.thingSeed, n, k + 1 + p * 16, 409);
        this.row(closed(one), seed, AT_SEA, every, table, kinds);
        yield;
      }
    }
    const river = new Shoals(() => false);
    for (const poly of [...jetties, ...built.map((o) => o.poly)]) river.block(poly, NARROW.built);
    for (const o of lies) river.hull(o.x, o.y, o.dx, o.dy, o.long, o.wide, NARROW.hull);
    yield;
    for (const [w, water] of island.waters.entries()) {
      if (water.kind !== "river") continue;
      const loop = upAndDown(new Stream(water), river);
      this.row(loop, hash(city.thingSeed, n, w, 408), ON_RIVER, RHYTHM, table, RIVER_BOATS);
      yield;
    }
  }

  private add(
    id: string,
    start: number,
    dice: number,
    box: Actor["box"],
    tractor: Implement | null,
    boat: BoatName | null,
    speed: number,
    make: () => Loop | null,
  ) {
    let made: Loop | null | undefined;
    const loop = () => {
      made ??= make();
      return made;
    };
    this.actors.push({ id, start, dice, box, tractor, boat, speed, loop });
  }

  /** The big ships, all on one way of their own. */
  private convoy(loop: Loop | null, seed: number) {
    if (!loop || loop.long < SHIP_GAP) return;
    const rng = new Rng(seed, 2);
    const count = Math.floor(loop.long / SHIP_GAP);
    const box = around(loop);
    for (let k = 0; k < count; k++) {
      rng.int(1);
      const start = (k + rng.range(0.1, 0.6)) / count;
      this.add(`boat:${seed}:${k}`, start, start, box, null, "boxship", AT_SEA, () => loop);
    }
  }
  /**
   * Boats of several kinds on one round. All of them sail as fast, or they would run into each other. And one comes by every so many
   * seconds, so they never meet those of another round either: see `Timetable`.
   */
  private row(
    loop: Loop | null,
    seed: number,
    speed: number,
    every: number,
    table: Timetable,
    kinds: readonly BoatName[],
  ) {
    if (!loop || loop.long < speed * every) return;
    const rng = new Rng(seed, 2);
    const count = Math.max(1, Math.round(loop.long / (speed * every)));
    const { long } = loop;
    // Each of them comes everywhere once, so the biggest one has to fit.
    const most = (of: "long" | "wide") => Math.max(...kinds.map((k) => BOATS[k][of]));
    const size = { long: most("long"), wide: most("wide") };
    const sailors = Array.from({ length: count }, (_, slot) => ({ slot, ...size }));
    const way = (u: number, hull: number) => poseOn(loop, (u / count) * long, hull / 2);
    const start = table.add(way, sailors, every, rng.next());
    // Rather nobody than boats that sail through each other.
    if (start === null) return;
    const box = around(loop);
    for (let slot = 0; slot < count; slot++) {
      const boat = kinds[rng.int(kinds.length)] as BoatName;
      const at = (slot + start) / count;
      const id = `boat:${seed}:${slot}`;
      this.add(id, at, rng.next(), box, null, boat, long / (count * every), () => loop);
    }
  }

  /** Everybody in a rectangle at a moment, in seconds. */
  at(now: number, x0: number, y0: number, x1: number, y1: number): Rounder[] {
    const out: Rounder[] = [];
    for (let i = this.later.length - 1; i >= 0; i--) {
      const { box, work } = this.later[i] as Rounds["later"][0];
      if (!touches(box, x0, y0, x1, y1)) continue;
      this.later.splice(i, 1);
      finish(work);
    }
    for (const a of this.actors) {
      const { box } = a;
      if (box[2] < x0 || box[0] > x1 || box[3] < y0 || box[1] > y1 || this.taken.has(a.id))
        continue;
      const loop = a.loop();
      if (!loop) continue;
      const [x, y] = spotOn(loop, whereOf(a, loop, now));
      const more = Math.max(25, reachOf(a));
      if (x < x0 - more || x > x1 + more || y < y0 - more || y > y1 + more) continue;
      out.push(rounderOf(a, loop, now));
    }
    return out;
  }
  /** The big ships, wherever they are. Nothing else has to be worked out for them. */
  ships(now: number): Rounder[] {
    return this.actors.flatMap((a) => {
      if (a.boat !== "boxship" || this.taken.has(a.id)) return [];
      const loop = a.loop();
      return loop ? [rounderOf(a, loop, now)] : [];
    });
  }
  /** Somebody drives off with a tractor, or hit it. What it pulled stays where it is. */
  take(r: Rounder) {
    this.taken.add(r.id);
    this.left.push(r);
  }
  /** Somebody comes close to a big ship: from now on it is a real one, and not on its round any more. */
  leave(r: Rounder) {
    this.taken.add(r.id);
  }
  /** The way of one that goes round: how long it is, where on it that is at a moment, and what lies there. */
  courseOf(id: string): Course | null {
    const actor = this.actors.find((a) => a.id === id);
    const loop = actor?.loop();
    if (!actor || !loop) return null;
    return {
      long: loop.long,
      at: (now) => whereOf(actor, loop, now),
      spot: (s) => spotOn(loop, s),
    };
  }
  /** Tells for a boat which spots lie under a bridge. Nothing when there is none close by. */
  under(r: Rounder): ((x: number, y: number) => boolean) | null {
    const { decks } = this;
    return decks.near(r.x, r.y, 60).length > 0 ? (x, y) => decks.over(x, y) !== null : null;
  }
  get size(): { tractors: number; boats: number } {
    const boats = this.actors.filter((a) => a.boat).length;
    return { boats, tractors: this.actors.length - boats };
  }
}

function boxOf(p: Poly): Actor["box"] {
  return [Math.min(...p.x), Math.min(...p.y), Math.max(...p.x), Math.max(...p.y)];
}
function stretch(b: Actor["box"], { xy }: Loop, i: number) {
  const [x, y] = [xy[i] as number, xy[i + 1] as number];
  [b[0], b[1]] = [Math.min(b[0], x), Math.min(b[1], y)];
  [b[2], b[3]] = [Math.max(b[2], x), Math.max(b[3], y)];
}

const around = (loop: Loop): Actor["box"] => {
  const box: Actor["box"] = [Infinity, Infinity, -Infinity, -Infinity];
  for (let i = 0; i < loop.xy.length; i += 2) stretch(box, loop, i);
  return box;
};

const whereOf = (a: Actor, loop: Loop, now: number): number =>
  (a.start * loop.long + now * a.speed) % loop.long;
/** Metres from its middle to its nose. */
const reachOf = (a: Actor): number => (a.boat ? BOATS[a.boat].long * 0.5 : 2.2);
/** Something on its way. It looks from its tail to its nose, so it swings round a corner instead of jumping. */
function poseOn(loop: Loop, s: number, reach: number) {
  const [px, py] = spotOn(loop, s - reach);
  const [qx, qy] = spotOn(loop, s + reach);
  const len = Math.hypot(qx - px, qy - py) || 1;
  return { x: (px + qx) / 2, y: (py + qy) / 2, dx: (qx - px) / len, dy: (qy - py) / len };
}
/** One of them, at a moment. */
function rounderOf(a: Actor, loop: Loop, now: number): Rounder {
  const { id, dice, tractor, boat, speed } = a;
  const { x, y, dx, dy } = poseOn(loop, whereOf(a, loop, now), reachOf(a));
  // In steps of one byte, as on the wire: whoever takes it gets the same boat, with the same people on it.
  const own = Math.floor(((dice * 97) % 1) * 255) / 255;
  return { id, x, y, dx, dy, v: speed, dice: own, tractor, boat };
}

/** Round all islands at once, with a wide bend at every corner. There it meets no bridge, no quay and no pier. */
function roundAll(points: readonly [number, number][]): Loop | null {
  if (points.length < 3) return null;
  // The outermost ones, as a string that is pulled tight round all of them.
  const sorted = [...points].sort((p, q) => p[0] - q[0] || p[1] - q[1]);
  const side = (list: readonly [number, number][]) => {
    const out: [number, number][] = [];
    for (const p of list) {
      for (;;) {
        const [a, b] = [out[out.length - 2], out[out.length - 1]];
        if (!a || !b) break;
        if ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) > 0) break;
        out.pop();
      }
      out.push(p);
    }
    return out.slice(0, -1);
  };
  const outer = [...side(sorted), ...side([...sorted].reverse())];
  const n = outer.length;
  const way = (i: number) => {
    const [p, q] = [outer[(i + n) % n], outer[(i + 1) % n]] as [[number, number], [number, number]];
    return Math.atan2(q[1] - p[1], q[0] - p[0]);
  };
  const out: [number, number][] = [];
  outer.forEach(([x, y], i) => {
    const [from, to] = [way(i - 1), way(i)];
    const turn = (((to - from) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
    const steps = Math.max(1, Math.ceil(turn / 0.12));
    for (let k = 0; k <= steps; k++) {
      const a = from + (turn * k) / steps - Math.PI / 2;
      out.push([x + Math.cos(a) * OFFSHORE, y + Math.sin(a) * OFFSHORE]);
    }
  });
  return closed(out);
}

function closed(points: [number, number][]): Loop | null {
  if (points.length < 3) return null;
  const all = [...points, points[0] as [number, number]];
  const at = [0];
  for (let i = 1; i < all.length; i++) {
    const [p, q] = [all[i - 1] as [number, number], all[i] as [number, number]];
    at.push((at[i - 1] as number) + Math.hypot(q[0] - p[0], q[1] - p[1]));
  }
  return { xy: all.flat(), at, long: at[at.length - 1] as number };
}

function spotOn({ xy, at, long }: Loop, s: number): [number, number] {
  const t = ((s % long) + long) % long;
  let [lo, hi] = [0, at.length - 1];
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if ((at[mid] as number) <= t) lo = mid;
    else hi = mid;
  }
  const [a, b] = [at[lo] as number, at[hi] as number];
  const f = b > a ? (t - a) / (b - a) : 0;
  const [x, y] = [xy[lo * 2] as number, xy[lo * 2 + 1] as number];
  return [x + ((xy[hi * 2] as number) - x) * f, y + ((xy[hi * 2 + 1] as number) - y) * f];
}

/** Up and down a field in lines next to each other, and back along the edge. */
function rowsOver(field: Poly, wide: number): Loop | null {
  // Along the longest side, like the rows you see.
  let [long, ux, uy] = [0, 1, 0];
  for (let i = 0; i < field.x.length; i++) {
    const j = (i + 1) % field.x.length;
    const dx = (field.x[j] as number) - (field.x[i] as number);
    const dy = (field.y[j] as number) - (field.y[i] as number);
    const len = Math.sqrt(dx * dx + dy * dy);
    if (len > long) [long, ux, uy] = [len, dx / len, dy / len];
  }
  const { v0, v1 } = extent(field, ux, uy);
  const edge = Math.max(5, wide / 2 + 1);
  const points: [number, number][] = [];
  const put = (u: number, v: number) => points.push([u * ux - v * uy, u * uy + v * ux]);
  let there = true;
  for (let v = v0 + edge; v < v1 - edge + 0.1; v += wide) {
    const span = spanAt(field, ux, uy, v);
    if (!span || span[1] - span[0] < 22) continue;
    const [a, b] = [span[0] + 7, span[1] - 7];
    // Round the corners a little, or it turns on the spot.
    const r = Math.min(wide / 2, 3);
    const [from, to] = there ? [a, b] : [b, a];
    const way = there ? 1 : -1;
    put(from + way * r, v);
    put(to - way * r, v);
    put(to - way * r * 0.3, v + r * 0.3);
    there = !there;
  }
  return points.length < 6 ? null : closed(points);
}

/** Down a river along one side and back along the other, for as far as nothing lies in the way: the longest part of it. */
function upAndDown(stream: Stream, shoals: Shoals): Loop | null {
  const points: [number, number][] = [];
  const end = Math.floor(stream.count - 1.01);
  // Close to the source it is too narrow.
  let from = 0;
  while (from < end && stream.half(from) < 13) from++;
  const side = (i: number, which: number): [number, number] => {
    const [x, y] = stream.spot(i, stream.half(i) * 0.42 * which);
    return [x, y];
  };
  const free = (i: number) =>
    [-1, 1].every((which) => shoals.clear(side(i, which), side(i + 1, which)));
  let [first, last] = [from, from];
  for (let i = from, run = from; i <= end; i++) {
    if (i - run > last - first) [first, last] = [run, i];
    if (i < end && !free(i)) run = i + 1;
  }
  if (last - first < 4) return null;
  for (let i = first; i < last; i++) points.push(stream.spot(i, -stream.half(i) * 0.42) as never);
  for (let i = last; i > first; i--) points.push(stream.spot(i, stream.half(i) * 0.42) as never);
  return closed(points);
}

interface Shore {
  points: [number, number][];
  poly: Poly;
  box: Actor["box"];
}
export function shoreOf(shore: Float32Array): Shore {
  const poly: Poly = { x: [], y: [], tag: [] };
  const points: [number, number][] = [];
  let [lx, ly] = [Infinity, Infinity];
  for (let i = 0; i < shore.length; i += 2) {
    const [x, y] = [shore[i] as number, shore[i + 1] as number];
    poly.x.push(x);
    poly.y.push(y);
    if (Math.hypot(x - lx, y - ly) < 45) continue;
    points.push([x, y]);
    [lx, ly] = [x, y];
  }
  return { points, poly, box: boxOf(poly) };
}

/** Whether a spot is closer to this island than to all others, with some water in between. */
export function closerTo(
  shore: Shore,
  others: readonly Shore[],
): (x: number, y: number) => boolean {
  // Nobody sails further out than this.
  const far = REACH;
  const { box } = shore;
  const rivals = others.filter(
    (o) =>
      o.box[0] < box[2] + far * 2 &&
      o.box[2] > box[0] - far * 2 &&
      o.box[1] < box[3] + far * 2 &&
      o.box[3] > box[1] - far * 2,
  );
  if (rivals.length === 0) return () => true;
  const toOwn = distanceTo(shore.points);
  const theirs = rivals.map(({ points, box: b }) => ({ b, to: distanceTo(points) }));
  return (x, y) => {
    const own = toOwn(x, y) + OWN;
    // All of an island lies in its box. Is that further away already, then its shore is too. A metre more, so rounding never decides.
    const past = (own + 1) ** 2;
    return theirs.every(({ b, to }) => {
      const ex = Math.max(b[0] - x, 0, x - b[2]);
      const ey = Math.max(b[1] - y, 0, y - b[3]);
      return ex * ex + ey * ey > past || to(x, y) > own;
    });
  };
}
/** Metres of the squares in which the closest spots are remembered: first of a big one, and out of those of a small one in it. */
const [BIG, SMALL] = [128, 32] as const;
/** Those of these spots that can be the closest one for somewhere in this square. Both are lists of x and y in turns. */
function closestIn(spots: Float64Array, i: number, j: number, size: number): Float64Array {
  const [mx, my] = [(i + 0.5) * size, (j + 0.5) * size];
  let least = Infinity;
  for (let k = 0; k < spots.length; k += 2) {
    least = Math.min(least, Math.hypot((spots[k] as number) - mx, (spots[k + 1] as number) - my));
  }
  // From the middle to a corner and back. A millimetre more, for the rounding.
  const most = least + size * Math.SQRT2 + 1e-3;
  const near: number[] = [];
  for (let k = 0; k < spots.length; k += 2) {
    const [x, y] = [spots[k] as number, spots[k + 1] as number];
    if (Math.hypot(x - mx, y - my) <= most) near.push(x, y);
  }
  return Float64Array.from(near);
}
/** How far the closest of these spots is. A search for a way asks this some hundred thousand times. */
export function distanceTo(points: readonly [number, number][]): (x: number, y: number) => number {
  const all = Float64Array.from(points.flat());
  const [big, small] = [new Map<number, Float64Array>(), new Map<number, Float64Array>()];
  return (x, y) => {
    const [i, j] = [Math.floor(x / SMALL), Math.floor(y / SMALL)];
    const key = squareKey(i, j);
    let near = small.get(key);
    if (!near) {
      const [p, q] = [Math.floor(x / BIG), Math.floor(y / BIG)];
      const round = big.get(squareKey(p, q)) ?? closestIn(all, p, q, BIG);
      big.set(squareKey(p, q), round);
      near = closestIn(round, i, j, SMALL);
      small.set(key, near);
    }
    let least = Infinity;
    for (let k = 0; k < near.length; k += 2) {
      const [ex, ey] = [(near[k] as number) - x, (near[k + 1] as number) - y];
      const off = ex * ex + ey * ey;
      if (off < least) least = off;
    }
    return Math.sqrt(least);
  };
}

/**
 * Round an island, so many metres out, and never too close to the one next to it. It can still run over something that was built in
 * the water: `courseOf` leads it round that.
 */
function roundIsland(
  shore: Shore,
  others: Shore[],
  out: number,
  solid: (x: number, y: number) => boolean,
): [number, number][] | null {
  const { points, poly } = shore;
  const n = points.length;
  if (n < 12) return null;
  const at = (i: number) => points[((i % n) + n) % n] as [number, number];
  let way = 0;
  const far = points.map((_, i): [number, number] => {
    const [p, q] = [at(i - 3), at(i + 3)];
    const len = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
    const [nx, ny] = [(q[1] - p[1]) / len, -(q[0] - p[0]) / len];
    const [x, y] = at(i);
    if (way === 0) way = holds(poly, x + nx * 9, y + ny * 9) ? -1 : 1;
    let off = out;
    for (const o of others) {
      const { box } = o;
      if (x < box[0] - out * 3 || x > box[2] + out * 3) continue;
      if (y < box[1] - out * 3 || y > box[3] + out * 3) continue;
      let near = Infinity;
      // Every third point is close enough, and three times as fast.
      for (let k = 0; k < o.points.length; k += 3) {
        const [ox, oy] = o.points[k] as [number, number];
        near = Math.min(near, (ox - x) * (ox - x) + (oy - y) * (oy - y));
      }
      off = Math.min(off, Math.sqrt(near) * 0.42);
    }
    // Round the head of a pier, and round a runway that lies in the sea.
    for (let k = 0; k < 24 && solid(x + nx * way * off, y + ny * way * off); k++) off += 40;
    return [x + nx * way * off, y + ny * way * off];
  });
  // Bays and capes become long bends.
  let smooth = far;
  for (let k = 0; k < 4; k++) {
    const old = smooth;
    const of = (i: number) => old[((i % n) + n) % n] as [number, number];
    smooth = old.map((_, i): [number, number] => {
      let [x, y] = [0, 0];
      for (let j = -2; j <= 2; j++) {
        x += of(i + j)[0] / 5;
        y += of(i + j)[1] / 5;
      }
      return [x, y];
    });
  }
  // Smoothing cuts corners. What ends up on something is pushed away from the island again.
  const { box } = shore;
  const [mx, my] = [(box[0] + box[2]) / 2, (box[1] + box[3]) / 2];
  const push = ([x, y]: [number, number]): [number, number] => {
    const len = Math.hypot(x - mx, y - my) || 1;
    let [px, py] = [x, y];
    for (let k = 0; k < 30 && solid(px, py); k++) {
      px += ((x - mx) / len) * 25;
      py += ((y - my) / len) * 25;
    }
    return [px, py];
  };
  smooth = smooth.map(push);
  // And in between two of them, where the way could still run over a corner.
  for (let k = 0; k < 2; k++) {
    smooth = smooth.flatMap((p, i) => {
      const q = smooth[(i + 1) % smooth.length] as [number, number];
      const mid: [number, number] = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
      return solid(...mid) ? [p, push(mid)] : [p];
    });
  }
  // What still lies on land or too close to it is left out.
  const least = Math.min(45, out * 0.4) ** 2;
  const safe = smooth.filter(
    ([x, y]) =>
      points.every(([px, py]) => (px - x) * (px - x) + (py - y) * (py - y) > least) &&
      !holds(poly, x, y),
  );
  return safe.length < n * 0.6 ? null : safe;
}
