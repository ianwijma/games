/** Turns the numbers of a map into triangles. */
import {
  type Bridge,
  BUILDING,
  BUILDING_STRIDE,
  type Built,
  type City,
  type Coast,
  type Ground,
  THINGS,
  type Totals,
  thingsOnBlock,
  thingsOnLot,
  type Widths,
} from "../map/index";
import { polyAt } from "../map/lots";
import type { Poly, PolySet } from "../map/poly";
import { LOOKS, LOT_SURFACE, SURFACE } from "./art";
import { Packer } from "./gl";
import { SHADOW, SPRITES } from "./sprites";

const NO_ZONE = 255;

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

function quad(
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
  }
  const p: Poly = { x: [], y: [], tag: [] };
  for (let i = 0; i < n; i++) {
    p.x.push(at(city, i * 2));
    p.y.push(at(city, i * 2 + 1));
  }
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    triangle(
      out,
      mx,
      my,
      p.x[i] as number,
      p.y[i] as number,
      p.x[j] as number,
      p.y[j] as number,
      SURFACE.asphalt,
      NO_ZONE,
    );
  }
  return out.done();
}

export function polysMesh(
  set: PolySet,
  surfaceOf: (kind: number) => number,
): Uint8Array<ArrayBuffer> {
  const out = new Packer();
  for (let i = 0; i < set.kind.length; i++) {
    const kind = set.kind[i] as number;
    fill(out, polyAt(set, i), surfaceOf(kind), kind);
  }
  return out.done();
}

export const blocksMesh = (g: Ground) => polysMesh(g.blocks, () => SURFACE.pavement);
export const lotsMesh = (b: Built) => polysMesh(b.lots, (zone) => LOT_SURFACE[zone] as number);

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

/** Decks over the water with a shadow, and their road lines. */
export function bridgesMesh(bridges: Bridge[]): {
  decks: Uint8Array<ArrayBuffer>;
  lines: Uint8Array<ArrayBuffer>;
} {
  const decks = new Packer();
  const lines = new Packer();
  for (const b of bridges) {
    const dx = b.x1 - b.x0;
    const dy = b.y1 - b.y0;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    const strip = (w: number, ox: number, oy: number, surface: number, alpha: number) => {
      const [x0, y0, x1, y1] = [b.x0 + ox, b.y0 + oy, b.x1 + ox, b.y1 + oy];
      quad(
        decks,
        [
          x0 + nx * w,
          y0 + ny * w,
          x1 + nx * w,
          y1 + ny * w,
          x1 - nx * w,
          y1 - ny * w,
          x0 - nx * w,
          y0 - ny * w,
        ],
        surface,
        [alpha, alpha],
      );
    };
    strip(b.width / 2 + 2, 22, 26, SURFACE.shade, 120);
    strip(b.width / 2 + 2, 0, 0, SURFACE.pavement, 255);
    strip(b.width / 2, 0, 0, SURFACE.asphalt, 255);
    for (const side of [1, -1]) {
      const half = b.width / 2;
      const point = (along: number, across: number) => {
        const w = (half - across) * side;
        lines.f(
          b.x0 + (dx / len) * along + nx * w,
          b.y0 + (dy / len) * along + ny * w,
          along,
          across,
          len,
          half,
        );
        lines.b(1, 0, 0, 0);
      };
      for (const [a, c] of [
        [0, 0],
        [len, 0],
        [len, half],
        [0, 0],
        [len, half],
        [0, half],
      ] as const) {
        point(a, c);
      }
    }
  }
  return { decks: decks.done(), lines: lines.done() };
}

/** Side of a square patch of the map, in metres. Patches off the screen are not drawn. */
export const BUILDING_PATCH = 1000;
export const THING_PATCH = 250;
/** How far a shop awning hangs out, in metres. */
const AWNING = 2;

