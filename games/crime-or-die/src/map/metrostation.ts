/**
 * How the stations of the metro are dug: which plan each gets, and all its floors, stairs, passages
 * and gates. You always pass the same steps: the street, stairs, a hall, gates, stairs, a platform.
 * Plans M1 to M8 of docs/crime-or-die/research/26-stations-metro-and-elevated.md, section 10.
 */
import {
  type Box,
  digPassage,
  findPassage,
  type Passage,
  type Stairs,
  type Wall,
  wallsOf,
} from "./corridors";
import { clearFor, findChange } from "./metrochange";
import type { Rng } from "./num";
import { Build, HALF_METRO, mouthOf, onMap, PLATFORM, SIDES, span, stairLong } from "./stations";
import { heightAt } from "./terrain";
import type { Kerbside, Span, Station, StationPlan, Terrain } from "./types";

const HALF = HALF_METRO;
/** The floor of a hall, right below the street. */
const HALL = -5;
/** The back wall of a platform at the side. */
const BACK = 10.5;
/** Rails this deep have no room for a hall above them. */
const SHALLOW = -7;

/** A stop where the metro has to come, before it is known how it is built. */
export interface Site {
  base: Pick<Station, "stop" | "line" | "x" | "y" | "dx" | "dy" | "ground">;
  /** How deep the line lies here. */
  depth: number;
  /** The first line of an island may come up for a small station. */
  shallow: boolean;
  /** The end of a line, and the busiest station of the island. */
  end: boolean;
  busy: boolean;
}

/** The open end of a stair on the pavement, and which way it goes down. */
type Mouth = ReturnType<typeof mouthOf>;
/** A piece of pavement for stairs, which can go down in two directions. */
interface Exit {
  kerb: number;
  mouths: Mouth[];
  /** Which side of which road. One stair there is enough. */
  road: string;
}
/** A station has no more ways in than this, and two are never closer than so many metres. */
const [MOST, APART] = [4, 18];

const within = ([from, to]: Span, v: number, more = 0): boolean => v > from - more && v < to + more;

/** Fills a hall: gates in a row across it, a fence on both sides of them, machines and a map. */
function gates(o: Build, a: number, b: Span, z: number, out: 1 | -1) {
  const middle = (b[0] + b[1]) / 2;
  const half = Math.min(2.75, (b[1] - b[0]) / 2 - 0.6);
  o.thing("gates", [a - 0.7, a + 0.7], [middle - half, middle + half], z);
  o.thing("fence", [a - 0.1, a + 0.1], [b[0], middle - half], z);
  o.thing("fence", [a - 0.1, a + 0.1], [middle + half, b[1]], z);
  // Against that fence, so the walls are free for doors: where you buy a ticket, and where to go.
  o.put("machine", a + out * 0.8, (b[0] + middle - half) / 2, z, 0.9, 2.4);
  o.put("board", a + out * 0.5, (b[1] + middle + half) / 2, z, 0.3, 2.6);
}

class Digger {
  readonly o = new Build();
  constructor(
    private readonly exits: Exit[],
    /** The floor of the hall, and of the platforms. */
    readonly hall: number,
    readonly floor: number,
  ) {}

  /** The stairs from a hall to a platform: where they start and how long they are, from the middle. */
  down(start: number, b: number, wide: number, way: 1 | -1 = 1): Span | null {
    const long = stairLong(this.hall - this.floor);
    const foot = start + way * long;
    if (foot > HALF - 3.4 || foot < 5) return null;
    for (const s of SIDES) {
      this.o.way("stairs", [s * start, b, this.hall], [s * foot, b, this.floor], wide);
    }
    return span(start, foot);
  }

