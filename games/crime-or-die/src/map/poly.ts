import { bytes, floats, words } from "./grow";

/** Polygons whose edges remember what they touch: edge i runs from point i to point i + 1. */
export interface Poly {
  x: number[];
  y: number[];
  /** Per edge: a road class (`Road`). */
  tag: number[];
}

export const emptyPoly = (): Poly => ({ x: [], y: [], tag: [] });

export function area(p: Poly): number {
  let a = 0;
  const n = p.x.length;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    a += (p.x[j] as number) * (p.y[i] as number) - (p.x[i] as number) * (p.y[j] as number);
  }
  return a / 2;
}

export function centroid(p: Poly): [number, number] {
  let x = 0;
  let y = 0;
  let a = 0;
  const n = p.x.length;
  const ox = p.x[0] ?? 0;
  const oy = p.y[0] ?? 0;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const jx = (p.x[j] as number) - ox;
    const jy = (p.y[j] as number) - oy;
    const ix = (p.x[i] as number) - ox;
    const iy = (p.y[i] as number) - oy;
    const c = jx * iy - ix * jy;
    x += (jx + ix) * c;
    y += (jy + iy) * c;
    a += c;
  }
  return a === 0 ? [ox, oy] : [ox + x / (3 * a), oy + y / (3 * a)];
}

/** The same polygon with a positive area, so "inside" is always on the same side of an edge. */
export function oriented(p: Poly): Poly {
  if (area(p) >= 0) return p;
  const n = p.x.length;
  const out = emptyPoly();
  for (let i = n - 1; i >= 0; i--) {
    out.x.push(p.x[i] as number);
    out.y.push(p.y[i] as number);
    out.tag.push(p.tag[(i - 1 + n) % n] as number);
  }
  return out;
}

const NEAR = 0.01;

function add(out: Poly, x: number, y: number, tag: number) {
  const n = out.x.length;
  if (n > 0) {
    const dx = (out.x[n - 1] as number) - x;
    const dy = (out.y[n - 1] as number) - y;
    // The edge between them has no length: keep one point, with the tag of the edge that goes on.
    if (dx * dx + dy * dy < NEAR * NEAR) {
      out.tag[n - 1] = tag;
      return;
    }
  }
  out.x.push(x);
  out.y.push(y);
  out.tag.push(tag);
}

/** Keeps the part where `nx * x + ny * y >= c`. The new edge gets `tag`. Empty when nothing is left. */
export function clip(p: Poly, nx: number, ny: number, c: number, tag: number): Poly {
  const out = emptyPoly();
  const n = p.x.length;
  if (n < 3) return out;
  for (let i = 0; i < n; i++) {
    const j = i + 1 === n ? 0 : i + 1;
    const ax = p.x[i] as number;
    const ay = p.y[i] as number;
    const bx = p.x[j] as number;
    const by = p.y[j] as number;
    const da = nx * ax + ny * ay - c;
    const db = nx * bx + ny * by - c;
    if (da >= 0) {
      add(out, ax, ay, p.tag[i] as number);
      if (db < 0) {
        const t = da / (da - db);
        add(out, ax + (bx - ax) * t, ay + (by - ay) * t, tag);
      }
    } else if (db >= 0) {
      const t = da / (da - db);
      add(out, ax + (bx - ax) * t, ay + (by - ay) * t, p.tag[i] as number);
    }
  }
  const m = out.x.length;
  if (m > 1) {
    const dx = (out.x[m - 1] as number) - (out.x[0] as number);
    const dy = (out.y[m - 1] as number) - (out.y[0] as number);
    if (dx * dx + dy * dy < NEAR * NEAR) {
      out.x.pop();
      out.y.pop();
      out.tag.pop();
    }
  }
  return out.x.length < 3 ? emptyPoly() : out;
}

/**
 * Like `clip`, for shapes with dents: when the line leaves several loose pieces, each comes back as
 * its own polygon. `p` must be oriented.
 */
