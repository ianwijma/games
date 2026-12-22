/**
 * What lies between the coast road and the sea: a beach with towels, a pier and a marina on the
 * leisure side, cranes and ships on the working side, rocks and a footpath in between. And the lamps
 * on the bridges.
 */
import type { Extras, Point } from "./extras";
import { clamp, type Rng } from "./num";
import { holds, type Poly } from "./poly";
import { numberOf, type Settings } from "./settings";
import { type Bridge, type Coast, PATH, SHORE, SPORT, SPOT, type SpotName } from "./types";

/** A stretch of one kind of shore: the numbers of its points, in order. */
type Run = number[];

function runsOf(coast: Coast, kind: number): Run[] {
  const n = coast.shoreKind.length;
  const is = (i: number) => coast.shoreKind[(i + n) % n] === kind;
  const out: Run[] = [];
  for (let i = 0; i < n; i++) {
    if (!is(i) || is(i - 1)) continue;
    const run = [i];
    for (let k = i + 1; is(k) && run.length < n; k++) run.push(k % n);
    out.push(run);
  }
  if (out.length === 0 && is(0)) out.push(Array.from({ length: n }, (_, i) => i));
  return out.sort((a, b) => b.length - a.length);
}

/** One step of the shore: from the promenade (t = 0) to the water line (t = 1). */
interface Piece {
  /** Metres along the coast, and from the road to the water. */
  long: number;
  deep: number;
  /** Along the coast, and out to sea. */
  ax: number;
  ay: number;
  ox: number;
  oy: number;
  at: (f: number, t: number) => Point;
}

function pieceOf(coast: Coast, i: number): Piece {
  const { shore, city } = coast;
  const j = (i + 1) % coast.shoreKind.length;
  const [cx, cy] = [city[i * 2] as number, city[i * 2 + 1] as number];
  const [sx, sy] = [shore[i * 2] as number, shore[i * 2 + 1] as number];
  const [dx, dy] = [(city[j * 2] as number) - cx, (city[j * 2 + 1] as number) - cy];
  const [ex, ey] = [(shore[j * 2] as number) - sx, (shore[j * 2 + 1] as number) - sy];
  const long = Math.sqrt(dx * dx + dy * dy) || 1;
  const deep = Math.sqrt((sx - cx) * (sx - cx) + (sy - cy) * (sy - cy)) || 1;
  return {
    long,
    deep,
    ax: dx / long,
    ay: dy / long,
    ox: (sx - cx) / deep,
    oy: (sy - cy) / deep,
    at: (f, t) => [
      cx + dx * f + (sx + ex * f - cx - dx * f) * t,
      cy + dy * f + (sy + ey * f - cy - dy * f) * t,
    ],
  };
}

/** Remembers what stands where, on a grid, so ten thousand towels stay fast. */
class Taken {
  /** Bigger than any two radii together. */
  private static readonly CELL = 40;
  private readonly cells = new Map<number, { x: number; y: number; r: number }[]>();
  private static key(i: number, j: number) {
    return i * 1_000_003 + j;
  }
  add(x: number, y: number, r: number) {
    const key = Taken.key(Math.floor(x / Taken.CELL), Math.floor(y / Taken.CELL));
    const list = this.cells.get(key);
    if (list) list.push({ x, y, r });
    else this.cells.set(key, [{ x, y, r }]);
  }
  free(x: number, y: number, r: number): boolean {
    const [ci, cj] = [Math.floor(x / Taken.CELL), Math.floor(y / Taken.CELL)];
    for (let i = ci - 1; i <= ci + 1; i++) {
      for (let j = cj - 1; j <= cj + 1; j++) {
        for (const t of this.cells.get(Taken.key(i, j)) ?? []) {
          const reach = t.r + r;
          if ((t.x - x) * (t.x - x) + (t.y - y) * (t.y - y) < reach * reach) return false;
        }
      }
    }
    return true;
  }
}

