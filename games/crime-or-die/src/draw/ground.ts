/** Everything that lies flat: coast, blocks, lots, paths and road lines, as triangles. */
import {
  type Built,
  type Coast,
  type Ground,
  isWild,
  PARK,
  PATH,
  ROAD,
  type Widths,
} from "../map/index";
import { polyAt } from "../map/lots";
import type { Poly, PolySet } from "../map/poly";
import { LOT_SURFACE, PARK_SURFACE, PATH_SURFACE, SURFACE } from "./art";
import { Packer } from "./gl";

const NO_ZONE = 255;
/** Width of the pavement along the beach, in metres. */
const PROMENADE = 5;

function triangle(
  out: Packer,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  cx: number,
  cy: number,
  surface: number,
  zone: number,
  alpha = [255, 255, 255] as [number, number, number],
) {
  if (out.finest < Number.POSITIVE_INFINITY) {
    // Always the longest side, and always in its middle: then the neighbour cuts it there too.
    const ab = Math.hypot(bx - ax, by - ay);
    const bc = Math.hypot(cx - bx, cy - by);
    const ca = Math.hypot(ax - cx, ay - cy);
    const most = Math.max(ab, bc, ca);
    if (most > out.finest) {
      const [p, q, r] = alpha;
      if (most === ab) {
        const [mx, my, m] = [(ax + bx) / 2, (ay + by) / 2, Math.round((p + q) / 2)];
        triangle(out, ax, ay, mx, my, cx, cy, surface, zone, [p, m, r]);
        triangle(out, mx, my, bx, by, cx, cy, surface, zone, [m, q, r]);
      } else if (most === bc) {
        const [mx, my, m] = [(bx + cx) / 2, (by + cy) / 2, Math.round((q + r) / 2)];
        triangle(out, ax, ay, bx, by, mx, my, surface, zone, [p, q, m]);
        triangle(out, ax, ay, mx, my, cx, cy, surface, zone, [p, m, r]);
      } else {
        const [mx, my, m] = [(cx + ax) / 2, (cy + ay) / 2, Math.round((r + p) / 2)];
        triangle(out, ax, ay, bx, by, mx, my, surface, zone, [p, q, m]);
        triangle(out, mx, my, bx, by, cx, cy, surface, zone, [m, q, r]);
      }
      return;
    }
  }
  out.f(ax, ay);
  out.b(surface, zone, alpha[0], 0);
  out.f(bx, by);
  out.b(surface, zone, alpha[1], 0);
  out.f(cx, cy);
  out.b(surface, zone, alpha[2], 0);
}

const isRound = (p: Poly): boolean => {
  const n = p.x.length;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const k = (i + 2) % n;
    const ax = (p.x[j] as number) - (p.x[i] as number);
    const ay = (p.y[j] as number) - (p.y[i] as number);
    const bx = (p.x[k] as number) - (p.x[j] as number);
    const by = (p.y[k] as number) - (p.y[j] as number);
    if (ax * by - ay * bx < -0.01) return false;
  }
  return true;
};

/** Fills a polygon. Shapes with dents are cut up ear by ear. */
function fill(out: Packer, p: Poly, surface: number, zone: number) {
  const n = p.x.length;
  const tri = (a: number, b: number, c: number) =>
    triangle(
      out,
      p.x[a] as number,
      p.y[a] as number,
      p.x[b] as number,
      p.y[b] as number,
      p.x[c] as number,
      p.y[c] as number,
      surface,
      zone,
    );
  if (isRound(p)) {
    for (let i = 1; i < n - 1; i++) tri(0, i, i + 1);
    return;
  }
  const left = Array.from({ length: n }, (_, i) => i);
  const side = (a: number, b: number, c: number) =>
    ((p.x[b] as number) - (p.x[a] as number)) * ((p.y[c] as number) - (p.y[a] as number)) -
    ((p.y[b] as number) - (p.y[a] as number)) * ((p.x[c] as number) - (p.x[a] as number));
  let guard = n * n;
  while (left.length > 3 && guard-- > 0) {
    let done = false;
    for (let i = 0; i < left.length; i++) {
      const a = left[(i - 1 + left.length) % left.length] as number;
      const b = left[i] as number;
      const c = left[(i + 1) % left.length] as number;
      if (side(a, b, c) <= 0) continue;
      if (
        left.some(
          (q) =>
            q !== a &&
            q !== b &&
            q !== c &&
            side(a, b, q) > 0 &&
            side(b, c, q) > 0 &&
            side(c, a, q) > 0,
        )
      ) {
        continue;
      }
      tri(a, b, c);
      left.splice(i, 1);
      done = true;
      break;
    }
    if (!done) break;
  }
  for (let i = 1; i < left.length - 1; i++)
    tri(left[0] as number, left[i] as number, left[i + 1] as number);
}