export function cut(p: Poly, nx: number, ny: number, c: number, tag: number): Poly[] {
  const n = p.x.length;
  const side: number[] = [];
  let inside = 0;
  for (let i = 0; i < n; i++) {
    const d = nx * (p.x[i] as number) + ny * (p.y[i] as number) - c;
    side.push(d);
    if (d >= 0) inside++;
  }
  if (inside === 0) return [];
  if (inside === n) return [p];
  const cross = (i: number, j: number): [number, number] => {
    const t = (side[i] as number) / ((side[i] as number) - (side[j] as number));
    const ax = p.x[i] as number;
    const ay = p.y[i] as number;
    return [ax + ((p.x[j] as number) - ax) * t, ay + ((p.y[j] as number) - ay) * t];
  };
  // Every chain runs from where the outline comes in over the line to where it goes out again.
  const chains: { from: number; to: number; points: [number, number, number][] }[] = [];
  for (let i = 0; i < n; i++) {
    const before = (i - 1 + n) % n;
    if ((side[i] as number) < 0 || (side[before] as number) >= 0) continue;
    const start = cross(before, i);
    const points: [number, number, number][] = [[start[0], start[1], p.tag[before] as number]];
    let k = i;
    while ((side[k] as number) >= 0) {
      points.push([p.x[k] as number, p.y[k] as number, p.tag[k] as number]);
      k = (k + 1) % n;
    }
    const end = cross((k - 1 + n) % n, k);
    points.push([end[0], end[1], tag]);
    chains.push({
      from: ny * start[0] - nx * start[1],
      to: ny * end[0] - nx * end[1],
      points,
    });
  }
  // The new edge always runs one way along the line, so an end joins the next start in that direction.
  const out: Poly[] = [];
  const used = new Set<number>();
  for (let first = 0; first < chains.length; first++) {
    if (used.has(first)) continue;
    const poly = emptyPoly();
    let at = first;
    while (!used.has(at)) {
      used.add(at);
      const chain = chains[at] as (typeof chains)[number];
      for (const [x, y, t] of chain.points) add(poly, x, y, t);
      let next = first;
      let best = Infinity;
      for (let k = 0; k < chains.length; k++) {
        const gap = (chains[k] as (typeof chains)[number]).from - chain.to;
        if (gap >= -NEAR && gap < best && (k === first || !used.has(k))) {
          best = gap;
          next = k;
        }
      }
      at = next;
    }
    if (poly.x.length >= 3 && area(poly) > 1) out.push(poly);
  }
  return out;
}

/** A bent line to cut with. Edge i runs from point i to point i + 1. */
export interface CutLine {
  x: number[];
  y: number[];
  /**
   * Per edge: the tag it gets on the shape on its (-dy, dx) side, and on the one across. All of the
   * map calls the first side left.
   */
  left: number[];
  right: number[];
}

interface Hit {
  /** How far along the line: edge number plus the part of that edge. */
  at: number;
  x: number;
  y: number;
}

/** Everywhere the line crosses the outline, in the order of the line. */
function hitsOf(p: Poly, line: CutLine): Hit[] {
  const hits: Hit[] = [];
  const n = p.x.length;
  for (let k = 0; k + 1 < line.x.length; k++) {
    const ax = line.x[k] as number;
    const ay = line.y[k] as number;
    const ex = (line.x[k + 1] as number) - ax;
    const ey = (line.y[k + 1] as number) - ay;
    for (let i = 0; i < n; i++) {
      const j = i + 1 === n ? 0 : i + 1;
      const cx = (p.x[i] as number) - ax;
      const cy = (p.y[i] as number) - ay;
      const fx = (p.x[j] as number) - (p.x[i] as number);
      const fy = (p.y[j] as number) - (p.y[i] as number);
      const cross = ex * fy - ey * fx;
      if (Math.abs(cross) < 1e-9) continue;
      const t = (cx * fy - cy * fx) / cross;
      const u = (cx * ey - cy * ex) / cross;
      // A little too far, or a crossing at a corner point could slip through by rounding.
      if (t < -1e-7 || t > 1 + 1e-7 || u < -1e-7 || u > 1 + 1e-7) continue;
      hits.push({ at: k + Math.min(1, Math.max(0, t)), x: ax + ex * t, y: ay + ey * t });
    }
  }
  hits.sort((a, b) => a.at - b.at);
  // A line through a corner meets both edges there.
  return hits.filter((h, i) => {
    const last = hits[i - 1];
    return !last || Math.abs(last.x - h.x) + Math.abs(last.y - h.y) > NEAR;
  });
}

