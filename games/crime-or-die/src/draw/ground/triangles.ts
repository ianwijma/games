/** How a flat piece of ground becomes triangles, also where it lies over a hill. */
import type { Poly } from "../../map/poly";
import { heightAt } from "../../map/terrain";
import type { Terrain } from "../../map/types";
import type { Packer } from "../gl";

export const NO_ZONE = 255;

export function triangle(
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

/** On a hill no side of a triangle is longer than this, in metres, so the ground bends with it. */
const HILL_STEP = 44;

/**
 * A triangle that follows the hills. Each side is cut in the middle on its own account, so two
 * triangles next to each other always get the same points and no gap opens between them.
 */
function drape(
  out: Packer,
  land: Terrain,
  corners: [number, number][],
  surface: number,
  zone: number,
  guard = 12,
) {
  let side = -1;
  let longest = HILL_STEP * HILL_STEP;
  for (let i = 0; i < 3 && guard > 0; i++) {
    const [ax, ay] = corners[i] as [number, number];
    const [bx, by] = corners[(i + 1) % 3] as [number, number];
    const long = (bx - ax) * (bx - ax) + (by - ay) * (by - ay);
    if (long <= longest) continue;
    const hilly = [0.25, 0.5, 0.75].some(
      (t) => heightAt(land, ax + (bx - ax) * t, ay + (by - ay) * t) > 0,
    );
    if (!hilly) continue;
    side = i;
    longest = long;
  }
  const [a, b, c] = [0, 1, 2].map((k) => corners[(Math.max(0, side) + k) % 3]) as [
    [number, number],
    [number, number],
    [number, number],
  ];
  if (side < 0) {
    triangle(out, ...a, ...b, ...c, surface, zone);
    return;
  }
  const middle: [number, number] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  drape(out, land, [a, middle, c], surface, zone, guard - 1);
  drape(out, land, [middle, b, c], surface, zone, guard - 1);
}

/** Fills a polygon. */
export function fill(out: Packer, p: Poly, surface: number, zone: number, land: Terrain) {
  const at = (k: number): [number, number] => [p.x[k] as number, p.y[k] as number];
  for (const [a, b, c] of trianglesOf(p)) {
    if (land.wide > 0) drape(out, land, [at(a), at(b), at(c)], surface, zone);
    else triangle(out, ...at(a), ...at(b), ...at(c), surface, zone);
  }
}

/** The triangles that make up a polygon, as numbers of its corners. Shapes with dents are cut up ear by ear. */
export function trianglesOf(p: Poly): [number, number, number][] {
  const n = p.x.length;
  const out: [number, number, number][] = [];
  const tri = (a: number, b: number, c: number) => out.push([a, b, c]);
  if (isRound(p)) {
    for (let i = 1; i < n - 1; i++) tri(0, i, i + 1);
    return out;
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
  return out;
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

/** Bytes per point of everything that lies flat. */
export const POINT = 12;
