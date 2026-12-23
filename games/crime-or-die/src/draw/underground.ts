/**
 * The metro as it lies under the ground: tunnels, stations with platforms, the stairs down from the
 * street, and stairs from one line to the other. Everything lies right under its place in the city.
 */
import {
  along,
  heightAt,
  type Kerbside,
  STOP_LONG,
  type Terrain,
  type Transit,
  type TransitLine,
  type TransitStop,
} from "../map/index";
import { Packer } from "./gl";
import { GLASS, PAPER, STEEL, WARM, WOOD } from "./palette";
import { SPOT_PROPS } from "./props";
import { type Colour, PATTERN, Solids } from "./solids";
import { depthOf, lineColour, type Spot, Track } from "./transit";

/** Half the width of a tunnel, and from the middle of a station to the edge and the back of a platform. */
const TUNNEL = 4.8;
const EDGE = 4;
const BACK = 10.5;
/** The height of a platform above the rails, and of the walls. */
const FLOOR = 1;
const WALL = 3.6;
const HALF = STOP_LONG.metro / 2;

const TRACK: Colour = [66, 58, 78];
const RAIL: Colour = [150, 142, 162];
const CONCRETE: Colour = [104, 94, 118];
const TILES: Colour = [186, 176, 190];

const shade = (c: Colour, much: number): Colour => [c[0] * much, c[1] * much, c[2] * much];

/** A gap in a wall, in metres along the station. */
type Gap = [from: number, to: number];
/** A spot in a station: metres along it, metres to its left, and how high. */
type Place = readonly [a: number, b: number, z: number];

/** One stop of one line. */
interface Station {
  line: TransitLine;
  stop: number;
  at: number;
  track: Track;
  middle: Spot;
  low: number;
  colour: Colour;
}

class Digger {
  readonly s = new Solids();
  private readonly up: (x: number, y: number) => number;
  constructor(terrain: Terrain) {
    this.up = (x, y) => heightAt(terrain, x, y);
  }

  /** A bar along the line, `off` metres to its left. */
  run(
    spots: Spot[],
    off: number,
    [z0, z1]: [number, number],
    width: number,
    colour: Colour,
    pattern: number = PATTERN.plain,
  ) {
    for (let i = 0; i + 1 < spots.length; i++) {
      const [p, q] = [spots[i] as Spot, spots[i + 1] as Spot];
      const z = (z0 + z1) / 2;
      this.s
        .at(0, 0)
        .beam(
          [p.x - p.dy * off, p.y + p.dx * off, this.up(p.x, p.y) + z],
          [q.x - q.dy * off, q.y + q.dx * off, this.up(q.x, q.y) + z],
          width,
          colour,
          pattern,
          z1 - z0,
        );
    }
  }

  at(p: Spot, z: number): Solids {
    return this.s.at(p.x, p.y, p.dx, p.dy, this.up(p.x, p.y) + z);
  }

  /** Stairs or a passage from one place to another, with a wall on both sides. */
  stairs(p: Spot, from: Place, to: Place, wide: number, wall: Colour) {
    const s = this.at(p, 0);
    const [dx, dy] = [to[0] - from[0], to[1] - from[1]];
    const len = Math.hypot(dx, dy) || 1;
    const flat = Math.abs(from[2] - to[2]) < 0.5;
    s.beam(from, to, wide, TILES, flat ? PATTERN.planks : PATTERN.ribs, 0.3);
    for (const side of [-1, 1]) {
      const [nx, ny] = [((-dy / len) * side * wide) / 2, ((dx / len) * side * wide) / 2];
      s.beam(
        [from[0] + nx, from[1] + ny, from[2] + 0.8],
        [to[0] + nx, to[1] + ny, to[2] + 0.8],
        0.35,
        wall,
        PATTERN.plain,
        1.6,
      );
    }
  }
}

export function undergroundSolids(t: Transit, terrain: Terrain): Uint8Array<ArrayBuffer> {
  const dig = new Digger(terrain);
  const lines = t.lines.filter((l) => l.system === "metro");
  const stairs = t.kerbs.filter((k) => k.system === "metro");
  const stations: Station[] = [];
  for (const line of lines) {
    const track = new Track(line.path);
    const low = depthOf(line, t.lines);
    const colour = lineColour(line, t.lines);
    for (const stop of line.stops) {
      const { x, y } = t.stops[stop] as TransitStop;
      const at = along(line.path, x, y);
      stations.push({ line, stop, at, track, middle: track.spot(at), low, colour });
    }
    tunnels(
      dig,
      track,
      stations.filter((s) => s.line === line).map((s) => s.at),
      low,
      line.name === "X",
    );
  }
  for (const own of stations) {
    // The highest line of a station has the stairs to the street. The others lie below it.
    const all = stations.filter((s) => s.stop === own.stop).sort((a, b) => b.low - a.low);
    const gaps: Record<number, Gap[]> = { [-1]: [], 1: [] };
    if (all[0] === own) {
      const [x, y] = [own.middle.x, own.middle.y];
      for (const k of stairs) {
        if (Math.hypot(k.x - x, k.y - y) < 80) down(dig, own, k, gaps);
      }
      for (const other of all.slice(1)) change(dig, own, other, gaps);
    }
    station(dig, own, gaps);
  }
  return dig.s.out.done();
}

