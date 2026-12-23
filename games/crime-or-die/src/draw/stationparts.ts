/**
 * The pieces every station is drawn with: floors with holes for the stairs, stairs with landings,
 * walls where a floor ends, gates, benches, boards. Where each stands comes from the map.
 */
import {
  holesIn,
  onMap,
  piecesOf,
  type Span,
  type Station,
  type StationFloor,
  type StationSpot,
  type StationThing,
  type StationWay,
} from "../map/index";
import { DARK, GLASS, PAPER, STEEL, WARM } from "./palette";
import { type Colour, PATTERN, type Solids } from "./solids";
import { shade } from "./stationlooks";

/** A floor or a way as a strip on the map, that goes up or down along its length. */
export interface Area {
  station: Station;
  floor?: StationFloor;
  way?: StationWay;
  x: number;
  y: number;
  ux: number;
  uy: number;
  long: number;
  half: number;
  z0: number;
  z1: number;
}

export function areasOf(s: Station): Area[] {
  const floors = s.floors.map((floor): Area => {
    const [x, y] = onMap(s, floor.a[0], (floor.b[0] + floor.b[1]) / 2);
    const z = s.ground + floor.z;
    return {
      station: s,
      floor,
      x,
      y,
      ux: s.dx,
      uy: s.dy,
      long: floor.a[1] - floor.a[0],
      half: (floor.b[1] - floor.b[0]) / 2,
      z0: z,
      z1: z,
    };
  });
  const ways = s.ways.flatMap((way): Area[] => {
    if (way.kind === "crossing") return [];
    const [x, y] = onMap(s, way.from[0], way.from[1]);
    const [ex, ey] = onMap(s, way.to[0], way.to[1]);
    const long = Math.hypot(ex - x, ey - y) || 1;
    return [
      {
        station: s,
        way,
        x,
        y,
        ux: (ex - x) / long,
        uy: (ey - y) / long,
        long,
        half: way.wide / 2,
        z0: s.ground + way.from[2],
        z1: s.ground + way.to[2],
      },
    ];
  });
  return [...floors, ...ways];
}

/** How high you stand on an area at a spot, or null next to it. */
function heightOn(o: Area, x: number, y: number): number | null {
  const [ex, ey] = [x - o.x, y - o.y];
  const d = ex * o.ux + ey * o.uy;
  if (d < -0.05 || d > o.long + 0.05 || Math.abs(ey * o.ux - ex * o.uy) > o.half + 0.05)
    return null;
  return o.z0 + ((o.z1 - o.z0) * Math.min(o.long, Math.max(0, d))) / o.long;
}

export interface Edge {
  ax: number;
  ay: number;
  bx: number;
  by: number;
  /** Which way is out. */
  nx: number;
  ny: number;
  z: number;
}

/** Where a level floor ends and nothing else goes on: there comes a wall or a railing. */
export function edgesOf(own: Area, all: Area[]): Edge[] {
  const { x, y, ux, uy, long, half, z0: z, station: s, floor } = own;
  const [vx, vy] = [-uy, ux];
  const corner = (d: number, off: number): [number, number] => [
    x + ux * d + vx * off,
    y + uy * d + vy * off,
  ];
  const sides: [from: [number, number], to: [number, number], nx: number, ny: number][] = [
    [corner(0, half), corner(long, half), vx, vy],
    [corner(0, -half), corner(long, -half), -vx, -vy],
    [corner(0, -half), corner(0, half), -ux, -uy],
    [corner(long, -half), corner(long, half), ux, uy],
  ];
  const near = all.filter((o) => o !== own);
  const out: Edge[] = [];
  sides.forEach(([[ax, ay], [bx, by]], side) => {
    if (floor?.kind === "platform" && side < 2) {
      // The side of the train stays open.
      const b = side === 0 ? floor.b[1] : floor.b[0];
      const on = side === 0 ? 1 : -1;
      if ([-1, 1].some((t) => t * s.apart * on - b * on > 0 && Math.abs(t * s.apart - b) < 2.6))
        return;
    }
    const len = Math.hypot(bx - ax, by - ay);
    const count = Math.max(1, Math.round(len * 2));
    let from = -1;
    for (let k = 0; k <= count; k++) {
      const t = (k + 0.5) / count;
      const [px, py] = [
        ax + (bx - ax) * t + nxOf(side) * 0.3,
        ay + (by - ay) * t + nyOf(side) * 0.3,
      ];
      const open =
        k === count ||
        near.some((o) => {
          const high = heightOn(o, px, py);
          return high !== null && Math.abs(high - z) < 1.3;
        });
      if (!open && from < 0) from = k;
      if (open && from >= 0) {
        const [p, q] = [from / count, k / count];
        out.push({
          ax: ax + (bx - ax) * p,
          ay: ay + (by - ay) * p,
          bx: ax + (bx - ax) * q,
          by: ay + (by - ay) * q,
          nx: nxOf(side),
          ny: nyOf(side),
          z,
        });
        from = -1;
      }
    }
  });
  function nxOf(side: number): number {
    return (sides[side] as (typeof sides)[number])[2];
  }
  function nyOf(side: number): number {
    return (sides[side] as (typeof sides)[number])[3];
  }
  return out;
}