/** The edge of the outline that comes closest to this point, and how close. */
function edgeNear(p: Poly, x: number, y: number): [edge: number, gap: number] {
  let best = Infinity;
  let edge = 0;
  const n = p.x.length;
  for (let i = 0; i < n; i++) {
    const j = i + 1 === n ? 0 : i + 1;
    const ax = p.x[i] as number;
    const ay = p.y[i] as number;
    const ex = (p.x[j] as number) - ax;
    const ey = (p.y[j] as number) - ay;
    const len = ex * ex + ey * ey;
    const t = len === 0 ? 0 : Math.min(1, Math.max(0, ((x - ax) * ex + (y - ay) * ey) / len));
    const dx = ax + ex * t - x;
    const dy = ay + ey * t - y;
    const d = dx * dx + dy * dy;
    if (d < best) {
      best = d;
      edge = i;
    }
  }
  return [edge, Math.sqrt(best)];
}

/**
 * Cuts a shape along a bent line, such as a river. The line must start and end outside the shape; a
 * part that ends inside it cuts nothing. `p` must be oriented, and so is every piece.
 */
export function split(p: Poly, line: CutLine): Poly[] {
  const hits = hitsOf(p, line);
  if (hits.length < 2) return [p];
  let pieces = [p];
  const spot = (at: number): [number, number] => {
    const k = Math.min(Math.floor(at), line.x.length - 2);
    const t = at - k;
    const ax = line.x[k] as number;
    const ay = line.y[k] as number;
    return [ax + ((line.x[k + 1] as number) - ax) * t, ay + ((line.y[k + 1] as number) - ay) * t];
  };
  for (let h = 0; h + 1 < hits.length; h++) {
    const a = hits[h] as Hit;
    const b = hits[h + 1] as Hit;
    const [mx, my] = spot((a.at + b.at) / 2);
    if (!holds(p, mx, my)) continue;
    // The piece this part of the line runs through: earlier parts may have cut the shape already.
    const own = pieces.findIndex((q) => holds(q, mx, my));
    if (own < 0) continue;
    const q = pieces[own] as Poly;
    const [ea, gapA] = edgeNear(q, a.x, a.y);
    const [eb, gapB] = edgeNear(q, b.x, b.y);
    if (gapA > 0.5 || gapB > 0.5) continue;
    /** The line from a to b, with the tag of the edge that follows each point. */
    const chord: [number, number, number, number][] = [];
    const tagAt = (at: number): [number, number] => {
      const k = Math.min(Math.floor(at), line.x.length - 2);
      return [line.left[k] as number, line.right[k] as number];
    };
    chord.push([a.x, a.y, ...tagAt(a.at)]);
    for (let k = Math.floor(a.at) + 1; k < b.at; k++) {
      chord.push([line.x[k] as number, line.y[k] as number, ...tagAt(k)]);
    }
    /** The outline of q from one point on it to another, the way it runs. */
    const walk = (from: Hit, ef: number, to: Hit, et: number, out: Poly) => {
      const n = q.x.length;
      add(out, from.x, from.y, q.tag[ef] as number);
      let count = (et - ef + n) % n;
      if (count === 0) {
        // Both on one edge: straight on, or all the way round.
        const ox = q.x[ef] as number;
        const oy = q.y[ef] as number;
        const far = (at: Hit) => (at.x - ox) * (at.x - ox) + (at.y - oy) * (at.y - oy);
        if (far(to) < far(from)) count = n;
      }
      for (let s = 1; s <= count; s++) {
        const i = (ef + s) % n;
        add(out, q.x[i] as number, q.y[i] as number, q.tag[i] as number);
      }
    };
    const one = emptyPoly();
    for (const [x, y, left] of chord) add(one, x, y, left);
    walk(b, eb, a, ea, one);
    const two = emptyPoly();
    walk(a, ea, b, eb, two);
    add(two, b.x, b.y, chord[chord.length - 1]?.[3] as number);
    for (let k = chord.length - 1; k > 0; k--) {
      const [x, y] = chord[k] as [number, number, number, number];
      add(two, x, y, chord[k - 1]?.[3] as number);
    }
    const parts = [one, two].map(closed).filter((r) => r.x.length >= 3 && area(r) > 1);
    pieces = [...pieces.slice(0, own), ...parts, ...pieces.slice(own + 1)];
  }
  return pieces;
}

