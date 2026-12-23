/**
 * The harbour: straight quays with a terminal behind each of them. No two neighbours are the same:
 * containers, coal, oil, ships full of cars, old piers with sheds, a fish harbour, a shipyard.
 * Sizes come from docs/crime-or-die/research/18-harbours.md, about two thirds of the real ones.
 */
import { type Extras, type Point, rounded } from "./extras";
import { clamp, type Rng } from "./num";
import { cut, holds, inset, type Poly } from "./poly";
import { numberOf, type Settings } from "./settings";
import { type Land, roadsTaken, type Taken } from "./taken";
import {
  type Bridge,
  type Coast,
  PARKING,
  PATH,
  RAIL_GAP,
  SHORE,
  SPORT,
  SPOT,
  type SpotName,
  STACK,
  type Water,
} from "./types";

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
class Berth {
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

type Build = (b: Berth, deep: number, life: number) => void;
interface Terminal {
  name: string;
  /** How often, and the shortest quay and least depth it needs. */
  often: number;
  long: number;
  deep: number;
  build: Build;
}

const TERMINALS: Terminal[] = [
  { name: "containers", often: 26, long: 260, deep: 110, build: containers },
  { name: "piers", often: 18, long: 200, deep: 110, build: oldPiers },
  { name: "sheds", often: 12, long: 140, deep: 70, build: sheds },
  { name: "bulk", often: 13, long: 200, deep: 90, build: bulk },
  { name: "oil", often: 13, long: 170, deep: 90, build: oil },
  { name: "cars", often: 10, long: 200, deep: 90, build: newCars },
  { name: "fish", often: 9, long: 150, deep: 80, build: fish },
  { name: "shipyard", often: 9, long: 190, deep: 120, build: shipyard },
  { name: "scrap", often: 8, long: 120, deep: 70, build: scrapyard },
  { name: "cruise", often: 6, long: 260, deep: 80, build: cruise },
];

export function layHarbour(
  out: Extras,
  settings: Settings,
  coast: Coast,
  bridges: Bridge[],
  waters: Water[],
  land: Land,
  rng: Rng,
) {
  const life = numberOf(settings, "harbour-life") / 100;
  if (life === 0 || coast.quays.length === 0) return;
  const taken = roadsTaken(bridges, coast, waters);
  const berths = coast.quays.map((q) => new Berth(out, coast, q, rng, taken, land));
  const kinds: (Terminal | null)[] = berths.map(() => null);
  const used = new Map<string, number>();
  const give = (i: number, t: Terminal) => {
    kinds[i] = t;
    used.set(t.name, (used.get(t.name) ?? 0) + 1);
  };
  // The longest quay is always for containers: that is what makes it a port.
  const order = [...berths.keys()].sort(
    (a, b) => (berths[b] as Berth).long - (berths[a] as Berth).long || a - b,
  );
  const first = order[0] as number;
  const main = TERMINALS[0] as Terminal;
  if ((berths[first] as Berth).long > main.long && (berths[first] as Berth).deep() > main.deep) {
    give(first, main);
  }
  for (const i of order) {
    if (kinds[i]) continue;
    const b = berths[i] as Berth;
    const deep = b.deep();
    const weights = TERMINALS.map((t) => {
      if (b.long < t.long || deep < t.deep) return 0;
      if (kinds[i - 1] === t || kinds[i + 1] === t) return 0;
      return t.often / (1 + 2.5 * (used.get(t.name) ?? 0));
    });
    let roll = rng.next() * weights.reduce((s, w) => s + w, 0);
    for (let k = 0; k < TERMINALS.length; k++) {
      roll -= weights[k] as number;
      if (roll < 0) {
        give(i, TERMINALS[k] as Terminal);
        break;
      }
    }
  }
  breakwaters(out, coast, taken, land, rng);
  berths.forEach((b, i) => {
    const t = kinds[i];
    for (let s = 11; s < b.long - 5; s += 22) b.put("bollard", s, 1.4, "along", 0.5);
    const deep = b.deep();
    if (t) t.build(b, deep, life);
    else b.border([b.long / 2], false);
    corners(b, t ? deep : 6, life);
    const quay = coast.quays[i] as [number, number];
    for (const [k, way] of [
      [0, -1],
      [1, 1],
    ] as const) {
      const n = coast.shoreKind.length;
      const next = coast.shoreKind[((quay[k] as number) + way + n) % n];
      if (next !== SHORE.quay) b.end(k === 0, next !== SHORE.marsh);
    }
    // Now and then a ship waits out in the bay.
    if (b.long > 300 && rng.next() < 0.4 * life) {
      const [s, q] = [b.long * rng.range(0.3, 0.7), -rng.range(170, 330)];
      const name = (["ship", "tanker", "ferry"] as const)[rng.int(3)] as SpotName;
      if (b.clear(s - 60, s + 60, q - 40, q + 40)) b.put(name, s, q, "along", 1);
    }
  });
}

/**
 * A terminal is a rectangle and the port is not. What is left over at the back and in the corners
 * gets empty containers, parked trucks, a car park or some grass. Cells next to each other share one
 * use, so it never becomes a patchwork.
 */
function corners(b: Berth, deep: number, life: number) {
  const { rng } = b;
  const cell = 36;
  const [across, down] = [Math.ceil((b.long + 720) / cell), Math.ceil(700 / cell)];
  const spot = (i: number, j: number): Point => [(i + 0.5) * cell - 360, (j + 0.5) * cell + 4];
  const open = Array.from({ length: across * down }, (_, k) => {
    const [s, q] = spot(k % across, Math.floor(k / across));
    const inside = s > -cell / 2 && s < b.long + cell / 2 && q < deep + cell / 2;
    return !inside && b.free(s, q, cell * 0.62);
  });
  const free = (i: number, j: number) => i < across && j < down && open[j * across + i] === true;
  let last = -1;
  for (let j = 0; j < down; j++) {
    for (let i = 0; i < across; i++) {
      if (!free(i, j)) continue;
      // As wide as it goes, and a second row when that is free over the same width.
      const most = 3 + rng.int(4);
      let wide = 1;
      while (wide < most && free(i + wide, j)) wide++;
      let tall = 1;
      while (
        tall < 2 &&
        Array.from({ length: wide }, (_, k) => free(i + k, j + tall)).every(Boolean)
      )
        tall++;
      for (let y = j; y < j + tall; y++) open.fill(false, y * across + i, y * across + i + wide);
      const [s0, q0] = spot(i, j).map((v) => v - cell / 2) as Point;
      const area = [s0 + 1, s0 + wide * cell - 1, q0 + 1, q0 + tall * cell - 1] as const;
      const single = wide * tall === 1;
      const roll = rng.next();
      let use = roll < 0.24 ? 0 : roll < 0.4 ? 1 : roll < 0.58 ? 2 : roll < 0.9 ? 3 : 4;
      if (use === last || single) use = single ? 3 : (use + 3) % 5;
      last = use;
      leftover(b, use, area, life);
    }
  }
}

/** One thing to do with a piece of port that no terminal needs. */
function leftover(
  b: Berth,
  use: number,
  [s0, s1, q0, q1]: readonly [number, number, number, number],
  life: number,
) {
  const { rng } = b;
  if (use < 3) b.ground(s0, s1, q0, q1, PATH.lot);
  if (use === 0) {
    // Empty containers, in blocks with room to drive between them.
    for (let q = q0 + 5; q < q1 - 3; q += Math.round((q - q0 - 5) / 2.8) % 5 === 3 ? 9 : 2.8) {
      for (let s = s0 + 9; s < s1 - 7; s += 13.2) {
        if (rng.next() < 0.72 * life) b.put("container", s, q, "along", 1);
      }
    }
  } else if (use === 1) {
    for (let q = q0 + 9; q < q1 - 6; q += 18) {
      for (let s = s0 + 5; s < s1 - 4; s += 5.4) {
        if (rng.next() < 0.62) b.put("truck", s, q, rng.next() < 0.5 ? "sea" : "inland", 1);
      }
    }
  } else if (use === 2) {
    const places = Math.floor((s1 - s0 - 4) / PARKING.wide);
    const rows = Math.floor((q1 - q0 - 1) / PARKING.row);
    const [mid, long] = [(s0 + s1) / 2, places * PARKING.wide];
    const top = (q0 + q1 - rows * PARKING.row) / 2;
    b.lines(mid, (q0 + q1) / 2, long, rows * PARKING.row, SPORT.parking);
    for (let r = 0; r < rows; r++) {
      for (let k = 0; k < places; k++) {
        for (const side of [2.5, 13.5]) {
          if (rng.next() > 0.45) continue;
          b.put("car", mid - long / 2 + (k + 0.5) * PARKING.wide, top + r * 16 + side, "inland", 1);
        }
      }
    }
  } else {
    if (use === 3) b.green(s0, s1, q0, q1);
    const many = ((s1 - s0) * (q1 - q0)) / 200;
    for (let k = 0; k < many; k++) {
      const name: SpotName =
        use === 3
          ? rng.next() < 0.6
            ? "tree"
            : "bush"
          : ((["pallet", "barrel", "spool", "pipes", "tyres"] as const)[rng.int(5)] as SpotName);
      b.put(name, rng.range(s0 + 3, s1 - 3), rng.range(q0 + 3, q1 - 3), "along", 2.5);
    }
  }
}

/** Light masts in a grid. */
function masts(b: Berth, q0: number, q1: number, every = 62) {
  for (let s = every / 2; s < b.long; s += every) {
    for (let q = q0; q < q1; q += every) b.put("mast", s, q, "along", 1);
  }
}

/** The way in: a gate over the lanes, a queue of trucks, and the fence with its openings. */
function gates(b: Berth, deep: number, count: number, queue = true) {
  const at: number[] = [];
  for (let k = 0; k < count; k++) {
    const s = (b.long * (k + 0.5)) / count;
    at.push(s);
    if (!b.put("gate", s, b.deep(s - 10, s + 10) - 7, "inland", 8)) continue;
    for (let i = 0; queue && i < 3; i++) {
      if (b.rng.next() < 0.6) b.put("truck", s - 4, deep - 24 - i * 14, "sea", 4);
    }
  }
  b.border(at);
}

/** Tracks at the back with wagons on them. Returns how deep they are. */
function railway(b: Berth, deep: number, tracks: number, life: number): number {
  const wide = tracks * RAIL_GAP + 2;
  const q = deep - 16 - wide / 2;
  const [s0, s1] = [14, b.long - 14];
  b.ground(s0, s1, q - wide / 2, q + wide / 2, PATH.ballast);
  b.lines((s0 + s1) / 2, q, s1 - s0, wide - 2, SPORT.rails);
  for (let t = 0; t < tracks; t++) {
    const at = q + (t - (tracks - 1) / 2) * RAIL_GAP;
    let s = s0 + 12 + b.rng.range(0, 90);
    const loco = b.rng.next() < 0.4;
    if (loco) b.put("loco", s, at, "back", 1);
    if (loco) s += 18;
    for (; s < s1 - 12; s += 15.6) {
      if (b.rng.next() < 0.12 + 0.3 * (1 - Math.min(1, life))) s += b.rng.range(20, 90);
      if (s < s1 - 12) b.put("wagon", s, at, "along", 1);
    }
  }
  return wide + 16;
}

/** Ships against the quay, bow along it. */
function moor(b: Berth, names: [SpotName, long: number, half: number][], life: number) {
  let s = 12;
  for (;;) {
    const [name, long, half] = names[b.rng.int(names.length)] as [SpotName, number, number];
    if (s + long > b.long) break;
    if (b.rng.next() < 0.7 * Math.min(1.2, life)) {
      const mid = s + long / 2;
      if (b.clear(s + 6, s + long - 6, -half * 2, -half)) {
        b.put(name, mid, -half - 2, b.rng.next() < 0.5 ? "along" : "back", 1);
      }
    }
    s += long + b.rng.range(12, 40);
  }
}

function containers(b: Berth, deep: number, life: number) {
  const { rng, long } = b;
  b.ground(6, long - 6, 0, deep, PATH.lot);
  b.ground(4, long - 4, 0, 34, PATH.quay);
  b.lines(long / 2, 17, long - 10, 32, SPORT.apron);
  moor(b, [["ship", 106, 9]], life * 1.2);
  // Cranes work in pairs on one ship.
  for (let s = rng.range(30, 60); s < long - 30; s += rng.range(66, 100)) {
    b.put("gantry", s, 12, "sea", 12);
    if (rng.next() < 0.75 && s + 28 < long - 24) b.put("gantry", s + 28, 12, "sea", 12);
  }
  const back = deep > 150 ? railway(b, deep, deep > 230 ? 6 : 4, life) : 14;
  const [q0, q1] = [42, deep - back - 12];
  const crosswise = rng.next() < 0.6;
  // Blocks of six rows with a lane for trucks between them.
  const block = 6 * 2.7;
  if (crosswise) {
    for (let s = 14; s + block < long - 10; s += block + 9) stack(b, s, q0, 6, q1 - q0, true, life);
  } else {
    for (let q = q0; q + block < q1; q += block + 9) stack(b, 14, q, 6, long - 28, false, life);
  }
  masts(b, 38, q1 + 6, 70);
  gates(b, deep, Math.max(1, Math.round(long / 300)));
  for (let i = 0; i < 6; i++) {
    if (rng.next() < life) b.put("truck", rng.range(20, long - 20), rng.range(22, 32), "along", 3);
  }
}

/** Rows of containers, end to end. `length` metres long, inland or along the quay. */
function stack(
  b: Berth,
  s0: number,
  q0: number,
  rows: number,
  length: number,
  inland: boolean,
  life: number,
) {
  const bays = Math.floor(length / STACK.long);
  const full = b.rng.range(0.45, 0.98) * Math.min(1, 0.35 + life * 0.65);
  let [wanted, put] = [0, 0];
  for (let k = 0; k < bays; k++) {
    // A gap to cross over every now and then.
    if (k % 7 === 6) continue;
    for (let r = 0; r < rows; r++) {
      if (b.rng.next() > full) continue;
      const [along, across] = [(k + 0.5) * STACK.long, (r + 0.5) * STACK.wide];
      wanted++;
      if (
        inland
          ? b.put("container", s0 + across, q0 + along, "inland", 1)
          : b.put("container", s0 + along, q0 + across, "along", 1)
      )
        put++;
    }
  }
  if (bays === 0 || put < wanted * 0.8) return;
  const [long, wide] = [bays * STACK.long, rows * STACK.wide];
  if (inland) b.lines(s0 + wide / 2, q0 + long / 2, long, wide, SPORT.stacks, "inland");
  else b.lines(s0 + long / 2, q0 + wide / 2, long, wide, SPORT.stacks);
}

/** Basins between old piers, with long sheds on them. */
function oldPiers(b: Berth, deep: number, life: number) {
  const { rng, long } = b;
  b.ground(4, long - 4, 0, deep, PATH.quay);
  const reach = Math.min(deep - 48, rng.range(90, 170));
  const count = clamp(Math.round((long - 40) / rng.range(104, 130)), 1, 6);
  const pitch = (long - 30) / count;
  const slip = clamp(pitch * 0.5, 38, 70);
  for (let k = 0; k < count; k++) {
    const mid = 15 + (k + 0.5) * pitch;
    if (!b.clear(mid - slip / 2, mid + slip / 2, 2, reach)) continue;
    b.basin(mid - slip / 2, mid + slip / 2, reach);
    for (const side of [-1, 1]) {
      const s = mid + side * (slip / 2 - 6);
      let q = 6;
      while (q < reach - 14) {
        const roll = rng.next();
        const [name, size] = (
          roll < 0.4 ? ["barge", 44] : roll < 0.7 ? ["trawler", 26] : ["tug", 22]
        ) as [SpotName, number];
        if (q + size > reach - 6) break;
        if (rng.next() < 0.62 * life)
          b.put(name, s, q + size / 2, rng.next() < 0.5 ? "inland" : "sea", 1);
        q += size + rng.range(4, 16);
      }
    }
  }
  // On the piers themselves: a shed, and goods along both sides.
  for (let k = 0; k <= count; k++) {
    const s = 15 + k * pitch;
    const half = (pitch - slip) / 2;
    if (k > 0 && k < count) {
      for (let q = 34; q + 30 < reach + 8; q += 66) b.put("hall", s, q, "inland", 11);
    }
    for (let i = 0; i < 9 * life; i++) {
      const name = (["pallet", "crate", "barrel", "spool", "crate"] as const)[
        rng.int(5)
      ] as SpotName;
      b.put(name, s + (rng.next() < 0.5 ? -1 : 1) * (half - 3), rng.range(4, reach), "along", 1.2);
    }
  }
  for (let s = 40; s < long - 30; s += 72) {
    if (rng.next() < 0.75) b.put("hall", s, reach + 22, "along", 12);
  }
  masts(b, reach + 4, deep, 80);
  gates(b, deep, Math.max(1, Math.round(long / 260)));
}

/** Long sheds along the quay, with trucks at their doors. */
function sheds(b: Berth, deep: number, life: number) {
  const { rng, long } = b;
  b.ground(4, long - 4, 0, deep, PATH.quay);
  b.lines(long / 2, 8, long - 12, 9, SPORT.rails);
  moor(
    b,
    [
      ["barge", 44, 5],
      ["ship", 106, 9],
      ["trawler", 28, 4],
    ],
    life,
  );
  for (let q = 32; q + 16 < deep - 8; q += 58) {
    for (let s = 46; s + 32 < long; s += 68) {
      if (rng.next() < 0.12 || !b.put("hall", s, q, "along", 13)) continue;
      for (let d = -24; d <= 24; d += 8) {
        if (rng.next() < 0.35 * life) b.put("truck", s + d, q + 20, "sea", 2);
      }
    }
    for (let i = 0; i < 14 * life; i++) {
      const name = (["pallet", "crate", "barrel", "spool"] as const)[rng.int(4)] as SpotName;
      b.put(name, rng.range(8, long - 8), q - 14 + rng.range(-3, 2), "along", 1.2);
    }
  }
  masts(b, 20, deep, 90);
  gates(b, deep, 1, false);
}

/** Heaps of coal, ore and gravel in strips, with conveyors and a train. */
function bulk(b: Berth, deep: number, life: number) {
  const { rng, long } = b;
  const kinds: [SpotName, number][] = [
    ["coal", PATH.coal],
    ["ore", PATH.ore],
    ["gravel", PATH.soil],
  ];
  b.ground(4, long - 4, 0, deep, PATH.dirt);
  b.ground(4, long - 4, 0, 30, PATH.quay);
  moor(
    b,
    [
      ["tanker", 126, 10],
      ["barge", 44, 5],
    ],
    life * 1.2,
  );
  b.put("gantry", long * 0.32, 12, "sea", 12);
  b.put("gantry", long * 0.68, 12, "sea", 12);
  const back = deep > 122 ? railway(b, deep, 3, life) : 12;
  let k = rng.int(3);
  for (let q = 48; q + 16 < deep - back; q += 42) {
    const [name, dust] = kinds[k++ % 3] as [SpotName, number];
    b.ground(14, long - 14, q - 15, q + 15, dust);
    for (let s = 32; s < long - 26; s += 33) if (rng.next() < 0.86) b.put(name, s, q, "along", 14);
    for (let s = 44; s < long - 44; s += 78) b.put("conveyor", s, q + 20, "along", 2);
  }
  gates(b, deep, 1);
}

/** Round tanks inside low walls, and a jetty with a tanker at its head. */
function oil(b: Berth, deep: number, life: number) {
  const { rng, long } = b;
  b.ground(4, long - 4, 0, deep, PATH.lot);
  const mid = long * rng.range(0.4, 0.6);
  const reach = 46;
  if (b.clear(mid - 66, mid + 66, -reach - 30, -4)) {
    b.pier(mid - 4, mid + 4, reach, PATH.quay);
    b.out.deck(
      [
        b.at(mid - 46, -reach - 9),
        b.at(mid + 46, -reach - 9),
        b.at(mid + 46, -reach),
        b.at(mid - 46, -reach),
      ],
      PATH.quay,
    );
    if (rng.next() < life) b.put("tanker", mid, -reach - 21, "along", 1);
    for (const s of [-40, 40]) b.put("mast", mid + s, -reach - 4, "along", 1);
  }
  const cell = 40;
  for (let q = 14; q + cell < deep - 10; q += cell) {
    for (let s = 12; s + cell < long - 8; s += cell) {
      const [cs, cq] = [s + cell / 2, q + cell / 2];
      if (!b.free(cs, cq, 17)) continue;
      const roll = rng.next();
      if (roll < 0.08) continue;
      b.ground(s + 1, s + cell - 1, q + 1, q + cell - 1, PATH.soil);
      b.out.stroke(
        [
          b.at(s + 1, q + 1),
          b.at(s + cell - 1, q + 1),
          b.at(s + cell - 1, q + cell - 1),
          b.at(s + 1, q + cell - 1),
        ],
        true,
        0.6,
        PATH.quay,
      );
      if (roll < 0.62) b.put("bigtank", cs, cq, "along", 15);
      else
        for (const u of [-9, 9]) for (const v of [-9, 9]) b.put("tank", cs + u, cq + v, "along", 6);
    }
  }
  for (let s = 20; s < long - 20; s += 13) if (rng.next() < 0.5) b.put("pipes", s, 9, "along", 2);
  masts(b, 11, deep, 80);
  gates(b, deep, 1);
}

/** A sea of new cars and the ship that brings them. */
function newCars(b: Berth, deep: number, life: number) {
  const { rng, long } = b;
  b.ground(4, long - 4, 0, deep, PATH.lot);
  moor(b, [["ferry", 122, 12]], life * 1.3);
  const tint = rng.range(0.55, 0.95) * Math.min(1, life);
  for (let q = 30; q + 6 < deep - 14; q += 6.4) {
    // Lanes to drive through, one after every four rows.
    if (Math.round((q - 30) / 6.4) % 5 === 4) continue;
    for (let s = 16; s + 9 < long - 12; s += 17) {
      if (Math.floor(s / 17) % 6 === 5) continue;
      if (rng.next() < tint) b.put("newcars", s + 8, q + 3, "along", 3);
    }
  }
  masts(b, 26, deep, 66);
  gates(b, deep, 1);
}

/** A small basin with trawlers, a market hall and places to eat. */
function fish(b: Berth, deep: number, life: number) {
  const { rng, long } = b;
  b.ground(4, long - 4, 0, deep, PATH.quay);
  const reach = clamp(deep * 0.48, 34, 90);
  const [s0, s1] = [26, Math.min(long - 26, 26 + 170)];
  if (b.clear(s0, s1, 2, reach)) {
    b.basin(s0, s1, reach);
    for (let s = s0 + 7; s < s1 - 5; s += 8.5) {
      if (rng.next() < 0.7 * life) b.put("trawler", s, reach - 15, "inland", 1);
    }
    for (let q = 8; q < reach - 34; q += 26) {
      for (const s of [s0 + 6, s1 - 6]) if (rng.next() < 0.6) b.put("trawler", s, q + 12, "sea", 1);
    }
  }
  for (let s = 60; s + 30 < long; s += 70) b.put("hall", s, reach + 24, "along", 13);
  for (let s = 20; s < long - 14; s += 7) {
    const roll = rng.next();
    if (roll < 0.34) b.put("crate", s, reach + 6, "along", 1);
    else if (roll < 0.5) b.put("stall", s, reach + 7, "along", 1.6);
    else if (roll < 0.6) b.put("trash", s, reach + 6, "along", 1);
  }
  const back = reach + 48;
  for (let s = 30; s < long - 20 && back < deep - 10; s += 44) {
    if (!b.put("kiosk", s, back, "inland", 3)) continue;
    for (let i = 0; i < 5; i++) {
      const [u, v] = [s + rng.range(-10, 10), back + rng.range(5, 12)];
      if (b.put("table", u, v, "along", 1.4)) b.put("parasol", u, v, "along", 1);
    }
  }
  masts(b, reach + 12, deep, 80);
  b.border([long * 0.3, long * 0.75], false);
}

/** A dry dock with a hull in it, a portal crane over it, and halls full of sparks. */
function shipyard(b: Berth, deep: number, life: number) {
  const { rng, long } = b;
  b.ground(4, long - 4, 0, deep, PATH.quay);
  const reach = Math.min(deep - 34, 132);
  const docks = long > 330 ? 2 : 1;
  for (let k = 0; k < docks; k++) {
    const mid = 48 + k * 96;
    if (!b.clear(mid - 14, mid + 14, 2, reach)) continue;
    b.basin(mid - 14, mid + 14, reach);
    if (reach > 118 && rng.next() < life) b.put("ship", mid, reach / 2 + 8, "inland", 1);
    else if (rng.next() < life) b.put("barge", mid, reach / 2, "inland", 1);
    b.put("goliath", mid, reach * rng.range(0.3, 0.7), "inland", 6);
  }
  const from = 48 + (docks - 1) * 96 + 44;
  for (let s = from + 32; s + 32 < long; s += 68) {
    for (let q = 30; q + 16 < deep - 8; q += 36) b.put("hall", s, q, "along", 13);
  }
  for (let i = 0; i < 40 * life; i++) {
    const name = (["pipes", "pallet", "barrel", "spool", "crate"] as const)[rng.int(5)] as SpotName;
    b.put(
      name,
      rng.range(8, long - 8),
      rng.range(6, deep - 8),
      rng.next() < 0.5 ? "along" : "inland",
      2.4,
    );
  }
  b.put("crane", 48 + 28, reach * 0.4, "along", 3);
  masts(b, 16, deep, 84);
  gates(b, deep, 1, false);
}

function scrapyard(b: Berth, deep: number, life: number) {
  const { rng, long } = b;
  b.ground(4, long - 4, 0, deep, PATH.dirt);
  b.ground(4, long - 4, 0, 14, PATH.quay);
  moor(b, [["barge", 44, 5]], life);
  for (let q = 30; q + 12 < deep - 12; q += 34) {
    for (let s = 24; s < long - 20; s += 32) {
      const roll = rng.next();
      if (roll < 0.62) b.put("scrap", s, q, "along", 12);
      else {
        for (let i = 0; i < 8 * life; i++) {
          b.put("wreck", s + rng.range(-13, 13), q + rng.range(-11, 11), "along", 2.4);
        }
      }
    }
  }
  b.put("digger", long * 0.4, 18, "sea", 3);
  b.put("digger", long * 0.7, 20, "along", 3);
  gates(b, deep, 1);
}

/** The clean end of the port: a white ship, a glass hall, taxis and palms. */
function cruise(b: Berth, deep: number, life: number) {
  const { rng, long } = b;
  b.ground(4, long - 4, 0, deep, PATH.paved);
  if (b.clear(20, 206, -32, -4) && rng.next() < life * 1.4) b.put("cruiser", 112, -17, "along", 1);
  for (let s = 60; s + 30 < Math.min(long, 260); s += 66) b.put("hall", s, 26, "along", 13);
  for (let s = 10; s < long - 6; s += 12) {
    b.put(rng.next() < 0.6 ? "palm" : "planter", s, 46, "along", 1.6);
    if (rng.next() < 0.3) b.put("bench", s + 5, 8, "along", 1);
  }
  const rows = clamp(Math.floor((deep - 66) / PARKING.row), 0, 5);
  if (rows > 0) {
    const [s0, wide] = [18, Math.floor((long - 44) / PARKING.wide) * PARKING.wide];
    const deepPark = rows * PARKING.row;
    b.ground(s0 - 4, s0 + wide + 4, 52, 56 + deepPark, PATH.lot);
    b.lines(s0 + wide / 2, 54 + deepPark / 2, wide, deepPark, SPORT.parking);
    for (let r = 0; r < rows; r++) {
      for (let s = s0 + PARKING.wide / 2; s < s0 + wide; s += PARKING.wide) {
        for (const q of [PARKING.place / 2, PARKING.row - PARKING.place / 2]) {
          if (rng.next() < 0.5) b.put("car", s, 54 + r * PARKING.row + q, "inland", 1);
        }
      }
    }
  }
  masts(b, 50, deep, 70);
  b.border([long * 0.25, long * 0.7], false);
}

/** Two arms of rock that keep the waves out, with a light at each end. */
function breakwaters(out: Extras, coast: Coast, taken: Taken, land: Land, rng: Rng) {
  const n = coast.shoreKind.length;
  const isQuay = (i: number) => coast.shoreKind[(i + n) % n] === SHORE.quay;
  const at = (i: number): Point => [
    coast.shore[((i + n) % n) * 2] as number,
    coast.shore[((i + n) % n) * 2 + 1] as number,
  ];
  for (let i = 0; i < n; i++) {
    for (const way of [1, -1]) {
      // The first point of the harbour, coming from this side.
      if (!isQuay(i) || isQuay(i - way)) continue;
      const [x, y] = at(i - way * 2);
      let across = 0;
      while (across < n && isQuay(i + way * across)) across++;
      const [ex, ey] = at(i + way * (across - 1));
      const mouth = Math.sqrt((ex - x) * (ex - x) + (ey - y) * (ey - y));
      // A small harbour has no room for them.
      if (mouth < 700) continue;
      const long = clamp(mouth * rng.range(0.2, 0.3), 90, 420);
      // Out to sea first, then round towards the other arm.
      const far = Math.sqrt((x - coast.x) * (x - coast.x) + (y - coast.y) * (y - coast.y)) || 1;
      const [ox, oy] = [(x - coast.x) / far, (y - coast.y) / far];
      const [mx, my] = [(ex - x) / (mouth || 1), (ey - y) / (mouth || 1)];
      const line: Point[] = [];
      let [px, py] = [x - ox * 10, y - oy * 10];
      for (let d = 0; d <= long; d += 12) {
        if (!taken.free(px, py, 34) || (d > 40 && land.at(px, py))) break;
        line.push([px, py]);
        const turnIn = Math.min(1, d / long) * 0.85;
        const [vx, vy] = [ox * (1 - turnIn) + mx * turnIn, oy * (1 - turnIn) + my * turnIn];
        const v = Math.sqrt(vx * vx + vy * vy) || 1;
        px += (vx / v) * 12 + rng.range(-1, 1);
        py += (vy / v) * 12 + rng.range(-1, 1);
      }
      if (line.length < 6) continue;
      for (const [bx, by] of line) taken.add(bx, by, 12);
      out.stroke(line, false, 6.5, PATH.rock);
      out.stroke(line, false, 1.8, PATH.quay);
      const [tx, ty] = line[line.length - 1] as Point;
      out.spot(SPOT.beacon, tx, ty);
    }
  }
}
