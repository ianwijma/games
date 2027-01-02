/**
 * The city as a flat street map: streets, water, parks, bridges, and from close by the buildings. For the minimap and
 * the big map on the phone. It is drawn in squares that stay, one at most in every picture, so a phone never waits for
 * it. Seen from further away a square is bigger and has less in it.
 */
import { pointAt } from "../map/along";
import { TRAIL, type Trail, trailsIn } from "../map/trails";
import {
  BUILDING,
  BUILDING_STRIDE,
  type City,
  type Island,
  isShorePath,
  PARK,
  PATH,
  ROAD,
  WATER,
  WATER_STRIDE,
} from "../map/types";
import { ZONE_COLOURS } from "./surfaces";

type PolySet = Island["blocks"];

/** Pixels along one side of a square, and metres along it from the closest by. Every next level is twice as wide. */
const [PIXELS, CLOSEST, LEVELS] = [256, 128, 8];
/**
 * So many squares stay, and every one that was used in the last pictures. A whole screen of the big map takes twenty to sixty on a phone, and
 * more on a big screen. The small map uses the same ones, so they both count.
 */
const [KEEP, RECENT] = [64, 30];
/** From so many pixels for a metre on, buildings are worth drawing. */
const BUILT = 0.9;

export const INK = {
  sea: "#16264a",
  shore: "#4b5a4c",
  street: "#8d88a6",
  main: "#d9d3e6",
  river: "#2a4c86",
  park: "#2c5a3f",
  trail: "#d3a873",
  deck: "#f3c969",
  pier: "#a8805a",
  quay: "#67637a",
  fairway: "#4a8a50",
  sand: "#c9b88a",
};
/** What kind of park a lot can be without being green on the map. */
const BARE = new Set<number>([PARK.none, PARK.landmark]);
const GREEN = new Set<number>([PATH.grass, PATH.clearing]);
/** The holes of a golf course, so you see on the map what that big green piece is. */
const MOWN = new Set<number>([PATH.green, PATH.fairway, PATH.stripe]);

const css = ([r, g, b]: readonly number[]) =>
  `rgb(${Math.round(r as number)} ${Math.round(g as number)} ${Math.round(b as number)})`;
/** The colours of the zones, dark enough to see the streets between them, and of what stands there. */
const zones = (from: number, k: number) =>
  ZONE_COLOURS.map(([r, g, b]) =>
    css([from + r * 62 * k, from - 6 + g * 56 * k, from + 14 + b * 58 * k]),
  );
const [ZONES, HOUSES] = [zones(26, 1), zones(44, 1.5)];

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
/** A line through points that take `stride` numbers each: x, y, and whatever else. */
export function follow(c: CanvasRenderingContext2D, xy: Float32Array, stride: number) {
  c.beginPath();
  for (let i = 0; i + 1 < xy.length; i += stride) {
    const [x, y] = [xy[i] as number, xy[i + 1] as number];
    if (i === 0) c.moveTo(x, y);
    else c.lineTo(x, y);
  }
}

/** The middle of a dirt road without its ends: those lie on the street that it comes out on. */
function shortened({ line, long, cuts: [first, last] }: Trail): Float32Array {
  const [from, till] = [first?.land[1] ?? 0, long - (last?.land[1] ?? 0)];
  const out = pointAt(line, from).slice(0, 2);
  let run = 0;
  for (let i = 2; i + 1 < line.length; i += 2) {
    const [x, y] = [line[i] as number, line[i + 1] as number];
    run += Math.hypot(x - (line[i - 2] as number), y - (line[i - 1] as number));
    if (run > from && run < till) out.push(x, y);
  }
  out.push(...pointAt(line, till).slice(0, 2));
  return Float32Array.from(out);
}

/** The part of the map a square shows, and how many pixels a metre is in it. */
interface Part {
  x0: number;
  y0: number;
  side: number;
  sharp: number;
}
const near = ({ x0, y0, side }: Part, x: number, y: number, more: number) =>
  x > x0 - more && x < x0 + side + more && y > y0 - more && y < y0 + side + more;

