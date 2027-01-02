/**
 * The whole city on the phone (feedback 134): a street map you drag and zoom as on the page of the map maker, from the
 * street you stand in up to all islands at once. With the lines of trams and trains, names, and everybody who plays.
 */
import type { Leg } from "../map/journey";
import type { City, Label, Transit } from "../map/types";
import { Ferries, type FerryLine } from "../traffic/ferries";
import { areaOn, arrowOn, type Hunt, huntOn, type Mark, markOn, wayOn } from "./minimap";
import type { Squares } from "./squares";
import { drawCrossing, drawJourney, drawTransit } from "./transit-map";

/** Metres from the top of the map to the bottom: with less than this the names of districts are there. */
const DISTRICTS = 5200;
/** Pixels between two names, so they never lie over each other. */
const ROOM = 6;

export interface Pin extends Mark {
  /** What stands beside it. */
  name?: string;
  /** Which friend it is, or which bag with cash. */
  friend?: string;
  bag?: number;
}
/** Pixels from a pin to a finger that still points at it. */
const FINGER = 24;

export class BigMap {
  readonly camera = { x: 0, y: 0, height: 900 };
  /** All land, and a bit of sea round it. */
  readonly bounds: { x0: number; y0: number; x1: number; y1: number };
  private size: readonly [number, number] = [1, 1];
  private readonly labels: Label[];
  /** All lines, and those that are always on the map. */
  private readonly transit: Transit[];
  private readonly lines: Transit[];
  /** The ways of the ferries, one for every line. */
  private readonly ferries: readonly FerryLine["way"][];

