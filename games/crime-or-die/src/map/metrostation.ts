/**
 * How the stations of the metro are dug: which plan each gets, and all its floors, stairs, passages
 * and gates. You always pass the same steps: the street, stairs, a hall, gates, stairs, a platform.
 * Plans M1 to M8 of docs/crime-or-die/research/26-stations-metro-and-elevated.md, section 10.
 */
import { clearFor, findChange } from "./metrochange";
import type { Rng } from "./num";
import { Build, HALF_METRO, mouthOf, onMap, PLATFORM, SIDES, span, stairLong } from "./stations";
import { heightAt } from "./terrain";
import type { Kerbside, Span, Station, StationPlan, Terrain } from "./types";

const HALF = HALF_METRO;
/** The floor of a hall, right below the street. */
const HALL = -5;
/** From the middle of a track to the edge of the platform. */
const EDGE = 1.8;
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
}
/** A gap in the wall of a hall for a passage, and which way it looks. */
interface Door {
  a: number;
  b: number;
  na: number;
  nb: number;
}
interface Room {
  a: Span;
  b: Span;
  /** Metres along it where you are still in front of the gates. */
  free: Span[];
  doors: Door[];
}

const within = ([from, to]: Span, v: number, more = 0): boolean => v > from - more && v < to + more;

/** Fills a hall: gates in a row across it, a fence on both sides of them, machines and a map. */
function gates(o: Build, a: number, b: Span, z: number, out: 1 | -1) {
  const middle = (b[0] + b[1]) / 2;
  const half = Math.min(2.75, (b[1] - b[0]) / 2 - 0.6);
  o.thing("gates", [a - 0.7, a + 0.7], [middle - half, middle + half], z);
  o.thing("fence", [a - 0.1, a + 0.1], [b[0], middle - half], z);
  o.thing("fence", [a - 0.1, a + 0.1], [middle + half, b[1]], z);
  // In front of them, along the wall: where you buy a ticket, and where you see where to go.
  o.put("machine", a + out * 2.6, b[0] + 0.7, z, 2.4, 0.9);
  o.put("board", a + out * 2.6, b[1] - 0.3, z, 2.6, 0.3);
}

class Digger {
  readonly o = new Build();
  private readonly used = new Map<Door, number>();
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

  /** From the street into one of these rooms: stairs along the kerb, a corner, and a passage. */
  enter(rooms: Room[], z: number, keep: (a: number, b: number) => boolean): number {
    let count = 0;
    for (const e of this.exits) if (this.exit(e, rooms, z, keep)) count++;
    return count;
  }