export function quad(
  out: Packer,
  [ax, ay, bx, by, cx, cy, dx, dy]: number[],
  surface: number,
  alpha = [255, 255] as [number, number],
) {
  const c = [ax, ay, bx, by, cx, cy, dx, dy] as number[];
  const at = (i: number) => c[i] as number;
  triangle(out, at(0), at(1), at(2), at(3), at(4), at(5), surface, NO_ZONE, [
    alpha[0],
    alpha[0],
    alpha[1],
  ]);
  triangle(out, at(0), at(1), at(4), at(5), at(6), at(7), surface, NO_ZONE, [
    alpha[0],
    alpha[1],
    alpha[1],
  ]);
}

/**
 * Per kind of shore, in the order of `SHORE`: the ground behind the sand and rock, what covers the
 * drop to the water, how far out the water stays shallow, and how clearly you see that.
 */
const SHORE_LOOK: { back: number; face: number; shallow: number; clear: number; foam: number }[] = [
  { back: SURFACE.grass, face: SURFACE.rock, shallow: 42, clear: 215, foam: 5 },
  { back: SURFACE.grass, face: SURFACE.rock, shallow: 95, clear: 245, foam: 6 },
  { back: SURFACE.quay, face: SURFACE.wall, shallow: 14, clear: 60, foam: 0 },
  { back: SURFACE.pavement, face: SURFACE.wall, shallow: 22, clear: 130, foam: 2 },
  { back: SURFACE.grass, face: SURFACE.cliff, shallow: 28, clear: 170, foam: 8 },
  { back: SURFACE.grass, face: SURFACE.rock, shallow: 30, clear: 160, foam: 5 },
  { back: SURFACE.reeds, face: SURFACE.mud, shallow: 70, clear: 200, foam: 0 },
];

