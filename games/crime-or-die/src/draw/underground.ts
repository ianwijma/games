/**
 * The metro as it lies under the ground: tunnels, halls, platforms, the stairs down from the street and
 * from one line to the other. Everything lies right under its place in the city. The halls come apart
 * from the rest, so you can take them off and look at the platforms below them.
 */
import {
  along,
  HALF_METRO as HALF,
  heightAt,
  holesIn,
  onMap,
  piecesOf,
  STATION_LOOKS,
  type Station,
  type Terrain,
  type Transit,
  type TransitLine,
} from "../map/index";
import { Packer } from "./gl";
import { WARM } from "./palette";
import { SPOT_PROPS } from "./props";
import { type Colour, PATTERN, Solids } from "./solids";
import { type Inside, insideOf, shade } from "./stationlooks";
import {
  type Area,
  areasOf,
  edgesOf,
  isFree,
  plank,
  rims,
  slab,
  stairs,
  thing,
  wall,
} from "./stationparts";
import { bar, type Spot, Track } from "./track";
import { lineColour } from "./transit";

/** From the middle of a track to the side of its tunnel, and how high the walls stand. */
const ROOM = 2.6;
const WALL = 3.6;
/** Tracks further apart than this have rock between them. */
const APART = 3.7;

const TRACK: Colour = [66, 58, 78];
const RAIL: Colour = [150, 142, 162];
const CONCRETE: Colour = [104, 94, 118];
const ROCK: Colour = [52, 46, 62];
const BRONZE: Colour = [186, 138, 84];

export interface Below {
  /** Tunnels and platforms. */
  deep: Uint8Array<ArrayBuffer>;
  /** Halls and the passages to the street. */
  halls: Uint8Array<ArrayBuffer>;
}

export function undergroundSolids(t: Transit): Below {
  const [deep, halls] = [new Solids(), new Solids()];
  t.lines.forEach((line, n) => {
    if (line.system !== "metro") return;
    const track = new Track(line);
    const stops = t.stations.filter((s) => s.line === n).map((s) => along(line.path, s.x, s.y));
    tunnels(deep, track, stops, line.name === "X");
  });
  const metro = t.stations.filter((s) => t.lines[s.line]?.system === "metro");
  const stops = new Map<number, Station[]>();
  for (const s of metro) stops.set(s.stop, [...(stops.get(s.stop) ?? []), s]);
  for (const group of stops.values()) {
    // Lines that meet share their passages, so their floors have to know each other.
    const areas = group.flatMap(areasOf);
    for (const s of group) {
      const colour = lineColour(t.lines[s.line] as TransitLine, t.lines);
      const look = insideOf(STATION_LOOKS.metro[s.look] ?? "clean", colour);
      station(deep, halls, s, look, colour, areas);
    }
  }
  return { deep: deep.out.done(), halls: halls.out.done() };
}

/** The tunnels between the stations of a line. Before an island platform they spread. */
function tunnels(s: Solids, track: Track, stops: number[], open: boolean) {
  const sorted = [...stops].sort((a, b) => a - b);
  let from = 0;
  for (const at of [...sorted, track.long + HALF]) {
    const to = Math.min(track.long, at - HALF);
    if (to - from > 4) {
      const spots = track.part(from, to, 30);
      const wide = (p: Spot) => (p.apart + ROOM) * 2;
      bar(s, spots, 0, [-0.3, 0], wide, TRACK);
      bar(s, spots, 0, [0, WALL], (p) => (p.apart > APART ? (p.apart - ROOM) * 2 : 0), ROCK);
      for (const side of [-1, 1]) {
        const at_ = (off: number) => (p: Spot) => side * p.apart + off;
        bar(s, spots, at_(0), [0, 0.12], 3.2, shade(TRACK, 0.72), PATTERN.ties);
        for (const rail of [-0.7, 0.7]) bar(s, spots, at_(rail), [0.12, 0.3], 0.2, RAIL);
        // A narrow path along the wall, for whoever dares.
        bar(s, spots, at_(side * (ROOM - 0.35)), [0, 0.7], 0.9, CONCRETE);
        bar(s, spots, at_(side * (ROOM + 0.4)), [0, WALL], 0.8, shade(CONCRETE, 0.8));
      }
      const lamps = Math.floor((to - from) / 24);
      for (let k = 0; k < lamps; k++) {
        const p = track.spot(from + ((k + 0.5) * (to - from)) / lamps);
        const b = (k % 2 === 0 ? 1 : -1) * (p.apart + ROOM - 0.15);
        s.at(p.x, p.y, p.dx, p.dy, p.high).box(
          [-0.5, 0.5],
          [b - 0.15, b + 0.15],
          [2.2, 2.6],
          WARM,
          PATTERN.light,
        );
      }
    }
    from = Math.max(from, at + HALF);
  }
  // A wall where the line ends. The one to the next island goes on in the tunnel of that island.
  for (const d of open ? [0] : [0, track.long]) {
    const p = track.spot(d);
    const wide = p.apart + ROOM + 0.8;
    s.at(p.x, p.y, p.dx, p.dy, p.high).box(
      [-0.5, 0.5],
      [-wide, wide],
      [0, WALL],
      shade(CONCRETE, 0.7),
    );
  }
}