/** Without a last point that lies on the first one. */
function closed(p: Poly): Poly {
  const m = p.x.length;
  if (m < 2) return p;
  const dx = (p.x[m - 1] as number) - (p.x[0] as number);
  const dy = (p.y[m - 1] as number) - (p.y[0] as number);
  if (dx * dx + dy * dy < NEAR * NEAR) {
    p.x.pop();
    p.y.pop();
    p.tag.pop();
  }
  return p;
}

interface Side {
  /** The ends of the edge after it moved. */
  ax: number;
  ay: number;
  bx: number;
  by: number;
  dx: number;
  dy: number;
  tag: number;
}

/**
 * Moves every edge inward by `by(tag)` metres. An edge that shrinks to nothing is dropped and its
 * neighbours meet instead. `p` must be oriented; dents are fine.
 */
export function inset(p: Poly, by: (tag: number) => number): Poly {
  const sides: Side[] = [];
  const n = p.x.length;
  for (let i = 0; i < n; i++) {
    const j = i + 1 === n ? 0 : i + 1;
    const x = p.x[i] as number;
    const y = p.y[i] as number;
    const ex = (p.x[j] as number) - x;
    const ey = (p.y[j] as number) - y;
    const len = Math.sqrt(ex * ex + ey * ey);
    if (len < NEAR) continue;
    const dx = ex / len;
    const dy = ey / len;
    const tag = p.tag[i] as number;
    const d = by(tag);
    const mx = -dy * d;
    const my = dx * d;
    sides.push({ ax: x + mx, ay: y + my, bx: x + ex + mx, by: y + ey + my, dx, dy, tag });
  }
  // Where edge i begins and where the edge before it ends.
  const starts: [number, number][] = [];
  const ends: [number, number][] = [];
  while (sides.length >= 3) {
    const m = sides.length;
    for (let i = 0; i < m; i++) {
      const h = (i + m - 1) % m;
      const a = sides[h] as Side;
      const b = sides[i] as Side;
      const cross = a.dx * b.dy - a.dy * b.dx;
      if (Math.abs(cross) < 0.05) {
        // Almost in line. Two roads that are not equally wide get a small step, others one point.
        const step = Math.abs((b.ax - a.bx) * a.dy - (b.ay - a.by) * a.dx) > 0.5;
        const at: [number, number] = [(a.bx + b.ax) / 2, (a.by + b.ay) / 2];
        starts[i] = step ? [b.ax, b.ay] : at;
        ends[h] = step ? [a.bx, a.by] : at;
      } else {
        const t = ((b.ax - a.ax) * b.dy - (b.ay - a.ay) * b.dx) / cross;
        const at: [number, number] = [a.ax + a.dx * t, a.ay + a.dy * t];
        starts[i] = at;
        ends[h] = at;
      }
    }
    let worst = 0;
    let drop = -1;
    for (let i = 0; i < m; i++) {
      const s = sides[i] as Side;
      const from = starts[i] as [number, number];
      const to = ends[i] as [number, number];
      const left = (to[0] - from[0]) * s.dx + (to[1] - from[1]) * s.dy;
      if (left < worst) {
        worst = left;
        drop = i;
      }
    }
    if (drop < 0) break;
    sides.splice(drop, 1);
  }
  const out = emptyPoly();
  if (sides.length < 3) return out;
  sides.forEach((s, i) => {
    const from = starts[i] as [number, number];
    const to = ends[i] as [number, number];
    add(out, from[0], from[1], s.tag);
    add(out, to[0], to[1], s.tag);
  });
  const m = out.x.length;
  const wx = (out.x[m - 1] as number) - (out.x[0] as number);
  const wy = (out.y[m - 1] as number) - (out.y[0] as number);
  if (m > 1 && wx * wx + wy * wy < NEAR * NEAR) {
    out.x.pop();
    out.y.pop();
    out.tag.pop();
  }
  if (out.x.length < 3 || area(out) <= 0) return emptyPoly();
  // A long thin tip can fold over itself. Then cut the edges off one by one: that takes a little too
  // much of a dented shape, but never leaves it.
  return out.x.every((x, i) => touches(p, x, out.y[i] as number)) ? out : trimmed(p, by);
}

