/** A way over the roads becomes a line: its stops, the road under it and the legs that carry it. */
import { along } from "../along";
import type { Point } from "../extras";
import { toPath } from "../lineends";
import { raiseStation } from "../overstation";
import { inStation } from "../stations";
import { layStop } from "../tramstop";
import { ROAD, type Station, type StationPlan, type TransitLine, type TransitStop } from "../types";
import { OFF_CROSSING, type OnRoad, STOP_LONG } from "./drive";
import { lengthOf, near, pieceOf } from "./paths";
import type { Exits, Pavement, Planner } from "./planner";
import { driven } from "./ways";

/** A kerb that moves less than this many metres to the side is straight enough for a stop. */
const SWAY = 2;

/** Turns a way over the roads into a line with stops. */
export function addLine(
  planner: Planner,
  system: OnRoad,
  name: string,
  way: number[],
  gap: number,
  to?: string,
) {
  const { widths } = planner.o;
  const { ways } = planner;
  const number = planner.lines.length;
  const before = {
    stops: planner.stops.length,
    beside: planner.beside.length,
    stations: planner.stations.length,
  };
  const pieces = way.slice(1).map((k, i) => ways.between(way[i] as number, k));
  const at = [0];
  for (const e of pieces) {
    planner.busy[system][e] = Math.min(255, (planner.busy[system][e] as number) + 1);
    at.push((at[at.length - 1] as number) + (ways.long[e] as number));
  }
  const total = at[at.length - 1] as number;
  const halfOf = (e: number) => (widths[ways.road(e)] as number) / 2;
  const heading = (i: number): Point => {
    const [a, b] = [way[i] as number, way[i + 1] as number];
    const len = (ways.long[pieces[i] as number] as number) || 1;
    return [(ways.x(b) - ways.x(a)) / len, (ways.y(b) - ways.y(a)) / len];
  };
  /** Per point: half the width of the road that crosses there, or 0. And how sharp the corner is. */
  const cross = way.map((k, i) => {
    const own = [pieces[i - 1], pieces[i]];
    const others = [...ways.of(k)].filter((e) => !own.includes(e));
    return others.length === 0 ? 0 : Math.max(...others.map(halfOf));
  });
  const bend = way.map((_, i) => {
    if (i === 0 || i === way.length - 1) return 0;
    const [[ax, ay], [bx, by]] = [heading(i - 1), heading(i)];
    return Math.abs(ax * by - ay * bx) + (ax * bx + ay * by < 0 ? 1 : 0);
  });

  const long = STOP_LONG[system];
  const room = long / 2;
  const pieceAt = (d: number) => {
    let i = 0;
    while (i + 2 < at.length && (at[i + 1] as number) < d) i++;
    return i;
  };
  const spotAt = (d: number) => {
    const i = pieceAt(d);
    const [dx, dy] = heading(i);
    const far = d - (at[i] as number);
    const k = way[i] as number;
    return { i, far, x: ways.x(k) + dx * far, y: ways.y(k) + dy * far, dx, dy };
  };
  const sides = (d: number): Pavement[] => {
    const s = spotAt(d);
    const half = halfOf(pieces[s.i] as number);
    const deep = system === "express" ? 18 : 12;
    return [1, -1].flatMap((side) => {
      // Up the stairs at one end of an elevated station.
      const more = system === "express" ? (side * long) / 4 : 0;
      const [x, y] = [s.x + s.dx * more, s.y + s.dy * more];
      const found = planner.kerbs.beside(x, y, s.dx, s.dy, side, half, deep);
      // Not on top of the stairs of another system.
      if (!found || planner.beside.some((k) => near(k, found) < 22)) return [];
      return [{ system, ...found }];
    });
  };
  /**
   * Straight road without any side street for so many metres to both sides, small streets too. Along
   * the water or on a bridge a side without pavement does not count, but one side needs some.
   */
  const quiet = (d: number, need: number, sway = SWAY): boolean => {
    const [s, half] = [spotAt(d), halfOf(pieces[pieceAt(d)] as number)];
    const steps = Math.ceil(need / 7);
    let paved = 0;
    for (const side of [1, -1]) {
      let [block, none] = [-1, 0];
      /** How far the kerb lies from the middle of the road: the least and the most. */
      let [low, high] = [Infinity, -Infinity];
      for (let k = -steps; k <= steps; k++) {
        const [x, y] = [s.x + (s.dx * need * k) / steps, s.y + (s.dy * need * k) / steps];
        const kerb = planner.kerbs.beside(x, y, s.dx, s.dy, side, half, 2);
        if (!kerb) {
          none++;
          continue;
        }
        if (block < 0) block = kerb.block;
        // On the other side of a street lies another block.
        if (block !== kerb.block) return false;
        const off = (kerb.y - s.y) * s.dx - (kerb.x - s.x) * s.dy;
        [low, high] = [Math.min(low, off), Math.max(high, off)];
      }
      if (high - low > sway) return false;
      if (none === 0) paved++;
      // A corner or a bend, and not just nothing.
      else if (block >= 0 || splits(planner, way, s, side, half + need)) return false;
    }
    return paved > 0;
  };
  const fits = (d: number, pavements: number): boolean => {
    if (d < room + 3 || d > total - room - 3) return false;
    let turned = 0;
    for (let i = 0; i < at.length; i++) {
      const off = Math.abs((at[i] as number) - d);
      if (off > room + 40) continue;
      const wide = cross[i] as number;
      if (wide > 0 && off < room + wide + 3) return false;
      if ((bend[i] as number) > 0.3 && off < room + 24) return false;
      if (off < room) turned += bend[i] as number;
    }
    if (turned > 0.3) return false;
    const road = ways.road(pieces[pieceAt(d)] as number);
    if (system !== "express" && road === ROAD.highway) return false;
    return system === "tram" || sides(d).length >= pavements;
  };
  /** Metres without a side street or a bend: back along the line, and on. */
  const clear = (d: number): [number, number] => {
    // Past the stop itself the road may bend a little. The tracks follow it.
    const open = [80, 72, 64, 58, 52, 46, 40, 34, 28].find((need) => quiet(d, need, 6)) ?? 20;
    const out: [number, number] = [Math.min(open, d), Math.min(open, total - d)];
    for (let i = 0; i < at.length; i++) {
      const wide = Math.max(cross[i] as number, (bend[i] as number) > 0.12 ? 14 : 0);
      if (wide === 0) continue;
      const off = (at[i] as number) - d;
      const side = off < 0 ? 0 : 1;
      out[side] = Math.min(out[side] as number, Math.abs(off) - wide);
    }
    return out;
  };
  const mine: { d: number; stop: number }[] = [];
  pieces.forEach((e, i) => {
    for (const { stop, far } of planner.known.get(`${system} ${e}`) ?? []) {
      const back = planner.o.net.edges[e * 3] !== way[i];
      const d = (at[i] as number) + (back ? (ways.long[e] as number) - far : far);
      mine.push({ d, stop });
    }
  });
  mine.sort((a, b) => a.d - b.d);
  const fresh: number[] = [];
  /** Per new stop: the piece of road it is on. */
  const pieceOn = new Map<number, number>();
  /** How a stop is built at this spot, or null when nothing can be built there. */
  const build = (d: number): { station?: Station; pavements: Exits } | null => {
    if (system === "bus") return { pavements: sides(d) };
    const s = spotAt(d);
    const half = halfOf(pieces[s.i] as number);
    const base = planner.baseOf(planner.stops.length, number, s.x, s.y, s.dx, s.dy);
    const before = lastPlan(mine, d, (n) => planner.stations.find((o) => o.stop === n)?.plan);
    if (system === "tram") {
      const last = Math.min(d, total - d) < 75;
      const end = !last ? 0 : d < total / 2 ? -1 : 1;
      const old = planner.art.next() < 0.12;
      const site = { base, half, clear: clear(d), end, old } as const;
      // On a narrow road nobody parks next to a tram stop.
      return {
        station: layStop(site, planner.art, before),
        pavements: half < 11 ? sides(d) : [],
      };
    }
    const find = (a: number, side: 1 | -1) => {
      const [x, y] = [s.x + s.dx * a, s.y + s.dy * a];
      const found = planner.kerbs.beside(x, y, s.dx, s.dy, side, half, 14);
      return !found || planner.beside.some((k) => near(k, found) < 22) ? null : found;
    };
    const site = { base, half, clear: Math.min(...clear(d)), find };
    const raised = raiseStation(site, planner.o.terrain, planner.art, before);
    if (!raised) return null;
    // Its stairs count from its own first one.
    const first = planner.beside.length;
    for (const w of raised.station.ways) if (w.kerb !== undefined) w.kerb += first;
    return {
      station: raised.station,
      pavements: raised.exits.map(({ pavement, serves }) => ({ system, ...pavement, serves })),
    };
  };
  /**
   * The spot closest to this one where a stop fits. Along the water there is only one pavement. When
   * the blocks are too short to stay well away from a crossing, it comes a bit closer, but never next
   * to one.
   */
  const search = (goal: number, reach: number) => {
    const [far, close] = OFF_CROSSING[system];
    for (const [need, pavements] of [
      [far, 2],
      [far, 1],
      [close, 2],
      [close, 1],
    ] as const) {
      if (system === "tram" && pavements === 1) continue;
      for (let off = 0; off <= reach; off += 4) {
        for (const d of off === 0 ? [goal] : [goal - off, goal + off]) {
          if (mine.some((m) => Math.abs(m.d - d) < gap * 0.5) || !fits(d, pavements)) continue;
          if (!quiet(d, room + need)) continue;
          const made = build(d);
          if (made) return { d, ...made };
        }
      }
    }
    return null;
  };
  const place = (goal: number, reach: number) => {
    const found = search(goal, reach);
    if (!found) return;
    const { d, station, pavements } = found;
    if (station) planner.stations.push(station);
    const s = spotAt(d);
    const e = pieces[s.i] as number;
    const half = halfOf(e);
    const own = { system, x: s.x, y: s.y, dx: s.dx, dy: s.dy, half, line: number, at: d };
    const stop = planner.stopAt(own, pavements);
    fresh.push(stop);
    pieceOn.set(stop, e);
    const back = planner.o.net.edges[e * 3] !== way[s.i];
    const key = `${system} ${e}`;
    const far = back ? (ways.long[e] as number) - s.far : s.far;
    planner.known.set(key, [...(planner.known.get(key) ?? []), { stop, far }]);
    mine.push({ d, stop });
    mine.sort((a, b) => a.d - b.d);
  };
  // A tram needs room past its last stop for the buffers and a way round them.
  const first = room + (system === "tram" ? 28 : 6);
  if (!mine[0] || mine[0].d > gap * 0.6) place(first, gap * 0.8);
  const last = mine[mine.length - 1];
  if (!last || total - last.d > gap * 0.6) place(total - first, gap * 0.8);
  const fixed = [0, ...mine.map((m) => m.d), total];
  for (let i = 0; i + 1 < fixed.length; i++) {
    const [a, b] = [fixed[i] as number, fixed[i + 1] as number];
    const parts = Math.round((b - a) / gap);
    for (let k = 1; k < parts; k++) place(a + ((b - a) * k) / parts, gap * 0.4);
  }

  // Nobody gets on a line with one stop. What was made for it goes too.
  if (mine.length < 2) {
    planner.stops.length = before.stops;
    planner.beside.length = before.beside;
    planner.stations.length = before.stations;
    for (const [key, list] of planner.known) {
      planner.known.set(
        key,
        list.filter((k) => k.stop < before.stops),
      );
    }
    return;
  }

  const whole = Float32Array.from(driven(planner, system, way).flat());
  // The rails stop at the buffers of the first and the last stop.
  const buffers = (stop: number | undefined, side: -1 | 1): number | null => {
    if (stop === undefined || !fresh.includes(stop)) return null;
    const s = planner.stations.find((o) => o.stop === stop);
    const wall = s?.things.find((t) => t.kind === "buffer" && t.a[0] * side > 0);
    return s && wall ? along(whole, s.x, s.y) + wall.a[side > 0 ? 1 : 0] : null;
  };
  const start = buffers(mine[0]?.stop, -1) ?? 0;
  const stopAt = buffers(mine[mine.length - 1]?.stop, 1) ?? lengthOf(whole);
  const path = pieceOf(whole, start, stopAt);
  for (const stop of fresh) {
    const s = planner.stops[stop] as TransitStop;
    s.at = along(path, s.x, s.y);
  }
  // How wide the road under it is, from crossing to crossing.
  const parts: number[] = [];
  const part = (a: number, b: number, half: number) => {
    const [p, q] = [Math.max(a, start) - start, Math.min(b, stopAt) - start];
    if (q > p) parts.push(p, q, half);
  };
  // The line cuts the corners off, so it is a bit shorter than the roads.
  const shorter = lengthOf(whole) / Math.max(1, total);
  let from = 0;
  way.forEach((k, i) => {
    const wide = cross[i] as number;
    const half = halfOf(pieces[Math.max(0, i - 1)] as number);
    if (wide === 0) {
      // No crossing, but the road can get wider or narrower here.
      const next = pieces[i];
      if (next === undefined || halfOf(next) === half) return;
      const d = along(whole, ways.x(k), ways.y(k), (at[i] as number) * shorter);
      part(from, d, half);
      from = Math.max(from, d);
      return;
    }
    const d = along(whole, ways.x(k), ways.y(k), (at[i] as number) * shorter);
    part(from, d - wide, half);
    part(Math.max(from, d - wide), d + wide, 0);
    from = d + wide;
  });
  part(from, Infinity, halfOf(pieces[pieces.length - 1] as number));
  const line: TransitLine = {
    system,
    name,
    layer: 0,
    path,
    stops: mine.map((m) => m.stop),
    parts: Float32Array.from(parts),
    rails: new Float32Array(0),
    ends: [{ kind: "road" }, { kind: "road" }],
    ...(to === undefined ? {} : { to }),
  };
  if (system === "express") line.legs = legsUnder(planner, path, way, pieces, at, cross);
  // A tram that was here before stops at the new stops on the track they share.
  for (const o of system === "bus" ? [] : planner.shared) {
    if (o.line.system !== system) continue;
    const more = fresh.filter((n) => o.pieces.has(pieceOn.get(n) as number));
    if (more.length === 0) continue;
    const far = (n: number) => {
      const s = planner.stops[n] as TransitStop;
      return along(o.line.path, s.x, s.y);
    };
    o.line.stops = [...o.line.stops, ...more].sort((a, b) => far(a) - far(b));
  }
  planner.shared.push({ line, pieces: new Set(pieces) });
  planner.lines.push(line);
}