/** The island before anything is built: the water's edge and one big slab of asphalt. */
export function coastMesh(coast: Coast, finest?: number): Uint8Array<ArrayBuffer> {
  const out = new Packer(finest);
  const n = coast.shoreKind.length;
  const at = (a: Float32Array, i: number) => a[i] as number;
  const { shore, city, sand, rock, drop } = coast;
  const [mx, my] = [coast.x, coast.y];
  const look = (i: number) => SHORE_LOOK[coast.shoreKind[i] as number] as (typeof SHORE_LOOK)[0];
  /** A spot at point i, so many metres from the water inland. Less than 0 is out at sea. */
  const spot = (i: number, inland: number): [number, number] => {
    const [x, y] = [at(shore, i * 2), at(shore, i * 2 + 1)];
    const [ex, ey] = [at(city, i * 2) - x, at(city, i * 2 + 1) - y];
    const d = Math.hypot(ex, ey) || 1;
    const t = Math.min(inland, d) / d;
    return [x + ex * t, y + ey * t];
  };
  const out2sea = (i: number, m: number): [number, number] => {
    const [x, y] = [at(shore, i * 2), at(shore, i * 2 + 1)];
    const d = Math.hypot(x - mx, y - my) || 1;
    return [x + ((x - mx) / d) * m, y + ((y - my) / d) * m];
  };
  type Side = (i: number) => [number, number];
  const strip = (
    from: Side,
    to: Side,
    surface: (i: number) => number,
    alpha: (i: number) => [number, number] = () => [255, 255],
    deep: (i: number) => [number, number] = () => [0, 0],
  ) => {
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const s = surface(i);
      if (s < 0) continue;
      const [a, b] = [alpha(i), alpha(j)];
      const [p, q] = [deep(i), deep(j)];
      const corners = [
        [...from(i), a[0], p[0]],
        [...from(j), b[0], q[0]],
        [...to(j), b[1], q[1]],
        [...to(i), a[1], p[1]],
      ] as [number, number, number, number][];
      for (const k of [0, 1, 2, 0, 2, 3]) {
        const [x, y, see, down] = corners[k] as [number, number, number, number];
        out.f(x, y);
        out.b(s, NO_ZONE, Math.round(see), Math.min(255, Math.round(down * 4)));
      }
    }
  };
  // Kinds run into each other over a few points, or the water would show a seam.
  const soft = (pick: (i: number) => number, reach: number) => {
    const from = Array.from({ length: n }, (_, i) => pick(i));
    return from.map((_, i) => {
      let sum = 0;
      for (let k = -reach; k <= reach; k++) sum += from[(i + k + n) % n] as number;
      return sum / (reach * 2 + 1);
    });
  };
  const shallow = soft((i) => look(i).shallow, 7);
  const clear = soft((i) => look(i).clear, 7);
  const foam = soft((i) => look(i).foam, 3);
  const of = (list: number[], i: number) => list[i] as number;
  const edge: Side = (i) => spot(i, 0);
  const below = (i: number): number => at(drop, i);

  const slab = () => {
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      triangle(
        out,
        mx,
        my,
        at(city, i * 2),
        at(city, i * 2 + 1),
        at(city, j * 2),
        at(city, j * 2 + 1),
        SURFACE.asphalt,
        NO_ZONE,
      );
    }
    return out.done();
  };
  if (coast.edge) return slab();

  strip(
    edge,
    (i) => out2sea(i, of(shallow, i)),
    () => SURFACE.shallow,
    (i) => [of(clear, i), of(clear, i) * 0.4],
  );
  strip(
    (i) => out2sea(i, of(shallow, i)),
    (i) => out2sea(i, of(shallow, i) * 3.4),
    () => SURFACE.shallow,
    (i) => [of(clear, i) * 0.4, 0],
  );
  strip(
    edge,
    (i) => out2sea(i, of(foam, i)),
    (i) => (of(foam, i) > 0.5 ? SURFACE.foam : -1),
    () => [235, 0],
    (i) => [below(i), below(i)],
  );
  // The shadow of high ground on the water, on the side away from the sun.
  const SUN = [0.55, 0.65];
  const shaded = (i: number): number => {
    const [x, y] = [at(shore, i * 2) - mx, at(shore, i * 2 + 1) - my];
    const d = Math.hypot(x, y) || 1;
    return Math.max(0, (x * (SUN[0] as number) + y * (SUN[1] as number)) / d) * at(drop, i);
  };
  strip(
    edge,
    (i) => {
      const [x, y] = spot(i, 0);
      const long = at(drop, i) * 0.9;
      return [x + (SUN[0] as number) * long, y + (SUN[1] as number) * long];
    },
    (i) => (shaded(i) > 1.2 ? SURFACE.shade : -1),
    () => [105, 105],
  );
  // What covers the drop: a slope of rock, or a straight wall when there is no rock.
  const wallTop = (i: number) => at(sand, i) + at(rock, i);
  strip(
    (i) => spot(i, at(sand, i)),
    (i) => spot(i, wallTop(i)),
    (i) => (at(drop, i) > 0.2 || at(rock, i) > 0.5 ? look(i).face : -1),
    undefined,
    (i) => [below(i), 0],
  );
  const beach = (i: number) => (at(sand, i) > 0.3 || at(sand, (i + 1) % n) > 0.3 ? 1 : 0);
  const mud = (i: number) => look(i).face === SURFACE.mud;
  strip(
    edge,
    (i) => spot(i, at(sand, i)),
    (i) => (beach(i) ? (mud(i) ? SURFACE.mud : SURFACE.sand) : -1),
    undefined,
    (i) => [below(i), below(i)],
  );
  strip(
    edge,
    (i) => spot(i, Math.min(5, at(sand, i) * 0.4)),
    (i) => (beach(i) && !mud(i) ? SURFACE.wet : -1),
    () => [255, 150],
    (i) => [below(i), below(i)],
  );
  const road: Side = (i) => [at(city, i * 2), at(city, i * 2 + 1)];
  strip(
    (i) => spot(i, wallTop(i)),
    road,
    (i) => look(i).back,
  );
  // A promenade next to the coast road.
  const wide = (i: number) => {
    const [x, y] = road(i);
    const d = Math.hypot(at(shore, i * 2) - x, at(shore, i * 2 + 1) - y);
    return spot(i, Math.max(wallTop(i), d - PROMENADE));
  };
  strip(wide, road, () => SURFACE.pavement);
  return slab();
}

