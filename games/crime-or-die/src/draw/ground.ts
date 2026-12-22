/** Everything that lies flat: coast, blocks, lots, paths and road lines, as triangles. */
import { type Built, type Coast, type Ground, PARK, ROAD, type Widths } from "../map/index";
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

/** The island before anything is built: shallow water, beach and one big slab of asphalt. */
export function coastMesh(coast: Coast): Uint8Array<ArrayBuffer> {
  const out = new Packer();
  const n = coast.shoreKind.length;
  const kinds = [SURFACE.grass, SURFACE.sand, SURFACE.quay];
  const at = (a: Float32Array, i: number) => a[i] as number;
  const { shore, city } = coast;
  const [mx, my] = [coast.x, coast.y];
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const [ax, ay, bx, by] = [
      at(shore, i * 2),
      at(shore, i * 2 + 1),
      at(shore, j * 2),
      at(shore, j * 2 + 1),
    ];
    const push = (x: number, y: number, m: number): [number, number] => {
      const d = Math.hypot(x - mx, y - my) || 1;
      return [x + ((x - mx) / d) * m, y + ((y - my) / d) * m];
    };
    const near = Math.hypot(ax - mx, ay - my) * 0.03 + 25;
    quad(
      out,
      [ax, ay, bx, by, ...push(bx, by, near), ...push(ax, ay, near)],
      SURFACE.shallow,
      [230, 90],
    );
    quad(
      out,
      [
        ...push(ax, ay, near),
        ...push(bx, by, near),
        ...push(bx, by, near * 4),
        ...push(ax, ay, near * 4),
      ],
      SURFACE.shallow,
      [90, 0],
    );
  }
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const [ax, ay, bx, by] = [
      at(shore, i * 2),
      at(shore, i * 2 + 1),
      at(shore, j * 2),
      at(shore, j * 2 + 1),
    ];
    const [cx, cy, dx, dy] = [
      at(city, j * 2),
      at(city, j * 2 + 1),
      at(city, i * 2),
      at(city, i * 2 + 1),
    ];
    quad(out, [ax, ay, bx, by, cx, cy, dx, dy], kinds[coast.shoreKind[i] as number] as number);
    // A promenade between the coast road and the beach.
    const toward = (x: number, y: number, sx: number, sy: number) => {
      const t = Math.min(1, PROMENADE / (Math.hypot(sx - x, sy - y) || 1));
      return [x + (sx - x) * t, y + (sy - y) * t];
    };
    quad(
      out,
      [...toward(dx, dy, ax, ay), ...toward(cx, cy, bx, by), cx, cy, dx, dy],
      SURFACE.pavement,
    );
  }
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
}

function polysMesh(
  set: PolySet,
  surfaceOf: (kind: number, i: number) => number,
  zoned = true,
): Uint8Array<ArrayBuffer> {
  const out = new Packer();
  for (let i = 0; i < set.kind.length; i++) {
    const kind = set.kind[i] as number;
    fill(out, polyAt(set, i), surfaceOf(kind, i), zoned ? kind : NO_ZONE);
  }
  return out.done();
}

export const blocksMesh = (g: Ground) => polysMesh(g.blocks, () => SURFACE.pavement);
export const lotsMesh = (b: Built) =>
  polysMesh(b.lots, (zone, i) => {
    const park = b.lotPark[i] as number;
    return (park === PARK.none ? LOT_SURFACE[zone] : PARK_SURFACE[park]) as number;
  });
/** Alleys, and the paths, ponds and fields in parks. */
export const pathsMesh = (b: Built) =>
  polysMesh(b.paths, (kind) => PATH_SURFACE[kind] as number, false);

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
    for (let i = 0; i < n; i++) {
      const road = p.tag[i] as number;
      const [ux, uy, len] = dir(i);
      const [px, py] = dir((i - 1 + n) % n);
      const [qx, qy] = dir((i + 1) % n);
      const start = px * ux + py * uy < 0.85 ? 1 : 0;
      const end = qx * ux + qy * uy < 0.85 ? 1 : 0;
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
export function roadsMesh(g: Ground, widths: Widths): Uint8Array<ArrayBuffer> {
  const out = new Packer();
  const kerbs = kerbsOf(g, widths);
  const own = middles(kerbs);
  const strip = (k: Kerb, from: number, to: number, middle: number) => {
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
  for (const { city } of coasts) {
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
