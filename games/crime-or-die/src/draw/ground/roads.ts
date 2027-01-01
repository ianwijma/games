/** The lines on the roads, on the crossings and on the road along the coast. */
import { coastRoadAt } from "../../map/coastroad";
import { Stream } from "../../map/stream";
import {
  type Coast,
  type Crossing,
  type Ground,
  ROAD,
  type Water,
  type Widths,
} from "../../map/types";
import {
  type Kerb,
  kerbsOf,
  type Pair,
  pairsOf,
  rememberShifts,
  shiftsOf,
  ZONE,
  type Zone,
  zonesOf,
} from "../../map/zebras";
import { boundsIn, Packer, type Tile, tilesOf } from "../gl";

/** Bytes per point of a road line. */
const LINE_POINT = 32;

/**
 * The parts of every side where it draws the middle line. The side across the road covers the same
 * middle, so only one of the two may draw it: the first one in the list.
 */
function middles(kerbs: readonly Kerb[], pairs: readonly Pair[]): [number, number][][] {
  const out = kerbs.map((k): [number, number][] => [[0, k.len]]);
  for (const [i, , from, to] of pairs) {
    out[i] = (out[i] as [number, number][]).flatMap(([s, t]): [number, number][] => {
      const parts: [number, number][] = [];
      if (from > s + 0.3) parts.push([s, Math.min(t, from)]);
      if (to < t - 0.3) parts.push([Math.max(s, to), t]);
      return parts;
    });
  }
  return out;
}

/** How far a side reaches over the middle, so it can draw the whole middle line. */
export const OVER = 0.5;

/**
 * The lines on the roads, taken from the kerbs, so they always fit the streets. Streets first and the
 * main roads last, as one piece: where two meet, the bigger one keeps its lines.
 */
export function* roadTiles(g: Ground, widths: Widths, side: number): Generator<Tile> {
  const kerbs = kerbsOf(g.blocks, widths);
  const pairs = pairsOf(kerbs);
  const own = middles(kerbs, pairs);
  const shifts = shiftsOf(kerbs, pairs);
  rememberShifts(g.blocks, kerbs, shifts);
  const zones = zonesOf(kerbs, pairs);
  /** For the shader: 0 without a corner, and otherwise 1 and how far the zebra lies from it. */
  const corner = (is: number, shift: number) => (is ? 1 + Math.round(shift * 8) : 0);
  const strip = (out: Packer, i: number, from: number, to: number, middle: number, z?: Zone) => {
    const k = kerbs[i] as Kerb;
    const [first, last] = shifts[i] as [number, number];
    const wide = k.half + OVER * middle;
    const ends = z
      ? [z.way > 0 ? 1 : 0, z.way < 0 ? 1 : 0]
      : [corner(k.start, first), corner(k.end, last)];
    // The half of a zebra whose corner is across the road: as if there was a corner here too.
    const move = z ? (z.way > 0 ? -z.at : 1000 - z.at) : 0;
    const point = (along: number, across: number) => {
      out.f(k.ax + k.ux * along + k.uy * across, k.ay + k.uy * along - k.ux * across);
      out.f(along + move, across, z ? 1000 : k.len, k.half, k.before + along);
      out.b(k.road, ends[0] as number, ends[1] as number, middle);
    };
    point(from, 0);
    point(to, 0);
    point(to, wide);
    point(from, 0);
    point(to, wide);
    point(from, wide);
  };
  const lines = (out: Packer, i: number) => {
    const k = kerbs[i] as Kerb;
    const parts = (zones[i] as Zone[])
      .map((z) => ({ z, a: z.way > 0 ? z.at : z.at - ZONE, b: z.way > 0 ? z.at + ZONE : z.at }))
      .sort((p, q) => p.a - q.a);
    /** A piece of the road, cut where a zebra from across the road comes in. */
    const piece = (from: number, to: number, middle: number) => {
      let at = from;
      for (const { z, a, b } of parts) {
        const [s, t] = [Math.max(at, a), Math.min(to, b)];
        if (t <= s) continue;
        if (s > at) strip(out, i, at, s, middle);
        strip(out, i, s, t, middle, z);
        at = t;
      }
      if (at < to) strip(out, i, at, to, middle);
    };
    let at = 0;
    for (const [from, to] of own[i] as [number, number][]) {
      if (from > at) piece(at, from, 0);
      piece(from, to, 1);
      at = to;
    }
    if (at < k.len) piece(at, k.len, 0);
  };
  const ofClass = (road: number) => [...kerbs.keys()].filter((i) => kerbs[i]?.road === road);
  const streets = ofClass(ROAD.street);
  yield* tilesOf(
    streets.length,
    (n) => {
      const k = kerbs[streets[n] as number] as Kerb;
      return [k.ax, k.ay];
    },
    side,
    LINE_POINT,
    (out, n) => lines(out, streets[n] as number),
  );
  const out = new Packer();
  for (const w of g.waters) bankLines(out, w, g.crossings, widths);
  for (const c of g.crossings) crossingLines(out, c, widths);
  for (const road of [ROAD.avenue, ROAD.boulevard, ROAD.highway]) {
    for (const i of ofClass(road)) lines(out, i);
  }
  if (out.size > 0) yield { data: out.done(), bounds: boundsIn(out.done(), LINE_POINT) };
}

