/**
 * Wooden piers in pieces of about 3 by 3 metres (row 469). A boat that is heavy and fast enough breaks those it hits, and what is
 * fully loose from the land after that floats away: see `features/rafts/rules.ts`. The numbers come from
 * docs/crime-or-die/research/53-piers-that-break.md.
 * Which pieces are gone is a list of names that everybody gets, as with fences. No screen.
 */
import { type Poly, polyAt } from "../map/poly";
import { type City, isShorePath, PATH } from "../map/types";

export interface Plank {
  /** Its name in the list of what is gone. */
  key: string;
  /** Its middle, which way the pier runs, and how big it is along and across that. */
  x: number;
  y: number;
  dx: number;
  dy: number;
  long: number;
  wide: number;
  /** Kilojoules from which it breaks. One that stands on land never does: see `Planks.isAshore`. */
  holds: number;
  /** Those it is nailed to. */
  joins: Plank[];
}
/** Kilojoules that a piece takes, by how wide the whole pier is in metres: a jetty, a walk, and one a car can drive on. */
const HOLDS = [
  [3.4, 10],
  [9, 40],
  [Number.POSITIVE_INFINITY, 120],
] as const;
/** Metres of a piece, about. A wider pier than this carries rides and halls, so it stands on more than a few posts. */
const [PIECE, WIDEST] = [3, 40] as const;
/** Every piece breaks a bit further than its edge: a pier has a rim. */
export const RIM = 0.45;
const CELL = 24;

/** Whether a spot lies on a piece. `more`: metres round it. */
export function isOn({ x, y, dx, dy, long, wide }: Plank, px: number, py: number, more = 0) {
  const [ex, ey] = [px - x, py - y];
  return (
    Math.abs(ex * dx + ey * dy) <= long / 2 + more && Math.abs(ey * dx - ex * dy) <= wide / 2 + more
  );
}
/** Its corners, in turn. */
export const cornersOf = (p: Plank, more = 0): [number, number][] => {
  const [a, b] = [p.long / 2 + more, p.wide / 2 + more];
  return [
    [-a, -b],
    [a, -b],
    [a, b],
    [-a, b],
  ].map(([i = 0, j = 0]) => [p.x + p.dx * i - p.dy * j, p.y + p.dy * i + p.dx * j]);
};

/** One deck with four straight corners, in pieces. */
function cut(name: string, { x, y }: Poly): Plank[] {
  if (x.length !== 4) return [];
  const at = (i: number) => [x[i % 4] as number, y[i % 4] as number] as const;
  const side = (i: number) => {
    const [[ax, ay], [bx, by]] = [at(i), at(i + 1)];
    return Math.hypot(bx - ax, by - ay);
  };
  const first = side(0) >= side(1) ? 0 : 1;
  const [long, wide] = [side(first), side(first + 1)];
  if (wide > WIDEST || wide < 1 || long < PIECE) return [];
  const [[ox, oy], [ex, ey], [fx, fy]] = [at(first), at(first + 1), at(first + 2)];
  const [dx, dy] = [(ex - ox) / long, (ey - oy) / long];
  const [sx, sy] = [(fx - ex) / wide, (fy - ey) / wide];
  // Not square: that is no pier.
  if (Math.abs(dx * sx + dy * sy) > 0.03) return [];
  const [rows, cols] = [Math.round(long / PIECE), Math.max(1, Math.round(wide / PIECE))];
  const size = { long: long / rows, wide: wide / cols };
  const holds = HOLDS.find(([most]) => wide <= most)?.[1] ?? 120;
  const all: Plank[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const [a, b] = [(r + 0.5) * size.long, (c + 0.5) * size.wide];
      const spot = { x: ox + dx * a + sx * b, y: oy + dy * a + sy * b, dx, dy, ...size };
      all.push({ key: `pier:${name}:${r}:${c}`, ...spot, holds, joins: [] });
    }
  }
  const of = (r: number, c: number) =>
    r < 0 || c < 0 || r >= rows || c >= cols ? undefined : all[r * cols + c];
  all.forEach((p, i) => {
    const [r, c] = [Math.floor(i / cols), i % cols];
    const beside = [of(r - 1, c), of(r + 1, c), of(r, c - 1), of(r, c + 1)];
    p.joins = beside.filter((o) => o !== undefined);
  });
  return all;
}

export class Planks {
  private readonly cells = new Map<string, Plank[]>();
  private readonly byKey = new Map<string, Plank>();
  /** Those that are gone now. */
  readonly holes = new Map<string, Plank>();