  private exit(
    e: Exit,
    rooms: Room[],
    z: number,
    keep: (a: number, b: number) => boolean,
  ): boolean {
    let best: { m: Mouth; long: number; door: Door | null } | null = null;
    let least = 150;
    e.mouths.forEach((m, turned) => {
      const deep = m.z - z;
      if (deep < 2.8 || deep > 15) return;
      const long = stairLong(deep);
      const at = (d: number): [number, number] => [m.a + m.da * d, m.b + m.db * d];
      const [foot, turn] = [at(long), at(long + 1.5)];
      if (![at(long * 0.5), at(long * 0.75), foot, turn].every(([a, b]) => keep(a, b))) return;
      const inside = rooms.find((r) => within(r.a, turn[0], 1) && within(r.b, turn[1], 1));
      if (inside) {
        // Right in the hall, in front of the gates. Or behind them, and that will not do.
        const fits = inside.free.some((f) => within(f, turn[0], -1.4) && within(f, foot[0], 0.5));
        if (fits && turned * 8 < least) [least, best] = [turned * 8, { m, long, door: null }];
        return;
      }
      for (const door of rooms.flatMap((r) => r.doors)) {
        const [ea, eb] = [turn[0] - door.a, turn[1] - door.b];
        const far = Math.sqrt(ea * ea + eb * eb);
        const ahead = ea * door.na + eb * door.nb;
        if (ahead < 1.4 || far > 105) continue;
        // On without a sharp corner, straight at a door, and a door of your own: that is best.
        const back = (ea * m.da + eb * m.db) / far;
        const cost =
          far +
          (1 - ahead / far) * 24 +
          (this.used.get(door) ?? 0) * 12 +
          Math.max(0, back + 0.2) * 16 +
          turned * 8;
        if (cost < least) [least, best] = [cost, { m, long, door }];
      }
    });
    // The assignments above happen in a callback, which the compiler does not follow.
    const found = best as { m: Mouth; long: number; door: Door | null } | null;
    if (!found) return false;
    const { m, long, door } = found;
    const at = (d: number): [number, number] => [m.a + m.da * d, m.b + m.db * d];
    this.o.way("shaft", [...at(0), m.z], [...at(long), z], 1.8, e.kerb);
    this.o.way("passage", [...at(long), z], [...at(long + 3.2), z], 3.2);
    if (door) {
      this.used.set(door, (this.used.get(door) ?? 0) + 1);
      this.o.ways.push({
        kind: "passage",
        from: [...at(long + 1.5), z],
        to: [door.a - door.na * 0.8, door.b - door.nb * 0.8, z],
        wide: 3.4,
        leads: e.kerb,
      });
    }
    return true;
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

/** A hall in the middle of the station, open at both ends, with doors in its walls there. */
function hallRoom(half: number, wide: number, gate: number): Room {
  const middle = (gate + half) / 2;
  return {
    a: [-half, half],
    b: [-wide, wide],
    free: [
      [gate, half],
      [-half, -gate],
    ],
    doors: SIDES.flatMap((s): Door[] => [
      { a: s * half, b: 0, na: s, nb: 0 },
      { a: s * middle, b: wide, na: 0, nb: 1 },
      { a: s * middle, b: -wide, na: 0, nb: -1 },
    ]),
  };
}

interface Plan {
  build: Build;
  rails: number;
  apart: number;
  /** Exits only for the trains of their own side. */
  split?: boolean;
}

const always = () => true;

/** M1: no hall. A room with gates for each direction, on its own side of the road. */
function twoDoors(exits: Exit[], tunnel: boolean): Plan | null {
  const z = SHALLOW + PLATFORM.metro.high;
  const d = new Digger(exits, z, z);
  const rooms = SIDES.map(
    (s): Room => ({
      a: [-9, 9],
      b: span(s * BACK, s * 17),
      free: [[-9, 9]],
      doors: [
        { a: 9, b: s * 14.6, na: 1, nb: 0 },
        { a: -9, b: s * 14.6, na: -1, nb: 0 },
        { a: 4.5, b: s * 17, na: 0, nb: s },
        { a: -4.5, b: s * 17, na: 0, nb: s },
      ],
    }),
  );
  const ways = SIDES.map((s, i) => {
    // Everything of this side stays behind the back wall of its platform.
    const own = exits.filter((e) => (e.mouths[0] as Mouth).b * s > 0);
    const part = new Digger(own, z, z);
    const count = part.enter(
      [rooms[i] as Room],
      z,
      (a, b) => b * s > (Math.abs(a) < 9 ? 14 : 12.6),
    );
    d.o.ways.push(...part.o.ways);
    return count;
  });
  if (ways.some((n) => n === 0)) return null;
  const { o } = d;
  for (const s of SIDES) {
    o.floor("platform", [-HALF, HALF], span(s * 4, s * BACK), z);
    o.floor("hall", [-9, 9], span(s * (BACK - 0.02), s * 17), z);
    o.thing("gates", [-2.75, 2.75], span(s * 11.4, s * 12.8), z);
    for (const t of SIDES) o.thing("fence", span(t * 2.75, t * 9), span(s * 12, s * 12.2), z);
    o.put("machine", 6.4, s * 16.3, z, 2.4, 0.9);
    o.put("board", -6.4, s * 16.7, z, 2.6, 0.3);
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
  if (!stairs || d.enter([hallRoom(34, BACK, 26)], hall, always) === 0) return null;
  for (const s of SIDES) {
    o.floor("platform", [-HALF, HALF], span(s * 4, s * BACK), floor);
    o.row("column", s * 5.6, [-HALF + 4, HALF - 4], 6, floor, [0.6, 0.6]);
    gates(o, s * 26, [-BACK, BACK], hall, s);
  }
  o.floor("hall", [-34, 34], [-BACK, BACK], hall);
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
  if (!stairs || d.enter([hallRoom(32, 9.2, 24)], hall, always) === 0) return null;
  o.floor("platform", [-HALF, HALF], [-5, 5], floor);
  o.floor("hall", [-32, 32], [-9.2, 9.2], hall);
  for (const s of SIDES) {
    o.row("column", s * 3, [-HALF + 4, HALF - 4], 6, floor, [0.6, 0.6]);
    gates(o, s * 24, [-9.2, 9.2], hall, s);
    o.put("board", s * (HALF - 1.2), 0, floor, 0.3, 2.6);
  }
  o.put("kiosk", 0, 0, floor, 6, 2.6);
  o.put("kiosk", 0, 7.4, hall, 14, 2.6);
  d.furnish([{ b: 0 }], [stairs, [0, 5]]);
  return { build: o, rails, apart: 6.8 };
}

/** M4: a high open vault over the platform, and a hall at one end or at both. */
function endHalls(exits: Exit[], rails: number, hall: number): Plan | null {
  const rooms = SIDES.map(
    (s): Room => ({
      a: span(s * 45, s * 62),
      b: [-9.2, 9.2],
      free: [span(s * 50, s * 62)],
      doors: [
        { a: s * 62, b: 0, na: s, nb: 0 },
        { a: s * 57, b: 9.2, na: 0, nb: 1 },
        { a: s * 57, b: -9.2, na: 0, nb: -1 },
      ],
    }),
  );
  const long = stairLong(hall - rails - PLATFORM.metro.high);
  if (45 - long < 6) return null;
  const d = new Digger(exits, hall, rails + PLATFORM.metro.high);
  const { o, floor } = d;
  const taken: Span = [45 - long, 45];
  let halls = 0;
  SIDES.forEach((s, i) => {
    // Every exit goes to the hall on its own half.
    const own = new Digger(
      exits.filter((e) => (e.mouths[0] as Mouth).a * s > 0),
      hall,
      floor,
    );
    const count = own.enter(
      [rooms[i] as Room],
      hall,
      (a, b) => Math.abs(a) > 47 || Math.abs(b) > 11,
    );
    if (count === 0) return;
    halls++;
    o.ways.push(...own.o.ways);
    o.floor("hall", span(s * 45, s * 62), [-9.2, 9.2], hall);
    o.way("stairs", [s * 45, 0, hall], [s * (45 - long), 0, floor], 4);
    gates(o, s * 49, [-9.2, 9.2], hall, s);
  });
  if (halls === 0) return null;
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
  if (d.enter([hallRoom(34, wide, 26)], hall, always) === 0) return null;
  o.floor("platform", [-HALF, HALF], [-4, 4], floor);
  o.floor("hall", [-34, 34], [-wide, wide], hall);
  for (const s of SIDES) {
    o.floor("platform", [-HALF, HALF], span(s * 7.6, s * wide), floor);
    o.row("column", s * 2.4, [-HALF + 4, HALF - 4], 6, floor, [0.6, 0.6]);
    o.row("column", s * 8.8, [-HALF + 4, HALF - 4], 6, floor, [0.6, 0.6]);
    gates(o, s * 26, [-wide, wide], hall, s);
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
  if (!stairs || d.enter([hallRoom(30, 8, 22)], hall, always) === 0) return null;
  o.floor("platform", [-HALF, HALF], [-10, 10], floor);
  o.floor("hall", [-30, 30], [-8, 8], hall);
  for (const s of SIDES) {
    o.row("pylon", s * 5.4, [-HALF + 2.5, HALF - 2.5], 6.25, floor, [3.2, 2.8]);
    gates(o, s * 22, [-8, 8], hall, s);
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
  for (const site of rest) all.push(lower(all, site));
  return all;
}

/** A line below others, with stairs down to it from one of those. */
function lower(above: Station[], { base, depth }: Site): Station {
  const change = findChange(above, base, depth);
  const island = change?.island ?? false;
  const made = below(depth, !island, change?.taken ?? []);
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
  if (change) {
    change.from.ways.push(...change.ways);
    for (const s of [change.from, station]) clearFor(s, change.from, change.ways);
  }
  return station;
}
