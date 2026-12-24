/**
 * The small map at the top of the screen: streets, water, parks and bridges round a spot, north at the top. The city
 * is drawn in squares that stay, one at most in every picture, so a phone never waits for it.
 */
import { type City, type Island, PARK, PATH, ROAD, WATER, WATER_STRIDE } from "../map/index";
import { ZONE_COLOURS } from "./art";
import type { Colour } from "./solids";

type PolySet = Island["blocks"];

/** Metres along one side of a square, and pixels for every metre in it. */
const [SQUARE, SHARP] = [512, 0.5];
/** So many squares stay. A screen never shows more than four. */
const KEEP = 16;

const INK = {
  sea: "#16264a",
  shore: "#4b5a4c",
  street: "#8d88a6",
  main: "#d9d3e6",
  river: "#2a4c86",
  park: "#2c5a3f",
};
/** What kind of park a lot can be without being green on the map. */
const BARE = new Set<number>([PARK.none, PARK.landmark]);
const GREEN = new Set<number>([PATH.grass, PATH.clearing]);

const css = ([r, g, b]: readonly number[], k = 1) =>
  `rgb(${Math.round((r as number) * k)} ${Math.round((g as number) * k)} ${Math.round((b as number) * k)})`;
/** The colours of the zones, dark enough to see the streets between them. */
const ZONES = ZONE_COLOURS.map(([r, g, b]) =>
  css([26 + r * 62, 20 + g * 56, 40 + b * 58] as const),
);

/** Something to point out. Out of sight it stays at the edge, on the side where it is. */
export interface Mark {
  x: number;
  y: number;
  colour: Colour;
  /** A dot for a player, a cross for who needs help, and a ring for a place. */
  kind: "dot" | "cross" | "ring";
}

/** x0, y0, x1, y1 of every polygon of a set. */
function boxesOf({ start, xy }: PolySet): Float32Array {
  const out = new Float32Array((start.length - 1) * 4);
  for (let i = 0; i + 1 < start.length; i++) {
    let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
    for (let k = start[i] as number; k < (start[i + 1] as number); k++) {
      const [x, y] = [xy[k * 2] as number, xy[k * 2 + 1] as number];
      [x0, y0] = [Math.min(x0, x), Math.min(y0, y)];
      [x1, y1] = [Math.max(x1, x), Math.max(y1, y)];
    }
    out.set([x0, y0, x1, y1], i * 4);
  }
  return out;
}

export class Minimap {
  private readonly squares = new Map<string, HTMLCanvasElement>();
  private readonly boxes = new Map<PolySet, Float32Array>();
  constructor(private readonly city: City) {}

  /**
   * One picture on a canvas of `wide` by `high` pixels. `metres`: how many of them fit from left to right. `dir`:
   * which way who plays looks.
   */
  draw(
    c: CanvasRenderingContext2D,
    [wide, high]: readonly [number, number],
    at: { x: number; y: number; dir: number },
    metres: number,
    marks: readonly Mark[],
  ) {
    const k = wide / metres;
    const [left, top] = [at.x - metres / 2, at.y - high / k / 2];
    c.imageSmoothingEnabled = false;
    c.fillStyle = INK.sea;
    c.fillRect(0, 0, wide, high);
    let made = false;
    for (let i = Math.floor(left / SQUARE); i * SQUARE < left + metres; i++) {
      for (let j = Math.floor(top / SQUARE); j * SQUARE < top + high / k; j++) {
        const key = `${i} ${j}`;
        let square = this.squares.get(key);
        if (!square && !made) {
          made = true;
          square = this.make(i * SQUARE, j * SQUARE);
          this.squares.set(key, square);
          const [oldest] = this.squares.keys();
          if (this.squares.size > KEEP && oldest !== undefined) this.squares.delete(oldest);
        }
        if (!square) continue;
        // Whole pixels, or a line of sea shows between two squares.
        const [x, y] = [Math.round((i * SQUARE - left) * k), Math.round((j * SQUARE - top) * k)];
        const [x1, y1] = [
          Math.round(((i + 1) * SQUARE - left) * k),
          Math.round(((j + 1) * SQUARE - top) * k),
        ];
        c.drawImage(square, x, y, x1 - x, y1 - y);
      }
    }
    for (const m of marks) this.mark(c, wide, high, (m.x - left) * k, (m.y - top) * k, m);
    // Whoever plays: an arrow in the middle.
    c.save();
    c.translate(wide / 2, high / 2);
    c.rotate(at.dir);
    c.beginPath();
    c.moveTo(7, 0);
    c.lineTo(-5, 5);
    c.lineTo(-3, 0);
    c.lineTo(-5, -5);
    c.closePath();
    c.lineWidth = 3;
    c.strokeStyle = "#17101f";
    c.stroke();
    c.fillStyle = "#ffe14d";
    c.fill();
    c.restore();
  }