  /** `wet`: whether there is water below a spot, when no pier would be there. `more`: decks that are not on the map, for tests. */
  constructor(
    city: City,
    private readonly wet: (x: number, y: number) => boolean,
    more: readonly (readonly [string, Poly])[] = [],
  ) {
    const decks: (readonly [string, Poly])[] = [...more];
    city.islands.forEach((isle, island) => {
      const { paths } = isle;
      for (let i = 0; i < paths.kind.length; i++) {
        if (paths.kind[i] !== PATH.planks || !isShorePath(isle, i)) continue;
        decks.push([`${island}:${i}`, polyAt(paths, i)]);
      }
    });
    for (const [name, poly] of decks) {
      for (const p of cut(name, poly)) {
        // Where two decks lie over each other the first one counts.
        if (this.near(p.x, p.y, 0).some((o) => isOn(o, p.x, p.y))) continue;
        this.byKey.set(p.key, p);
        this.cellsOf(p, (list) => list.push(p));
      }
    }
    for (const p of this.byKey.values()) {
      p.joins = p.joins.filter((o) => this.byKey.has(o.key));
      // And to those of another deck that it touches.
      for (const o of this.near(p.x, p.y, 4)) {
        if (o === p || p.joins.includes(o)) continue;
        const edges = cornersOf(p, 0.3);
        const between = edges.map(([x, y], i): [number, number] => {
          const [u, v] = edges[(i + 1) % 4] as [number, number];
          return [(x + u) / 2, (y + v) / 2];
        });
        if (![...edges, ...between].some(([x, y]) => isOn(o, x, y, 0.3))) continue;
        p.joins.push(o);
        o.joins.push(p);
      }
    }
  }
  private readonly lands = new Map<Plank, boolean>();
  /** It stands on land, so it never breaks, and whatever hangs on it does not fall. Worked out when somebody asks. */
  isAshore(p: Plank): boolean {
    let on = this.lands.get(p);
    if (on === undefined) {
      on = !this.wet(p.x, p.y) || cornersOf(p).some(([x, y]) => !this.wet(x, y));
      this.lands.set(p, on);
    }
    return on;
  }
  private cellsOf(p: Plank, does: (list: Plank[]) => void) {
    const far = Math.hypot(p.long, p.wide) / 2 + RIM;
    const cell = (v: number) => Math.floor(v / CELL);
    for (let i = cell(p.x - far); i <= cell(p.x + far); i++) {
      for (let j = cell(p.y - far); j <= cell(p.y + far); j++) {
        const list = this.cells.get(`${i},${j}`) ?? [];
        this.cells.set(`${i},${j}`, list);
        does(list);
      }
    }
  }
  get size(): number {
    return this.byKey.size;
  }
  get all(): Iterable<Plank> {
    return this.byKey.values();
  }
  of(key: string): Plank | undefined {
    return this.byKey.get(key);
  }
  /** Those round a spot, whole or gone. `far`: 0 is only the square of the spot itself. */
  near(x: number, y: number, far: number): Plank[] {
    const cell = (v: number) => Math.floor(v / CELL);
    if (far === 0) return this.cells.get(`${cell(x)},${cell(y)}`) ?? [];
    const out = new Set<Plank>();
    for (let i = cell(x - far); i <= cell(x + far); i++) {
      for (let j = cell(y - far); j <= cell(y + far); j++) {
        for (const p of this.cells.get(`${i},${j}`) ?? []) {
          if (Math.hypot(p.x - x, p.y - y) < far + 3) out.add(p);
        }
      }
    }
    return [...out];
  }
  /** The piece that carries a spot. Null: none, or it is gone. */
  at(x: number, y: number): Plank | null {
    return this.near(x, y, 0).find((p) => !this.holes.has(p.key) && isOn(p, x, y)) ?? null;
  }
  /** There was one, and now there is only water. */
  isHole(x: number, y: number): boolean {
    if (this.holes.size === 0) return false;
    const all = this.near(x, y, 0).filter((p) => isOn(p, x, y, RIM));
    return (
      all.some((p) => this.holes.has(p.key)) &&
      !all.some((p) => !this.holes.has(p.key) && isOn(p, x, y))
    );
  }

  /** Says that one is gone, or whole again. False: no piece of a pier has this name. */
  tell(key: string, gone: boolean): boolean {
    const p = this.byKey.get(key);
    if (!p) return false;
    if (gone) this.holes.set(key, p);
    else this.holes.delete(key);
    return true;
  }

  /** Everything that hangs on this one, the closest first, and whether some of it stands on land. */
  private hangsOn(first: Plank, isGone: (p: Plank) => boolean) {
    const part = new Set<Plank>([first]);
    let lands = false;
    for (const p of part) {
      lands ||= this.isAshore(p);
      for (const o of p.joins) if (!isGone(o)) part.add(o);
    }
    return { part, lands };
  }
  /** The parts that are fully loose from the land now that this one is gone, each with the closest to it first. */
  loosenedBy(p: Plank): Plank[][] {
    const isGone = (o: Plank) => this.holes.has(o.key);
    const out: Plank[][] = [];
    const seen = new Set<Plank>();
    for (const first of p.joins) {
      if (isGone(first) || seen.has(first)) continue;
      const { part, lands } = this.hangsOn(first, isGone);
      for (const o of part) seen.add(o);
      if (!lands) out.push([...part]);
    }
    // One that never stood on land, on posts of its own, only loses what is hit.
    return out.length > 0 && this.hangsOn(p, () => false).lands ? out : [];
  }
}
