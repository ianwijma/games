/** Highways on legs: the deck with its lines, its walls and lamps, the ramps, and what it all stands on. */
import { heightAt } from "../map/terrain";
import { type Terrain, VIADUCT_LEG, type Viaduct, type ViaductRamp } from "../map/types";
import { Highline, RAMP_HALF } from "../map/viaducts";
import { Packer } from "./gl";
import { type Colour, PATTERN, Solids } from "./solids";

const ROADWAY: Colour = [62, 54, 78];
const CONCRETE: Colour = [140, 132, 146];
const EDGE: Colour = [172, 164, 176];
const WHITE: Colour = [214, 210, 216];
const YELLOW: Colour = [236, 186, 74];
const STEEL: Colour = [92, 88, 106];
const SIGN: Colour = [34, 120, 84];
const LAMP: Colour = [255, 226, 170];
/** How thick the deck is, and lower than this it is a bank of earth between walls. */
const [THICK, BANK] = [1.1, 4.6];
/** Between two lamps, and from the middle barrier to the first lane. */
const LAMPS = 42;

interface Point {
  x: number;
  y: number;
  z: number;
}

/** The deck and its ramps as boxes, and the light of the lamps on it. */
export function viaductSolids(
  viaducts: Viaduct[],
  terrain: Terrain,
): { solids: Uint8Array<ArrayBuffer>; glows: Uint8Array<ArrayBuffer> } {
  const s = new Solids();
  const glows = new Packer();
  const up = (x: number, y: number) => heightAt(terrain, x, y);
  /** A slab from one point to the next. `z` is its top. */
  const slab = (p: Point, q: Point, wide: number, colour: Colour, high: number, lift = 0) => {
    const [a, b] = [up(p.x, p.y) + p.z + lift - high / 2, up(q.x, q.y) + q.z + lift - high / 2];
    s.at(0, 0).beam([p.x, p.y, a], [q.x, q.y, b], wide, colour, PATTERN.plain, high);
  };
  /** A piece of road: a slab high up, and a bank down to the ground where it is low. */
  const road = (p: Point, q: Point, wide: number) => {
    // The concrete lies well below the top, or it would shine through from far above.
    slab(p, q, wide, ROADWAY, 0.7);
    const low = Math.min(p.z, q.z);
    const high = low < BANK ? Math.max(p.z, q.z) + 0.6 : THICK;
    slab(p, q, wide + 0.5, CONCRETE, high, -0.45);
  };
  for (const v of viaducts) {
    const line = new Highline(v.line);
    const steps = Math.max(2, Math.round(line.long / 7));
    const at = (k: number) => (line.long * k) / steps;
    const open = (from: number, to: number, side: number) =>
      v.ramps.some((r) => r.way === side && gap(r, from, to));
    for (let k = 0; k < steps; k++) {
      const [a, b] = [at(k), at(k + 1)];
      const mid = (a + b) / 2;
      // A bit longer than it is, so nothing shows between two pieces in a bend.
      const [p, q] = [line.spot(a), line.spot(b + (k + 1 < steps ? 0.3 : 0))];
      if (Math.max(p.z, q.z) < 0.05) continue;
      road(p, q, v.half * 2);
      const strip = (off: number, wide: number, colour: Colour, high: number, lift: number) =>
        slab(line.spot(a, off), line.spot(b, off), wide, colour, high, lift);
      // Both ways apart, and per way the lines between the lanes.
      strip(0, 0.5, EDGE, 0.8, 0.8);
      for (const side of [1, -1]) {
        strip(side * 0.55, 0.14, YELLOW, 0.04, 0.04);
        for (let off = v.half - 3.95; off > 2; off -= 3.5) {
          const dash = [line.spot(a + 1, side * off), line.spot(a + 4, side * off)] as const;
          slab(...dash, 0.16, WHITE, 0.04, 0.04);
        }
        if (open(a, b, side)) continue;
        strip(side * (v.half - 0.5), 0.14, WHITE, 0.04, 0.04);
        strip(side * v.half, 0.4, EDGE, 0.95, 0.9);
      }
      if (Math.floor(mid / LAMPS) !== Math.floor((mid + b - a) / LAMPS) && p.z > BANK) {
        const o = line.spot(mid);
        const floor = up(o.x, o.y) + o.z;
        s.at(o.x, o.y, o.dx, o.dy, floor);
        s.box([-0.12, 0.12], [-0.12, 0.12], [0.8, 7.4], STEEL);
        s.box([-0.1, 0.1], [-3.4, 3.4], [7.3, 7.5], STEEL);
        for (const side of [1, -1]) {
          s.box(
            [-0.25, 0.25],
            [side * 3.1 - 0.5, side * 3.1 + 0.5],
            [7.2, 7.34],
            LAMP,
            PATTERN.light,
          );
          const spot = line.spot(mid, side * 3.4);
          glows.f(spot.x, spot.y, 1, 0, 26, 26, o.z);
          glows.b(255, 206, 140, 120);
        }
      }
    }
    for (const r of v.ramps) ramp(r, line, v.half);
    for (let i = 0; i < v.legs.length; i += VIADUCT_LEG) {
      const [x, y, dx, dy, z] = v.legs.subarray(i, i + VIADUCT_LEG) as unknown as [
        number,
        number,
        number,
        number,
        number,
      ];
      s.at(x, y, dx, dy, up(x, y));
      s.box([-0.9, 0.9], [-0.75, 0.75], [0, z - THICK], CONCRETE);
      s.box([-0.8, 0.8], [-v.half * 0.8, v.half * 0.8], [z - THICK - 0.9, z - THICK], CONCRETE);
    }
  }

  function ramp(r: ViaductRamp, line: Highline, half: number) {
    const own = new Highline(r.path);
    const steps = Math.round(own.long / 6);
    for (let k = 0; k < steps; k++) {
      const [a, b] = [(own.long * k) / steps, (own.long * (k + 1)) / steps];
      const [p, q] = [own.spot(a), own.spot(b + 0.2)];
      if (Math.max(p.z, q.z) < 0.05) continue;
      road(p, q, RAMP_HALF * 2);
      const near = line.nearest((p.x + q.x) / 2, (p.y + q.y) / 2, 20);
      const apart = near ? Math.abs(near.off) - half - RAMP_HALF : 0;
      for (const side of [1, -1]) {
        // Next to the deck there is no wall, or nobody could get off.
        if (side !== r.way && apart < 0) continue;
        const [u, w] = [own.spot(a, side * RAMP_HALF), own.spot(b, side * RAMP_HALF)];
        if (Math.max(u.z, w.z) > 0.4) slab(u, w, 0.35, EDGE, 0.9, 0.85);
        const [m, n] = [
          own.spot(a, side * (RAMP_HALF - 0.4)),
          own.spot(b, side * (RAMP_HALF - 0.4)),
        ];
        slab(m, n, 0.12, WHITE, 0.04, 0.04);
      }
    }
    if (!r.off) return;
    // A green sign over the lanes, well before the way off.
    const s0 = r.way > 0 ? r.from - 30 : r.to + 30;
    if (s0 < 0 || s0 > line.long) return;
    const o = line.spot(s0);
    if (o.z < BANK) return;
    s.at(o.x, o.y, o.dx, o.dy, up(o.x, o.y) + o.z);
    const w = r.way;
    s.box([-0.2, 0.2], [w * half - 0.2, w * half + 0.2], [0, 6.6], STEEL);
    const [b0, b1] = [Math.min(w * 0.4, w * half), Math.max(w * 0.4, w * half)];
    s.box([-0.15, 0.15], [b0, b1], [6.2, 6.5], STEEL);
    const [c0, c1] = [Math.min(w * 1.6, w * (half - 0.6)), Math.max(w * 1.6, w * (half - 0.6))];
    s.box([-0.7, 0.7], [c0, c1], [6.5, 6.7], SIGN);
    for (const a of [-0.3, 0.25]) {
      s.box(
        [a - 0.1, a + 0.1],
        [c0 + 0.6, c1 - (a > 0 ? 1.8 : 0.6)],
        [6.7, 6.74],
        WHITE,
        PATTERN.light,
      );
    }
  }
  return { solids: s.out.done(), glows: glows.done() };
}

/** Whether the wall of the deck is left out between two spots, because cars drive on or off there. */
function gap(r: ViaductRamp, from: number, to: number): boolean {
  const nose = r.off === r.way > 0 ? r.from : r.to;
  const way = nose === r.from ? 1 : -1;
  const [a, b] = [(from - nose) * way, (to - nose) * way];
  return Math.max(a, b) > 0 && Math.min(a, b) < OPENING;
}
/** So many metres from where a ramp begins it has its own wall. */
export const OPENING = 27;