function station(
  deep: Solids,
  halls: Solids,
  o: Station,
  look: Inside,
  line: Colour,
  areas: Area[],
) {
  const platforms = o.floors.filter((f) => f.kind === "platform");
  const low = platforms[0]?.z ?? 0;
  /** Everything well above the platforms belongs to the halls. */
  const on = (z: number) => (z > low + 2.4 ? halls : deep);
  const own = areas.filter((a) => a.station === o);

  // --- The tracks ---
  const outer = o.apart + 2.3;
  for (const side of [-1, 1]) {
    const s = deep.at(o.x, o.y, o.dx, o.dy, o.ground + o.rails);
    const b = side * o.apart;
    s.box([-HALF, HALF], [b - 1.85, b + 1.85], [-0.2, 0.02], shade(TRACK, 0.8));
    s.box([-HALF, HALF], [b - 1.6, b + 1.6], [0.02, 0.14], shade(TRACK, 0.6), PATTERN.ties);
    for (const rail of [-0.7, 0.7]) {
      s.box([-HALF, HALF], [b + rail - 0.1, b + rail + 0.1], [0.14, 0.3], RAIL);
    }
    // Behind the tracks, when there is no platform there.
    if (platforms.some((f) => f.b[side > 0 ? 1 : 0] * side > o.apart)) continue;
    s.box(
      [-HALF, HALF],
      span(side * outer, side * (outer + 0.5)),
      [0, WALL],
      shade(look.wall, 0.8),
    );
    s.box(
      [-HALF, HALF],
      span(side * (outer - 0.06), side * outer),
      [1.6, 2.2],
      line,
      PATTERN.light,
    );
  }

  // --- Floors, and walls where they end ---
  const loud = look.pattern === PATTERN.waves;
  const platform = [look.floor, look.pattern] as const;
  // The floor of a hall is a calmer one, so the signs and the stairs stand out.
  const hall = [
    loud ? ([204, 196, 206] as Colour) : shade(look.floor, 0.9),
    PATTERN.tiles,
  ] as const;
  for (const f of o.floors) {
    const s = on(f.z);
    slab(s, o, f, f.kind === "platform" ? 1 : 0.35, ...(f.kind === "platform" ? platform : hall));
    rims(s, o, f, line);
    if (f.kind !== "platform") continue;
    for (const [b, t] of [
      [f.b[1], -1],
      [f.b[0], 1],
    ] as const) {
      if (![-1, 1].some((k) => Math.abs(k * o.apart - b) < 2.6)) continue;
      deep
        .at(o.x, o.y, o.dx, o.dy, o.ground)
        .box(
          [-HALF, HALF],
          span(b + t * 0.25, b + t * 0.7),
          [f.z, f.z + 0.05],
          look.edge,
          look.light === "edge" ? PATTERN.light : PATTERN.plain,
        );
    }
  }
  for (const a of own) {
    const flat = Math.abs(a.z0 - a.z1) < 0.1;
    if (!flat) continue;
    const s = on(a.z0 - o.ground);
    const passage = a.way !== undefined;
    if (a.way) plank(s, o, a.way, shade(hall[0], 0.94), hall[1]);
    for (const e of edgesOf(a, areas)) {
      wall(s, e, [-0.3, passage ? 2.4 : 2.7], 0.45, shade(look.wall, passage ? 0.8 : 0.92));
      // The line you are at, all along the wall.
      wall(s, e, passage ? [1.5, 1.75] : [1.5, 2], 0.1, line, PATTERN.light, -0.06);
    }
  }
  for (const w of o.ways) {
    if (w.kind !== "stairs" && w.kind !== "shaft") continue;
    const top = Math.max(w.from[2], w.to[2]);
    const shaft = w.kind === "shaft";
    // The stairs of a platform stay when you take the hall off.
    stairs(shaft ? on(top - 0.1) : deep, o, w, {
      step: shade(look.floor, 0.82),
      side: shaft ? shade(look.wall, 0.75) : line,
      high: shaft ? 1.7 : 1.05,
      thick: shaft ? 0.4 : 0.14,
    });
    if (w.kerb === undefined) continue;
    // Daylight, or a street lamp.
    const [[a, b, z], [ea, eb]] = [w.from, w.to];
    const long = Math.hypot(a - ea, b - eb) || 1;
    const out = [a + ((a - ea) / long) * 1.3, b + ((b - eb) / long) * 1.3, z] as const;
    halls
      .at(o.x, o.y, o.dx, o.dy, o.ground)
      .beam([a, b, z], out, w.wide, [255, 236, 196], PATTERN.light, 0.1);
  }
  for (const w of o.ways) {
    if (w.leads === undefined) continue;
    // A green sign over the door, right across the passage: that way out.
    const [[a, b], [ea, eb, z]] = [w.from, w.to];
    const long = Math.hypot(ea - a, eb - b) || 1;
    const [ua, ub] = [(ea - a) / long, (eb - b) / long];
    const at = (d: number, side: number) =>
      [ea - ua * d - ub * side, eb - ub * d + ua * side, z + 2.55] as const;
    on(z)
      .at(o.x, o.y, o.dx, o.dy, o.ground)
      .beam(at(1.6, -1.5), at(1.6, 1.5), 0.5, [40, 200, 112], PATTERN.light, 0.4);
  }

  // --- What stands there ---
  const things = {
    frame: shade(look.column, 0.8),
    seat: look.seat,
    line,
    wall: shade(look.wall, 0.9),
  };
  o.things.forEach((t, n) => {
    const s = on(t.z);
    if (t.kind === "column") column(s, o, t.a, t.b, t.z, look, n);
    else if (t.kind === "pylon") {
      const p = s.at(o.x, o.y, o.dx, o.dy, o.ground + t.z);
      p.box(t.a, t.b, [0, 2.9], shade(look.wall, 0.95));
      p.box(
        [t.a[0] + 0.3, t.a[1] - 0.3],
        [t.b[0] + 0.3, t.b[1] - 0.3],
        [2.9, 3.1],
        shade(look.wall, 0.7),
      );
    } else thing(s, o, t, things);
  });
  for (const f of platforms) lights(deep, o, f.b, f.z, look);
  for (const f of o.floors.filter((v) => v.kind === "hall" && v.z > low + 2.4)) {
    const p = halls.at(o.x, o.y, o.dx, o.dy, o.ground + f.z);
    for (let a = f.a[0] + 4; a < f.a[1] - 3; a += 8) {
      p.box([a, a + 2.4], [-0.15, 0.15], [2.8, 2.95], WARM, PATTERN.light);
    }
  }
  for (const f of platforms) special(deep, halls, o, f.b, f.z, look, line);
}

