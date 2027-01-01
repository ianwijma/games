/** The metro: its lines, its stations, and the tunnel to the next island. */
import type { Point } from "../extras";
import { digStation, type Site } from "../metrostation";
import { closest } from "../network";
import { clamp, cos, sin, TAU } from "../num";
import { numberOf } from "../settings";
import { depthOf } from "../stations";
import type { StationPlan, TransitLine, TransitStop } from "../types";
import { flowing, near } from "./paths";
import type { Pavement, Planner } from "./planner";
import { straitsOf } from "./straits";

/** How far a metro tunnel runs on past the middle of the last station. */
const PAST = 66;

/** Straight lines through the middle. Three or more cross each other two by two, not in one spot. */
export function layMetro(planner: Planner) {
  const count = planner.count("metro-lines");
  if (count === 0) return;
  const { plan, middle, settings } = planner.o;
  const gap = numberOf(settings, "metro-stop-gap");
  const gate = planner.gate();
  const base = gate >= 0 ? (planner.angle[gate] as number) : planner.rng.range(0, TAU);
  const shift = count > 2 ? clamp(plan.mean * 0.11, 130, 330) : 0;
  const angles = Array.from({ length: count }, (_, k) => base + (k * TAU) / 2 / count);
  /** The junction where two lines meet, the same for both. */
  const meets = new Map<string, number>();
  const taken: number[] = [];
  const stations: number[] = [];
  const snap = (x: number, y: number, own: number[]): number => {
    for (const k of stations) {
      const [dx, dy] = [planner.ways.x(k) - x, planner.ways.y(k) - y];
      if (dx * dx + dy * dy < 300 * 300) return k;
    }
    const best = planner.junction(x, y, Math.min(300, gap * 0.45), own);
    if (best >= 0) return best;
    // Without a crossing it lies halfway a road.
    const k = closest(planner.o.net.nodes, x, y, gap * 0.4);
    return k >= 0 && planner.open[k] && !own.includes(k) ? k : -1;
  };
  const ways = angles.map((angle, n): number[] => {
    const [c, s] = [cos(angle), sin(angle)];
    const [ox, oy] = [middle[0] - s * shift, middle[1] + c * shift];
    const inner: { t: number; k: number }[] = [];
    angles.forEach((other, m) => {
      if (m === n) return;
      const [d, e] = [cos(other), sin(other)];
      const across = c * e - s * d;
      const [px, py] = [middle[0] - e * shift - ox, middle[1] + d * shift - oy];
      const t = (px * e - py * d) / across;
      // Far out they do not really meet.
      if (Math.abs(t) > plan.mean * 0.5) return;
      const key = `${Math.min(n, m)} ${Math.max(n, m)}`;
      let k = meets.get(key);
      if (k === undefined) {
        k = snap(ox + c * t, oy + s * t, []);
        meets.set(key, k);
        if (k >= 0 && !stations.includes(k)) stations.push(k);
      }
      if (k >= 0) inner.push({ t, k });
    });
    if (inner.length === 0) inner.push({ t: 0, k: planner.hub });
    inner.sort((a, b) => a.t - b.t);
    const wide = TAU / 4 / count + 0.2;
    const first = planner.end(angle + TAU / 2, wide, taken);
    const last =
      n === 0 && gate >= 0 ? junctionNear(planner, gate) : planner.end(angle, wide, taken);
    taken.push(first, last);
    return [first, ...inner.map((i) => i.k), last].filter(
      (k, i, all) => k >= 0 && k !== all[i - 1],
    );
  });
  // The depths that the lines through the sea leave free, from the top down.
  const straits = straitsOf(planner).filter((s) => s.layer > 0);
  const free = Array.from({ length: count + straits.length }, (_, layer) => layer).filter(
    (layer) => !straits.some((s) => s.layer === layer),
  );
  ways.forEach((fixed, n) => {
    const list: number[] = [];
    fixed.forEach((k, i) => {
      const before = fixed[i - 1];
      if (before !== undefined) {
        const [ax, ay] = [planner.ways.x(before), planner.ways.y(before)];
        const [ex, ey] = [planner.ways.x(k) - ax, planner.ways.y(k) - ay];
        const parts = Math.max(1, Math.round(Math.sqrt(ex * ex + ey * ey) / gap));
        for (let p = 1; p < parts; p++) {
          const own = snap(ax + (ex * p) / parts, ay + (ey * p) / parts, [...list, ...fixed]);
          if (own >= 0 && !list.includes(own) && !fixed.includes(own)) list.push(own);
        }
      }
      list.push(k);
    });
    for (const k of list) if (!stations.includes(k)) stations.push(k);
    tunnel(planner, `M${n + 1}`, list, free[n] as number);
  });
  // Through the sea to the next island. The one there digs the other half.
  straits.forEach(({ head, half, other, layer }) => {
    let [near, least] = [-1, Infinity];
    for (const k of stations) {
      const [dx, dy] = [planner.ways.x(k) - head[0], planner.ways.y(k) - head[1]];
      const d = dx * dx + dy * dy;
      if (d < least) [least, near] = [d, k];
    }
    if (near < 0) return;
    // Close to the bridge there are only ramps and highways. It needs pavement for its stairs.
    let last = planner.junction(head[0], head[1], 420);
    const bad: number[] = [];
    while (last >= 0 && !stations.includes(last) && entrances(planner, last).length === 0) {
      bad.push(last);
      last = planner.junction(head[0], head[1], 600, bad);
    }
    const list = last >= 0 && !stations.includes(last) ? [near, last] : [near];
    if (list.length > 1) stations.push(last);
    tunnel(planner, "X", list, layer, { spot: half, to: other.name });
  });
  digStations(planner);
}

