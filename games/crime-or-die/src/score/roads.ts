/** How good the roads of a map are to drive on. */
import type { Poly } from "../map/poly";
import type { ZoneName } from "../map/settings";
import { type City, ROAD } from "../map/types";
import {
  apart,
  at,
  type Finding,
  far,
  hypot,
  type Land,
  max,
  mean,
  median,
  min,
  type Spot,
  within,
} from "./common";

/** How much longer the way over the road is than a straight line. */
export function detours(lands: Land[]): Finding {
  const spots: { spot: Spot; bad: number }[] = [];
  const own = lands.map(({ ways, island }) => {
    const ratios: number[] = [];
    // Pairs spread over the island, the same ones every time.
    const pick = (k: number) => (k * 7919 + 13) % ways.count;
    for (let a = 0; a < 14; a++) {
      const from = pick(a);
      const { far: cost } = ways.from(from, () => 1);
      for (let b = 0; b < 36; b++) {
        const to = pick(100 + a * 36 + b);
        const direct = far(at(ways, from), at(ways, to));
        if (direct < 300 || cost[to] === Infinity) continue;
        const ratio = (cost[to] as number) / direct;
        ratios.push(ratio);
        if (ratio > 2) spots.push({ spot: at(ways, to), bad: ratio });
      }
    }
    return ratios.length > 0 ? mean(ratios) : island ? 1.2 : 1;
  });
  spots.sort((a, b) => b.bad - a.bad);
  return {
    area: "Roads",
    name: "Roads go where you want to be",
    why: "How much longer the road is than a straight line. Too short is dull, too long annoys.",
    found: `${mean(own).toFixed(2)}×`,
    wanted: "1.15× to 1.40×",
    score: mean(own.map((r) => 1 - min(1, max(1.15 - r, r - 1.4, 0) / 0.2))),
    spots: apart(
      spots.map((s) => s.spot),
      400,
    ),
  };
}

/** Seconds of driving between two junctions, per zone. */
const PACE: Partial<Record<ZoneName, [number, number]>> = {
  downtown: [7, 13],
  waterfront: [7, 13],
  "rich-side": [7, 15],
  "poor-side": [7, 13],
  suburbs: [8, 19],
  industry: [14, 27],
  "leisure-coast": [7, 13],
};
export function junctions(lands: Land[], city: City): Finding {
  const street = city.widths[ROAD.street] as number;
  const all: number[] = [];
  const scores: number[] = [];
  const spots: Spot[] = [];
  for (const { blocks } of lands) {
    for (const [zone, pace] of Object.entries(PACE) as [ZoneName, [number, number]][]) {
      const own = blocks.filter((b) => b.zone === zone);
      const seconds = own.flatMap(({ p }) => sidesOf(p).map((s) => (s + street) / 15));
      if (seconds.length < 8) continue;
      const m = median(seconds);
      all.push(m);
      const score = within(m, ...pace);
      scores.push(score);
      if (score < 1) spots.push(own[0] as Spot);
    }
  }
  return {
    area: "Roads",
    name: "A corner every few seconds",
    why: "In a chase you want a choice every 7 to 13 seconds, a bit less often in the suburbs.",
    found: `${mean(all).toFixed(0)} s`,
    wanted: "7 to 13 s in the city",
    score: scores.length > 0 ? mean(scores) : 1,
    spots,
  };
}
/** The sides of a block from corner to corner, so a bend does not count as one. */
function sidesOf(p: Poly): number[] {
  const n = p.x.length;
  const out: number[] = [];
  let run = 0;
  for (let i = 0; i < n; i++) {
    const [a, b, c] = [i, (i + 1) % n, (i + 2) % n];
    const [ex, ey] = [
      (p.x[b] as number) - (p.x[a] as number),
      (p.y[b] as number) - (p.y[a] as number),
    ];
    const [fx, fy] = [
      (p.x[c] as number) - (p.x[b] as number),
      (p.y[c] as number) - (p.y[b] as number),
    ];
    const long = hypot(ex, ey);
    run += long;
    const straight = (ex * fx + ey * fy) / (long * hypot(fx, fy) || 1);
    if (straight > 0.85) continue;
    if (run > 25) out.push(run);
    run = 0;
  }
  return out;
}