const span = (p: number, q: number): readonly [number, number] => (p < q ? [p, q] : [q, p]);

/** The colours of the giants, one after the other. */
const GIANTS: Colour[] = [
  [230, 90, 70],
  [250, 190, 60],
  [70, 160, 120],
  [90, 120, 220],
  [220, 110, 180],
];

function column(
  s: Solids,
  o: Station,
  [a0, a1]: readonly [number, number],
  [b0, b1]: readonly [number, number],
  z: number,
  look: Inside,
  n: number,
) {
  const [a, b] = [(a0 + a1) / 2, (b0 + b1) / 2];
  const half = (a1 - a0) / 2;
  const p = s.at(o.x, o.y, o.dx, o.dy, o.ground + z);
  const c = look.column;
  const high = 2.7;
  if (look.shape === "rock") {
    const turn = (n * 7919) % 5;
    p.heap(a, b, half * (2 + turn * 0.12), high * 1.2, c);
    p.round(a, b, half * 1.5, [0, high], shade(c, 0.9));
  } else if (look.shape === "giant") {
    p.round(a, b, half * 2.1, [0, high], GIANTS[n % GIANTS.length] as Colour);
  } else if (look.shape === "fat") {
    p.round(a, b, half * 1.7, [0, 0.4], shade(c, 0.7));
    p.round(a, b, half * 1.35, [0.4, high], c);
  } else if (look.shape === "round") {
    p.round(a, b, half * 1.05, [0, high], c);
  } else {
    const r = look.shape === "slim" ? half * 0.6 : half;
    p.box([a - r, a + r], [b - r, b + r], [0, high], c);
    if (look.shape === "slim")
      p.box([a - r * 1.7, a + r * 1.7], [b - r * 1.7, b + r * 1.7], [0, 0.25], c);
  }
}