/** Whether another road comes close on a side without pavement: the open middle of a Y. */
function splits(
  planner: Planner,
  way: number[],
  s: { x: number; y: number; dx: number; dy: number },
  side: number,
  reach: number,
): boolean {
  for (let k = 0; k < planner.ways.count; k++) {
    const [ex, ey] = [planner.ways.x(k) - s.x, planner.ways.y(k) - s.y];
    if (Math.abs(ex) > reach || Math.abs(ey) > reach) continue;
    if ((ey * s.dx - ex * s.dy) * side > 4 && !way.includes(k)) return true;
  }
  return false;
}

/**
 * Where the legs under an elevated railway stand: every 28 m or so, never on a crossing, and not where
 * the railway cuts a corner.
 */
function legsUnder(
  planner: Planner,
  path: Float32Array,
  way: number[],
  pieces: number[],
  at: number[],
  cross: number[],
): Float32Array {
  const out: number[] = [];
  const total = at[at.length - 1] as number;
  const free: [number, number][] = [];
  let from = 1;
  cross.forEach((wide, i) => {
    if (wide === 0) return;
    const d = at[i] as number;
    free.push([from, d - wide - 2]);
    from = d + wide + 2;
  });
  free.push([from, total - 1]);
  for (const [a, b] of free) {
    if (b < a) continue;
    const parts = Math.max(1, Math.round((b - a) / 28));
    const spot = (d: number): [number, number, number, number, number] => {
      let i = 0;
      while (i + 2 < at.length && (at[i + 1] as number) < d) i++;
      const [p, q] = [way[i] as number, way[i + 1] as number];
      const e = pieces[i] as number;
      const len = (planner.ways.long[e] as number) || 1;
      const t = (d - (at[i] as number)) / len;
      const [ex, ey] = [
        planner.ways.x(q) - planner.ways.x(p),
        planner.ways.y(q) - planner.ways.y(p),
      ];
      const half = (planner.o.widths[planner.ways.road(e)] as number) / 2;
      // Over a wide road they stand between the lanes, over a narrow one on the pavement.
      const apart = half > 10.5 ? 5.2 : half + 0.7;
      return [planner.ways.x(p) + ex * t, planner.ways.y(p) + ey * t, ex / len, ey / len, apart];
    };
    for (let k = 0; k <= parts; k++) {
      const d = a + ((b - a) * k) / parts;
      // Not in the middle of the stairs of a station: then a bit further.
      let found = spot(d);
      for (const off of [0, 2, -2, 4, -4, 6, -6, 8, -8, 10, -10, 12, -12]) {
        if (d + off < a || d + off > b) continue;
        const own = spot(d + off);
        if (inStairs(planner, own)) continue;
        found = own;
        break;
      }
      if (toPath(path, found[0], found[1]).off < found[4] - 0.5) out.push(...found);
    }
  }
  return Float32Array.from(out);
}