/** Long straight roads, where you can really drive fast. */
export function straights(lands: Land[]): Finding {
  const LONG = 600;
  const counts = lands.map(({ ways }) => {
    const used = new Set<number>();
    let count = 0;
    for (let e = 0; e < ways.long.length; e++) {
      if (used.has(e)) continue;
      const [a, b] = [ways.net.edges[e * 3] as number, ways.net.edges[e * 3 + 1] as number];
      let run = 0;
      const own = [e];
      // On from both ends, as long as the direction stays about the same.
      for (const [from, start] of [
        [a, b],
        [b, a],
      ] as const) {
        const len = ways.long[e] as number;
        const [ux, uy] = [
          (ways.x(start) - ways.x(from)) / len,
          (ways.y(start) - ways.y(from)) / len,
        ];
        let k: number = start;
        for (;;) {
          let next = -1;
          let best = 0.99;
          for (const o of ways.of(k)) {
            const q = ways.other(o, k);
            const long = ways.long[o] as number;
            const dot = ((ways.x(q) - ways.x(k)) * ux + (ways.y(q) - ways.y(k)) * uy) / (long || 1);
            if (dot > best && !own.includes(o)) [best, next] = [dot, o];
          }
          if (next < 0) break;
          own.push(next);
          run += ways.long[next] as number;
          k = ways.other(next, k);
        }
      }
      run += ways.long[e] as number;
      if (run < LONG) continue;
      count++;
      for (const o of own) used.add(o);
    }
    return count;
  });
  return {
    area: "Roads",
    name: "Room to go fast",
    why: "Main roads that run straight on for 600 m or more.",
    found: `${mean(counts).toFixed(0)} on an island`,
    wanted: "at least 3",
    score: mean(counts.map((c) => within(min(c, 3), 3, Infinity))),
    spots: lands.flatMap((l, k) => ((counts[k] as number) < 3 ? [l.island] : [])),
  };
}

/** Two main roads that meet at such a sharp angle that nobody can take the turn. */
export function corners(lands: Land[]): Finding {
  const spots: Spot[] = [];
  let all = 0;
  for (const { ways } of lands) {
    for (let k = 0; k < ways.count; k++) {
      if (ways.degree(k) < 3) continue;
      all++;
      const ways_ = [...ways.of(k)].map((e) => {
        const o = ways.other(e, k);
        const long = (ways.long[e] as number) || 1;
        return [(ways.x(o) - ways.x(k)) / long, (ways.y(o) - ways.y(k)) / long] as const;
      });
      const sharp = ways_.some(([ax, ay], i) =>
        ways_.slice(i + 1).some(([bx, by]) => ax * bx + ay * by > 0.866),
      );
      if (sharp) spots.push(at(ways, k));
    }
  }
  const part = spots.length / max(1, all);
  return {
    area: "Roads",
    name: "Turns you can take",
    why: "Main roads that meet at less than 30° leave a corner no car gets round.",
    found: `${spots.length} of ${all} too sharp`,
    wanted: "less than 2%",
    score: max(0, 1 - max(0, part - 0.02) / 0.06),
    spots,
  };
}

/** Boeing's order: 0 when streets run in every direction, 1 for one strict grid. */
export function order(lands: Land[]): Finding {
  const own = lands.map(({ blocks }) => {
    const bins = new Float64Array(36);
    for (const { p } of blocks) {
      const n = p.x.length;
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        const [ex, ey] = [
          (p.x[j] as number) - (p.x[i] as number),
          (p.y[j] as number) - (p.y[i] as number),
        ];
        const angle = Math.atan2(ey, ex) / (Math.PI * 2) + 1;
        for (const turn of [0, 0.5]) {
          const bin = Math.floor(((angle + turn) % 1) * 36 + 0.5) % 36;
          bins[bin] = (bins[bin] as number) + hypot(ex, ey);
        }
      }
    }
    const all = bins.reduce((a, b) => a + b, 0);
    let entropy = 0;
    for (const b of bins) if (b > 0) entropy -= (b / all) * Math.log(b / all);
    const [most, grid] = [Math.log(36), Math.log(4)];
    return 1 - ((entropy - grid) / (most - grid)) ** 2;
  });
  return {
    area: "Roads",
    name: "Streets run in many directions",
    why: "One strict grid looks the same everywhere, and you lose your way.",
    found: mean(own).toFixed(2),
    wanted: "below 0.40",
    score: mean(own.map((o) => within(max(o, 0.4), 0, 0.4))),
    spots: lands.flatMap((l, k) => ((own[k] as number) > 0.4 ? [l.island] : [])),
  };
}

/** Where a bridge lands you can go more than one way, so the police cannot close it. */
export function waysOut(city: City, lands: Land[]): Finding {
  const spots: Spot[] = [];
  let all = 0;
  for (const { line, from, to } of city.bridges) {
    for (const [index, i] of [
      [from, 0],
      [to, line.length - 3],
    ] as const) {
      const land = lands.find((l) => l.island.index === index);
      if (!land) continue;
      const { ways } = land;
      const head = { x: line[i] as number, y: line[i + 1] as number };
      const inside = (k: number) => far(at(ways, k), head) < 500;
      let out = 0;
      for (let e = 0; e < ways.long.length; e++) {
        const [a, b] = [ways.net.edges[e * 3] as number, ways.net.edges[e * 3 + 1] as number];
        if (ways.road(e) !== ROAD.street && inside(a) !== inside(b)) out++;
      }
      all++;
      if (out < 2) spots.push(head);
    }
  }
  return {
    area: "Play",
    name: "Two ways off every bridge",
    why: "The police cannot trap you on a bridge by closing one road.",
    found: `${all - spots.length} of ${all} bridge ends`,
    wanted: "all",
    score: all === 0 ? 1 : max(0, 1 - (spots.length / all) * 2),
    spots,
  };
}