  /**
   * From the street into a hall, by one of these walls: stairs along the kerb, a small room, and a
   * passage. `boxes` are where no passage may come. Says which walls got a door.
   */
  enter(walls: Wall[], boxes: Box[], z: number): Wall[] {
    const used: Wall[] = [];
    const roads = new Set<string>();
    const open: Mouth[] = [];
    for (const { kerb, mouths, road } of this.exits) {
      const [first] = mouths as [Mouth, ...Mouth[]];
      if (used.length >= MOST || roads.has(road)) continue;
      if (open.some((o) => Math.abs(o.a - first.a) + Math.abs(o.b - first.b) < APART)) continue;
      let best: { m: Mouth; stairs: Stairs; passage: Passage } | null = null;
      let least = Infinity;
      for (const [turned, m] of mouths.entries()) {
        const deep = m.z - z;
        if (deep < 2.8 || deep > 15) continue;
        const long = stairLong(deep);
        // A level bit after the stairs brings the room to a better spot.
        for (const more of [0, 4, 8, 13]) {
          const stairs: Stairs = {
            at: [m.a + m.da * (long + more), m.b + m.db * (long + more)],
            ua: -m.da,
            ub: -m.db,
            long: long + more,
            up: deep,
          };
          const passage = findPassage(stairs, walls, boxes, this.o.ways, z);
          if (!passage) continue;
          const cost = passage.cost + turned * 8 + more * 1.3;
          if (cost < least) [least, best] = [cost, { m, stairs, passage }];
          break;
        }
      }
      if (!best) continue;
      roads.add(road);
      open.push(best.m);
      const { m, stairs, passage } = best;
      const long = stairLong(m.z - z);
      const foot = [m.a + m.da * long, m.b + m.db * long] as const;
      this.o.way("shaft", [m.a, m.b, m.z], [...foot, z], 1.8, kerb);
      if (stairs.long > long) this.o.way("passage", [...foot, z], [...stairs.at, z], 2.2);
      digPassage(this.o, stairs, passage, z, kerb);
      used.push(passage.wall);
    }
    return used;
  }

  /** What stands on every platform: columns are up to the plan. */
  furnish(rows: { b: number; wall?: 1 | -1 }[], taken: Span[]) {
    const free = (a: number, more = 1.8) => !taken.some((t) => within(t, Math.abs(a), more));
    for (const { b, wall = 0 } of rows) {
      for (let k = -4; k <= 4; k++) {
        const a = k * 11.5 + 3;
        if (free(a) && k !== 0) this.o.put("bench", a, b - wall * 0.5, this.floor, 2.6, 0.7);
      }
      for (const s of SIDES) {
        const a = s * (HALF - 2.6);
        if (wall !== 0) this.o.put("board", a, b, this.floor, 2.6, 0.3);
      }
    }
  }
}

/** Room for a passage from the gates to the first door, and from the last door to the corner. */
const DOOR = 2.6;

/**
 * A hall in the middle of the station, with doors in front of the gates at both ends. Null when nobody
 * can get in.
 */
function middleHall(d: Digger, half: number, wide: number, gate: number): Box | null {
  const box: Box = { a: [-half, half], b: [-wide, wide] };
  const sides = SIDES.map((s) => span(s * (gate + DOOR), s * (half - DOOR)));
  if (d.enter(wallsOf(box, sides), [box], d.hall).length === 0) return null;
  d.o.floor("hall", box.a, box.b, d.hall);
  for (const s of SIDES) gates(d.o, s * gate, box.b, d.hall, s);
  return box;
}

interface Plan {
  build: Build;
  rails: number;
  apart: number;
  /** Exits only for the trains of their own side. */
  split?: boolean;
}

/** M1: no hall. A room with gates for each direction, on its own side of the road. */
function twoDoors(exits: Exit[], tunnel: boolean): Plan | null {
  const z = SHALLOW + PLATFORM.metro.high;
  const d = new Digger(exits, z, z);
  const tracks: Box = { a: [-HALF - 4, HALF + 4], b: [-BACK, BACK] };
  for (const s of SIDES) {
    // Everything of this side stays behind the back wall of its platform.
    const part = new Digger(
      exits.filter((e) => (e.mouths[0] as Mouth).b * s > 0),
      z,
      z,
    );
    const room: Box = { a: [-9, 9], b: span(s * BACK, s * 17) };
    const walls = wallsOf(room, [[-6.4, 6.4]]).filter((w) => w.nb !== -s);
    // At its ends the doors keep away from the platform.
    for (const w of walls) if (w.nb === 0) w.b = span(s * 13.4, s * 14.8);
    if (part.enter(walls, [room, tracks], z).length === 0) return null;
    d.o.ways.push(...part.o.ways);
    d.o.floors.push(...part.o.floors);
  }
  const { o } = d;
  for (const s of SIDES) {
    o.floor("platform", [-HALF, HALF], span(s * 4, s * BACK), z);
    o.floor("hall", [-9, 9], span(s * (BACK - 0.02), s * 17), z);
    o.thing("gates", [-2.75, 2.75], span(s * 11.4, s * 12.8), z);
    for (const t of SIDES) o.thing("fence", span(t * 2.75, t * 9), span(s * 12, s * 12.2), z);
    o.put("machine", 5.8, s * 12.8, z, 2.4, 0.9);
    o.put("board", -5.8, s * 12.5, z, 2.6, 0.3);
    if (tunnel) {
      o.way("stairs", [30, s * 8.9, z], [39.2, s * 8.9, z - 4.4], 2);
    }
  }
  if (tunnel) o.way("passage", [40.8, -10.5, z - 4.4], [40.8, 10.5, z - 4.4], 3.4);
  o.row("column", 0, [-HALF + 3, HALF - 3], 4.5, SHALLOW, [0.45, 0.45]);
  const taken: Span[] = [[0, 9]];
  if (tunnel) taken.push([28, 40]);
  d.furnish(
    SIDES.map((s) => ({ b: s * (BACK - 0.3), wall: s })),
    taken,
  );
  return { build: o, rails: SHALLOW, apart: 2.2, split: !tunnel };
}