/** Every box of every building, sorted into patches. Per box: see `iPos`, `iSize`, `iMore`. */
export function buildingPatches(b: Built): Map<string, Packer> {
  const patches = new Map<string, Packer>();
  for (let i = 0; i < b.buildingKind.length; i++) {
    const at = (k: number) => b.buildings[i * BUILDING_STRIDE + k] as number;
    const kind = b.buildingKind[i] as number;
    const x = at(BUILDING.x);
    const y = at(BUILDING.y);
    const ux = at(BUILDING.ux);
    const uy = at(BUILDING.uy);
    const width = at(BUILDING.width);
    const depth = at(BUILDING.depth);
    const height = at(BUILDING.height);
    const key = `${Math.floor(x / BUILDING_PATCH)},${Math.floor(y / BUILDING_PATCH)}`;
    let out = patches.get(key);
    if (!out) {
      out = new Packer();
      patches.set(key, out);
    }
    for (const part of LOOKS[kind]?.parts ?? []) {
      if (part.from && height < part.from) continue;
      const u = ((part.x0 + part.x1) / 2 - 0.5) * width;
      const v = ((part.y0 + part.y1) / 2 - 0.5) * depth;
      const top = Math.min(part.z1 * height, part.cap ?? Infinity) + (part.up ?? 0);
      out.f(
        x + u * ux - v * uy,
        y + u * uy + v * ux,
        ux,
        uy,
        (part.x1 - part.x0) * width,
        (part.y1 - part.y0) * depth,
        part.z0 * height,
        top,
        part.ridge ?? 0,
        at(BUILDING.dice),
        kind + 10 * (part.skin ?? 0),
        part.shop ? 1 : 0,
      );
    }
    if (LOOKS[kind]?.parts[0]?.shop) {
      // The awning over the shop windows, hanging out over the pavement.
      const v = -depth / 2 - AWNING / 2;
      out.f(
        x - v * uy,
        y + v * ux,
        ux,
        uy,
        width - 1,
        AWNING,
        3.2,
        3.6,
        0,
        at(BUILDING.dice),
        kind + 30,
        0,
      );
    }
  }
  return patches;
}

/** The corners of the one box that every building is made of: four walls, a roof, two gables. */
export function boxShape(): Float32Array {
  const v: number[] = [];
  const face = (points: number[][], fx: number, fy: number, roof: number) => {
    for (const p of points) v.push(p[0] as number, p[1] as number, p[2] as number, fx, fy, roof);
  };
  const h = 0.5;
  const wall = (ax: number, ay: number, bx: number, by: number, fx: number, fy: number) =>
    face(
      [
        [ax, ay, 0],
        [bx, by, 0],
        [bx, by, 1],
        [ax, ay, 0],
        [bx, by, 1],
        [ax, ay, 1],
      ],
      fx,
      fy,
      0,
    );
  wall(-h, -h, h, -h, 0, -1);
  wall(h, -h, h, h, 1, 0);
  wall(h, h, -h, h, 0, 1);
  wall(-h, h, -h, -h, -1, 0);
  // The ridge runs along the front. A flat roof has its ridge at the height of the walls.
  face(
    [
      [-h, -h, 1],
      [h, -h, 1],
      [h, 0, 2],
      [-h, -h, 1],
      [h, 0, 2],
      [-h, 0, 2],
    ],
    0,
    -1,
    1,
  );
  face(
    [
      [-h, 0, 2],
      [h, 0, 2],
      [h, h, 1],
      [-h, 0, 2],
      [h, h, 1],
      [-h, h, 1],
    ],
    0,
    1,
    1,
  );
  face(
    [
      [h, -h, 1],
      [h, h, 1],
      [h, 0, 2],
    ],
    1,
    0,
    0,
  );
  face(
    [
      [-h, -h, 1],
      [-h, h, 1],
      [-h, 0, 2],
    ],
    -1,
    0,
    0,
  );
  return Float32Array.from(v);
}

/** Which blocks and lots start in which patch, so a patch can be worked out on its own. */
export type PatchIndex = Map<
  string,
  { island: number; blocks: number[]; lots: number[]; shops: number[] }[]
>;

