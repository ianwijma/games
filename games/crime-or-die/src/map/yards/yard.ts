/** One lot, and how things are put on it: for what stands round a building, and for a lot without one. */
import { band, type Extras, type Point } from "../extras";
import { clamp, type Rng } from "../num";
import { type Box, extent, holder, type Poly } from "../poly";
import { ROAD, SPOT, type SpotName } from "../types";

/** A building in the lot's own directions: `u` along the street, `v` away from it. */
export interface Walls {
  u: number;
  v: number;
  width: number;
  depth: number;
}

export type Area = [u0: number, u1: number, v0: number, v1: number];

/** One lot to put things on. It keeps them apart, off the building and inside the lot. */
export class Yard {
  readonly e: Box;
  private readonly taken: { u: number; v: number; r: number }[] = [];
  private readonly isLot: (x: number, y: number) => boolean;
  constructor(
    readonly out: Extras,
    readonly lot: Poly,
    readonly ux: number,
    readonly uy: number,
    readonly walls: Walls | null,
    readonly rng: Rng,
  ) {
    this.e = extent(lot, ux, uy);
    this.isLot = holder(lot);
  }

  /** The street side is a highway: no way in there. */
  get closed(): boolean {
    const { lot, ux, uy, e } = this;
    const n = lot.x.length;
    const v = (i: number) => (lot.y[i] as number) * ux - (lot.x[i] as number) * uy;
    const near = e.v0 + (e.v1 - e.v0) * 0.12;
    return lot.tag.some((tag, i) => tag === ROAD.highway && (v(i) + v((i + 1) % n)) / 2 < near);
  }

  /** There is a street along the front. In the middle of a deep block there is none anywhere. */
  get reached(): boolean {
    const { lot, ux, uy, e } = this;
    const n = lot.x.length;
    const v = (i: number) => (lot.y[i] as number) * ux - (lot.x[i] as number) * uy;
    const near = e.v0 + (e.v1 - e.v0) * 0.2;
    return lot.tag.some((tag, i) => tag !== ROAD.none && (v(i) + v((i + 1) % n)) / 2 < near);
  }

  at(u: number, v: number): Point {
    return [u * this.ux - v * this.uy, u * this.uy + v * this.ux];
  }

  /** Room for something with this radius? */
  free(u: number, v: number, r: number): boolean {
    const w = this.walls;
    if (w && Math.abs(u - w.u) < w.width / 2 + r && Math.abs(v - w.v) < w.depth / 2 + r)
      return false;
    for (const t of this.taken) {
      const reach = t.r + r;
      if ((t.u - u) * (t.u - u) + (t.v - v) * (t.v - v) < reach * reach) return false;
    }
    return this.inside(u, v, r);
  }
  /** On the lot, with this much room to its edge? */
  inside(u: number, v: number, r: number): boolean {
    return this.isOn(u - r, v) && this.isOn(u + r, v) && this.isOn(u, v - r) && this.isOn(u, v + r);
  }
  private isOn(u: number, v: number): boolean {
    return this.isLot(u * this.ux - v * this.uy, u * this.uy + v * this.ux);
  }
  keep(u: number, v: number, r: number) {
    this.taken.push({ u, v, r });
  }

  /**
   * Puts something at exactly this place, unless that is off the lot. `turn` 0 faces along the
   * street, 1 away from it.
   */
  put(name: SpotName, u: number, v: number, turn = 0) {
    if (!this.isOn(u, v)) return;
    const [dx, dy] = turn % 2 === 0 ? [this.ux, this.uy] : [-this.uy, this.ux];
    const s = turn > 1 ? -1 : 1;
    this.out.spot(SPOT[name], ...this.at(u, v), dx * s, dy * s);
  }

  /** Puts something where there is room for it, within an area. False when there is none. */
  drop(name: SpotName, r: number, [u0, u1, v0, v1]: Area, turn = this.rng.int(4)): boolean {
    for (let i = 0; i < 7; i++) {
      const u = this.rng.range(u0, u1);
      const v = this.rng.range(v0, v1);
      if (!this.free(u, v, r)) continue;
      this.keep(u, v, r);
      this.put(name, u, v, turn);
      return true;
    }
    return false;
  }

  ground([u0, u1, v0, v1]: Area, kind: number) {
    const part = band(band(this.lot, this.ux, this.uy, u0, u1), -this.uy, this.ux, v0, v1);
    // On a lot the tags are roads. On a path they would be the walls of a pier.
    part.tag.fill(0);
    this.out.path(part, kind);
  }