/** Builds the stations of the metro, now that it is known which lines meet where. */
function digStations(planner: Planner) {
  const { terrain, middle } = planner.o;
  const metros = planner.stops.flatMap((s, n) => (s.system === "metro" ? [n] : []));
  const far = (n: number) => {
    const s = planner.stops[n] as TransitStop;
    return (s.x - middle[0]) * (s.x - middle[0]) + (s.y - middle[1]) * (s.y - middle[1]);
  };
  const heart = metros.reduce((a, b) => (a < 0 || far(b) < far(a) ? b : a), -1);
  const used = new Map<number, -1 | 0 | 1>();
  for (const stop of metros) {
    const s = planner.stops[stop] as TransitStop;
    let before: StationPlan | undefined;
    const sites = planner.lines.flatMap((line, l): Site[] => {
      const k = line.system === "metro" ? line.stops.indexOf(stop) : -1;
      if (k < 0) return [];
      for (const o of [line.stops[k - 1], line.stops[k + 1]]) {
        before ??= planner.stations.find((t) => t.stop === o)?.plan;
      }
      const [dx, dy] = planner.heading.get(`${l} ${stop}`) ?? [s.dx, s.dy];
      const depth = depthOf(line);
      return [
        {
          base: planner.baseOf(stop, l, s.x, s.y, dx, dy),
          depth,
          shallow: depth === -11,
          end: line.name !== "X" && (k === 0 || k === line.stops.length - 1),
          busy: stop === heart,
        },
      ];
    });
    const kerbs = planner.beside.flatMap((kerb, index) =>
      kerb.stop === stop ? [{ kerb, index }] : [],
    );
    const build = (lines: Site[]) => {
      const stairs = new Map(used);
      const made = digStation(lines, kerbs, terrain, planner.art, before, stairs);
      // A line without a stop here, that has too few others left to be of any use.
      const lost = sites.some((s) => needs(s) && !made.some((o) => o.line === s.base.line));
      return { made, stairs, lost };
    };
    const needs = ({ base }: Site): boolean => {
      const line = planner.lines[base.line] as TransitLine;
      return line.stops.length <= (line.to === undefined ? 2 : 1);
    };
    let best = build(sites);
    for (const out of best.lost ? sites.filter((s) => !needs(s)) : []) {
      const other = build(sites.filter((s) => s !== out));
      if (other.lost) continue;
      best = other;
      break;
    }
    const dug = best.made;
    for (const [kerb, way] of best.stairs) used.set(kerb, way);
    planner.stations.push(...dug);
    // A line for which there is no room goes through without stopping.
    planner.lines.forEach((line, l) => {
      if (line.system !== "metro" || dug.some((o) => o.line === l)) return;
      line.stops = line.stops.filter((n) => n !== stop);
    });
  }
  // Only where there are stairs, there is a sign on the pavement.
  const moved = new Map<number, number>();
  planner.beside = planner.beside.filter((k, index) => {
    if (k.system === "metro" && !used.has(index)) return false;
    moved.set(index, moved.size);
    k.serves = used.get(index) ?? k.serves;
    return true;
  });
  for (const w of planner.stations.flatMap((t) => t.ways)) {
    if (w.kerb !== undefined) w.kerb = moved.get(w.kerb) as number;
    if (w.leads !== undefined) w.leads = moved.get(w.leads) as number;
  }
}

