/**
 * Fences, hedges and railings. The map has them as thin strips on the ground. Here each becomes something
 * that stands there: how high, how fast a car has to go to break through, and how long it takes to climb
 * over. The numbers come from docs/crime-or-die/research/36-industry-and-harbour.md, section 5.
 */
import type { FenceKind } from "../drive/fencekind";
import { finish } from "../map/bites";
import { type Finder, finderOf } from "../map/finder";
import { type Poly, polyAt } from "../map/poly";
import type { ZoneName } from "../map/settings";
import { type City, PATH } from "../map/types";
import { entrancesOf, onWay } from "../shops/entrances";
import { Clearways } from "./clearways";

const kind = (
  name: FenceKind["name"],
  high: number,
  half: number,
  breaks: number,
  keeps: number,
  climb: number,
  more: Pick<FenceKind, "heavy" | "sharp"> = {},
): FenceKind => ({ name, high, half, breaks, keeps, climb, ...more });

export const FENCES = {
  picket: kind("picket", 0.9, 0.08, 4, 0.95, 0.5),
  hedge: kind("hedge", 1.2, 0.4, 6, 0.85, 1),
  thick: kind("thick", 2.3, 0.8, 9, 0.5, 0, { heavy: true }),
  boards: kind("boards", 1.8, 0.08, 6, 0.88, 1.4),
  wire: kind("wire", 2, 0.06, 8, 0.8, 1.8),
  barbed: kind("barbed", 2.4, 0.06, 11, 0.7, 3.6, { sharp: true }),
  railing: kind("railing", 1.05, 0.08, 9, 0.75, 0.6),
} as const;

/** One straight piece. It breaks per panel. */
export interface Fence {
  key: string;
  kind: FenceKind;
  x: number;
  y: number;
  dx: number;
  dy: number;
  long: number;
  /** How many panels it has. */
  count: number;
}
/** Metres of one panel, about. */
const PANEL = 3;
const CELL = 60;
/** So many paths of the map in one bite. */
const BITE = 1000;
/** Metres from a fence to a building with a door it can stand before. */
const REACH = 16;
/** Panels between two openings that go too. */
const STUB = 3;

const pathKinds = new Set<number>([PATH.fence, PATH.picket, PATH.hedge, PATH.boards]);

function kindOf(path: number, half: number, zone: ZoneName | null): FenceKind {
  if (path === PATH.hedge) return half > 0.75 ? FENCES.thick : FENCES.hedge;
  // Along a highway or the water, outside every block.
  if (zone === null) return FENCES.railing;
  if (path === PATH.boards) return FENCES.boards;
  if (path === PATH.picket) return zone === "poor-side" ? FENCES.boards : FENCES.picket;
  switch (zone) {
    case "airport":
      return FENCES.barbed;
    case "waterfront":
    case "parks":
    case "leisure-coast":
      return FENCES.railing;
    default:
      return FENCES.wire;
  }
}

type Spot = readonly [number, number];
/** The line a strip of fence stands along. Null: it is no strip but paint, such as the pads in a yard. */
export function standsAlong({
  x,
  y,
}: Poly): { from: Spot; to: Spot; long: number; half: number } | null {
  if (x.length !== 4) return null;
  const p = (k: number): Spot => [x[k] as number, y[k] as number];
  const mid = (a: number, b: number): Spot => [(p(a)[0] + p(b)[0]) / 2, (p(a)[1] + p(b)[1]) / 2];
  const side = (a: number, b: number) => Math.hypot(p(b)[0] - p(a)[0], p(b)[1] - p(a)[1]);
  const [first, second] = [side(0, 1), side(1, 2)];
  const [from, to] = first >= second ? [mid(3, 0), mid(1, 2)] : [mid(0, 1), mid(2, 3)];
  const [long, wide] = [Math.max(first, second), Math.min(first, second)];
  return long < 0.6 || long < wide * 1.5 ? null : { from, to, long, half: wide / 2 };
}

export class Fences {
  readonly all: Fence[] = [];
  private readonly cells = new Map<string, Fence[]>();

  private readonly openings = new Map<Fence, ReadonlySet<number>>();

  /** `lays`: false is only for `inBites`, which puts them up itself. */
  constructor(
    private readonly city: City,
    private readonly finder: Finder = finderOf(city),
    lays = true,
  ) {
    if (lays) finish(this.lays());
  }
  /** The same as `new Fences`, a bit at a time. */
  static *inBites(city: City): Generator<void, Fences> {
    const own = new Fences(city, finderOf(city), false);
    yield* own.lays();
    return own;
  }

