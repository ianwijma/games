/** The stations of the elevated railway and the stops of the trams, as you see them in the street. */
import { onMap, STATION_LOOKS } from "../map/stations";
import { heightAt } from "../map/terrain";
import type { Station, Terrain } from "../map/types";
import { CONCRETE, STEEL, WARM } from "./palette";
import { type Colour, PATTERN, type Solids } from "./solids";
import { OVER, type Over, STREET, type Street, shade } from "./stationlooks";
import { areasOf, edgesOf, plank, rims, slab, stairs, thing, wall, zebra } from "./stationparts";
import type { Floor } from "./transit";

const YELLOW: Colour = [236, 186, 70];
/** The pavement, and a road that is raised for a tram: the same as the ground, a bit lighter. */
const PAVEMENT: Colour = [104, 88, 116];
const RAISED: Colour = [128, 88, 92];

/** An elevated station. Everything goes to the floor it is on, so you can take off what lies above. */
export function overStation(
  floors: [Floor, Floor, Floor, Floor],
  o: Station,
  line: Colour,
  terrain: Terrain,
) {
  const look: Over = OVER[STATION_LOOKS.express[o.look] ?? "iron"];
  const up = (x: number, y: number) => heightAt(terrain, x, y);
  const at = (s: Solids, z = 0) => s.at(o.x, o.y, o.dx, o.dy, o.ground + z);
  const areas = areasOf(o);
  const deck = Math.max(...o.floors.filter((f) => f.kind === "platform").map((f) => f.z));
  /** The street, a hall above it, the platforms, or the roofs and the bridge over the trains. */
  const on = (z: number): Floor =>
    floors[z > deck + 1.9 ? 3 : z > deck - 1.2 ? 2 : z > 2.5 ? 1 : 0];

  for (const f of o.floors) {
    const { big, small } = on(f.z);
    if (f.kind === "refuge") {
      slab(small, o, f, 0.6, shade(CONCRETE, 0.95), PATTERN.tiles);
      continue;
    }
    slab(f.z > 1 ? big : small, o, f, f.z > 1 ? 0.45 : 0.3, look.floor, look.pattern);
    if (f.z > 1) rims(small, o, f, look.frame);
    if (f.kind !== "platform") continue;
    for (const [b, t] of [
      [f.b[1], -1],
      [f.b[0], 1],
    ] as const) {
      if (![-1, 1].some((k) => Math.abs(k * o.apart - b) < 2.6)) continue;
      const edge = [b + t * 0.2, b + t * 0.55].sort((p, q) => p - q) as [number, number];
      at(big).box(f.a, edge, [f.z, f.z + 0.05], YELLOW);
    }
    // What carries it: a girder along the platform, and posts in the street.
    const middle = (f.b[0] + f.b[1]) / 2;
    at(big).box(f.a, [middle - 0.3, middle + 0.3], [f.z - 1.2, f.z - 0.45], look.frame);
    if (o.plan === "middle") continue;
    for (const a of [-38, -25, 25, 38]) {
      const b = Math.sign(middle) * 6.4;
      const [x, y] = onMap(o, a, b);
      const foot = up(x, y) - o.ground;
      const post = at(floors[0].big);
      post.box([a - 0.35, a + 0.35], [b - 0.35, b + 0.35], [foot, f.z - 0.4], look.frame);
    }
  }
  for (const a of areas) {
    if (Math.abs(a.z0 - a.z1) > 0.1 || a.floor?.kind === "refuge") continue;
    const high = a.z0 - o.ground;
    const { big, small } = on(high);
    if (a.way) {
      plank(big, o, a.way, shade(look.floor, 0.95), look.pattern, 0.4);
      // A post under the end of the bridge, on the pavement.
      const [pa, pb] = a.way.from;
      const [x, y] = onMap(o, pa, pb);
      if (a.way.wide > 2.5 && Math.abs(pb) > 8) {
        const foot = up(x, y) - o.ground;
        const post = at(floors[0].big);
        post.box([pa - 0.35, pa + 0.35], [pb - 0.35, pb + 0.35], [foot, high - 0.4], look.frame);
      }
    }
    const hall = a.floor?.kind === "hall";
    for (const e of edgesOf(a, areas)) {
      if (hall) {
        // Glass between two bands, so you see from the street that people are in there.
        wall(small, e, [0, 0.9], 0.3, look.wall);
        wall(small, e, [0.9, 2.3], 0.2, [110, 150, 176], PATTERN.windows);
        wall(small, e, [2.3, 2.6], 0.3, look.frame);
      } else wall(big, e, [0, 1.05], 0.14, look.frame);
    }
  }
  for (const w of o.ways) {
    const small = floors[0].small;
    if (w.kind === "crossing") zebra(small, o, w, up);
    if (w.kind !== "stairs") continue;
    // Stairs belong to the floor they start on. Those to the bridge over the trains go with it.
    const [foot, top] = [Math.min(w.from[2], w.to[2]), Math.max(w.from[2], w.to[2])];
    stairs(on(top > deck + 1.9 ? top : foot).big, o, w, {
      step: look.stair,
      side: look.frame,
      high: 1.1,
      thick: 0.14,
    });
    if (w.kerb === undefined) continue;
    // The sign at the foot of the stairs, in the colour of the line.
    const [a, b, z] = w.from;
    const sign = a + Math.sign(a - w.to[0]) * 0.8;
    const p = at(small, z);
    p.box([sign - 0.1, sign + 0.1], [b - 0.1, b + 0.1], [0, 2.6], STEEL);
    p.box([sign - 0.4, sign + 0.4], [b - 0.55, b + 0.55], [2.6, 3.4], line, PATTERN.light);
  }
  const things = { frame: look.frame, seat: [150, 108, 70] as Colour, line, wall: look.wall };
  for (const t of o.things) {
    const { big, small } = on(t.z);
    if (t.kind === "roof") roof(big, o, [t.a, t.b], t.z, look, line);
    else if (t.kind === "column") {
      at(small, t.z).box(t.a, t.b, [0, 3.2], look.frame);
      const [a, b] = [(t.a[0] + t.a[1]) / 2, (t.b[0] + t.b[1]) / 2];
      at(small, t.z).box([a - 1.4, a + 1.4], [b - 0.2, b + 0.2], [2.95, 3.1], WARM, PATTERN.light);
    } else thing(small, o, t, things);
  }
}

