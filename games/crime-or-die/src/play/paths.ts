/**
 * What changed on the lands beside the city: where somebody cut their way through, and what is gone there. It is kept for each piece of a
 * land by itself (`SQUARE` in `map/land.ts`), so whoever comes near gets only that. The city has one list for all of it: `log` in
 * `room/city.ts`.
 *
 * **Who makes something that cuts calls `town.paths.cut(x, y, wide)` in every step,** and asks `town.paths.isCut(x, y)`. On the owner's device and on a
 * page alike: a page cuts at once, and tells the owner's device by itself. How it goes to the others: `room/pathnews.ts`.
 *
 * Nothing grows back here. Overnight there is a new town, and then nothing is cut any more.
 */
import { SQUARE } from "../map/land";
import type { Lands } from "../map/lands";
import { squareKey } from "../map/num";

/** For every so many metres one yes or no: cut, or not. */
export const DOT = 2;
/** Metres: nothing cuts wider than that in one go, a bulldozer neither. The owner's device refuses a page that says so. */
export const WIDEST = 12;
/** So many of them on one side of a piece, and in all of it. */
const SIDE = SQUARE / DOT;
export const DOTS = SIDE * SIDE;

/** Something small that is gone: its name, and where it stood. */
type Lost = readonly [name: string, x: number, y: number];
/** What goes round by itself, such as a ship. It can be close to a land when somebody takes it, and everybody has to know, however far away. */
const SAILS = /^(?:back:)?(?:ferry|field|yard):/;

/** What changed in one piece of a land, in the order in which it went. So who knows how much they heard knows what is new. */
export class Patch {
  /** The dots that are cut: row after row, from the corner with the lowest x and y. */
  readonly dots: number[] = [];
  readonly lost: Lost[] = [];
  /** When somebody last cut in it: the `stamp` of all paths at that moment. */
  last = 0;
  private readonly bits = new Uint8Array(DOTS / 8);
  constructor(
    /** The name of the land, and which piece of it: see `Square` in `map/land.ts`. */
    readonly land: string,
    readonly i: number,
    readonly j: number,
  ) {}

  has(dot: number): boolean {
    return (((this.bits[dot >> 3] as number) >> (dot & 7)) & 1) === 1;
  }
  /** Metres from the corner of the piece to the middle of a dot. */
  middleOf(dot: number): [x: number, y: number] {
    return [((dot % SIDE) + 0.5) * DOT, (Math.floor(dot / SIDE) + 0.5) * DOT];
  }
  /** Whether it was not cut yet. */
  add(dot: number): boolean {
    if (this.has(dot)) return false;
    this.bits[dot >> 3] = (this.bits[dot >> 3] as number) | (1 << (dot & 7));
    this.dots.push(dot);
    return true;
  }
}

export class Paths {
  /** By the name of the land, and then by piece. */
  private readonly all = new Map<string, Map<number, Patch>>();
  /** Hears of every cut that took something away. */
  onCut: ((x: number, y: number, wide: number) => void) | null = null;
  /** Another number whenever something is cut or whole again, for who draws it. */
  stamp = 0;
  /** How often all of it was whole again. */
  clears = 0;

  constructor(private readonly lands: Lands) {}