function junctionNear(planner: Planner, k: number): number {
  return planner.ways.degree(k) > 2
    ? k
    : planner.junction(planner.ways.x(k), planner.ways.y(k), 500);
}

/** One line under the ground through these junctions, and on to a spot at sea. */
function tunnel(
  planner: Planner,
  name: string,
  all: number[],
  layer: number,
  out?: { spot: Point; to: string },
) {
  // Where nobody can get to the street, no train stops.
  const list = all.filter((k) => {
    const [x, y] = [planner.ways.x(k), planner.ways.y(k)];
    const known = planner.stops.some((s) => s.system === "metro" && s.x === x && s.y === y);
    return known || entrances(planner, k).length > 0;
  });
  if (list.length + (out ? 1 : 0) < 2) return;
  const number = planner.lines.length;
  const spots = list.map((k): Point => [planner.ways.x(k), planner.ways.y(k)]);
  const { path, along: at, way } = flowing(out ? [...spots, out.spot] : spots, out ? 1 : 0);
  const stops = list.map((k, i) => {
    const [x, y] = spots[i] as Point;
    const [dx, dy] = way[i] as Point;
    const known = planner.stops.findIndex((s) => s.system === "metro" && s.x === x && s.y === y);
    const far = (at[i] as number) + PAST;
    const stop =
      known >= 0
        ? known
        : planner.stopAt(
            { system: "metro", x, y, dx, dy, half: 10, line: number, at: far },
            entrances(planner, k),
          );
    planner.heading.set(`${number} ${stop}`, [dx, dy]);
    return stop;
  });
  // The tunnel runs on past the last station, so a whole platform fits.
  const past = (i: number, side: number): Point => {
    const [[x, y], [dx, dy]] = [spots[i] as Point, way[i] as Point];
    return [x + dx * PAST * side, y + dy * PAST * side];
  };
  const line = Float32Array.from([
    ...past(0, -1),
    ...path,
    ...(out ? [] : past(spots.length - 1, 1)),
  ]);
  planner.lines.push({
    system: "metro",
    name,
    layer,
    path: line,
    stops,
    parts: new Float32Array(0),
    rails: new Float32Array(0),
    ends: [{ kind: "road" }, { kind: "road" }],
    ...(out ? { to: out.to } : {}),
  });
}

/**
 * Where stairs down can come on the pavements round a junction, on both sides of the roads. More
 * than there will be: the station takes those it can reach with a decent passage.
 */
function entrances(planner: Planner, k: number): Pavement[] {
  const found: Pavement[] = [];
  const roads = [...planner.ways.of(k)];
  for (const side of [1, -1]) {
    for (const e of roads) {
      const o = planner.ways.other(e, k);
      const len = (planner.ways.long[e] as number) || 1;
      const [dx, dy] = [
        (planner.ways.x(o) - planner.ways.x(k)) / len,
        (planner.ways.y(o) - planner.ways.y(k)) / len,
      ];
      const half = (planner.o.widths[planner.ways.road(e)] as number) / 2;
      for (const d of [26, 34, 44, 58, 72]) {
        const [x, y] = [planner.ways.x(k) + dx * d, planner.ways.y(k) + dy * d];
        const kerb = planner.kerbs.beside(x, y, dx, dy, side, half, 9);
        if (!kerb || planner.beside.some((f) => near(f, kerb) < 16)) continue;
        found.push({ system: "metro", ...kerb });
      }
    }
  }
  return found;
}