/** A wall along an edge, just outside the floor. */
export function wall(
  s: Solids,
  e: Edge,
  [z0, z1]: Span,
  thick: number,
  colour: Colour,
  pattern: number = PATTERN.plain,
  out = thick / 2,
) {
  const [ox, oy] = [e.nx * out, e.ny * out];
  const z = e.z + (z0 + z1) / 2;
  s.at(0, 0).beam(
    [e.ax + ox, e.ay + oy, z],
    [e.bx + ox, e.by + oy, z],
    thick,
    colour,
    pattern,
    z1 - z0,
  );
}

const frame = (s: Solids, o: Station): Solids => s.at(o.x, o.y, o.dx, o.dy, o.ground);

/** A floor with its holes, from `under` metres below it. */
export function slab(
  s: Solids,
  o: Station,
  floor: StationFloor,
  under: number,
  colour: Colour,
  pattern: number,
) {
  for (const { a, b } of piecesOf(floor, holesIn(floor, o.ways))) {
    frame(s, o).box(a, b, [floor.z - under, floor.z], colour, pattern);
  }
}

/** A railing round every hole in a floor, open where the stairs begin. */
export function rims(s: Solids, o: Station, floor: StationFloor, colour: Colour) {
  for (const way of o.ways) {
    for (const { a, b } of holesIn(floor, [way])) {
      const top = way.from[2] > way.to[2] ? way.from : way.to;
      const z: Span = [floor.z, floor.z + 1.05];
      const p = frame(s, o);
      for (const side of b) p.box(a, [side - 0.07, side + 0.07], z, colour);
      const far = Math.abs(a[0] - top[0]) > Math.abs(a[1] - top[0]) ? a[0] : a[1];
      p.box([far - 0.07, far + 0.07], b, z, colour);
    }
  }
}

/** How a stair looks: its steps, and what stands on both sides of it. */
export interface StairLook {
  step: Colour;
  side: Colour;
  /** Height and thickness of the sides. */
  high: number;
  thick: number;
}

/** Stairs with a landing every three metres. Very long ones are escalators. */
export function stairs(s: Solids, o: Station, way: StationWay, look: StairLook) {
  const { from, to, wide } = way;
  const p = frame(s, o);
  const up = Math.abs(to[2] - from[2]);
  const long = Math.hypot(to[0] - from[0], to[1] - from[1]) || 1;
  const at = (d: number, z: number, off = 0): StationSpot => {
    const [ux, uy] = [(to[0] - from[0]) / long, (to[1] - from[1]) / long];
    return [from[0] + ux * d - uy * off, from[1] + uy * d + ux * off, from[2] + z];
  };
  const way_ = to[2] > from[2] ? 1 : -1;
  if (up > 12) {
    const lanes = wide > 3.4 ? 3 : 2;
    const lane = (wide - 0.3) / lanes;
    p.beam(at(0, -0.2), at(long, up * way_ - 0.2), wide, DARK, PATTERN.plain, 0.3);
    for (let k = 0; k < lanes; k++) {
      const off = (k - (lanes - 1) / 2) * lane;
      p.beam(
        at(0, -0.1, off),
        at(long, up * way_ - 0.1, off),
        lane - 0.35,
        STEEL,
        PATTERN.ribs,
        0.3,
      );
    }
    for (let k = 1; k < lanes; k++) {
      const off = (k - lanes / 2) * lane;
      p.beam(at(0, 0.45, off), at(long, up * way_ + 0.45, off), 0.22, GLASS, PATTERN.plain, 0.9);
    }
  } else {
    const flights = Math.max(1, Math.ceil(up / 3 - 0.05));
    const landing =
      flights > 1 ? Math.min(1.6, Math.max(0.6, (long - up * 1.8) / (flights - 1))) : 0;
    const run = (long - landing * (flights - 1)) / flights;
    for (let k = 0; k < flights; k++) {
      const d = k * (run + landing);
      const [z0, z1] = [(way_ * up * k) / flights, (way_ * up * (k + 1)) / flights];
      p.beam(at(d, z0 - 0.15), at(d + run, z1 - 0.15), wide, look.step, PATTERN.ribs, 0.3);
      if (k + 1 < flights) {
        p.beam(
          at(d + run, z1 - 0.15),
          at(d + run + landing, z1 - 0.15),
          wide,
          shade(look.step, 1.1),
          PATTERN.plain,
          0.3,
        );
      }
    }
  }
  for (const side of [-1, 1]) {
    const off = side * (wide / 2 + look.thick / 2);
    const z = look.high / 2 - 0.1;
    p.beam(
      at(0, z, off),
      at(long, way_ * up + z, off),
      look.thick,
      look.side,
      PATTERN.plain,
      look.high,
    );
  }
}