function polysMesh(
  set: PolySet,
  surfaceOf: (kind: number, i: number) => number,
  finest?: number,
): Uint8Array<ArrayBuffer> {
  const out = new Packer(finest);
  for (let i = 0; i < set.kind.length; i++) {
    const kind = set.kind[i] as number;
    const surface = surfaceOf(kind, i);
    if (surface >= 0) fill(out, polyAt(set, i), surface, kind);
  }
  return out.done();
}

/** Nature has no pavement, and its lot covers all of the block. */
export const blocksMesh = (g: Ground, finest?: number) =>
  polysMesh(g.blocks, (zone) => (isWild(zone) ? -1 : SURFACE.pavement), finest);
export const lotsMesh = (b: Built, finest?: number) =>
  polysMesh(
    b.lots,
    (zone, i) => {
      const park = b.lotPark[i] as number;
      return (park === PARK.none ? LOT_SURFACE[zone] : PARK_SURFACE[park]) as number;
    },
    finest,
  );
/** How far a pier stands above the water, in quarter metres. */
const PIER_HIGH = 14;

/** Alleys, piers, and the paths, ponds and fields in parks. */
export function pathsMesh({ paths }: Built, finest?: number): Uint8Array<ArrayBuffer> {
  const out = new Packer(finest);
  for (let i = 0; i < paths.kind.length; i++) {
    const kind = paths.kind[i] as number;
    const p = polyAt(paths, i);
    // The sides of a pier go down to the water. They lie under its deck.
    const n = p.x.length;
    for (let k = 0; k < n; k++) {
      if (p.tag[k] !== 1) continue;
      const j = (k + 1) % n;
      const corner = (c: number, down: number) => {
        out.f(p.x[c] as number, p.y[c] as number);
        out.b(kind === PATH.rock ? SURFACE.rock : SURFACE.wall, NO_ZONE, 255, down);
      };
      corner(k, 0);
      corner(j, 0);
      corner(j, PIER_HIGH);
      corner(k, 0);
      corner(j, PIER_HIGH);
      corner(k, PIER_HIGH);
    }
    fill(out, p, PATH_SURFACE[kind] as number, NO_ZONE);
  }
  return out.done();
}

/** One side of a block, with the half of the road that lies along it. */
interface Kerb {
  road: number;
  half: number;
  ax: number;
  ay: number;
  ux: number;
  uy: number;
  len: number;
  /** 1 when the road ends in a corner there. */
  start: number;
  end: number;
  /** Metres of the same road before this side, so the dashes run on through a bend. */
  before: number;
}

function kerbsOf(g: Ground, widths: Widths): Kerb[] {
  const out: Kerb[] = [];
  for (let b = 0; b < g.blocks.kind.length; b++) {
    const p = polyAt(g.blocks, b);
    const n = p.x.length;
    const dir = (i: number): [number, number, number] => {
      const j = (i + 1) % n;
      const dx = (p.x[j] as number) - (p.x[i] as number);
      const dy = (p.y[j] as number) - (p.y[i] as number);
      const len = Math.hypot(dx, dy) || 1;
      return [dx / len, dy / len, len];
    };
    let before = 0;
    // Nobody paints a zebra crossing in a hairpin on a mountain.
    const wild = isWild(g.blocks.kind[b] as number);
    for (let i = 0; i < n; i++) {
      const road = p.tag[i] as number;
      const [ux, uy, len] = dir(i);
      const [px, py] = dir((i - 1 + n) % n);
      const [qx, qy] = dir((i + 1) % n);
      const start = !wild && px * ux + py * uy < 0.85 ? 1 : 0;
      const end = !wild && qx * ux + qy * uy < 0.85 ? 1 : 0;
      if (start === 1) before = 0;
      const [ax, ay] = [p.x[i] as number, p.y[i] as number];
      const half = (widths[road] ?? 0) / 2;
      if (half > 0) out.push({ road, half, ax, ay, ux, uy, len, start, end, before });
      before += len;
    }
  }
  return out;
}

/**
 * The parts of every side where it draws the middle line. The side across the road covers the same
 * middle, so only one of the two may draw it: the first one in the list.
 */