export function dressShore(
  out: Extras,
  settings: Settings,
  coast: Coast,
  allBridges: Bridge[],
  rng: Rng,
) {
  const water = numberOf(settings, "water-between");
  const bridges = allBridges.filter((b) => b.from === coast.index || b.to === coast.index);
  /** True close to a bridge, where nothing may stand. */
  const underBridge = ([x, y]: Point, room = 24): boolean =>
    bridges.some(({ line }) => {
      for (let i = 0; i + 3 < line.length; i += 3) {
        const [ax, ay] = [line[i] as number, line[i + 1] as number];
        const [ex, ey] = [(line[i + 3] as number) - ax, (line[i + 4] as number) - ay];
        const len = ex * ex + ey * ey || 1;
        const t = clamp(((x - ax) * ex + (y - ay) * ey) / len, 0, 1);
        const [px, py] = [ax + ex * t - x, ay + ey * t - y];
        if (px * px + py * py < room * room) return true;
      }
      return false;
    });
  const taken = new Taken();
  const free = ([x, y]: Point, r: number) => taken.free(x, y, r);
  const put = (name: SpotName, at: Point, dx: number, dy: number, r: number): boolean => {
    if (!free(at, r)) return false;
    if (r > 1.5) taken.add(at[0], at[1], r);
    out.spot(SPOT[name], at[0], at[1], dx, dy);
    return true;
  };
  // Nothing under or against a bridge.
  for (const { line } of bridges) {
    for (let i = 0; i + 3 < line.length; i += 3) {
      const [ax, ay] = [line[i] as number, line[i + 1] as number];
      const [ex, ey] = [(line[i + 3] as number) - ax, (line[i + 4] as number) - ay];
      const steps = Math.max(1, Math.ceil(Math.sqrt(ex * ex + ey * ey) / 10));
      for (let k = 0; k <= steps; k++) {
        taken.add(ax + (ex * k) / steps, ay + (ey * k) / steps, 19);
      }
    }
  }

  for (const kind of [SHORE.sand, SHORE.quay, SHORE.grass]) {
    // Lamps along the promenade, on every shore.
    for (const run of runsOf(coast, kind)) {
      let next = 10;
      for (const i of run) {
        const p = pieceOf(coast, i);
        for (; next < p.long; next += 32) {
          // The arm of a lamp hangs over the road, so it faces the other way along the coast.
          put("lamp", p.at(next / p.long, 2 / p.deep), p.ax, p.ay, 0.5);
        }
        next -= p.long;
      }
    }
  }

  const sand = runsOf(coast, SHORE.sand);
  const piers = Math.round(numberOf(settings, "piers"));
  const marinas = Math.round(numberOf(settings, "marinas"));
  const beach = sand.flat();
  const spread = (count: number, k: number) =>
    beach[Math.floor(((k + 0.5) / count) * beach.length)];
  if (beach.length > 8) {
    for (let k = 0; k < piers; k++) pier(spread(piers, k) as number);
    for (let k = 0; k < marinas; k++) {
      marina(beach[Math.floor(((k + 0.12) / marinas) * beach.length)] as number);
    }
  }
  const life = numberOf(settings, "beach-life") / 100;
  for (const run of sand) for (const [n, i] of run.entries()) sunbathers(pieceOf(coast, i), n);
  const work = numberOf(settings, "harbour-life") / 100;
  for (const run of runsOf(coast, SHORE.quay)) {
    for (const [n, i] of run.entries()) docks(pieceOf(coast, i), n);
  }
  const wild = runsOf(coast, SHORE.grass);
  const tower = wild[0]?.[Math.floor((wild[0]?.length ?? 0) / 2)];
  if (tower !== undefined) {
    const p = pieceOf(coast, tower);
    put("lighthouse", p.at(0.5, 0.78), 1, 0, 7);
  }
  for (const run of wild) footpath(run);
  lampsOnBridges();

  function pier(i: number) {
    const p = pieceOf(coast, i);
    const start = p.at(0.5, 3 / p.deep);
    const reach = p.deep + clamp(water * 0.18, 30, 170);
    const to = (d: number, side = 0): Point => [
      start[0] + p.ox * d - p.oy * side,
      start[1] + p.oy * d + p.ox * side,
    ];
    if (underBridge(start, 70) || underBridge(to(reach), 70)) return;
    const line = [to(0), to(reach)];
    out.stroke(line, false, 7.5, PATH.fence);
    out.stroke(line, false, 7, PATH.planks);
    const wide = 24;
    out.stroke([to(reach - 4), to(reach + 44)], false, wide + 0.5, PATH.fence);
    out.stroke([to(reach - 3.5), to(reach + 43.5)], false, wide, PATH.planks);
    out.along(line, false, 14, 6, SPOT.lamp);
    for (let d = p.deep + 10; d < reach - 10; d += 13) {
      const side = rng.next() < 0.5 ? 1 : -1;
      out.spot(SPOT[rng.next() < 0.6 ? "stall" : "bench"], ...to(d, side * 4.6), p.ox, p.oy);
    }
    out.spot(SPOT.wheel, ...to(reach + 24), p.ox, p.oy);
    for (const side of [-1, 1]) {
      out.spot(SPOT.kiosk, ...to(reach + 6, side * 15), p.ox, p.oy);
      out.spot(SPOT.stall, ...to(reach + 38, side * 17), p.ox, p.oy);
      out.spot(SPOT.stall, ...to(reach + 30, side * 18), p.ox, p.oy);
      out.spot(SPOT.lamp, ...to(reach + 40, side * 21), -p.oy * side, p.ox * side);
    }
    for (let d = 0; d < p.deep; d += 8) taken.add(...to(d), 10);
  }

  function marina(i: number) {
    for (let k = -1; k <= 1; k++) {
      const p = pieceOf(coast, i);
      const base = p.at(0.5, 0.86);
      const start: Point = [base[0] + p.ax * k * 30, base[1] + p.ay * k * 30];
      if (!free(start, 16)) continue;
      const long = clamp(water * 0.08, 20, 62) + p.deep * 0.14;
      const to = (d: number, side = 0): Point => [
        start[0] + p.ox * d + p.ax * side,
        start[1] + p.oy * d + p.ay * side,
      ];
      out.stroke([to(0), to(long)], false, 1.6, PATH.planks);
      for (let d = p.deep * 0.14 + 8; d < long; d += 7) {
        for (const side of [-1, 1]) {
          if (rng.next() < 0.25) continue;
          out.spot(SPOT.boat, ...to(d, side * 6.4), p.ax * side, p.ay * side);
        }
      }
      out.spot(SPOT.lamp, ...to(long - 1), p.ox, p.oy);
      taken.add(...start, 8);
    }
  }

  function sunbathers(p: Piece, n: number) {
    if (life === 0 || p.deep < 14) return;
    // Every so often a bar, a lifeguard or a net; towels and parasols fill the rest.
    if (n % 11 === 5) {
      const at = p.at(0.5, Math.min(0.4, 15 / p.deep));
      if (put("kiosk", at, p.ax, p.ay, 5)) {
        for (let k = 0; k < 6; k++) {
          const f = 0.5 + rng.range(-12, 12) / p.long;
          const spot = p.at(f, rng.range(20, 32) / p.deep);
          if (put("table", spot, p.ax, p.ay, 1.6)) put("parasol", spot, 1, 0, 0);
        }
      }
    }
    if (n % 8 === 2) put("lifeguard", p.at(0.5, 0.72), p.ox, p.oy, 3);
    if (n % 9 === 7 && p.deep > 40) {
      const at = p.at(0.5, 0.42);
      if (free(at, 11)) {
        out.field(at[0], at[1], p.ax, p.ay, 17, 8.5, SPORT.volleyball);
        taken.add(...at, 11);
      }
    }
    for (let d = rng.range(2, 12); d < p.long; d += rng.range(10, 19)) {
      put("palm", p.at(d / p.long, rng.range(6, 9) / p.deep), 1, 0, 1.6);
    }
    const count = Math.round(((p.long * p.deep) / 130) * life * rng.range(0.5, 1.4));
    for (let k = 0; k < count; k++) {
      const at = p.at(rng.next(), rng.range(Math.min(0.5, 16 / p.deep), 0.9));
      const lean = rng.range(-0.4, 0.4);
      const [dx, dy] = [p.ox + p.ax * lean, p.oy + p.ay * lean];
      const len = Math.sqrt(dx * dx + dy * dy);
      if (!put(rng.next() < 0.18 ? "lounger" : "towel", at, dx / len, dy / len, 1.2)) continue;
      taken.add(...at, 0.9);
      if (rng.next() < 0.45) put("parasol", [at[0] + p.ax * 1.7, at[1] + p.ay * 1.7], 1, 0, 0);
    }
    if (rng.next() < 0.1) put("boat", p.at(0.5, 0.93), p.ox, p.oy, 3);
  }

  function docks(p: Piece, n: number) {
    if (work === 0 || p.deep < 14) return;
    for (const f of [0.2, 0.7]) put("bollard", p.at(f, 1 - 1.6 / p.deep), p.ax, p.ay, 0.6);
    if (n % 4 === 1 && rng.next() < 0.75 * work) {
      put("gantry", p.at(0.5, 1 - 10 / p.deep), p.ox, p.oy, 14);
    }
    if (n % 9 === 4 && rng.next() < 0.8 * work) {
      const at = p.at(0.5, 1);
      const sea: Point = [at[0] + p.ox * 11, at[1] + p.oy * 11];
      if (!underBridge(sea, 60)) out.spot(SPOT.ship, sea[0], sea[1], p.ax, p.ay);
    }
    for (let d = 16; d < p.deep - 26; d += (d - 16) % 14 < 3 ? 2.9 : 11.1) {
      for (let along = 7; along + 6 < p.long; along += 13.2) {
        if (rng.next() > 0.62 * work) continue;
        const at = p.at(along / p.long, d / p.deep);
        if (free(at, 5)) out.spot(SPOT.container, at[0], at[1], p.ax, p.ay);
      }
    }
    if (rng.next() < 0.3 * work) {
      put("truck", p.at(rng.next(), 1 - 22 / p.deep), p.ax, p.ay, 5);
    }
    for (let k = 0; k < 2; k++) {
      if (rng.next() < 0.5 * work) {
        const name = rng.next() < 0.5 ? "pallet" : rng.next() < 0.5 ? "crate" : "barrel";
        put(name, p.at(rng.next(), 1 - rng.range(3, 8) / p.deep), p.ax, p.ay, 1.2);
      }
    }
  }

  function footpath(run: Run) {
    const line: Point[] = [];
    let wood = false;
    for (const [n, i] of run.entries()) {
      const p = pieceOf(coast, i);
      if (p.deep < 20) continue;
      line.push(p.at(0, 0.45 + rng.range(-0.08, 0.08)));
      if (n % 3 === 1) put("bench", p.at(0, 0.45 + 3.4 / p.deep), p.ax, p.ay, 1);
      if (n % 7 === 4) put("table", p.at(0.5, 0.45 - 5 / p.deep), p.ax, p.ay, 2);
      // Woods and open grass take turns along the path.
      if (rng.next() < 0.35) wood = !wood;
      const plants = Math.round(Math.min(120, (p.long * p.deep) / (wood ? 85 : 330)));
      for (let k = 0; k < plants; k++) {
        const t = rng.next() < 0.5 ? rng.range(0.12, 0.34) : rng.range(0.58, 0.85);
        const roll = rng.next();
        put(roll < 0.5 ? "bush" : roll < 0.88 ? "tree" : "rock", p.at(rng.next(), t), 1, 0, 1.9);
      }
      for (let k = 0; k < 3; k++) {
        if (rng.next() < 0.6) put("rock", p.at(rng.next(), rng.range(0.94, 1.03)), p.ax, p.ay, 1.6);
      }
    }
    if (line.length > 3) out.stroke(line, false, 1.4, PATH.dirt);
  }

  function lampsOnBridges() {
    const town: Poly = { x: [], y: [], tag: [] };
    for (let i = 0; i < coast.city.length; i += 2) {
      town.x.push(coast.city[i] as number);
      town.y.push(coast.city[i + 1] as number);
    }
    for (const { line, from, kind } of bridges) {
      // Each island lights its own half. A bridge can come in along the coast road, where the side
      // of the bridge is the middle of that road.
      const points = line.length / 3;
      const own = (i: number) => (from === coast.index ? i < points / 2 : i >= points / 2);
      const onLand = (x: number, y: number) => holds(town, x, y);
      let next = 30;
      let side = 1;
      for (let i = 0; i + 3 < line.length; i += 3) {
        const [ax, ay, half] = [0, 1, 2].map((k) => line[i + k] as number) as [
          number,
          number,
          number,
        ];
        const [ex, ey] = [(line[i + 3] as number) - ax, (line[i + 4] as number) - ay];
        const len = Math.sqrt(ex * ex + ey * ey);
        if (len === 0) continue;
        const [ux, uy] = [ex / len, ey / len];
        // A causeway lies on a bank of rocks.
        const overWater = i > 0 && i + 6 < line.length && own(i / 3);
        for (let d = 0; kind === "causeway" && overWater && d < len; d += 5) {
          for (const s of [-1, 1]) {
            const off = (half + rng.range(3, 7)) * s;
            const at = d + rng.range(0, 4);
            out.spot(SPOT.rock, ax + ux * at - uy * off, ay + uy * at + ux * off, ux, uy);
          }
        }
        for (; next < len; next += 28) {
          const off = (half + 0.6) * side;
          const [x, y] = [ax + ux * next - uy * off, ay + uy * next + ux * off];
          if (own(i / 3) && !onLand(x, y)) out.spot(SPOT.lamp, x, y, ux * side, uy * side);
          side = -side;
        }
        next -= len;
      }
    }
  }
}