/** A level passage, a bridge or a ramp. */
export function plank(
  s: Solids,
  o: Station,
  { from, to, wide }: StationWay,
  colour: Colour,
  pattern: number,
  thick = 0.3,
) {
  frame(s, o).beam(
    [from[0], from[1], from[2] - thick / 2],
    [to[0], to[1], to[2] - thick / 2],
    wide,
    colour,
    pattern,
    thick,
  );
}

/** A zebra: white bars along the road, one after the other from kerb to kerb. */
export function zebra(
  s: Solids,
  o: Station,
  way: StationWay,
  up: (x: number, y: number) => number,
) {
  const [[a0, b0], [a1, b1]] = [way.from, way.to];
  const long = Math.hypot(a1 - a0, b1 - b0);
  const count = Math.floor(long / 1.2);
  for (let k = 0; k < count; k++) {
    const t = (k + 0.5) / count;
    const [a, b] = [a0 + (a1 - a0) * t, b0 + (b1 - b0) * t];
    const [x, y] = onMap(o, a, b);
    // The bars lie along the cars, so along the line.
    s.at(x, y, o.dx, o.dy, up(x, y)).box(
      [-way.wide / 2 + 0.4, way.wide / 2 - 0.4],
      [-0.31, 0.31],
      [0.02, 0.05],
      [182, 172, 188],
    );
  }
}

const STALLS: Colour[] = [
  [196, 82, 72],
  [70, 140, 150],
  [214, 158, 74],
  [96, 146, 96],
  [146, 98, 168],
];

export interface ThingLook {
  frame: Colour;
  seat: Colour;
  line: Colour;
  wall: Colour;
}