/** The lamps over a platform. You look down past them, so they are small. */
function lights(
  s: Solids,
  o: Station,
  [b0, b1]: readonly [number, number],
  z: number,
  look: Inside,
) {
  const middle = (b0 + b1) / 2;
  const p = s.at(o.x, o.y, o.dx, o.dy, o.ground + z);
  if (look.light === "day") {
    // Holes to the sky: patches of light on the floor.
    for (let a = -42; a <= 42; a += 14) {
      if (!isFree(o, a, middle, z, 1)) continue;
      p.box(
        [a - 2.4, a + 2.4],
        [middle - 1.5, middle + 1.5],
        [0, 0.03],
        [255, 246, 222],
        PATTERN.light,
      );
    }
    return;
  }
  for (let a = -48; a <= 48; a += look.light === "tubes" ? 8 : 12) {
    if (look.light === "tubes") {
      p.box(
        [a - 1.8, a + 1.8],
        [middle - 0.14, middle + 0.14],
        [2.9, 3.05],
        [250, 246, 236],
        PATTERN.light,
      );
    } else if (look.light === "rings" || look.light === "lamps") {
      for (let k = 0; k < 6; k++) {
        const r = look.light === "rings" ? 0.95 : 0.65;
        const [x, y] = [a + Math.cos(k * 1.047) * r, middle + Math.sin(k * 1.047) * r];
        p.box([x - 0.2, x + 0.2], [y - 0.2, y + 0.2], [2.9, 3.1], [255, 226, 168], PATTERN.light);
      }
    } else if (look.light === "spots") {
      const tint: Colour = a % 24 === 0 ? [120, 220, 255] : [255, 150, 90];
      p.box([a - 0.25, a + 0.25], [middle - 0.25, middle + 0.25], [2.8, 3], tint, PATTERN.light);
    }
  }
}