export class Squares {
  /** The one that was used last is at the end. `used`: in which picture that was. */
  private readonly kept = new Map<string, { square: HTMLCanvasElement; used: number }>();
  private pictures = 0;
  private readonly boxes = new Map<PolySet, Float32Array>();
  constructor(readonly city: City) {}

  /**
   * Fills a canvas of `wide` by `high` pixels with the map. `left`, `top`: the corner of it on the map, and `k`: pixels
   * for every metre. True when a square is still missing: then the next picture has more.
   */
  paint(
    c: CanvasRenderingContext2D,
    [wide, high]: readonly [number, number],
    left: number,
    top: number,
    k: number,
  ): boolean {
    this.pictures++;
    c.fillStyle = INK.sea;
    c.fillRect(0, 0, wide, high);
    // The first level that is sharp enough. A bit less than that nobody sees.
    let level = 0;
    while (level < LEVELS - 1 && PIXELS / (CLOSEST * 2 ** (level + 1)) > k * 0.8) level++;
    const side = CLOSEST * 2 ** level;
    // First a rough one of the whole view, so there is never an empty spot while the sharp ones are made.
    let [made, missing] = [this.rough(level, left, top, wide / k, high / k), false];
    for (let i = Math.floor(left / side); i * side < left + wide / k; i++) {
      for (let j = Math.floor(top / side); j * side < top + high / k; j++) {
        // Whole pixels, or a line of sea shows between two squares.
        const [x, y] = [Math.round((i * side - left) * k), Math.round((j * side - top) * k)];
        const [x1, y1] = [
          Math.round(((i + 1) * side - left) * k),
          Math.round(((j + 1) * side - top) * k),
        ];
        const key = `${level} ${i} ${j}`;
        let square = this.find(key);
        if (!square && !made) {
          made = true;
          square = this.make({ x0: i * side, y0: j * side, side, sharp: PIXELS / side });
          this.keep(key, square);
        }
        if (square) c.drawImage(square, x, y, x1 - x, y1 - y);
        else {
          missing = true;
          this.blurred(c, level, i, j, x, y, x1 - x, y1 - y);
        }
      }
    }
    return missing;
  }
  /** Makes one square of a few levels further away that this view still needs. True when it made one. */
  private rough(level: number, left: number, top: number, wide: number, high: number): boolean {
    const up = Math.min(LEVELS - 1, level + 3);
    if (up === level) return false;
    const side = CLOSEST * 2 ** up;
    for (let i = Math.floor(left / side); i * side < left + wide; i++) {
      for (let j = Math.floor(top / side); j * side < top + high; j++) {
        const key = `${up} ${i} ${j}`;
        if (this.find(key)) continue;
        this.keep(key, this.make({ x0: i * side, y0: j * side, side, sharp: PIXELS / side }));
        return true;
      }
    }
    return false;
  }
  /** That square, when it is there. It is used now, so it goes behind all others. */
  private find(key: string): HTMLCanvasElement | null {
    const own = this.kept.get(key);
    if (!own) return null;
    this.kept.delete(key);
    this.kept.set(key, own);
    own.used = this.pictures;
    return own.square;
  }
  private keep(key: string, square: HTMLCanvasElement) {
    this.kept.set(key, { square, used: this.pictures });
    for (const [oldest, { used }] of this.kept) {
      // One that is on a screen never goes for another: then that one is missing in the next picture, and the map would never be done.
      if (this.kept.size <= KEEP || used > this.pictures - RECENT) break;
      this.kept.delete(oldest);
    }
  }
  /** Until a square is there: the same spot out of one from further away. */
  private blurred(
    c: CanvasRenderingContext2D,
    level: number,
    i: number,
    j: number,
    x: number,
    y: number,
    wide: number,
    high: number,
  ) {
    for (let up = 1; level + up < LEVELS; up++) {
      const times = 2 ** up;
      const [a, b] = [Math.floor(i / times), Math.floor(j / times)];
      const square = this.find(`${level + up} ${a} ${b}`);
      if (!square) continue;
      const size = PIXELS / times;
      const [sx, sy] = [(i - a * times) * size, (j - b * times) * size];
      c.drawImage(square, sx, sy, size, size, x, y, wide, high);
      return;
    }
  }