export function indexPatches(city: City): PatchIndex {
  const index: PatchIndex = new Map();
  city.islands.forEach((island, n) => {
    const entry = (x: number, y: number) => {
      const key = `${Math.floor(x / THING_PATCH)},${Math.floor(y / THING_PATCH)}`;
      let list = index.get(key);
      if (!list) {
        list = [];
        index.set(key, list);
      }
      let e = list.find((q) => q.island === n);
      if (!e) {
        e = { island: n, blocks: [], lots: [], shops: [] };
        list.push(e);
      }
      return e;
    };
    for (const what of ["blocks", "lots"] as const) {
      const set = island[what];
      for (let i = 0; i < set.kind.length; i++) {
        const p = (set.start[i] as number) * 2;
        entry(set.xy[p] as number, set.xy[p + 1] as number)[what].push(i);
      }
    }
    for (let b = 0; b < island.buildingKind.length; b++) {
      if (!LOOKS[island.buildingKind[b] as number]?.parts[0]?.shop) continue;
      const at = b * BUILDING_STRIDE;
      entry(island.buildings[at] as number, island.buildings[at + 1] as number).shops.push(b);
    }
  });
  return index;
}

export interface ThingPatch {
  sprites: Uint8Array<ArrayBuffer>;
  /** How many sprites are drawn when only things of at least this size are wanted. */
  upTo: { size: number; count: number }[];
  /** The shadows under the trees. */
  shades: Uint8Array<ArrayBuffer>;
  glows: Uint8Array<ArrayBuffer>;
}

const LAMP = THINGS.findIndex((t) => t.setting === "street-lamps");
export const SPRITE_BYTES = 32;

/** Trees, cars, lamps and people of one patch, and the light they and the shops give. */
export function thingPatch(city: City, totals: Totals, index: PatchIndex, key: string): ThingPatch {
  const perKind = THINGS.map(() => new Packer());
  const shades = new Packer();
  const glows = new Packer();
  const emit = (kind: number, x: number, y: number, dx: number, dy: number, dice: number) => {
    const look = SPRITES[kind] as (typeof SPRITES)[number];
    const size = 1 + (dice * 2 - 1) * look.vary;
    const colour = look.colours[Math.floor(dice * 997) % look.colours.length] as [
      number,
      number,
      number,
    ];
    const out = perKind[kind] as Packer;
    out.f(x, y, dx, dy, look.width * size, look.depth * size, look.height);
    out.b(look.cell, colour[0], colour[1], colour[2]);
    if (look.shadow) {
      shades.f(
        x + look.height * 0.5,
        y + look.height * 0.6,
        1,
        0,
        look.width * size,
        look.depth * size,
        0.05,
      );
      shades.b(SHADOW, 255, 255, 255);
    }
    if (kind === LAMP) {
      glows.f(x + dy * 1.5, y - dx * 1.5, 1, 0, 17, 17);
      glows.b(255, 176, 84, 120);
    }
  };
  for (const e of index.get(key) ?? []) {
    for (const b of e.blocks) thingsOnBlock(city, totals, e.island, b, emit);
    for (const l of e.lots) thingsOnLot(city, totals, e.island, l, emit);
    const island = city.islands[e.island];
    if (!island) continue;
    for (const s of e.shops) {
      const at = (k: number) => island.buildings[s * BUILDING_STRIDE + k] as number;
      const out = at(BUILDING.depth) / 2 + 2;
      const width = at(BUILDING.width);
      const pink = (at(BUILDING.dice) * 97) % 1 > 0.7;
      glows.f(
        at(BUILDING.x) + at(BUILDING.uy) * out,
        at(BUILDING.y) - at(BUILDING.ux) * out,
        at(BUILDING.ux),
        at(BUILDING.uy),
        width * 1.15,
        15,
      );
      if (pink) glows.b(255, 90, 170, 110);
      else glows.b(255, 170, 70, 130);
    }
  }
  const sprites = new Uint8Array(perKind.reduce((n, p) => n + p.size, 0));
  const upTo: ThingPatch["upTo"] = [];
  let at = 0;
  perKind.forEach((p, i) => {
    sprites.set(p.done(), at);
    at += p.size;
    upTo.push({ size: (THINGS[i] as (typeof THINGS)[number]).size, count: at / SPRITE_BYTES });
  });
  return { sprites, upTo, shades: shades.done(), glows: glows.done() };
}