/** M2: a platform on both sides of the tracks, and a hall above the middle. */
function sides(exits: Exit[], rails: number, hall: number): Plan | null {
  const d = new Digger(exits, hall, rails + PLATFORM.metro.high);
  const { o, floor } = d;
  const stairs = SIDES.map((s) => d.down(14, s * 8.4, 2.6))[0];
  if (!stairs || !middleHall(d, 38, BACK, 26)) return null;
  for (const s of SIDES) {
    o.floor("platform", [-HALF, HALF], span(s * 4, s * BACK), floor);
    o.row("column", s * 5.6, [-HALF + 4, HALF - 4], 6, floor, [0.6, 0.6]);
  }
  o.put("kiosk", 0, -BACK + 1.6, hall, 12, 2.6);
  d.furnish(
    SIDES.map((s) => ({ b: s * (BACK - 0.3), wall: s })),
    [stairs, [0, 3.5]],
  );
  return { build: o, rails, apart: 2.2 };
}

/** M3: one platform between the tracks, so nobody can stand on the wrong side. */
function island(exits: Exit[], rails: number, hall: number): Plan | null {
  const d = new Digger(exits, hall, rails + PLATFORM.metro.high);
  const { o, floor } = d;
  const stairs = d.down(11, 0, 4);
  if (!stairs || !middleHall(d, 36, 9.2, 24)) return null;
  o.floor("platform", [-HALF, HALF], [-5, 5], floor);
  for (const s of SIDES) {
    o.row("column", s * 3, [-HALF + 4, HALF - 4], 6, floor, [0.6, 0.6]);
    o.put("board", s * (HALF - 1.2), 0, floor, 0.3, 2.6);
  }
  o.put("kiosk", 0, 0, floor, 6, 2.6);
  o.put("kiosk", 0, 7.4, hall, 14, 2.6);
  d.furnish([{ b: 0 }], [stairs, [0, 5]]);
  return { build: o, rails, apart: 6.8 };
}

/** M4: a high open vault over the platform, and a hall at one end or at both. */
function endHalls(exits: Exit[], rails: number, hall: number): Plan | null {
  const long = stairLong(hall - rails - PLATFORM.metro.high);
  if (45 - long < 6) return null;
  const d = new Digger(exits, hall, rails + PLATFORM.metro.high);
  const { o, floor } = d;
  const taken: Span = [45 - long, 45];
  const boxes = SIDES.map((s): Box => ({ a: span(s * 45, s * 64), b: [-9.2, 9.2] }));
  const walls = SIDES.flatMap((s, i) =>
    wallsOf(boxes[i] as Box, [span(s * (49 + DOOR), s * (64 - DOOR))], [s]),
  );
  // The high vault between the two halls is in the way too.
  const used = d.enter(walls, [{ a: [-64, 64], b: [-9.2, 9.2] }], hall);
  if (used.length === 0) return null;
  SIDES.forEach((s, i) => {
    // Without an exit there is no hall at that end.
    if (!used.some((w) => w.a[0] * s > 0)) return;
    const box = boxes[i] as Box;
    o.floor("hall", box.a, box.b, hall);
    o.way("stairs", [s * 45, 0, hall], [s * (45 - long), 0, floor], 4);
    gates(o, s * 49, box.b, hall, s);
  });
  o.floor("platform", [-HALF, HALF], [-5, 5], floor);
  for (const s of SIDES) o.row("column", s * 3.2, [-HALF + 3.5, HALF - 3.5], 4, floor, [0.5, 0.5]);
  o.put("kiosk", 0, 0, floor, 6, 2.6);
  d.furnish([{ b: 0 }], [taken, [0, 5]]);
  return { build: o, rails, apart: 6.8 };
}