/** True inside the shape and up to half a metre outside it. */
function touches(p: Poly, x: number, y: number): boolean {
  if (holds(p, x, y)) return true;
  const n = p.x.length;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const ax = p.x[j] as number;
    const ay = p.y[j] as number;
    const ex = (p.x[i] as number) - ax;
    const ey = (p.y[i] as number) - ay;
    const len = ex * ex + ey * ey;
    const t = len === 0 ? 0 : Math.min(1, Math.max(0, ((x - ax) * ex + (y - ay) * ey) / len));
    const dx = ax + ex * t - x;
    const dy = ay + ey * t - y;
    if (dx * dx + dy * dy < 0.25) return true;
  }
  return false;
}

function trimmed(p: Poly, by: (tag: number) => number): Poly {
  let out = p;
  const n = p.x.length;
  for (let i = 0; i < n && out.x.length >= 3; i++) {
    const j = i + 1 === n ? 0 : i + 1;
    const ax = p.x[i] as number;
    const ay = p.y[i] as number;
    const ex = (p.x[j] as number) - ax;
    const ey = (p.y[j] as number) - ay;
    const len = Math.sqrt(ex * ex + ey * ey);
    const tag = p.tag[i] as number;
    const d = by(tag);
    if (len < NEAR || d <= 0) continue;
    const nx = -ey / len;
    const ny = ex / len;
    out = clip(out, nx, ny, nx * ax + ny * ay + d, tag);
  }
  return out;
}

/** The tightest rotated box round a polygon. `u` is the long side, `v` the short side. */
export interface Box {
  ux: number;
  uy: number;
  u0: number;
  u1: number;
  v0: number;
  v1: number;
}

/** The extent of a polygon along the direction (ux, uy) and the direction a quarter turn from it. */
export function extent(p: Poly, ux: number, uy: number): Box {
  const box = { ux, uy, u0: Infinity, u1: -Infinity, v0: Infinity, v1: -Infinity };
  for (let i = 0; i < p.x.length; i++) {
    const x = p.x[i] as number;
    const y = p.y[i] as number;
    const u = x * ux + y * uy;
    const v = y * ux - x * uy;
    if (u < box.u0) box.u0 = u;
    if (u > box.u1) box.u1 = u;
    if (v < box.v0) box.v0 = v;
    if (v > box.v1) box.v1 = v;
  }
  return box;
}

export function tightBox(p: Poly): Box {
  let best: Box | null = null;
  let bestArea = Infinity;
  const n = p.x.length;
  for (let i = 0; i < n; i++) {
    const j = i + 1 === n ? 0 : i + 1;
    const ex = (p.x[j] as number) - (p.x[i] as number);
    const ey = (p.y[j] as number) - (p.y[i] as number);
    const len = Math.sqrt(ex * ex + ey * ey);
    if (len < 1) continue;
    const box = extent(p, ex / len, ey / len);
    const a = (box.u1 - box.u0) * (box.v1 - box.v0);
    // A long edge wins a near tie, so blocks line up with their main road.
    const score = a * (1 - Math.min(0.1, len / 4000));
    if (score < bestArea) {
      bestArea = score;
      best = box;
    }
  }
  const box = best ?? extent(p, 1, 0);
  if (box.u1 - box.u0 >= box.v1 - box.v0) return box;
  return { ux: -box.uy, uy: box.ux, u0: box.v0, u1: box.v1, v0: -box.u1, v1: -box.u0 };
}

/** Where the line `v` crosses a polygon, as a range of `u`. Null when it misses. */
export function spanAt(p: Poly, ux: number, uy: number, v: number): [number, number] | null {
  let lo = Infinity;
  let hi = -Infinity;
  const n = p.x.length;
  for (let i = 0; i < n; i++) {
    const j = i + 1 === n ? 0 : i + 1;
    const ax = p.x[i] as number;
    const ay = p.y[i] as number;
    const bx = p.x[j] as number;
    const by = p.y[j] as number;
    const va = ay * ux - ax * uy;
    const vb = by * ux - bx * uy;
    if ((va < v && vb < v) || (va > v && vb > v)) continue;
    const ua = ax * ux + ay * uy;
    const ub = bx * ux + by * uy;
    const t = va === vb ? 0 : (v - va) / (vb - va);
    const u = ua + (ub - ua) * t;
    lo = Math.min(lo, u, va === vb ? ub : u);
    hi = Math.max(hi, u, va === vb ? ub : u);
  }
  return hi > lo ? [lo, hi] : null;
}

