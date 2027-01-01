/** One straight quay with the land behind it, and how things are put there. */
import { type Extras, type Point, rounded } from "../extras";
import type { Rng } from "../num";
import { cut, holds, inset, type Poly } from "../poly";
import type { Land, Taken } from "../taken";
import { type Coast, PATH, SPOT, type SpotName } from "../types";

/** Which way a thing on a quay looks. */
type Way = "along" | "back" | "inland" | "sea";

/**
 * Metres from the road to the port's own ground. In between lie the pavement, a strip of green with
 * trees, and the fence.
 */
const EDGE = 14;
/** The sides of the land of a port: the quay, the road, and where it borders on something else. */
const SIDE = { quay: 0, road: 1, end: 2 } as const;

/**
 * One straight quay. `s` runs along it, from 0 to `long`; `q` runs inland from the water, so less
 * than 0 is in the water.
 */
export class Berth {
  readonly long: number;
  /** The land from this quay to the road, and the part of it that is the port's own yard. */
  private readonly land: Poly = { x: [], y: [], tag: [] };
  private readonly yard: Poly;
  /** The edge of the road behind it. */
  private readonly gate: Point[] = [];
  constructor(
    readonly out: Extras,
    coast: Coast,
    [from, to]: [number, number],
    readonly rng: Rng,
    private readonly bridges: Taken,
    private readonly islands: Land,
    private readonly ax = coast.shore[from * 2] as number,
    private readonly ay = coast.shore[from * 2 + 1] as number,
    private dx = 0,
    private dy = 0,
  ) {
    const n = coast.shoreKind.length;
    const at = (a: Float32Array, i: number): Point => [
      a[(i % n) * 2] as number,
      a[(i % n) * 2 + 1] as number,
    ];
    const [bx, by] = at(coast.shore, to);
    this.long = Math.sqrt((bx - ax) * (bx - ax) + (by - ay) * (by - ay)) || 1;
    this.dx = (bx - ax) / this.long;
    this.dy = (by - ay) / this.long;
    const last = to < from ? to + n : to;
    for (let i = from; i <= last; i++) this.gate.push(at(coast.city, i));
    const add = ([x, y]: Point, side: number) => {
      this.land.x.push(x);
      this.land.y.push(y);
      this.land.tag.push(side);
    };
    // Round the same way as the blocks of the city: along the water, and back along the road.
    add([ax, ay], SIDE.quay);
    add([bx, by], SIDE.end);
    for (let i = this.gate.length - 1; i >= 0; i--) {
      add(this.gate[i] as Point, i > 0 ? SIDE.road : SIDE.end);
    }
    this.yard = inset(this.land, (side) =>
      side === SIDE.road ? EDGE : side === SIDE.end ? 1.5 : 0,
    );
  }

  at(s: number, q: number): Point {
    // The points of a coast run clockwise on the screen, so the land lies to the right.
    return [this.ax + this.dx * s - this.dy * q, this.ay + this.dy * s + this.dx * q];
  }
  private way(way: Way): Point {
    const { dx, dy } = this;
    return way === "along"
      ? [dx, dy]
      : way === "back"
        ? [-dx, -dy]
        : way === "inland"
          ? [-dy, dx]
          : [dy, -dx];
  }

  /** How far inland the port goes, at the least, over a part of the quay. */
  deep(s0 = 0, s1 = this.long): number {
    let least = Infinity;
    for (const [x, y] of this.gate) {
      const [ex, ey] = [x - this.ax, y - this.ay];
      const s = ex * this.dx + ey * this.dy;
      if (s < s0 - 25 || s > s1 + 25) continue;
      least = Math.min(least, ey * this.dx - ex * this.dy);
    }
    return least === Infinity ? 0 : Math.max(0, least - EDGE - 2);
  }

  /** On this port's own yard, or anywhere on its land, and not under a bridge. */
  free(s: number, q: number, r: number, on = this.yard): boolean {
    const p = this.at(s, q);
    if (!this.bridges.free(p[0], p[1], r)) return false;
    if (q < 0) return true;
    return (
      holds(on, ...this.at(s - r, q)) &&
      holds(on, ...this.at(s + r, q)) &&
      holds(on, ...this.at(s, q + r))
    );
  }
  put(name: SpotName, s: number, q: number, way: Way = "along", r = 2): boolean {
    if (!this.free(s, q, r)) return false;
    this.out.spot(SPOT[name], ...this.at(s, q), ...this.way(way));
    return true;
  }

