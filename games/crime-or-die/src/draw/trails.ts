/**
 * Dirt roads, over the avenue that lies there on the map: see `map/trails.ts`. The land beside it runs on over the pavement,
 * and in the middle is a strip of dirt with ruts in it, and grass where no wheel comes.
 */
import { hash, unit } from "../map/num";
import { cutAt, type Isle, type Meeting, TRAIL, type Trails, trailsIn } from "../map/trails";
import { PARK, type Terrain, type Widths } from "../map/types";
import { type Tile, tilesOf } from "./gl";
import { fill, NO_ZONE, POINT } from "./ground/triangles";
import { PARK_SURFACE, SURFACE } from "./surfaces";

/** Metres from one cut to the next. In between its sides are straight. */
const STEP = 5;
/** Metres that the land runs on past the pavement, so no line of stone is left. */
const OVER = 0.8;
/** Metres from the middle to where the wheels go, how far apart those are, and how wide a rut is. */
const [LANE, AXLE, RUT] = [2.2, 0.85, 0.72];

/** One piece of ground with four corners: x and y of each. */
interface Piece {
  surface: number;
  at: readonly number[];
}

/** A line with a direction at every spot, that turns slowly in a bend. */
class Spine {
  readonly long: number;
  private readonly run: number[] = [0];
  private readonly way: [number, number][] = [];
  constructor(private readonly line: Float32Array) {
    const n = line.length / 2;
    const legs: [number, number][] = [];
    for (let i = 0; i + 1 < n; i++) {
      const ex = (line[i * 2 + 2] as number) - (line[i * 2] as number);
      const ey = (line[i * 2 + 3] as number) - (line[i * 2 + 1] as number);
      const len = Math.hypot(ex, ey) || 1;
      legs.push([ex / len, ey / len]);
      this.run.push((this.run[i] as number) + len);
    }
    for (let i = 0; i < n; i++) {
      const a = legs[Math.max(0, i - 1)] ?? [1, 0];
      const b = legs[Math.min(legs.length - 1, i)] ?? a;
      const [x, y] = [a[0] + b[0], a[1] + b[1]];
      const len = Math.hypot(x, y) || 1;
      this.way.push([x / len, y / len]);
    }
    this.long = this.run[n - 1] ?? 0;
  }
  /** The spot so many metres along it, and so many to its side. */
  at(d: number, off: number): [number, number] {
    let i = 0;
    while (i + 2 < this.run.length && d > (this.run[i + 1] as number)) i++;
    const [from, to] = [this.run[i] as number, this.run[i + 1] as number];
    const t = (d - from) / (to - from || 1);
    const [a, b] = [this.way[i] as [number, number], this.way[i + 1] as [number, number]];
    const [dx, dy] = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    const len = Math.hypot(dx, dy) || 1;
    const mix = (k: number) =>
      (this.line[i * 2 + k] as number) * (1 - t) + (this.line[i * 2 + 2 + k] as number) * t;
    return [mix(0) - (dy / len) * off, mix(1) + (dx / len) * off];
  }
}

/** The dirt and its ruts have the colour of the land: red in a red desert. */
function dirtOf(parks: readonly (number | undefined)[]): { dirt: number; rut: number } {
  if (parks.includes(PARK.red)) return { dirt: SURFACE.redtrail, rut: SURFACE.redrut };
  if (parks.includes(PARK.sandy)) return { dirt: SURFACE.sandtrail, rut: SURFACE.sandrut };
  return { dirt: SURFACE.trail, rut: SURFACE.rut };
}

/** A junction where every road is of dirt: the land comes up to it from all sides, each its own. */
function meetingOn(
  { x, y, wide, around }: Meeting,
  island: Isle,
  land: Piece[],
  dirt: Piece[],
): void {
  const parks = around.map((lot) => island.lotPark[lot]);
  const rim = (part: number, r: number): [number, number] => {
    const turn = (part / around.length) * Math.PI * 2;
    return [x + Math.cos(turn) * r, y + Math.sin(turn) * r];
  };
  const own = dirtOf(parks).dirt;
  around.forEach((_, k) => {
    const slice = (r: number) => [x, y, ...rim(k, r), ...rim(k + 0.5, r), ...rim(k + 1, r)];
    const surface = PARK_SURFACE[parks[k] ?? 0] as number;
    land.push({ surface, at: slice(wide + OVER) });
    dirt.push({ surface: own, at: slice(TRAIL + 0.4) });
  });
}