  private *lays(): Generator<void> {
    const { city, finder } = this;
    for (const [n, { paths }] of city.islands.entries()) {
      for (let i = 0; i < paths.kind.length; i++) {
        if (i % BITE === 0) yield;
        const path = paths.kind[i] as number;
        if (!pathKinds.has(path)) continue;
        const line = standsAlong(polyAt(paths, i));
        if (!line) continue;
        const { from, to, long, half } = line;
        const middle = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2] as const;
        const zone = finder.blockAt(...middle)?.zone ?? null;
        const f: Fence = {
          key: `fence:${n}:${i}`,
          kind: kindOf(path, half, zone),
          x: from[0],
          y: from[1],
          dx: (to[0] - from[0]) / long,
          dy: (to[1] - from[1]) / long,
          long,
          count: Math.max(1, Math.round(long / PANEL)),
        };
        this.all.push(f);
        // Sorted under every square it runs through.
        const seen = new Set<string>();
        for (let d = 0; d <= long + 20; d += 20) {
          const at = Math.min(d, long);
          const cx = Math.floor((f.x + f.dx * at) / CELL);
          const key = `${cx},${Math.floor((f.y + f.dy * at) / CELL)}`;
          if (seen.has(key)) continue;
          seen.add(key);
          const list = this.cells.get(key);
          if (list) list.push(f);
          else this.cells.set(key, [f]);
        }
      }
    }
  }

  /**
   * The panels that are not there because they would stand before an entrance, on a bridge or on a road. The map draws its fences
   * without knowing the doors: a hedge has one gate for a whole row of shops, and the barrier along a wide
   * road has none at all. Worked out the first time somebody needs it, and the same for everybody.
   */
  open(f: Fence): ReadonlySet<number> {
    const old = this.openings.get(f);
    if (old) return old;
    const open = new Set<number>();
    this.openings.set(f, open);
    const step = f.long / f.count;
    const [ex, ey] = [f.x + f.dx * f.long, f.y + f.dy * f.long];
    const houses = this.finder.housesIn(
      Math.min(f.x, ex) - REACH,
      Math.min(f.y, ey) - REACH,
      Math.max(f.x, ex) + REACH,
      Math.max(f.y, ey) + REACH,
    );
    for (const h of houses) {
      for (const e of entrancesOf(this.city, h)) {
        const near = (e.x - f.x) * f.dx + (e.y - f.y) * f.dy;
        const far = Math.abs((e.y - f.y) * f.dx - (e.x - f.x) * f.dy);
        const more = e.way + e.half + step;
        if (far > more || near < -more || near > f.long + more) continue;
        for (let k = 0; k < f.count; k++) {
          for (let at = k * step; at <= (k + 1) * step && !open.has(k); at += 0.25) {
            if (onWay(e, f.x + f.dx * at, f.y + f.dy * at)) open.add(k);
          }
        }
      }
    }
    // Before a row of shops only stubs would be left, a few metres each.
    let last = -1;
    for (const k of [...open].sort((a, b) => a - b)) {
      if (last >= 0 && k - last - 1 <= STUB) for (let i = last + 1; i < k; i++) open.add(i);
      last = k;
    }
    // Nor does one stand on a bridge or across a road. Beside that all of it stays: it can keep cars out of the water.
    this.ways ??= new Clearways(this.city, this.finder);
    for (let k = 0; k < f.count; k++) {
      const on = (part: number) => {
        const at = (k + part) * step;
        return this.ways?.at(f.x + f.dx * at, f.y + f.dy * at, f.dx, f.dy);
      };
      if (!open.has(k) && [0.12, 0.5, 0.88].some(on)) open.add(k);
    }
    return open;
  }
  private ways: Clearways | null = null;

  /** Every fence that comes near a rectangle. */
  near(x0: number, y0: number, x1: number, y1: number): Set<Fence> {
    const out = new Set<Fence>();
    for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++) {
      for (let j = Math.floor(y0 / CELL); j <= Math.floor(y1 / CELL); j++) {
        for (const f of this.cells.get(`${i},${j}`) ?? []) out.add(f);
      }
    }
    return out;
  }
}

const known = new WeakMap<City, Fences>();
/** The same for who plays and for who draws. */
export const fencesOf = (city: City): Fences => finish(fencesInBites(city));
/** The same, a bit at a time. */
export function* fencesInBites(city: City): Generator<void, Fences> {
  const old = known.get(city);
  if (old) return old;
  const made = yield* Fences.inBites(city);
  // Somebody else can have asked for them in between. All of them look at the same ones.
  const own = known.get(city) ?? made;
  known.set(city, own);
  return own;
}

export const panelKey = (f: Fence, k: number): string => `${f.key}:${k}`;