  private make(part: Part): HTMLCanvasElement {
    const el = document.createElement("canvas");
    [el.width, el.height] = [PIXELS, PIXELS];
    const c = el.getContext("2d");
    if (!c) return el;
    const { x0, y0, sharp } = part;
    c.fillStyle = INK.sea;
    c.fillRect(0, 0, PIXELS, PIXELS);
    c.setTransform(sharp, 0, 0, sharp, -x0 * sharp, -y0 * sharp);
    c.lineJoin = "round";
    c.lineCap = "round";
    for (const island of this.city.islands) this.island(c, island, part);
    const { widths } = this.city;
    c.strokeStyle = INK.main;
    for (const { line, road } of this.city.bridges) {
      c.lineWidth = Math.max(widths[road] ?? 12, 1.4 / sharp);
      follow(c, line, 3);
      c.stroke();
    }
    return el;
  }

  private island(c: CanvasRenderingContext2D, island: Island, part: Part) {
    const { shore, city, blocks, lots, lotPark, paths, shorePaths, waters, crossings } = island;
    const { sharp } = part;
    const fill = (xy: Float32Array, colour: string) => {
      follow(c, xy, 2);
      c.fillStyle = colour;
      c.fill();
    };
    fill(shore, INK.shore);
    // Whatever is city and not a block is road.
    fill(city, INK.street);
    this.fill(c, blocks, part, (i) => ZONES[blocks.kind[i] as number] ?? null);
    this.fill(c, lots, part, (i) => (BARE.has(lotPark[i] as number) ? null : INK.park));
    this.fill(c, paths, part, (i) => {
      const kind = paths.kind[i] as number;
      if (WATER.includes(kind)) return kind === PATH.basin ? INK.sea : INK.river;
      if (MOWN.has(kind)) return INK.fairway;
      if (kind === PATH.bunker) return INK.sand;
      if (!isShorePath(island, i)) return null;
      // Every pier, because that is where the boats are (feedback 291), and all of a harbour that was added to the map.
      if (kind === PATH.planks) return INK.pier;
      if (i >= shorePaths) return kind === PATH.lot ? INK.street : INK.quay;
      return GREEN.has(kind) ? INK.park : null;
    });
    if (sharp >= BUILT) this.houses(c, island, part);
    const line = (ax: number, ay: number, bx: number, by: number, wide: number, colour: string) => {
      c.strokeStyle = colour;
      c.lineWidth = wide;
      c.beginPath();
      c.moveTo(ax, ay);
      c.lineTo(bx, by);
      c.stroke();
    };
    for (const w of waters) {
      const colour = w.kind === "river" ? INK.river : "#6b6880";
      for (let i = 0; i + WATER_STRIDE < w.line.length; i += WATER_STRIDE) {
        const [ax, ay, half] = w.line.subarray(i, i + 3) as unknown as [number, number, number];
        const [bx, by] = w.line.subarray(i + WATER_STRIDE) as unknown as [number, number];
        if (!near(part, ax, ay, 80) && !near(part, bx, by, 80)) continue;
        line(ax, ay, bx, by, half * 2, colour);
      }
    }
    const { widths } = this.city;
    for (const { ax, ay, bx, by, road } of crossings) {
      if (near(part, ax, ay, 80)) line(ax, ay, bx, by, widths[road] ?? 8, INK.street);
    }
    // The main roads stand out, so you find your way by them. From far away they are never thinner than a pixel.
    const { nodes, edges } = island.roads;
    for (let e = 0; e < edges.length; e += 3) {
      const [a, b, road] = [edges[e], edges[e + 1], edges[e + 2]] as [number, number, number];
      if (road === ROAD.street || (road === ROAD.avenue && sharp < 0.06)) continue;
      const [ax, ay] = [nodes[a * 2] as number, nodes[a * 2 + 1] as number];
      if (!near(part, ax, ay, 120)) continue;
      const [bx, by] = [nodes[b * 2] as number, nodes[b * 2 + 1] as number];
      line(ax, ay, bx, by, Math.max((widths[road] ?? 12) * 0.62, 1 / sharp), INK.main);
    }
    // A dirt road is a dashed line through the green. From far away there is nothing to see of it.
    c.lineCap = "butt";
    for (const trail of sharp < 0.06 ? [] : trailsIn(this.city, island).all) {
      const own = shortened(trail);
      const [mx, my] = [own[0] as number, own[1] as number];
      const [nx, ny] = [own[own.length - 2] as number, own[own.length - 1] as number];
      const far = Math.hypot(nx - mx, ny - my) + 80;
      if (!near(part, (mx + nx) / 2, (my + ny) / 2, far)) continue;
      follow(c, own, 2);
      [c.strokeStyle, c.lineWidth] = [INK.park, trail.wide * 2 + 1];
      c.stroke();
      [c.strokeStyle, c.lineWidth] = [INK.trail, Math.max(TRAIL * 1.5, 1.2 / sharp)];
      c.setLineDash([Math.max(16, 4 / sharp), Math.max(12, 3.4 / sharp)]);
      c.stroke();
      c.setLineDash([]);
    }
    // On an island without streets the paths are what you find your way by.
    for (const walk of sharp < 0.03 ? [] : (island.walks ?? [])) {
      follow(c, walk, 2);
      [c.strokeStyle, c.lineWidth] = [INK.trail, Math.max(2.6, 1.3 / sharp)];
      c.setLineDash([Math.max(12, 4 / sharp), Math.max(9, 3 / sharp)]);
      c.stroke();
      c.setLineDash([]);
    }
    c.lineCap = "round";
    c.strokeStyle = INK.deck;
    for (const { line: deck, half } of island.viaducts) {
      c.lineWidth = Math.max(half * 1.2, 1.4 / sharp);
      follow(c, deck, 3);
      c.stroke();
    }
  }