/** The tunnels between the stations of a line. */
function tunnels(dig: Digger, track: Track, stops: number[], low: number, open: boolean) {
  const sorted = [...stops].sort((a, b) => a - b);
  let from = 0;
  for (const at of [...sorted, track.long + HALF]) {
    const to = Math.min(track.long, at - HALF);
    if (to - from > 4) {
      const spots = track.part(from, to, 30);
      dig.run(spots, 0, [low - 0.3, low], TUNNEL * 2, TRACK);
      dig.run(spots, 0, [low, low + 0.12], TUNNEL * 1.5, shade(TRACK, 0.72), PATTERN.ties);
      for (const side of [-1, 1]) {
        for (const rail of [1.5, 2.9]) {
          dig.run(spots, side * rail, [low + 0.12, low + 0.3], 0.2, RAIL);
        }
        // A narrow path along the wall, for whoever dares.
        dig.run(spots, side * (TUNNEL - 0.35), [low, low + 0.7], 0.9, CONCRETE);
        dig.run(spots, side * (TUNNEL + 0.4), [low, low + WALL], 0.8, shade(CONCRETE, 0.8));
      }
      const lamps = Math.floor((to - from) / 24);
      for (let k = 0; k < lamps; k++) {
        const s = dig.at(track.spot(from + ((k + 0.5) * (to - from)) / lamps), low);
        const b = (k % 2 === 0 ? 1 : -1) * (TUNNEL - 0.15);
        s.box([-0.5, 0.5], [b - 0.15, b + 0.15], [2.2, 2.6], WARM, PATTERN.light);
      }
    }
    from = Math.max(from, at + HALF);
  }
  // A wall where the line ends. The one to the next island goes on in the tunnel of that island.
  for (const d of open ? [0] : [0, track.long]) {
    const s = dig.at(track.spot(d), low);
    s.box([-0.5, 0.5], [-TUNNEL - 0.8, TUNNEL + 0.8], [0, WALL], shade(CONCRETE, 0.7));
  }
}

/** Where a spot on the map lies in a station: metres along it and to its left. */
const inside = ({ middle }: Station, x: number, y: number): [number, number] => {
  const [ex, ey] = [x - middle.x, y - middle.y];
  return [ex * middle.dx + ey * middle.dy, ey * middle.dx - ex * middle.dy];
};

/** From the stairs on the pavement down to the platform on that side. */
function down(dig: Digger, own: Station, k: Kerbside, gaps: Record<number, Gap[]>) {
  const [a, b] = inside(own, k.x - k.dy * 1.6, k.y + k.dx * 1.6);
  const side = b < 0 ? -1 : 1;
  const floor = own.low + FLOOR;
  const wall = shade(own.colour, 0.6);
  const deep = -floor;
  if (Math.abs(b) < BACK && Math.abs(a) < HALF) {
    // Right above the platform: along it, towards the middle.
    const row = side * Math.min(BACK - 2, Math.max(EDGE + 2.8, Math.abs(b)));
    const way = a > 0 ? -1 : 1;
    dig.stairs(own.middle, [a, row, 0], [a + way * deep * 1.5, row, floor], 2.4, wall);
  } else {
    const door = Math.max(-HALF + 6, Math.min(HALF - 6, a));
    gaps[side]?.push([door - 2, door + 2]);
    dig.stairs(own.middle, [a, b, 0], [door, side * (BACK - 0.5), floor], 3.4, wall);
  }
  // Daylight, or a street lamp.
  const s = dig.at(own.middle, 0);
  s.box([a - 1.3, a + 1.3], [b - 1.3, b + 1.3], [-0.1, 0.1], [255, 236, 196], PATTERN.light);
}

/** Stairs from the platforms of the upper line to those of a line below it. */
function change(dig: Digger, upper: Station, lower: Station, gaps: Record<number, Gap[]>) {
  const [c, s] = [
    lower.middle.dx * upper.middle.dx + lower.middle.dy * upper.middle.dy,
    lower.middle.dy * upper.middle.dx - lower.middle.dx * upper.middle.dy,
  ];
  // Two lines almost side by side: the stairs would come out past the end of the platform.
  if (Math.abs(s) < 0.3) return;
  const deep = upper.low - lower.low;
  for (const way of [-1, 1]) {
    for (const row of [-1, 1]) {
      const off = row * (EDGE + 3);
      // Along the lower platform, from where it comes out from under the upper station.
      const spot = (d: number): [number, number] => [c * way * d - s * off, s * way * d + c * off];
      const side = s * way > 0 ? 1 : -1;
      const start = (side * BACK - c * off) / (s * way);
      const foot = start + deep * 1.6;
      if (start < 0 || foot > HALF - 4) continue;
      const [a, b] = spot(start);
      if (Math.abs(a) > HALF - 5) continue;
      gaps[side]?.push([a - 2, a + 2]);
      const [fa, fb] = spot(foot);
      dig.stairs(
        upper.middle,
        [a, b, upper.low + FLOOR],
        [fa, fb, lower.low + FLOOR],
        2.8,
        shade(lower.colour, 0.75),
      );
    }
  }
}