/** True when the point lies inside. A point on the edge can go either way. */
export function holds(p: Poly, x: number, y: number): boolean {
  let inside = false;
  const n = p.x.length;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const ay = p.y[j] as number;
    const by = p.y[i] as number;
    if (ay > y === by > y) continue;
    const ax = p.x[j] as number;
    const bx = p.x[i] as number;
    if (x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
  }
  return inside;
}

/**
 * Gives exactly the answers of `holds`, for a shape that is asked about more than once. It sorts the sides by
 * height first, so of a coast with a thousand sides it looks at a few. That sorting waits for the first question, so a
 * shape that nobody asks about costs nothing. The shape may not change after it.
 */
export function holder(p: Poly): (x: number, y: number) => boolean {
  if (p.x.length < 24) return (x, y) => holds(p, x, y);
  let own: ((x: number, y: number) => boolean) | null = null;
  return (x, y) => {
    own ??= byHeight(p);
    return own(x, y);
  };
}
function byHeight(p: Poly): (x: number, y: number) => boolean {
  const n = p.x.length;
  let [low, high] = [Infinity, -Infinity];
  for (const y of p.y) [low, high] = [Math.min(low, y), Math.max(high, y)];
  const count = Math.min(512, n >> 1);
  const size = (high - low) / count || 1;
  const band = (y: number) => Math.min(count - 1, Math.floor((y - low) / size));
  const sides: number[][] = Array.from({ length: count }, () => []);
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const [a, b] = [band(p.y[j] as number), band(p.y[i] as number)];
    for (let k = Math.min(a, b); k <= Math.max(a, b); k++) (sides[k] as number[]).push(i);
  }
  return (x, y) => {
    if (!(y >= low && y <= high)) return false;
    let inside = false;
    for (const i of sides[band(y)] as number[]) {
      const j = i === 0 ? n - 1 : i - 1;
      const ay = p.y[j] as number;
      const by = p.y[i] as number;
      if (ay > y === by > y) continue;
      const ax = p.x[j] as number;
      const bx = p.x[i] as number;
      if (x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
    }
    return inside;
  };
}

/** Many polygons in flat arrays: polygon i owns the points `start[i]` up to `start[i + 1]`. */
export interface PolySet {
  start: Uint32Array;
  xy: Float32Array;
  /** Per edge, as in `Poly`. */
  tag: Uint8Array;
  /** Per polygon: what it is (a zone for blocks, a surface for lots). */
  kind: Uint8Array;
}

/** Collects polygons and packs them into a `PolySet`. */
export class PolyList {
  private start = words();
  private xy = floats();
  private tag = bytes();
  private kind = bytes();
  constructor() {
    this.start.push(0);
  }
  push(p: Poly, kind: number) {
    for (let i = 0; i < p.x.length; i++) {
      this.xy.push(p.x[i] as number, p.y[i] as number);
      this.tag.push(p.tag[i] as number);
    }
    this.start.push(this.tag.length);
    this.kind.push(kind);
  }
  /** Hands over all of it. The list is empty after this. */
  pack(): PolySet {
    return {
      start: this.start.take(),
      xy: this.xy.take(),
      tag: this.tag.take(),
      kind: this.kind.take(),
    };
  }
}

/** One polygon out of a set. */
export function polyAt(set: PolySet, i: number): Poly {
  const from = set.start[i] as number;
  const to = set.start[i + 1] as number;
  const p = emptyPoly();
  for (let k = from; k < to; k++) {
    p.x.push(set.xy[k * 2] as number);
    p.y.push(set.xy[k * 2 + 1] as number);
    p.tag.push(set.tag[k] as number);
  }
  return p;
}

/** The area of one polygon of a set, without taking it out. */
export function areaIn(set: PolySet, i: number): number {
  const from = set.start[i] as number;
  const to = set.start[i + 1] as number;
  const { xy } = set;
  // Measured from the first point: far from the middle of the map the numbers get big.
  const ox = xy[from * 2] as number;
  const oy = xy[from * 2 + 1] as number;
  let a = 0;
  for (let k = from, j = to - 1; k < to; j = k++) {
    a +=
      ((xy[j * 2] as number) - ox) * ((xy[k * 2 + 1] as number) - oy) -
      ((xy[k * 2] as number) - ox) * ((xy[j * 2 + 1] as number) - oy);
  }
  return a / 2;
}