/** Whether a pair of legs would stand in the stairs from the street to an elevated station. */
function inStairs(
  planner: Planner,
  [x, y, dx, dy, apart]: [number, number, number, number, number],
): boolean {
  return planner.stations.some((s) => {
    if (Math.abs(s.x - x) + Math.abs(s.y - y) > 90) return false;
    return [-1, 1].some((side) => {
      const [a, b] = inStation(s, x - dy * side * apart, y + dx * side * apart);
      return s.ways.some(
        ({ kind, from, to, wide, kerb }) =>
          kind === "stairs" &&
          (kerb !== undefined || from[2] < 1) &&
          a > Math.min(from[0], to[0]) - 1 &&
          a < Math.max(from[0], to[0]) + 1 &&
          Math.abs(b - from[1]) < wide / 2 + 0.6,
      );
    });
  });
}

/** How the stop closest to this spot on the same line is built. */
function lastPlan(
  line: { d: number; stop: number }[],
  at: number,
  plan: (stop: number) => StationPlan | undefined,
): StationPlan | undefined {
  let [best, least] = [-1, Infinity];
  for (const { d, stop } of line) {
    const off = Math.abs(d - at);
    if (off < least) [least, best] = [off, stop];
  }
  return best < 0 ? undefined : plan(best);
}