/** The platforms, the walls and what stands there. */
function station(dig: Digger, own: Station, gaps: Record<number, Gap[]>) {
  const { track, at, low, colour } = own;
  const part = (a: number, b: number) =>
    track.part(Math.max(0, at + a), Math.min(track.long, at + b), 16);
  const whole = part(-HALF, HALF);
  dig.run(whole, 0, [low - 0.2, low + 0.02], EDGE * 2, shade(TRACK, 0.8));
  dig.run(whole, 0, [low + 0.02, low + 0.14], EDGE * 1.7, shade(TRACK, 0.6), PATTERN.ties);
  const floor = low + FLOOR;
  for (const side of [-1, 1]) {
    const middle = side * ((EDGE + BACK) / 2);
    dig.run(whole, middle, [low, floor], BACK - EDGE, TILES, PATTERN.planks);
    dig.run(whole, side * (EDGE + 0.45), [floor, floor + 0.05], 0.5, [240, 190, 74]);
    for (const rail of [1.5, 2.9]) {
      dig.run(whole, side * rail, [low + 0.14, low + 0.3], 0.2, RAIL);
    }
    // The back wall in the colour of the line, open where stairs come in.
    let from = -HALF;
    const holes = [...(gaps[side] as Gap[]), [HALF, HALF] as Gap].sort((p, q) => p[0] - q[0]);
    for (const [a, b] of holes) {
      if (a - from > 0.5) {
        const wall = part(from, a);
        dig.run(wall, side * (BACK + 0.3), [low, low + WALL], 0.6, shade(colour, 0.62));
        dig.run(wall, side * (BACK - 0.05), [low + 2.2, low + 2.9], 0.12, colour, PATTERN.light);
      }
      from = Math.max(from, b);
    }
    for (let k = -4; k <= 4; k++) {
      const s = dig.at(track.spot(at + k * 11.5), floor);
      const b = side * (EDGE + 3.4);
      s.box([-0.35, 0.35], [b - 0.35, b + 0.35], [0, WALL - FLOOR], shade(colour, 0.85));
      if (k % 2 === 0) {
        const q = side * (BACK - 1.1);
        s.box([2.5, 5.1], [q - 0.3, q + 0.3], [0, 0.5], WOOD);
      } else {
        s.box([-1.4, 1.4], [b - 0.2, b + 0.2], [WALL - 1.5, WALL - 1.2], WARM, PATTERN.light);
      }
      if (k === 3 || k === -3) {
        // A kiosk or a ticket machine.
        const q = side * (BACK - 1.3);
        const front = q - side * 0.95;
        s.box([5.6, 8.4], [q - 0.9, q + 0.9], [0, 2.3], k > 0 ? PAPER : STEEL);
        s.box([5.9, 8.1], [front - 0.06, front + 0.06], [0.9, 2], GLASS);
      }
    }
  }
}

/** People on the platforms, as pictures. Examples only, like the ones on the street. */
export function waiting(t: Transit, terrain: Terrain): Uint8Array<ArrayBuffer> {
  const out = new Packer();
  const look = SPOT_PROPS.person.sprites?.[0];
  for (const line of look ? t.lines : []) {
    if (line.system !== "metro") continue;
    const track = new Track(line.path);
    const low = depthOf(line, t.lines);
    for (const n of line.stops) {
      const stop = t.stops[n] as TransitStop;
      const at = along(line.path, stop.x, stop.y);
      for (let k = 0; k < 16; k++) {
        const dice = Math.abs(Math.sin(n * 12.9 + k * 78.2 + low) * 43_758.5) % 1;
        const again = (dice * 37) % 1;
        const p = track.spot(at + (dice - 0.5) * HALF * 1.8);
        const b = (k % 2 === 0 ? 1 : -1) * (EDGE + 1.4 + again * 3.6);
        const angle = again * 6.28;
        // A picture stands on the ground where it is, a station on that of its middle.
        const [x, y] = [p.x - p.dy * b, p.y + p.dx * b];
        const high = low + FLOOR + 1 + heightAt(terrain, p.x, p.y) - heightAt(terrain, x, y);
        const { colours, width, depth, cell } = look as NonNullable<typeof look>;
        const colour = colours[Math.floor(dice * 997) % colours.length] as Colour;
        out.f(x, y, Math.cos(angle), Math.sin(angle), width, depth, high, 0);
        out.b(cell, colour[0], colour[1], colour[2]);
      }
    }
  }
  return out.done();
}