  private corners(s0: number, s1: number, q0: number, q1: number): Point[] {
    return [this.at(s0, q0), this.at(s1, q0), this.at(s1, q1), this.at(s0, q1)];
  }
  /** Colours a rectangle, as far as it lies on the yard. */
  ground(s0: number, s1: number, q0: number, q1: number, kind: number, on = this.yard) {
    if (s1 - s0 < 0.5 || q1 - q0 < 0.5) return;
    const { dx, dy } = this;
    const [s, q] = [this.ax * dx + this.ay * dy, this.ay * dx - this.ax * dy];
    // The road behind the port bends, so the yard can have dents.
    const pieces = [on]
      .flatMap((p) => cut(p, dx, dy, s + s0, 0))
      .flatMap((p) => cut(p, -dx, -dy, -s - s1, 0))
      .flatMap((p) => cut(p, -dy, dx, q + q0, 0))
      .flatMap((p) => cut(p, dy, -dx, -q - q1, 0));
    for (const { x, y } of pieces) this.out.path({ x, y, tag: x.map(() => 0) }, kind);
  }
  /** A patch of grass with round corners. */
  green(s0: number, s1: number, q0: number, q1: number) {
    this.out.path(rounded(this.corners(s0, s1, q0, q1), 14), PATH.grass);
  }
  lines(s: number, q: number, long: number, wide: number, kind: number, way: Way = "along") {
    this.out.field(...this.at(s, q), ...this.way(way), long, wide, kind);
  }
  /** A basin dug into the land, open to the sea. */
  basin(s0: number, s1: number, q1: number) {
    const { out } = this;
    out.path(this.corners(s0, s1, -3, q1), PATH.basin);
    const [a, b, c, d] = this.corners(s0, s1, 0, q1) as [Point, Point, Point, Point];
    // The walls, and a rim of concrete over them.
    const wall = 1.3;
    out.path(this.corners(s0, s0 + wall, 0, q1), PATH.wall);
    out.path(this.corners(s1 - wall, s1, 0, q1), PATH.wall);
    out.path(this.corners(s0, s1, q1 - wall, q1), PATH.wall);
    out.stroke([a, d, c, b], false, 0.6, PATH.picket);
  }
  /** A pier out into the water. */
  pier(s0: number, s1: number, reach: number, kind: number) {
    this.out.deck(this.corners(s0, s1, -reach, 1), kind, (side) => side !== 2);
  }
  /** Room for this rectangle, also out at sea? */
  clear(s0: number, s1: number, q0: number, q1: number): boolean {
    for (let s = s0; ; s = Math.min(s1, s + 24)) {
      for (let q = q0; ; q = Math.min(q1, q + 24)) {
        if (!this.free(s, q, 3) || (q < -12 && this.islands.at(...this.at(s, q)))) return false;
        if (q >= q1) break;
      }
      if (s >= s1) break;
    }
    return true;
  }

  /**
   * Between the port and the road: a strip of grass with trees, then a fence. Open at the gates,
   * where a way in crosses the pavement.
   */
  border(gates: number[], fenced = true) {
    const { gate, out, rng } = this;
    for (const g of gates) {
      if (this.free(g, this.deep(g - 8, g + 8), 5, this.land)) {
        this.ground(g - 7, g + 7, this.deep(g - 8, g + 8) - 4, 9999, PATH.lot, this.land);
      }
    }
    /** So many metres from the road, as pieces between the gates and the bridges. */
    const lines = (off: number, room: number): Point[][] => {
      const pieces: Point[][] = [[]];
      for (let i = 0; i + 1 < gate.length; i++) {
        const [ax, ay] = gate[i] as Point;
        const [bx, by] = gate[i + 1] as Point;
        const long = Math.sqrt((bx - ax) * (bx - ax) + (by - ay) * (by - ay)) || 1;
        const [ux, uy] = [(bx - ax) / long, (by - ay) / long];
        const steps = Math.max(1, Math.round(long / 4));
        for (let k = 0; k < steps; k++) {
          // Out from the road, so towards the sea.
          const d = ((k + 0.5) * long) / steps;
          const [x, y] = [ax + ux * d + uy * off, ay + uy * d - ux * off];
          const s = (x - this.ax) * this.dx + (y - this.ay) * this.dy;
          const line = pieces[pieces.length - 1] as Point[];
          const open =
            gates.some((g) => Math.abs(g - s) < room) ||
            !this.bridges.free(x, y, 1) ||
            !holds(this.land, x, y);
          if (open) {
            if (line.length > 0) pieces.push([]);
          } else if (line.length > 1 && k > 0) line[line.length - 1] = [x, y];
          else line.push([x, y]);
        }
      }
      return pieces.filter((line) => line.length > 1);
    };
    for (const line of lines(9.4, 11)) {
      out.stroke(line, false, 3.4, PATH.grass);
      out.along(line, false, rng.range(11, 17), 0, SPOT.tree);
    }
    if (fenced) for (const line of lines(EDGE - 0.4, 8)) out.stroke(line, false, 0.2, PATH.fence);
  }

  /** Where the port ends and another kind of shore begins: a fence, a hedge and trees if it is dry. */
  end(first: boolean, dry: boolean) {
    const n = this.gate.length;
    const road = this.gate[first ? 0 : n - 1] as Point;
    const sea = this.at(first ? 0 : this.long, 0);
    const [ex, ey] = [sea[0] - road[0], sea[1] - road[1]];
    const long = Math.sqrt(ex * ex + ey * ey);
    if (long < 40) return;
    // Away from the port.
    const s = first ? 1 : -1;
    const [nx, ny] = [(s * ey) / long, (-s * ex) / long];
    const line = (off: number, from: number, to: number): Point[] =>
      [from, to].map(
        (d): Point => [road[0] + (ex * d) / long + nx * off, road[1] + (ey * d) / long + ny * off],
      );
    const { out, rng } = this;
    out.stroke(line(-0.6, 7, long - 2), false, 0.2, PATH.fence);
    if (!dry) return;
    out.stroke(line(1.4, 8, long - 16), false, 0.9, PATH.hedge);
    for (let d = 14; d < long - 22; d += rng.range(7, 13)) {
      const [x, y] = line(rng.range(4, 7), d, d)[0] as Point;
      if (this.bridges.free(x, y, 3)) out.spot(SPOT.tree, x, y);
    }
  }
}