/** The one thing you remember of a station. */
function special(
  deep: Solids,
  halls: Solids,
  o: Station,
  [b0, b1]: readonly [number, number],
  z: number,
  look: Inside,
  line: Colour,
) {
  const middle = (b0 + b1) / 2;
  const half = (b1 - b0) / 2;
  const at = (s: Solids) => s.at(o.x, o.y, o.dx, o.dy, o.ground + z);
  const list = (step: number, room: number) => {
    const out: number[] = [];
    for (let a = -HALF + 7; a <= HALF - 7; a += step)
      if (isFree(o, a, middle, z, room)) out.push(a);
    return out;
  };
  if (look.special === "medals" || look.special === "domes") {
    const [ring, heart]: Colour[] =
      look.special === "medals"
        ? [
            [150, 74, 66],
            [236, 196, 110],
          ]
        : [
            [36, 128, 150],
            [240, 214, 130],
          ];
    for (const a of list(9, 1)) {
      at(deep).round(a, middle, Math.min(1.7, half - 0.9), [0, 0.03], ring as Colour);
      at(deep).round(a, middle, Math.min(0.8, half - 1.4), [0.03, 0.05], heart as Colour);
    }
  } else if (look.special === "statues") {
    for (const a of list(16, 1.2)) {
      at(deep).box(
        [a - 0.6, a + 0.6],
        [middle - 0.6, middle + 0.6],
        [0, 0.8],
        shade(look.floor, 0.7),
      );
      at(deep).round(a, middle, 0.34, [0.8, 2.2], BRONZE);
      at(deep).round(a, middle, 0.2, [2.2, 2.6], BRONZE);
    }
  } else if (look.special === "plants") {
    for (const a of list(10, 1.4)) {
      at(deep).box(
        [a - 1.5, a + 1.5],
        [middle - 0.7, middle + 0.7],
        [0, 0.55],
        shade(look.column, 0.85),
      );
      for (const off of [-0.8, 0.1, 0.9]) at(deep).heap(a + off, middle, 0.8, 1.5, [64, 142, 74]);
    }
  } else if (look.special === "beams") {
    const wide = o.apart + 2.8;
    if (b0 > 0) return;
    for (let a = -49; a <= 49; a += 14) {
      at(halls).box([a - 0.5, a + 0.5], [-wide, wide], [3.8, 4.8], shade(look.wall, 1.05));
    }
  } else if (look.special === "seats") {
    const wallB = Math.abs(b0) > Math.abs(b1) ? b0 : b1;
    const b = wallB - Math.sign(wallB) * 0.5;
    if (Math.abs(wallB) < o.apart) return;
    for (let a = -46; a <= 46; a += 1) {
      if (Math.floor((a + 46) / 5) % 2 === 1 || !isFree(o, a, b, z, 0.3)) continue;
      const own: Colour = Math.floor((a + 46) / 10) % 2 === 0 ? look.seat : [70, 170, 200];
      at(deep).box([a - 0.3, a + 0.3], [b - 0.3, b + 0.3], [0.2, 0.6], own);
    }
  } else if (look.special === "mural") {
    const wallB = Math.abs(b0) > Math.abs(b1) ? b0 : b1;
    if (Math.abs(wallB) < o.apart) return;
    for (let a = -50; a <= 46; a += 4) {
      const own = GIANTS[Math.abs(Math.round(a * 1.7)) % GIANTS.length] as Colour;
      const b = wallB - Math.sign(wallB) * 0.12;
      if (isFree(o, a + 1.8, b, z, 1.7))
        at(deep).box([a, a + 3.6], [b - 0.12, b + 0.12], [0.8, 2.6], own);
    }
    at(deep).box([-HALF, HALF], [wallB - 0.05, wallB + 0.05], [0, 0.3], line);
  }
}

/** People on the platforms and in the halls, as pictures. Examples only, like those on the street. */
export function waiting(t: Transit, terrain: Terrain): Below {
  const out = { deep: new Packer(), halls: new Packer() };
  const look = SPOT_PROPS.person.sprites?.[0];
  for (const s of look ? t.stations : []) {
    if (t.lines[s.line]?.system !== "metro") continue;
    const low = s.floors.find((f) => f.kind === "platform")?.z ?? 0;
    s.floors.forEach((f, n) => {
      const pieces = piecesOf(f, holesIn(f, s.ways)).filter((p) => p.b[1] - p.b[0] > 1.4);
      const size = pieces.reduce((sum, p) => sum + (p.a[1] - p.a[0]) * (p.b[1] - p.b[0]), 0);
      for (let k = 0; k < Math.min(26, size / 40); k++) {
        const dice =
          Math.abs(Math.sin(s.stop * 12.9 + n * 4.1 + k * 78.2 + s.rails) * 43_758.5) % 1;
        const again = (dice * 37) % 1;
        const p = pieces[Math.floor(dice * 991) % pieces.length];
        if (!p) continue;
        const a = p.a[0] + 0.6 + (p.a[1] - p.a[0] - 1.2) * dice;
        const b = p.b[0] + 1 + (p.b[1] - p.b[0] - 2) * again;
        if (!isFree(s, a, b, f.z, 0.5)) continue;
        const angle = again * 6.28;
        const [x, y] = onMap(s, a, b);
        const { colours, width, depth, cell } = look as NonNullable<typeof look>;
        const colour = colours[Math.floor(dice * 997) % colours.length] as Colour;
        const to = f.z > low + 2.4 ? out.halls : out.deep;
        // A picture stands on the ground where it is, a station on that of its middle.
        const high = s.ground + f.z + 1 - heightAt(terrain, x, y);
        to.f(x, y, Math.cos(angle), Math.sin(angle), width, depth, high, 0);
        to.b(cell, colour[0], colour[1], colour[2]);
      }
    });
  }
  return { deep: out.deep.done(), halls: out.halls.done() };
}