  private houses(c: CanvasRenderingContext2D, { buildings, buildingZone }: Island, part: Part) {
    for (let i = 0; i < buildingZone.length; i++) {
      const at = (k: number) => buildings[i * BUILDING_STRIDE + k] as number;
      const [x, y] = [at(BUILDING.x), at(BUILDING.y)];
      if (!near(part, x, y, 60)) continue;
      const [ux, uy] = [at(BUILDING.ux), at(BUILDING.uy)];
      const [w, d] = [at(BUILDING.width) / 2, at(BUILDING.depth) / 2];
      c.beginPath();
      for (const [a, b] of [
        [-w, -d],
        [w, -d],
        [w, d],
        [-w, d],
      ] as const) {
        c.lineTo(x + ux * a - uy * b, y + uy * a + ux * b);
      }
      c.closePath();
      c.fillStyle = HOUSES[buildingZone[i] as number] ?? INK.street;
      c.fill();
    }
  }

  /** Every polygon of a set that touches this square, in the colour that `of` says. Null: not that one. */
  private fill(
    c: CanvasRenderingContext2D,
    set: PolySet,
    { x0, y0, side, sharp }: Part,
    of: (i: number) => string | null,
  ) {
    let boxes = this.boxes.get(set);
    if (!boxes) {
      boxes = boxesOf(set);
      this.boxes.set(set, boxes);
    }
    const [x1, y1] = [x0 + side, y0 + side];
    for (let i = 0; i * 4 < boxes.length; i++) {
      const b = i * 4;
      const [bx, by] = [boxes[b] as number, boxes[b + 1] as number];
      const [ex, ey] = [boxes[b + 2] as number, boxes[b + 3] as number];
      if (bx > x1 || by > y1 || ex < x0 || ey < y0) continue;
      // Smaller than half a pixel: nobody sees it.
      if (Math.max(ex - bx, ey - by) * sharp < 0.5) continue;
      const colour = of(i);
      if (colour === null) continue;
      follow(c, set.xy.subarray((set.start[i] as number) * 2, (set.start[i + 1] as number) * 2), 2);
      c.fillStyle = colour;
      c.fill();
    }
  }
}