/** What lies on top of what: first the land, then the dirt, then what the wheels left. */
function layersOf({ all, meetings }: Trails, island: Isle, pavement: number): Piece[][] {
  const [land, dirt, marks]: [Piece[], Piece[], Piece[]] = [[], [], []];
  for (const m of meetings) meetingOn(m, island, land, dirt);
  for (const { line, long, sides, cuts, wide } of all) {
    const spine = new Spine(line);
    const own = hash(Math.round(line[0] as number), Math.round(line[1] as number), 91, 7);
    /** From -1 to 1, always the same at the same spot. */
    const shakes = (k: number, n: number) => unit(hash(own, k, n, 3)) * 2 - 1;
    /** Where the land begins and ends at so many metres beside the middle, and so many metres before that. */
    const [first, last] = cuts;
    const from = (off: number, more = 0) => (first ? cutAt(first.land, off, wide) - more : 0);
    const till = (off: number, more = 0) => long - (last ? cutAt(last.land, off, wide) - more : 0);
    if (till(0) - from(0) < STEP) continue;
    const steps = Math.max(1, Math.round((till(0) - from(0)) / STEP));
    /** From end to end, between two lines beside the middle. `more`: so far over the edge of the stone. */
    const strip = (
      to: Piece[],
      surface: number,
      more: number,
      a: (k: number) => number,
      b: (k: number) => number,
      on: (k: number) => boolean = () => true,
    ) => {
      const spot = (k: number, off: number) => {
        const [lo, hi] = [from(off, more), till(off, more)];
        return spine.at(lo + ((hi - lo) * k) / steps, off);
      };
      for (let k = 0; k < steps; k++) {
        if (!on(k)) continue;
        const [near, far] = [spot(k, a(k)), spot(k + 1, a(k + 1))];
        to.push({ surface, at: [...near, ...far, ...spot(k + 1, b(k + 1)), ...spot(k, b(k))] });
      }
    };
    const parks = sides.map((lot) => island.lotPark[lot]);
    const ground = parks.map((p) => PARK_SURFACE[p ?? 0] as number);
    // The mouth stays of stone, without the lines and the zebra that were there. Those lay straight across from the first corner.
    const half = wide - pavement - 0.15;
    for (const [n, cut] of cuts.entries()) {
      if (!cut) continue;
      const near = Math.max(0, Math.min(...cut.stone) - 1.2);
      const at = (d: number, off: number) => spine.at(n === 0 ? d : long - d, off);
      const edge = (off: number) => at(cutAt(cut.land, off, wide) + 0.2, off);
      for (const off of [half, -half]) {
        const own = [...at(near, 0), ...at(near, off), ...edge(off), ...edge(0)];
        land.push({ surface: SURFACE.asphalt, at: own });
      }
    }
    for (const [n, side] of [1, -1].entries()) {
      const edge = () => side * (wide + OVER);
      strip(land, ground[n] as number, 0, () => 0, edge);
    }
    // The dirt is carried on over the stone.
    const over = pavement * 0.55;
    const { dirt: brown, rut } = dirtOf(parks);
    const edge = (n: number) => (k: number) => TRAIL + shakes(k, n) * 0.55;
    const [left, right] = [edge(1), edge(2)];
    const middle = () => 0;
    // In two halves, because at a street that crosses askew the end has a corner in the middle.
    strip(dirt, brown, over, (k) => -left(k), middle);
    strip(dirt, brown, over, middle, right);
    let n = 3;
    for (const side of [1, -1]) {
      for (const wheel of [1, -1]) {
        const its = n++;
        const middle = (k: number) => side * LANE + wheel * AXLE + shakes(k, its) * 0.3;
        // Wide here, narrow there and gone for a bit, so it is not a row of planks.
        strip(
          marks,
          rut,
          over,
          (k) => middle(k) - RUT / 2 - shakes(k, its + 30) * 0.3,
          (k) => middle(k) + RUT / 2 + shakes(k, its + 20) * 0.3,
          (k) => shakes(k, its + 40) > -0.5,
        );
      }
    }
    // Tufts down the middle, with gaps.
    strip(
      marks,
      ground[0] as number,
      0,
      (k) => -0.4 - shakes(k, 11) * 0.38,
      (k) => 0.4 + shakes(k, 12) * 0.38,
      (k) => shakes(k, 13) > -0.35,
    );
  }
  return [land, dirt, marks];
}

/** All of it on one island, in tiles. Later ones lie on top. */
export function* trailTiles(
  island: Isle,
  widths: Widths,
  pavement: number,
  land: Terrain,
  side: number,
): Generator<Tile> {
  const trails = trailsIn({ widths, pavement }, island);
  if (trails.all.length === 0) return;
  for (const pieces of layersOf(trails, island, pavement)) {
    yield* tilesOf(
      pieces.length,
      (i) => pieces[i]?.at.slice(0, 2) as unknown as [number, number],
      side,
      POINT,
      (out, i) => {
        const { at, surface } = pieces[i] as Piece;
        const x = [0, 2, 4, 6].map((k) => at[k] as number);
        const y = [1, 3, 5, 7].map((k) => at[k] as number);
        fill(out, { x, y, tag: [0, 0, 0, 0] }, surface, NO_ZONE, land);
      },
    );
  }
}