  /** Cuts what grows round that spot, so many metres wide, `WIDEST` at most. Gives whether anything there was not cut yet. In the city there is nothing to cut. */
  cut(x: number, y: number, much: number): boolean {
    const known = this.lands.at(x, y);
    if (!known) return false;
    const wide = Math.min(WIDEST, much);
    const { key, middle } = known.land;
    const [px, py, r] = [x - middle.x, y - middle.y, wide / 2];
    const [oi, oj] = [Math.floor(px / DOT), Math.floor(py / DOT)];
    let isNew = false;
    for (let j = Math.floor((py - r) / DOT); j <= Math.floor((py + r) / DOT); j++) {
      for (let i = Math.floor((px - r) / DOT); i <= Math.floor((px + r) / DOT); i++) {
        const [dx, dy] = [(i + 0.5) * DOT - px, (j + 0.5) * DOT - py];
        // The dot they stand on goes too, however narrow it is: or a path could have gaps.
        if (dx * dx + dy * dy > r * r && (i !== oi || j !== oj)) continue;
        const patch = this.patch(key, Math.floor(i / SIDE), Math.floor(j / SIDE));
        if (!patch.add((j - patch.j * SIDE) * SIDE + i - patch.i * SIDE)) continue;
        patch.last = this.stamp + 1;
        isNew = true;
      }
    }
    if (!isNew) return false;
    this.stamp++;
    this.onCut?.(x, y, wide);
    return true;
  }
  /** Dots of a piece that somebody else cut. */
  grow(land: string, i: number, j: number, dots: readonly number[]) {
    const patch = this.patch(land, i, j);
    for (const dot of dots) if (patch.add(dot)) patch.last = ++this.stamp;
  }
  isCut(x: number, y: number): boolean {
    const known = this.lands.at(x, y);
    const own = known && this.all.get(known.land.key);
    if (!own) return false;
    const { middle } = known.land;
    const [i, j] = [Math.floor((x - middle.x) / DOT), Math.floor((y - middle.y) / DOT)];
    const patch = own.get(squareKey(Math.floor(i / SIDE), Math.floor(j / SIDE)));
    return patch?.has((j - patch.j * SIDE) * SIDE + i - patch.i * SIDE) ?? false;
  }

  /** Something small is gone. Gives whether that stood on a land: what goes in the city is not kept here. */
  lose(name: string, x: number, y: number): boolean {
    const known = SAILS.test(name) ? null : this.lands.at(x, y);
    if (!known) return false;
    const { key, middle } = known.land;
    const cell = (v: number) => Math.floor(v / SQUARE);
    this.patch(key, cell(x - middle.x), cell(y - middle.y)).lost.push([name, x, y]);
    return true;
  }

  /** The one for that piece. A new one when nothing changed there yet. */
  patch(land: string, i: number, j: number): Patch {
    let own = this.all.get(land);
    if (!own) {
      own = new Map();
      this.all.set(land, own);
    }
    const at = squareKey(i, j);
    let patch = own.get(at);
    if (!patch) {
      patch = new Patch(land, i, j);
      own.set(at, patch);
    }
    return patch;
  }
  /** Every piece where something changed. */
  *patches(): Generator<Patch> {
    for (const own of this.all.values()) yield* own.values();
  }
  /** Those of the land at that spot that lie within so many metres of it, the closest first. */
  near(x: number, y: number, far: number): Patch[] {
    const known = this.lands.at(x, y);
    const own = known && this.all.get(known.land.key);
    if (!own) return [];
    const { middle } = known.land;
    const [px, py] = [x - middle.x, y - middle.y];
    const cell = (v: number) => Math.floor(v / SQUARE);
    /** Metres from there to the piece, along one side. */
    const off = (v: number, n: number) => Math.max(0, n * SQUARE - v, v - (n + 1) * SQUARE);
    const out: { patch: Patch; far: number }[] = [];
    for (let j = cell(py - far); j <= cell(py + far); j++) {
      for (let i = cell(px - far); i <= cell(px + far); i++) {
        const patch = own.get(squareKey(i, j));
        const d = patch ? Math.hypot(off(px, i), off(py, j)) : Number.POSITIVE_INFINITY;
        if (patch && d <= far) out.push({ patch, far: d });
      }
    }
    return out.sort((a, b) => a.far - b.far).map((o) => o.patch);
  }

  /** Those in a part of the world, and where in the world the corner of each is. */
  patchesIn({ x0, y0, x1, y1 }: { x0: number; y0: number; x1: number; y1: number }) {
    const known = this.lands.at((x0 + x1) / 2, (y0 + y1) / 2);
    const own = known && this.all.get(known.land.key);
    const out: { patch: Patch; x: number; y: number }[] = [];
    if (!own) return out;
    const { middle } = known.land;
    const cell = (v: number) => Math.floor(v / SQUARE);
    for (let j = cell(y0 - middle.y); j <= cell(y1 - middle.y); j++) {
      for (let i = cell(x0 - middle.x); i <= cell(x1 - middle.x); i++) {
        const patch = own.get(squareKey(i, j));
        if (patch) out.push({ patch, x: middle.x + i * SQUARE, y: middle.y + j * SQUARE });
      }
    }
    return out;
  }

  /** Nothing is cut or gone any more. */
  clear() {
    if (this.all.size === 0) return;
    this.all.clear();
    this.clears++;
    this.stamp++;
  }
}