  constructor(
    city: City,
    private readonly squares: Squares,
  ) {
    let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
    for (const { shore } of city.islands) {
      for (let i = 0; i + 1 < shore.length; i += 2) {
        const [x, y] = [shore[i] as number, shore[i + 1] as number];
        [x0, y0, x1, y1] = [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x), Math.max(y1, y)];
      }
    }
    for (const { land } of squares.lands ?? []) {
      const { middle, reach } = land;
      [x0, y0] = [Math.min(x0, middle.x - reach), Math.min(y0, middle.y - reach)];
      [x1, y1] = [Math.max(x1, middle.x + reach), Math.max(y1, middle.y + reach)];
    }
    const sea = Math.max(x1 - x0, y1 - y0) * 0.04;
    this.bounds = { x0: x0 - sea, y0: y0 - sea, x1: x1 + sea, y1: y1 + sea };
    // The names of the islands first: they win from those of the districts.
    this.labels = city.islands
      .flatMap((i) => i.labels)
      .sort((a, b) => Number(b.big) - Number(a.big));
    this.ferries = new Ferries(city).lines.map((l) => l.way);
    this.transit = city.islands.map((i) => i.transit);
    // Buses go nearly everywhere, and would hide the streets.
    this.lines = this.transit.map((t) => ({
      ...t,
      lines: t.lines.filter((l) => l.system !== "bus"),
      stops: t.stops.filter((s) => s.system !== "bus"),
    }));
  }

  /** The most metres from top to bottom: then the whole city is on it. */
  get furthest(): number {
    const { x0, y0, x1, y1 } = this.bounds;
    const [wide, high] = this.size;
    return Math.max(y1 - y0, ((x1 - x0) * high) / wide);
  }
  /** The middle of the map never leaves the city. */
  stay() {
    const { camera, bounds } = this;
    camera.height = Math.min(camera.height, this.furthest);
    camera.x = Math.min(bounds.x1, Math.max(bounds.x0, camera.x));
    camera.y = Math.min(bounds.y1, Math.max(bounds.y0, camera.y));
  }
  toMap(px: number, py: number): [number, number] {
    const { camera, size } = this;
    const k = camera.height / size[1];
    return [camera.x + (px - size[0] / 2) * k, camera.y + (py - size[1] / 2) * k];
  }
  toScreen(x: number, y: number): [number, number] {
    const { camera, size } = this;
    const k = size[1] / camera.height;
    return [size[0] / 2 + (x - camera.x) * k, size[1] / 2 + (y - camera.y) * k];
  }
  /** The pin somebody points at. */
  pinAt(px: number, py: number, pins: readonly Pin[]): Pin | null {
    let [best, least] = [null as Pin | null, FINGER];
    for (const p of pins) {
      const [x, y] = this.toScreen(p.x, p.y);
      const far = Math.hypot(x - px, y - py);
      if (far < least) [best, least] = [p, far];
    }
    return best;
  }

  /**
   * One picture. `wide` and `high` are what it takes on the page, and `dense` how many pixels of the canvas are one of
   * those. True when there is more to come.
   */
  draw(
    c: CanvasRenderingContext2D,
    [wide, high]: readonly [number, number],
    dense: number,
    /** Null: nobody is in the city yet. */
    me: { x: number; y: number; dir: number } | null,
    pins: readonly Pin[],
    lines: boolean,
    /** Where to go now, as x and y in pairs, and what comes after that. */
    way: readonly number[] = [],
    later: Leg[] = [],
    /** Where the police look for who plays here. */
    hunt: Hunt | null = null,
    /** Where the cars are that somebody wants, about. */
    areas: readonly Hunt[] = [],
  ): boolean {
    this.size = [wide, high];
    this.stay();
    const { camera } = this;
    const k = high / camera.height;
    const [left, top] = this.toMap(0, 0);
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.imageSmoothingEnabled = true;
    const more = this.squares.paint(c, [wide * dense, high * dense], left, top, k * dense);
    c.setTransform(dense, 0, 0, dense, 0, 0);
    const to = (x: number, y: number) => this.toScreen(x, y);
    for (const a of areas) areaOn(c, ...to(a.x, a.y), a.r * k);
    if (hunt) huntOn(c, ...to(hunt.x, hunt.y), hunt.r * k, 1.5);
    for (const own of lines ? this.ferries : []) drawCrossing(c, own, to);
    if (lines) drawTransit(c, this.lines, to, camera.height);
    if (later.length > 0) drawJourney(c, { from: null, to: null }, later, this.transit, to);
    wayOn(c, way, to, 5);
    // No name lies over whoever plays here.
    const own = me && to(me.x, me.y);
    const taken: [number, number, number, number][] = [];
    if (own) taken.push([own[0] - 11, own[1] - 11, own[0] + 11, own[1] + 11]);
    for (const p of pins) {
      const [x, y] = to(p.x, p.y);
      markOn(c, wide, high, x, y, p);
      if (!p.name || x < 0 || y < 0 || x > wide || y > high) continue;
      this.write(c, p.name, x, y - 17, 14, `rgb(${p.colour.join(" ")})`, taken);
    }
    for (const { text, x: lx, y: ly, big } of this.labels) {
      // From close by you know which island you are on, and from far away districts are too small to name.
      if (big ? camera.height < 1600 : camera.height > DISTRICTS) continue;
      const [x, y] = to(lx, ly);
      if (x < 0 || y < 0 || x > wide || y > high) continue;
      this.write(c, text, x, y, big ? 19 : 13, big ? "#ffd76a" : "#f3ecf7", taken);
    }
    if (me && own) arrowOn(c, own[0], own[1], me.dir, 1.5);
    return more;
  }

  /** A name with a dark edge, unless another one is there already. */
  private write(
    c: CanvasRenderingContext2D,
    text: string,
    x: number,
    y: number,
    size: number,
    colour: string,
    taken: [number, number, number, number][],
  ) {
    c.font = `800 ${size}px system-ui, sans-serif`;
    c.textAlign = "center";
    c.textBaseline = "middle";
    const half = c.measureText(text).width / 2 + ROOM;
    const box = [x - half, y - size / 2 - ROOM, x + half, y + size / 2 + ROOM] as const;
    if (taken.some(([a, b, d, e]) => box[0] < d && box[2] > a && box[1] < e && box[3] > b)) return;
    taken.push([...box]);
    c.lineJoin = "round";
    c.lineWidth = 4;
    c.strokeStyle = "rgb(18 12 28 / 0.9)";
    c.strokeText(text, x, y);
    c.fillStyle = colour;
    c.fillText(text, x, y);
  }
}