/** Everything that looks about the same in every station. Columns and roofs differ, so those do not. */
export function thing(s: Solids, o: Station, t: StationThing, look: ThingLook) {
  const p = frame(s, o);
  const [a, b, z] = [t.a, t.b, t.z];
  const [la, lb] = [a[1] - a[0], b[1] - b[0]];
  const [ma, mb] = [(a[0] + a[1]) / 2, (b[0] + b[1]) / 2];
  if (t.kind === "bench") {
    p.box(a, b, [z + 0.25, z + 0.5], look.seat);
  } else if (t.kind === "fence") {
    p.box(a, b, [z, z + 1.05], look.frame);
  } else if (t.kind === "kiosk") {
    // One stall next to the other, each with a roof of its own.
    const count = Math.max(1, Math.round(la / 3.4));
    for (let k = 0; k < count; k++) {
      const [a0, a1] = [a[0] + (la * k) / count + 0.1, a[0] + (la * (k + 1)) / count - 0.1];
      p.box([a0, a1], b, [z, z + 2.2], look.wall);
      p.box(
        [a0 + 0.3, a1 - 0.3],
        [b[0] - 0.08, b[1] + 0.08],
        [z + 0.9, z + 1.9],
        WARM,
        PATTERN.light,
      );
      const roof = STALLS[Math.abs(Math.round(o.x + o.y) + k * 2) % STALLS.length] as Colour;
      p.box(
        [a0 - 0.05, a1 + 0.05],
        [b[0] - 0.3, b[1] + 0.3],
        [z + 2.2, z + 2.35],
        roof,
        PATTERN.stripes,
      );
    }
  } else if (t.kind === "machine") {
    p.box(a, b, [z, z + 1.9], STEEL);
    const [ia, ib] = [la > lb ? 0.2 : -0.05, la > lb ? -0.05 : 0.2];
    p.box(
      [a[0] + ia, a[1] - ia],
      [b[0] + ib, b[1] - ib],
      [z + 1, z + 1.6],
      [120, 208, 255],
      PATTERN.light,
    );
    p.box([a[0] + 0.1, a[1] - 0.1], [b[0] + 0.1, b[1] - 0.1], [z + 1.9, z + 2], look.line);
  } else if (t.kind === "board") {
    // The map with all stops, lit from behind, with a cap in the colour of the line.
    p.box(a, b, [z + 0.3, z + 2.2], [222, 236, 255], PATTERN.light);
    p.box(
      [a[0] - 0.06, a[1] + 0.06],
      [b[0] - 0.06, b[1] + 0.06],
      [z + 2.2, z + 2.4],
      look.line,
      PATTERN.light,
    );
  } else if (t.kind === "gates") {
    const across = lb > la;
    const count = Math.max(2, Math.round((across ? lb : la) / 0.92));
    for (let k = 0; k <= count; k++) {
      const q = (across ? b[0] : a[0]) + ((across ? lb : la) * k) / count;
      const post: [Span, Span] = across ? [a, [q - 0.13, q + 0.13]] : [[q - 0.13, q + 0.13], b];
      p.box(...post, [z, z + 1.05], STEEL);
      // Green to go in, red on the side where the others come out.
      const light: Colour = k * 2 < count ? [70, 230, 130] : [255, 90, 84];
      if (k === count) continue;
      const half = 0.16;
      p.box(
        [ma - half, ma + half].map((v) => (across ? v : v - ma + q)) as unknown as Span,
        [mb - half, mb + half].map((v) => (across ? v - mb + q : v)) as unknown as Span,
        [z + 1.05, z + 1.12],
        light,
        PATTERN.light,
      );
    }
  } else if (t.kind === "pole") {
    p.box(a, b, [z, z + 3], STEEL);
    p.box([ma - 0.5, ma + 0.5], [mb - 0.5, mb + 0.5], [z + 2.8, z + 3.3], look.line, PATTERN.light);
  } else if (t.kind === "buffer") {
    p.box(a, b, [z, z + 1.1], [176, 52, 48], PATTERN.stripes);
    p.box(
      [ma - 0.15, ma + 0.15],
      [mb - 0.2, mb + 0.2],
      [z + 1.1, z + 1.4],
      [255, 80, 70],
      PATTERN.light,
    );
  } else if (t.kind === "shelter") {
    // Its back is glass, the side to the tram is open.
    const back = mb > 0 ? b[1] : b[0];
    p.box([a[0] + 0.2, a[1] - 0.2], [back - 0.07, back + 0.07], [z, z + 2.2], GLASS);
    p.box([a[0] + 0.3, a[0] + 0.42], b, [z, z + 2.2], GLASS);
    p.box(a, b, [z + 2.2, z + 2.4], look.wall);
    p.box([ma - 0.8, ma + 0.8], [mb - 0.12, mb + 0.12], [z + 2.4, z + 2.46], PAPER, PATTERN.light);
  }
}

/** Whether nothing stands on this spot of a floor, `room` metres around it. */
export function isFree(o: Station, a: number, b: number, z: number, room: number): boolean {
  if (
    o.things.some(
      (t) =>
        t.kind !== "roof" &&
        Math.abs(t.z - z) < 1.5 &&
        a > t.a[0] - room &&
        a < t.a[1] + room &&
        b > t.b[0] - room &&
        b < t.b[1] + room,
    )
  ) {
    return false;
  }
  return o.ways.every(({ from, to, wide }) => {
    const long = Math.hypot(to[0] - from[0], to[1] - from[1]) || 1;
    const [ux, uy] = [(to[0] - from[0]) / long, (to[1] - from[1]) / long];
    const d = (a - from[0]) * ux + (b - from[1]) * uy;
    if (d < -room || d > long + room) return true;
    if (Math.abs((b - from[1]) * ux - (a - from[0]) * uy) > wide / 2 + room) return true;
    const high = from[2] + ((to[2] - from[2]) * Math.min(long, Math.max(0, d))) / long - z;
    return high > 2.6 || high < -4;
  });
}