function roof(
  s: Solids,
  o: Station,
  [a, b]: [readonly [number, number], readonly [number, number]],
  z: number,
  look: Over,
  line: Colour,
) {
  const p = s.at(o.x, o.y, o.dx, o.dy, o.ground + z);
  if (look.shape === "gable") p.gable(a, b, [0, 0.9], look.roof, look.roofPattern);
  else if (look.shape === "flat") {
    p.box(a, b, [0.1, 0.35], look.roof);
    p.box([a[0] + 1, a[1] - 1], [b[0] + 0.8, b[1] - 0.8], [0.35, 0.42], shade(look.roof, 0.82));
  } else {
    // Bars of steel with the platform showing through the glass between them.
    p.box(a, [b[0], b[0] + 0.3], [0.1, 0.4], look.frame);
    p.box(a, [b[1] - 0.3, b[1]], [0.1, 0.4], look.frame);
    for (let k = a[0]; k <= a[1] + 0.01; k += 3) {
      p.box([k - 0.14, k + 0.14], b, [0.1, 0.35], look.frame);
      if (k + 3 <= a[1] + 0.01 && Math.round((k - a[0]) / 3) % 3 !== 1) {
        p.box(
          [k + 0.2, k + 2.8],
          [b[0] + 0.35, b[1] - 0.35],
          [0.15, 0.22],
          look.roof,
          PATTERN.lattice,
        );
      }
    }
  }
  // Both ends in the colour of the line, so you see from the air which one it is.
  for (const end of a) p.box([end - 0.3, end + 0.3], b, [0.1, 0.5], line);
}

export function tramStop(s: Solids, o: Station, line: Colour, terrain: Terrain) {
  const look: Street = STREET[STATION_LOOKS.tram[o.look] ?? "steel"];
  const up = (x: number, y: number) => heightAt(terrain, x, y);
  const at = (z = 0) => s.at(o.x, o.y, o.dx, o.dy, o.ground + z);
  const colour: Colour = o.plan === "cape" ? PAVEMENT : o.plan === "raised" ? RAISED : look.floor;
  for (const f of o.floors) {
    if (f.kind !== "platform") continue;
    slab(s, o, f, 0.8, colour, PATTERN.tiles);
    for (const [b, t] of [
      [f.b[1], -1],
      [f.b[0], 1],
    ] as const) {
      if (![-1, 1].some((k) => Math.abs(k * o.apart - b) < 1.9)) continue;
      const edge = [b, b + t * 0.32].sort((p, q) => p - q) as [number, number];
      at().box(f.a, edge, [f.z, f.z + 0.05], YELLOW);
    }
  }
  for (const w of o.ways) {
    if (w.kind === "crossing") zebra(s, o, w, up);
    else plank(s, o, w, shade(colour, 0.9), PATTERN.ribs, 0.5);
  }
  const things = { frame: look.frame, seat: look.seat, line, wall: look.roof };
  for (const t of o.things) {
    if (t.kind === "roof") {
      at(t.z).gable(t.a, t.b, [0, 0.5], look.roof);
    } else if (t.kind === "column") at(t.z).box(t.a, t.b, [0, 2.7], look.frame);
    else if (t.kind === "shelter" && look.round) {
      const [a, b] = [(t.a[0] + t.a[1]) / 2, (t.b[0] + t.b[1]) / 2];
      const r = (t.b[1] - t.b[0]) / 2;
      thing(s, o, t, things);
      for (const end of t.a) at(t.z).round(end, b, r, [2.2, 2.42], look.roof);
      at(t.z).box(
        [a - 1.5, a + 1.5],
        [b - r * 0.5, b + r * 0.5],
        [2.4, 2.5],
        shade(look.roof, 1.2),
      );
    } else thing(s, o, t, things);
  }
}