/** M5: for the busiest station. You get on from the middle and off at the sides. */
function threePlatforms(exits: Exit[], rails: number, hall: number): Plan | null {
  const d = new Digger(exits, hall, rails + PLATFORM.metro.high);
  const { o, floor } = d;
  const wide = 12.1;
  const middle = d.down(12, 0, 3);
  const outer = SIDES.map((s) => d.down(14, s * 10.5, 2.4))[0];
  if (!middle || !outer) return null;
  if (!middleHall(d, 38, wide, 26)) return null;
  o.floor("platform", [-HALF, HALF], [-4, 4], floor);
  for (const s of SIDES) {
    o.floor("platform", [-HALF, HALF], span(s * 7.6, s * wide), floor);
    o.row("column", s * 2.4, [-HALF + 4, HALF - 4], 6, floor, [0.6, 0.6]);
    o.row("column", s * 8.8, [-HALF + 4, HALF - 4], 6, floor, [0.6, 0.6]);
  }
  o.put("kiosk", 0, 0, hall, 14, 4);
  d.furnish(
    [{ b: 0 }, ...SIDES.map((s) => ({ b: s * (wide - 0.3), wall: s }))],
    [
      [12, outer[1]],
      [0, 3.5],
    ],
  );
  return { build: o, rails, apart: 5.8 };
}

/** M7: three round halls next to each other, with thick walls and openings between them. */
function pylons(exits: Exit[], rails: number, hall: number): Plan | null {
  const d = new Digger(exits, hall, rails + PLATFORM.metro.high);
  const { o, floor } = d;
  const stairs = d.down(8, 0, 5);
  if (!stairs || !middleHall(d, 34, 8, 22)) return null;
  o.floor("platform", [-HALF, HALF], [-10, 10], floor);
  for (const s of SIDES) {
    o.row("pylon", s * 5.4, [-HALF + 2.5, HALF - 2.5], 6.25, floor, [3.2, 2.8]);
    o.put("board", s * (HALF - 1.2), 0, floor, 0.3, 2.6);
  }
  d.furnish([{ b: 0 }], [stairs, [0, 4]]);
  return { build: o, rails, apart: 11.8 };
}

/** The lower of two lines that cross: no hall of its own, you come from the platforms above. */
function below(rails: number, twoSides: boolean, taken: Span[]): Plan {
  const floor = rails + PLATFORM.metro.high;
  const d = new Digger([], floor, floor);
  const { o } = d;
  if (twoSides) {
    for (const s of SIDES) {
      o.floor("platform", [-HALF, HALF], span(s * 4, s * BACK), floor);
      o.row("column", s * 5.6, [-HALF + 4, HALF - 4], 6, floor, [0.6, 0.6]);
    }
    d.furnish(
      SIDES.map((s) => ({ b: s * (BACK - 0.3), wall: s })),
      taken,
    );
    return { build: o, rails, apart: 2.2 };
  }
  o.floor("platform", [-HALF, HALF], [-5, 5], floor);
  for (const s of SIDES) {
    o.row("column", s * 3.2, [-HALF + 4, HALF - 4], 6, floor, [0.6, 0.6]);
    o.put("board", s * (HALF - 1.2), 0, floor, 0.3, 2.6);
  }
  d.furnish([{ b: 0 }], taken);
  return { build: o, rails, apart: 6.8 };
}

/** What each plan is good for: how often it comes up, before what the place asks for. */
const OFTEN: Partial<Record<StationPlan, number>> = {
  "two-doors": 1.5,
  sides: 1,
  island: 1.1,
  "end-halls": 1.2,
  "three-platforms": 0.25,
  pylons: 1.3,
};

/**
 * One stop of the metro, for all lines that call there. The highest line has the hall and the stairs
 * to the street. Marks in `used` which kerbs have stairs, and for which trains.
 */