/** The lines on a low bridge, from bank to bank. */
function crossingLines(out: Packer, c: Crossing, widths: Widths) {
  const [ex, ey] = [c.bx - c.ax, c.by - c.ay];
  const len = Math.hypot(ex, ey) || 1;
  const [nx, ny] = [-ey / len, ex / len];
  const half = (widths[c.road] as number) / 2;
  for (const side of [1, -1]) {
    // One of the two halves draws the middle line.
    const over = side === 1 ? OVER : 0;
    const point = (t: number, kerb: boolean) => {
      const off = kerb ? half * side : -over;
      const a = t + (off * c.skew) / len;
      out.f(c.ax + ex * a + nx * off, c.ay + ey * a + ny * off);
      out.f(len * t, kerb ? 0 : half + over, len, half, len * t);
      out.b(c.road, 0, 0, side === 1 ? 1 : 0);
    };
    point(0, true);
    point(1, true);
    point(1, false);
    point(0, true);
    point(1, false);
    point(0, false);
  }
}

/** The half of a road along a river that lies at the water. The blocks draw the other half. */
function bankLines(out: Packer, w: Water, crossings: Crossing[], widths: Widths) {
  const s = new Stream(w);
  const half = (widths[w.road] as number) / 2;
  const [from, town] = w.town;
  for (const side of [1, -1]) {
    const bank = w.banks[side > 0 ? 0 : 1];
    const kerb = (at: number, across: number) => s.spot(at, side * (bank + across));
    let along = 0;
    const parts = 4;
    for (let k = from * parts; k < town * parts; k++) {
      const [a, b] = [k / parts, (k + 1) / parts];
      const [ax, ay] = kerb(a, 0);
      const [bx, by] = kerb(b, 0);
      const len = Math.hypot(bx - ax, by - ay);
      const [mx, my] = [(ax + bx) / 2, (ay + by) / 2];
      const open = crossings.some((c) => {
        const r = (widths[c.road] as number) / 2 + 6;
        return Math.hypot(c.ax - mx, c.ay - my) < r || Math.hypot(c.bx - mx, c.by - my) < r;
      });
      if (!open) {
        const point = (at: number, run: number, across: number) => {
          out.f(...kerb(at, across));
          out.f(run, across, 1e6, half, run);
          out.b(w.road, 0, 0, 0);
        };
        point(a, along, 0);
        point(b, along + len, 0);
        point(b, along + len, half);
        point(a, along, 0);
        point(b, along + len, half);
        point(a, along, half);
      }
      along += len;
    }
  }
}

/** The outer half of the coast road, which no block draws. */
export function coastRoadMesh(coasts: Coast[], widths: Widths): Uint8Array<ArrayBuffer> {
  const out = new Packer();
  const road = ROAD.avenue;
  const half = (widths[road] as number) / 2;
  for (const coast of coasts) {
    const { city } = coast;
    const n = city.length / 2;
    const hasRoad = coastRoadAt(coast);
    let along = 0;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      if (!hasRoad(i) || !hasRoad(j)) continue;
      const [ax, ay] = [city[i * 2] as number, city[i * 2 + 1] as number];
      const dx = (city[j * 2] as number) - ax;
      const dy = (city[j * 2 + 1] as number) - ay;
      const len = Math.hypot(dx, dy) || 1;
      const point = (t: number, across: number) => {
        out.f(ax + dx * t - (dy / len) * across, ay + dy * t + (dx / len) * across);
        // The blocks on the land side draw the middle line.
        out.f(along + len * t, across, 1e6, half, along + len * t);
        out.b(road, 0, 0, 0);
      };
      point(0, 0);
      point(1, 0);
      point(1, half);
      point(0, 0);
      point(1, half);
      point(0, half);
      along += len;
    }
  }
  return out.done();
}
