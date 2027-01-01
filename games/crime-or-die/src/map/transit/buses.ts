/** Buses, until nearly everybody has one close by. */
import { closest } from "../network";
import { clamp, turn } from "../num";
import { numberOf, ZONES } from "../settings";
import { addLine } from "./line";
import { type Planner, USUAL } from "./planner";
import { straitsOf } from "./straits";
import { wayThrough } from "./ways";

/** Buses do not serve every corner: this part of the city lying near a stop is enough. */
const SERVED = 0.93;
/** How far people walk to a bus, in metres. */
const WALK = 360;
/** How many people want a bus in a zone, compared with the others. */
const RIDERS: Partial<Record<(typeof ZONES)[number], number>> = {
  countryside: 0.06,
  parks: 0.3,
  industry: 0.6,
};

/** One line after the other to where most people still have none, until nearly everyone has. */
export function layBuses(planner: Planner) {
  const wanted = numberOf(planner.o.settings, "bus-lines");
  if (wanted <= 0) return;
  const gap = numberOf(planner.o.settings, "bus-stop-gap");
  const { ways } = planner;
  const { station, middle } = planner.o;
  const [sx, sy] = station ?? middle;
  const start = planner.junction(sx, sy, Infinity);
  const grow = planner.size / USUAL;
  const count = clamp(Math.round(wanted * grow * Math.sqrt(grow)), 1, 70);
  const people = Float32Array.from({ length: ways.count }, (_, k) =>
    planner.open[k] ? (RIDERS[ZONES[planner.zone[k] as number] as (typeof ZONES)[number]] ?? 1) : 0,
  );
  const all = people.reduce((a, b) => a + b, 0);
  let left = all;
  const cells = new Map<number, number[]>();
  const key = (x: number, y: number) => Math.floor(x / WALK) * 1_000_003 + Math.floor(y / WALK);
  for (let k = 0; k < ways.count; k++) {
    const c = key(ways.x(k), ways.y(k));
    const list = cells.get(c);
    if (list) list.push(k);
    else cells.set(c, [k]);
  }
  const around = (k: number, visit: (o: number) => void) => {
    const [x, y] = [ways.x(k), ways.y(k)];
    for (const i of [-1, 0, 1]) {
      for (const j of [-1, 0, 1]) {
        for (const o of cells.get(key(x + i * WALK, y + j * WALK)) ?? []) {
          const [dx, dy] = [ways.x(o) - x, ways.y(o) - y];
          if (dx * dx + dy * dy < WALK * WALK) visit(o);
        }
      }
    }
  };
  const junctions = Array.from({ length: ways.count }, (_, k) => k).filter(
    (k) => planner.open[k] && ways.degree(k) > 2,
  );
  const lay = (name: string, via: number[], to?: string): boolean => {
    const path = wayThrough(planner, "bus", via, (e) => {
      const [a, b] = [
        planner.o.net.edges[e * 3] as number,
        planner.o.net.edges[e * 3 + 1] as number,
      ];
      return (people[a] as number) + (people[b] as number) > 0 ? 0.72 : 1;
    });
    if (path.length < 8) return false;
    addLine(planner, "bus", name, path, gap, to);
    for (const k of path) {
      around(k, (o) => {
        left -= people[o] as number;
        people[o] = 0;
      });
    }
    return true;
  };
  // Over the bridges first, so you can always get to the next island.
  straitsOf(planner).forEach(({ head, other }) => {
    const k = closest(planner.o.net.nodes, head[0], head[1], 200);
    if (k >= 0 && planner.open[k]) lay("X", [start, k], other.name);
  });
  // Outside the middle, where you get off a train and onto a bus. Trams only where nothing is faster.
  const rail = planner.stops.filter((s) => s.system === "metro" || s.system === "express");
  const change = (rail.length > 0 ? rail : planner.stops.filter((s) => s.system === "tram"))
    .map((s) => planner.junction(s.x, s.y, 300))
    .filter((k) => k >= 0 && (planner.far[k] as number) > 0.35);
  for (let n = 0; n < count && left > all * (1 - SERVED); n++) {
    const crowd = junctions.map((k) => {
      let sum = 0;
      around(k, (o) => {
        sum += people[o] as number;
      });
      return sum;
    });
    const pick = (score: (k: number, crowd: number) => number): number => {
      let [best, most] = [-1, 0];
      junctions.forEach((k, i) => {
        const s = score(k, crowd[i] as number);
        if (s > most) [best, most] = [k, s];
      });
      return best;
    };
    const a = pick((k, c) => c * (0.4 + (planner.far[k] as number)));
    if (a < 0) break;
    const b = pick((k, c) => {
      const off = turn(planner.angle[k] as number, planner.angle[a] as number);
      return off < 1.3 ? 0 : c * (0.4 + (planner.far[k] as number)) * off;
    });
    // One line runs from side to side through the bus station. The next one goes from a station at
    // the edge of town into the quiet streets round it, where no train comes.
    let [near, least] = [-1, planner.o.plan.mean * 0.7];
    for (const k of n % 2 === 1 ? change : []) {
      const [dx, dy] = [ways.x(k) - ways.x(a), ways.y(k) - ways.y(a)];
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d > 350 && d < least) [least, near] = [d, k];
    }
    const c =
      near < 0
        ? -1
        : pick((k, crowds) => {
            const [dx, dy] = [ways.x(k) - ways.x(near), ways.y(k) - ways.y(near)];
            const [ex, ey] = [ways.x(k) - ways.x(a), ways.y(k) - ways.y(a)];
            const [d, e] = [Math.sqrt(dx * dx + dy * dy), Math.sqrt(ex * ex + ey * ey)];
            return d < 350 || d > planner.o.plan.mean * 0.8 || e < 600 ? 0 : crowds;
          });
    const through = b < 0 ? [a, start] : [a, start, b];
    const via = near < 0 ? through : c < 0 ? [a, near] : [a, near, c];
    if (!lay(String(n + 1), via)) {
      around(a, (o) => {
        left -= people[o] as number;
        people[o] = 0;
      });
    }
  }
}