export function digStation(
  sites: Site[],
  kerbs: { kerb: Kerbside; index: number }[],
  terrain: Terrain,
  rng: Rng,
  /** The plan of the station before it, so two in a row differ. */
  before: StationPlan | undefined,
  used: Map<number, -1 | 0 | 1>,
): Station[] {
  const [first, ...others] = [...sites].sort((a, b) => b.depth - a.depth) as [Site, ...Site[]];
  // On a slope the street goes down over the hall. Then everything here lies that much deeper.
  let low = 0;
  for (const a of [-32, 0, 32]) {
    for (const b of [-10, 10]) {
      low = Math.min(low, heightAt(terrain, ...onMap(first.base, a, b)) - first.base.ground);
    }
  }
  const more = Math.min(0, low + 0.6);
  const top: Site = { ...first, depth: first.depth + more, shallow: first.shallow && more === 0 };
  const rest = others.map((site): Site => ({ ...site, depth: site.depth + more }));
  // Below 20 metres of stairs the hall of a very deep line goes down too.
  const hall = Math.min(HALL + more, top.depth + PLATFORM.metro.high + 20);
  const draft: Station = {
    ...top.base,
    plan: "sides",
    look: 0,
    rails: top.depth,
    apart: 2.2,
    floors: [],
    ways: [],
    things: [],
  };
  const exits = kerbs.map(({ kerb, index }): Exit => {
    return {
      kerb: index,
      mouths: ([1, -1] as const).map((w) => mouthOf(draft, kerb, terrain, 3, w)),
      road: `${kerb.block} ${Math.round(kerb.dx * 4)} ${Math.round(kerb.dy * 4)}`,
    };
  });
  const make: Partial<Record<StationPlan, () => Plan | null>> = {
    sides: () => sides(exits, top.depth, hall),
  };
  if (rest.length === 0) {
    if (top.shallow) make["two-doors"] = () => twoDoors(exits, rng.next() < 0.4);
    make.island = () => island(exits, top.depth, hall);
    make["end-halls"] = () => endHalls(exits, top.depth, hall);
    make["three-platforms"] = () => threePlatforms(exits, top.depth, hall);
    if (top.depth < -13) make.pylons = () => pylons(exits, top.depth, hall);
  }
  const order = (Object.keys(make) as StationPlan[])
    .map((plan) => {
      let often = OFTEN[plan] as number;
      if (plan === before) often *= 0.08;
      if (top.busy && plan === "three-platforms") often = 40;
      if (top.end && plan === "island") often *= 2.5;
      return { plan, score: rng.next() / often };
    })
    .sort((a, b) => a.score - b.score);
  let plan: StationPlan = "sides";
  let made: Plan | null = null;
  for (const o of order) {
    made = make[o.plan]?.() ?? null;
    if (!made) continue;
    plan = o.plan;
    break;
  }
  if (!made) {
    // No pavement near enough for stairs. The trains stop there, but nobody gets out.
    plan = "below-sides";
    made = below(top.depth, true, []);
  }
  const upper: Station = {
    ...draft,
    plan,
    rails: made.rails,
    apart: made.apart,
    floors: made.build.floors,
    ways: made.build.ways,
    things: made.build.things,
  };
  for (const w of upper.ways) {
    if (w.kerb === undefined) continue;
    used.set(w.kerb, made.split ? (w.from[1] > 0 ? 1 : -1) : 0);
  }
  const all = [upper];
  for (const site of rest) {
    const station = lower(all, site);
    if (station) all.push(station);
  }
  return all;
}

/**
 * A line below others, with stairs down to it from one of those. Null when no stairs fit between the
 * trains: then this line does not stop here.
 */
function lower(above: Station[], { base, depth }: Site): Station | null {
  const change = findChange(above, base, depth);
  if (!change) return null;
  const { island } = change;
  const made = below(depth, !island, change.taken);
  const station: Station = {
    ...base,
    plan: island ? "below" : "below-sides",
    look: 0,
    rails: made.rails,
    apart: made.apart,
    floors: made.build.floors,
    ways: made.build.ways,
    things: made.build.things,
  };
  change.from.ways.push(...change.ways);
  change.from.floors.push(...change.floors);
  for (const s of [change.from, station]) clearFor(s, change.from, change.ways);
  return station;
}