  private mark(
    c: CanvasRenderingContext2D,
    wide: number,
    high: number,
    px: number,
    py: number,
    { colour, kind }: Mark,
  ) {
    // On the way there from the middle, so at the edge it still says which way.
    const [dx, dy] = [px - wide / 2, py - high / 2];
    const out = Math.max(Math.abs(dx) / (wide / 2 - 6), Math.abs(dy) / (high / 2 - 6), 1);
    const [x, y] = [wide / 2 + dx / out, high / 2 + dy / out];
    c.fillStyle = "#17101f";
    if (kind === "cross") {
      c.fillRect(x - 6, y - 3, 12, 6);
      c.fillRect(x - 3, y - 6, 6, 12);
      c.fillStyle = css(colour);
      c.fillRect(x - 5, y - 2, 10, 4);
      c.fillRect(x - 2, y - 5, 4, 10);
      return;
    }
    c.beginPath();
    c.arc(x, y, 5, 0, 7);
    c.fill();
    c.beginPath();
    c.arc(x, y, 3.6, 0, 7);
    c.fillStyle = css(colour);
    c.fill();
    if (kind === "dot") return;
    c.beginPath();
    c.arc(x, y, 1.6, 0, 7);
    c.fillStyle = "#17101f";
    c.fill();
  }

  /** The square of the city that begins at this corner. */
  private make(x0: number, y0: number): HTMLCanvasElement {
    const el = document.createElement("canvas");
    el.width = SQUARE * SHARP;
    el.height = SQUARE * SHARP;
    const c = el.getContext("2d");
    if (!c) return el;
    c.fillStyle = INK.sea;
    c.fillRect(0, 0, el.width, el.height);
    c.setTransform(SHARP, 0, 0, SHARP, -x0 * SHARP, -y0 * SHARP);
    c.lineJoin = "round";
    c.lineCap = "round";
    const near = (x: number, y: number, more: number) =>
      x > x0 - more && x < x0 + SQUARE + more && y > y0 - more && y < y0 + SQUARE + more;
    for (const island of this.city.islands) this.island(c, island, x0, y0, near);
    const { widths } = this.city;
    c.strokeStyle = INK.main;
    for (const { line, road } of this.city.bridges) {
      c.lineWidth = widths[road] ?? 12;
      follow(c, line, 3);
      c.stroke();
    }
    return el;
  }