  /** Behind the building, or most of the lot when there is none. */
  get back(): Area {
    const { e, walls } = this;
    return [e.u0 + 1, e.u1 - 1, walls ? walls.v + walls.depth / 2 + 1 : e.v0 + 3, e.v1 - 1];
  }
  get whole(): Area {
    return [this.e.u0 + 1, this.e.u1 - 1, this.e.v0 + 1, this.e.v1 - 1];
  }

  /** A fence along the edges of the lot. Without `front` the street side stays open. */
  fence(
    kind: number,
    half: number,
    front: "open" | "gate" | "shut",
    gateAt = 0,
    gate = 4,
    /**
     * Where it stands towards the neighbours. "all": round the whole lot, for what has to be shut off.
     * "shared": one fence between two lots, put up by one of them. "none": only at the front.
     */
    sides: "all" | "shared" | "none" = "all",
  ) {
    for (const { a, along, len, street, isFront, mine, piece } of this.edges(kind, half)) {
      if (!isFront) {
        if (sides === "all" || (sides === "shared" && (street || mine))) piece(0, len);
      } else if (front === "shut") piece(0, len);
      else if (front === "gate") {
        const ua = a[0] * this.ux + a[1] * this.uy;
        const middle = (gateAt - ua) / along;
        piece(0, clamp(middle - gate, 0, len));
        piece(clamp(middle + gate, 0, len), len);
      }
    }
  }

  /**
   * A fence round the garden behind a building, for some privacy. What lies before its front stays open to the
   * street, so there is never a fence before a shop next door. `streets`: also along a street at its side.
   */
  garden(kind: number, half: number, streets = true) {
    const { walls: w } = this;
    if (!w) return;
    const from = w.v - w.depth / 2 + 1;
    for (const { a, b, len, street, isFront, mine, piece } of this.edges(kind, half)) {
      if (isFront || (street ? !streets : !mine)) continue;
      const [va, vb] = [a, b].map(([x, y]) => y * this.ux - x * this.uy) as [number, number];
      if (Math.max(va, vb) <= from) continue;
      const at = va === vb ? 0 : clamp((from - va) / (vb - va), 0, 1) * len;
      if (vb > va) piece(at, len);
      else piece(0, va <= from ? 0 : vb >= from ? len : at);
    }
  }

  /** The edges of the lot, each with a way to put up a piece of fence along it. */
  private *edges(kind: number, half: number) {
    const { lot, e } = this;
    const n = lot.x.length;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const a: Point = [lot.x[i] as number, lot.y[i] as number];
      const b: Point = [lot.x[j] as number, lot.y[j] as number];
      const v = ((a[1] + b[1]) / 2) * this.ux - ((a[0] + b[0]) / 2) * this.uy;
      const ex = b[0] - a[0];
      const ey = b[1] - a[1];
      const len = Math.sqrt(ex * ex + ey * ey);
      if (len < 1) continue;
      // A bit inside the lot, or it would stand on the pavement.
      const inX = (-ey / len) * (half + 0.15);
      const inY = (ex / len) * (half + 0.15);
      const piece = (s: number, t: number) => {
        if (t - s < 0.6) return;
        this.out.stroke(
          [
            [a[0] + (ex * s) / len + inX, a[1] + (ey * s) / len + inY],
            [a[0] + (ex * t) / len + inX, a[1] + (ey * t) / len + inY],
          ],
          false,
          half,
          kind,
        );
      };
      const along = (ex * this.ux + ey * this.uy) / len;
      const isFront = v < e.v0 + (e.v1 - e.v0) * 0.12 && Math.abs(along) > 0.8;
      // The neighbour has the same edge the other way round, so of the two exactly one says yes.
      const mine = Math.abs(ey) > len * 0.001 ? ey > 0 : ex < 0;
      yield { a, b, len, along, isFront, mine, street: lot.tag[i] !== ROAD.none, piece };
    }
  }
}

/** Rows of containers with lanes in between, as far as they fit. */
export function containers(y: Yard, [u0, u1, v0, v1]: Area) {
  for (let v = v0 + 2; v + 2 < v1; v += (v - v0) % 12 < 3 ? 2.9 : 8) {
    for (let u = u0 + 7; u + 7 < u1; u += 13.2) {
      if (
        y.rng.next() < 0.28 ||
        !y.free(u, v, 1.4) ||
        !y.free(u - 5, v, 1.4) ||
        !y.free(u + 5, v, 1.4)
      ) {
        continue;
      }
      y.put("container", u, v);
      for (const s of [-4, 0, 4]) y.keep(u + s, v, 1.3);
    }
  }
}