function middles(kerbs: Kerb[]): [number, number][][] {
  const CELL = 60;
  const cells = new Map<string, number[]>();
  const mid = (k: Kerb, t: number): [number, number] => [
    k.ax + k.ux * t + k.uy * k.half,
    k.ay + k.uy * t - k.ux * k.half,
  ];
  const cellsOf = (k: Kerb): Set<string> => {
    const keys = new Set<string>();
    const steps = Math.ceil(k.len / (CELL / 2));
    for (let s = 0; s <= steps; s++) {
      const [x, y] = mid(k, (k.len * s) / steps);
      for (const dx of [-3, 3]) {
        for (const dy of [-3, 3]) {
          keys.add(`${Math.floor((x + dx) / CELL)},${Math.floor((y + dy) / CELL)}`);
        }
      }
    }
    return keys;
  };
  return kerbs.map((k, i) => {
    const keys = cellsOf(k);
    const others = new Set<number>();
    for (const key of keys) for (const o of cells.get(key) ?? []) others.add(o);
    for (const key of keys) {
      const list = cells.get(key);
      if (list) list.push(i);
      else cells.set(key, [i]);
    }
    let own: [number, number][] = [[0, k.len]];
    for (const o of others) {
      const q = kerbs[o] as Kerb;
      if (q.road !== k.road || q.ux * k.ux + q.uy * k.uy > -0.9) continue;
      const along = (t: number) => {
        const [x, y] = mid(q, t);
        const [dx, dy] = [x - k.ax, y - k.ay];
        return [dx * k.ux + dy * k.uy, dx * k.uy - dy * k.ux - k.half] as const;
      };
      const [from, offA] = along(q.len);
      const [to, offB] = along(0);
      if (Math.min(Math.abs(offA), Math.abs(offB)) > 3 || Math.abs(offA + offB) > 8) continue;
      own = own.flatMap(([s, t]): [number, number][] => {
        const parts: [number, number][] = [];
        if (from > s + 0.3) parts.push([s, Math.min(t, from)]);
        if (to < t - 0.3) parts.push([Math.max(s, to), t]);
        return parts;
      });
    }
    return own;
  });
}

/** How far a side reaches over the middle, so it can draw the whole middle line. */
export const OVER = 0.5;

/** The lines on the roads, taken from the kerbs, so they always fit the streets. */
export function roadsMesh(
  g: Ground,
  widths: Widths,
  finest = Number.POSITIVE_INFINITY,
): Uint8Array<ArrayBuffer> {
  const out = new Packer();
  const kerbs = kerbsOf(g, widths);
  const own = middles(kerbs);
  const strip = (k: Kerb, from: number, to: number, middle: number) => {
    if (to - from > finest) {
      const half = (from + to) / 2;
      strip(k, from, half, middle);
      strip(k, half, to, middle);
      return;
    }
    const wide = k.half + OVER * middle;
    const point = (along: number, across: number) => {
      out.f(k.ax + k.ux * along + k.uy * across, k.ay + k.uy * along - k.ux * across);
      out.f(along, across, k.len, k.half, k.before + along);
      out.b(k.road, k.start, k.end, middle);
    };
    point(from, 0);
    point(to, 0);
    point(to, wide);
    point(from, 0);
    point(to, wide);
    point(from, wide);
  };
  // Small roads first: where two meet, the bigger one keeps its lines.
  for (const road of [4, 3, 2, 1]) {
    kerbs.forEach((k, i) => {
      if (k.road !== road) return;
      let at = 0;
      for (const [from, to] of own[i] as [number, number][]) {
        if (from > at) strip(k, at, from, 0);
        strip(k, from, to, 1);
        at = to;
      }
      if (at < k.len) strip(k, at, k.len, 0);
    });
  }
  return out.done();
}

/** The outer half of the coast road, which no block draws. */
export function coastRoadMesh(coasts: Coast[], widths: Widths): Uint8Array<ArrayBuffer> {
  const out = new Packer();
  const road = ROAD.avenue;
  const half = (widths[road] as number) / 2;
  for (const { city, edge } of coasts) {
    if (edge) continue;
    const n = city.length / 2;
    let along = 0;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const [ax, ay] = [city[i * 2] as number, city[i * 2 + 1] as number];
      const dx = (city[j * 2] as number) - ax;
      const dy = (city[j * 2 + 1] as number) - ay;
      const len = Math.hypot(dx, dy) || 1;
      const point = (t: number, across: number) => {
        out.f(ax + dx * t - (dy / len) * across, ay + dy * t + (dx / len) * across);
        // The blocks on the land side draw the middle line.
        out.f(along + len * t, across, 1e6, half, along + len * t);
        out.b(road, 0, 0, 0);
      };
      point(0, 0);
      point(1, 0);
      point(1, half);
      point(0, 0);
      point(1, half);
      point(0, half);
      along += len;
    }
  }
  return out.done();
}
