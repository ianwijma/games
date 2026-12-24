/**
 * Fences, hedges and railings. The map has them as thin strips on the ground. Here each becomes something
 * that stands there: how high, how fast a car has to go to break through, and how long it takes to climb
 * over. The numbers come from docs/crime-or-die/research/36-industry-and-harbour.md, section 5.
 */
import { type City, type Finder, finderOf, PATH, polyAt, type ZoneName } from "../map/index";

export interface FenceKind {
  name: "picket" | "hedge" | "thick" | "boards" | "wire" | "barbed" | "railing";
  high: number;
  /** Metres to each side of its middle. */
  half: number;
  /** A car goes through from this many metres per second. A heavy one from half of that. */
  breaks: number;
  /** Only something heavy gets through. */
  heavy?: boolean;
  /** What is left of the speed. */
  keeps: number;
  /** Seconds to get over it on foot. 0: nobody can. */
  climb: number;
  /** It cuts whoever climbs it. */
  sharp?: boolean;
}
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

const pathKinds = new Set<number>([PATH.fence, PATH.picket, PATH.hedge]);

function kindOf(path: number, half: number, zone: ZoneName | null): FenceKind {
  if (path === PATH.hedge) return half > 0.75 ? FENCES.thick : FENCES.hedge;
  // Along a highway or the water, outside every block.
  if (zone === null) return FENCES.railing;
  if (path === PATH.picket) return zone === "poor-side" ? FENCES.boards : FENCES.picket;
  switch (zone) {
    case "airport":
      return FENCES.barbed;
    case "suburbs":
    case "rich-side":
      return FENCES.boards;
    case "waterfront":
    case "parks":
    case "leisure-coast":
      return FENCES.railing;
    default:
      return FENCES.wire;
  }
}

export class Fences {
  readonly all: Fence[] = [];
  private readonly cells = new Map<string, Fence[]>();

  constructor(city: City, finder: Finder = finderOf(city)) {
    city.islands.forEach(({ paths }, n) => {
      for (let i = 0; i < paths.kind.length; i++) {
        const path = paths.kind[i] as number;
        if (!pathKinds.has(path)) continue;
        const { x, y } = polyAt(paths, i);
        if (x.length !== 4) continue;
        const p = (k: number): [number, number] => [x[k] as number, y[k] as number];
        const mid = (a: number, b: number): [number, number] => [
          (p(a)[0] + p(b)[0]) / 2,
          (p(a)[1] + p(b)[1]) / 2,
        ];
        const side = (a: number, b: number) => Math.hypot(p(b)[0] - p(a)[0], p(b)[1] - p(a)[1]);
        const [first, second] = [side(0, 1), side(1, 2)];
        const [from, to] = first >= second ? [mid(3, 0), mid(1, 2)] : [mid(0, 1), mid(2, 3)];
        const long = Math.max(first, second);
        // A square of it is paint, such as the pads in a yard.
        if (long < 0.6 || long < Math.min(first, second) * 1.5) continue;
        const half = Math.min(first, second) / 2;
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
    });
  }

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
export function fencesOf(city: City): Fences {
  let own = known.get(city);
  if (!own) {
    own = new Fences(city);
    known.set(city, own);
  }
  return own;
}

export const panelKey = (f: Fence, k: number): string => `${f.key}:${k}`;