  private island(
    c: CanvasRenderingContext2D,
    island: Island,
    x0: number,
    y0: number,
    near: (x: number, y: number, more: number) => boolean,
  ) {
    const { shore, city, blocks, lots, lotPark, paths, shorePaths, waters, crossings } = island;
    const fill = (xy: Float32Array, colour: string) => {
      follow(c, xy, 2);
      c.fillStyle = colour;
      c.fill();
    };
    fill(shore, INK.shore);
    // Whatever is city and not a block is road.
    fill(city, INK.street);
    this.fill(c, blocks, x0, y0, (i) => ZONES[blocks.kind[i] as number] ?? null);
    this.fill(c, lots, x0, y0, (i) => (BARE.has(lotPark[i] as number) ? null : INK.park));
    this.fill(c, paths, x0, y0, (i) => {
      const kind = paths.kind[i] as number;
      if (WATER.includes(kind)) return kind === PATH.basin ? INK.sea : INK.river;
      return i < shorePaths && GREEN.has(kind) ? INK.park : null;
    });
    for (const w of waters) {
      c.strokeStyle = w.kind === "river" ? INK.river : "#6b6880";
      for (let i = 0; i + WATER_STRIDE < w.line.length; i += WATER_STRIDE) {
        const [ax, ay, half] = w.line.subarray(i, i + 3) as unknown as [number, number, number];
        const [bx, by] = w.line.subarray(i + WATER_STRIDE) as unknown as [number, number];
        if (!near(ax, ay, 80) && !near(bx, by, 80)) continue;
        c.lineWidth = half * 2;
        c.beginPath();
        c.moveTo(ax, ay);
        c.lineTo(bx, by);
        c.stroke();
      }
    }
    const { widths } = this.city;
    const line = (ax: number, ay: number, bx: number, by: number, wide: number, colour: string) => {
      c.strokeStyle = colour;
      c.lineWidth = wide;
      c.beginPath();
      c.moveTo(ax, ay);
      c.lineTo(bx, by);
      c.stroke();
    };
    for (const { ax, ay, bx, by, road } of crossings) {
      if (near(ax, ay, 80)) line(ax, ay, bx, by, widths[road] ?? 8, INK.street);
    }
    // The main roads stand out, so you find your way by them.
    const { nodes, edges } = island.roads;
    for (let e = 0; e < edges.length; e += 3) {
      const [a, b, road] = [edges[e], edges[e + 1], edges[e + 2]] as [number, number, number];
      if (road === ROAD.street) continue;
      const [ax, ay] = [nodes[a * 2] as number, nodes[a * 2 + 1] as number];
      if (!near(ax, ay, 120)) continue;
      const [bx, by] = [nodes[b * 2] as number, nodes[b * 2 + 1] as number];
      line(ax, ay, bx, by, (widths[road] ?? 12) * 0.62, INK.main);
    }
    c.strokeStyle = "#f3c969";
    for (const { line: deck, half } of island.viaducts) {
      c.lineWidth = half * 1.2;
      follow(c, deck, 3);
      c.stroke();
    }
  }

  /** Every polygon of a set that touches this square, in the colour that `of` says. Null: not that one. */
  private fill(
    c: CanvasRenderingContext2D,
    set: PolySet,
    x0: number,
    y0: number,
    of: (i: number) => string | null,
  ) {
    let boxes = this.boxes.get(set);
    if (!boxes) {
      boxes = boxesOf(set);
      this.boxes.set(set, boxes);
    }
    const [x1, y1] = [x0 + SQUARE, y0 + SQUARE];
    for (let i = 0; i * 4 < boxes.length; i++) {
      const b = i * 4;
      if ((boxes[b] as number) > x1 || (boxes[b + 1] as number) > y1) continue;
      if ((boxes[b + 2] as number) < x0 || (boxes[b + 3] as number) < y0) continue;
      const colour = of(i);
      if (colour === null) continue;
      follow(c, set.xy.subarray((set.start[i] as number) * 2, (set.start[i + 1] as number) * 2), 2);
      c.fillStyle = colour;
      c.fill();
    }
  }
}

/** A line through points that take `stride` numbers each: x, y, and whatever else. */
function follow(c: CanvasRenderingContext2D, xy: Float32Array, stride: number) {
  c.beginPath();
  for (let i = 0; i + 1 < xy.length; i += stride) {
    const [x, y] = [xy[i] as number, xy[i + 1] as number];
    if (i === 0) c.moveTo(x, y);
    else c.lineTo(x, y);
  }
}
