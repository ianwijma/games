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

/** The lines on the roads, taken from the kerbs, so they always fit the streets. */
export function roadsMesh(g: Ground, widths: Widths): Uint8Array<ArrayBuffer> {
  const out = new Packer();
  // Small roads first: where two meet, the bigger one keeps its lines.
  for (const road of [4, 3, 2, 1]) {
    const half = (widths[road] as number) / 2;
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
      for (let i = 0; i < n; i++) {
        if (p.tag[i] !== road) continue;
        const [ux, uy, len] = dir(i);
        const [px, py] = dir((i - 1 + n) % n);
        const [qx, qy] = dir((i + 1) % n);
        const start = px * ux + py * uy < 0.85 ? 1 : 0;
        const end = qx * ux + qy * uy < 0.85 ? 1 : 0;
        const ax = p.x[i] as number;
        const ay = p.y[i] as number;
        const point = (along: number, across: number) => {
          out.f(
            ax + ux * along + uy * across,
            ay + uy * along - ux * across,
            along,
            across,
            len,
            half,
          );
          out.b(road, start, end, 0);
        };
        point(0, 0);
        point(len, 0);
        point(len, half);
        point(0, 0);
        point(len, half);
        point(0, half);
      }
    }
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
        out.f(along + len * t, across, 1e6, half);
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
