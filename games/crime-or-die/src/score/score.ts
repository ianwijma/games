/**
 * How good a map is to play on, from docs/crime-or-die/map.md section 11. Musts are yes or no. The
 * others give 1 on target and fall in a straight line to 0 where a value is off by half its target.
 */
import { polyAt } from "../map/lots";
import { Ways } from "../map/network";
import { area, centroid, holds, type Poly } from "../map/poly";
import { numberOf, type Settings, ZONES, type ZoneName } from "../map/settings";
import { Stream } from "../map/stream";
import { heightAt } from "../map/terrain";
import { type City, type Island, ROAD } from "../map/types";

export interface Spot {
  x: number;
  y: number;
  /** How many metres you need to see for it. Only set for a whole island. */
  height?: number;
}
export interface Check {
  area: "Land" | "Roads" | "Zones" | "Places" | "Play";
  name: string;
  /** What it says about the game, for someone who never read the rules. */
  why: string;
  /** What this map has, and what it should have. */
  found: string;
  wanted: string;
  /** 0 to 1. */
  score: number;
  weight: number;
  /** A map that fails this one is no good, whatever the other numbers say. */
  must: boolean;
  /** Where it goes wrong, the worst first. */
  spots: Spot[];
}
export interface Score {
  /** 0 to 100, over everything that is not a must. */
  total: number;
  checks: Check[];
}

const { round, hypot, min, max, abs } = Math;
const percent = (part: number): string => `${round(part * 100)}%`;
const mean = (list: number[]): number =>
  list.length === 0 ? 0 : list.reduce((a, b) => a + b, 0) / list.length;
const median = (list: number[]): number => {
  const sorted = [...list].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? 0;
};
/** 1 inside the range, and a straight line down to 0 at half of the limit outside it. */
export function within(value: number, low: number, high: number): number {
  if (value < low) return max(0, 1 - (low - value) / (low / 2));
  if (value > high) return max(0, 1 - (value - high) / (high / 2));
  return 1;
}
const far = (a: Spot, b: Spot): number => hypot(a.x - b.x, a.y - b.y);
const nearest = (from: Spot, list: Spot[]): number => {
  let best = Infinity;
  for (const s of list) best = min(best, far(from, s));
  return best;
};

/** What every check needs of an island, worked out once. */
interface Land {
  island: Island;
  name: string;
  blocks: { p: Poly; zone: ZoneName; size: number; x: number; y: number }[];
  ways: Ways;
  /** The point of the road network in the middle of the city. */
  hub: number;
}

/** Parts of the island where people live and work. */
const EMPTY: ZoneName[] = ["parks", "countryside", "airport"];
const HOMES: ZoneName[] = ["rich-side", "poor-side", "suburbs"];

function landOf(island: Island): Land {
  const blocks = Array.from({ length: island.blocks.kind.length }, (_, b) => {
    const p = polyAt(island.blocks, b);
    const [x, y] = centroid(p);
    return { p, zone: ZONES[island.blocks.kind[b] as number] as ZoneName, size: area(p), x, y };
  });
  const ways = new Ways(island.roads);
  let hub = 0;
  for (let k = 0; k < ways.count; k++) {
    if (far(at(ways, k), island) < far(at(ways, hub), island)) hub = k;
  }
  return { island, name: island.name, blocks, ways, hub };
}
const at = (ways: Ways, k: number): Spot => ({ x: ways.x(k), y: ways.y(k) });
const closestTo = (ways: Ways, spot: Spot): number => {
  let best = 0;
  for (let k = 1; k < ways.count; k++) {
    if (far(at(ways, k), spot) < far(at(ways, best), spot)) best = k;
  }
  return best;
};

/** Metres per second on a road, from map.md section 9. */
const speedOn = (road: number): number => (road === ROAD.highway ? 35 : 15);

type Finding = Omit<Check, "must" | "weight">;

export function scoreMap(city: City, settings: Settings): Score {
  const big = city.islands.filter((i) => i.theme < 0).map(landOf);
  const checks: Check[] = [];
  // Only the spot itself goes out, not all of the island or the block it was found in.
  const plain = (s: Spot): Spot => {
    const island = city.islands.find((i) => i === s);
    if (!island) return { x: s.x, y: s.y };
    const wide = island.shore.reduce((most, v, i) => max(most, abs(v - (i % 2 ? s.y : s.x))), 0);
    return { x: s.x, y: s.y, height: wide * 2.2 };
  };
  const add = (c: Finding, weight: number, must: boolean) =>
    checks.push({ ...c, spots: c.spots.map(plain), weight, must });
  const must = (c: Finding) => add(c, 0, true);
  const judge = (weight: number, c: Finding) => add(c, weight, false);
  const setting = (name: string) => numberOf(settings, name);
  const perIsland = (score: (l: Land) => number) => mean(big.map(score));

  // --- Musts ---
  must(whole(big));
  must(joined(city, big));
  must(zones(big, settings));
  must(rivers(big));
  must(basics(big, settings));

  // --- Roads ---
  judge(2, detours(big));
  judge(3, junctions(big, city));
  judge(1, straights(big));
  judge(1, corners(big));
  judge(2, order(big));
  judge(2, waysOut(city, big));

  // --- Land and zones ---
  judge(2, shares(big, settings));
  if (big.some((l) => l.island.waters.some((w) => w.kind === "river"))) judge(1, riverNear(big));
  judge(1, richView(big, city));
  judge(2, deadZones(big));
  judge(2, repeats(big));
  if (setting("district-themes") > 0) judge(1, landmarks(big));

  // --- Places ---
  const density = setting("bank-density") / 100;
  if (density > 0) {
    judge(
      3,
      reach(big, {
        name: "A bank is never far",
        why: "Carrying money home has to be exciting, not a long drive.",
        metres: 1400 / Math.sqrt(density),
        to: ({ island }) => island.places.filter((p) => p.kind === "bank"),
        from: (zone) => !EMPTY.includes(zone),
        wanted: 0.9,
      }),
    );
  }
  if (big.some((l) => l.island.transit.stops.length > 0)) {
    judge(
      2,
      reach(big, {
        name: "A stop is never far",
        why: "Without a car you still get everywhere.",
        metres: 500,
        to: ({ island }) => island.transit.stops,
        from: (zone) => !EMPTY.includes(zone),
        wanted: 0.9,
      }),
    );
  }
  judge(
    1,
    reach(big, {
      name: "A park near every home",
      why: "Green spots break up the houses, and you lose the police there.",
      metres: 600,
      to: ({ blocks }) => blocks.filter((b) => b.zone === "parks"),
      from: (zone) => HOMES.includes(zone),
      wanted: 0.8,
    }),
  );
  if (big.length > 1) judge(3, earning(big));
  if (city.bridges.length > 0 && big.length > 1) judge(2, trips(city, big));

  // --- Play ---
  if (setting("jumps") > 0) judge(2, jumps(big));

  const judged = checks.filter((c) => !c.must);
  const weight = judged.reduce((sum, c) => sum + c.weight, 0);
  const total = judged.reduce((sum, c) => sum + c.score * c.weight, 0) / max(1, weight);
  return { total: round(total * 100), checks };

  function earning(lands: Land[]): Finding {
    // Banks, stores, the chop shop, jumps: whatever pays, per square kilometre of city.
    const rich = lands.map(({ island, blocks }) => {
      const built = blocks.filter((b) => !EMPTY.includes(b.zone));
      const pays = island.places.filter((p) => !["hospital", "police", "jetty"].includes(p.kind));
      return pays.length / max(0.1, built.reduce((sum, b) => sum + b.size, 0) / 1e6);
    });
    const hub = rich[0] as number;
    const others = rich.slice(1).map((r) => r / max(0.01, hub));
    const worst = min(...others);
    return {
      area: "Places",
      name: "Every island is worth the trip",
      why: "As much to earn per square kilometre as on the main island.",
      found: percent(worst),
      wanted: "at least 90%",
      score: perOther(others),
      spots: lands
        .slice(1)
        .flatMap(({ island }, k) => ((others[k] as number) < 0.9 ? [island] : [])),
    };
  }
  function perOther(others: number[]): number {
    return mean(others.map((o) => within(min(o, 0.9), 0.9, 1)));
  }
  function jumps(lands: Land[]): Finding {
    const own = lands.map(({ island }) => {
      const trucks = island.places.filter((p) => p.kind === "jump").length;
      const ramps = island.places.filter((p) => p.kind === "ramp").length;
      return { trucks, all: trucks + ramps, least: island.index === 0 ? 50 : 25 };
    });
    const all = own.reduce((sum, o) => sum + o.all, 0);
    return {
      area: "Play",
      name: "Enough jumps",
      why: "Trucks with a ramp on main roads, and ramps of earth on the land.",
      found: `${all} on the map`,
      wanted: "25 on an island, 50 on the main one",
      score: perIsland((l) => {
        const o = own[lands.indexOf(l)] as (typeof own)[number];
        return within(min(o.all, o.least), o.least, Infinity);
      }),
      spots: lands.flatMap(({ island }, k) => {
        const o = own[k] as (typeof own)[number];
        return o.all < o.least ? [island] : [];
      }),
    };
  }
}

/** All main roads of an island hang together. */
function whole(lands: Land[]): Finding {
  const spots: Spot[] = [];
  for (const { ways, hub } of lands) {
    const { far: cost } = ways.from(hub, () => 1);
    for (let k = 0; k < ways.count; k++) if (cost[k] === Infinity) spots.push(at(ways, k));
  }
  return {
    area: "Roads",
    name: "Every road can be reached",
    why: "No part of an island is cut off from the rest.",
    found: spots.length === 0 ? "yes" : `${spots.length} points cut off`,
    wanted: "yes",
    score: spots.length === 0 ? 1 : 0,
    spots,
  };
}

/** You can drive from every island to every other one. One that is meant to have no bridge has a ferry instead. */
function joined(city: City, lands: Land[]): Finding {
  const seen = new Set([lands[0]?.island.index ?? 0]);
  for (let k = 0; k < city.islands.length; k++) {
    for (const { from, to } of city.bridges) {
      if (seen.has(from)) seen.add(to);
      if (seen.has(to)) seen.add(from);
    }
  }
  const lost = city.islands.filter((i) => !i.far && !seen.has(i.index));
  return {
    area: "Roads",
    name: "Bridges to every island",
    why: "A boat is a choice, not the only way.",
    found: lost.length === 0 ? "yes" : `${lost.length} without one`,
    wanted: "yes",
    score: lost.length === 0 ? 1 : 0,
    spots: lost,
  };
}

function zones(lands: Land[], settings: Settings): Finding {
  const missing: Spot[] = [];
  const names = new Set<string>();
  for (const { island, blocks } of lands) {
    // One without a bridge is of one kind, and that kind is nowhere else.
    if (island.far) continue;
    for (const zone of ZONES) {
      if (zone === "ultra-rich") continue;
      const share = settings[`${zone}-share`];
      if (typeof share === "number" && share < 4) continue;
      if (zone === "airport" && (island.index > 0 || settings.airports === 0)) continue;
      if (blocks.some((b) => b.zone === zone)) continue;
      missing.push(island);
      names.add(zone);
    }
  }
  return {
    area: "Zones",
    name: "Every zone is there",
    why: "Each island has a downtown, homes, industry, a beach side and so on.",
    found: missing.length === 0 ? "yes" : `no ${[...names].join(", ")}`,
    wanted: "yes",
    score: missing.length === 0 ? 1 : 0,
    spots: missing,
  };
}

function rivers(lands: Land[]): Finding {
  const spots: Spot[] = [];
  for (const { island } of lands) {
    const shore: Poly = { x: [], y: [], tag: [] };
    for (let i = 0; i < island.shore.length; i += 2) {
      shore.x.push(island.shore[i] as number);
      shore.y.push(island.shore[i + 1] as number);
    }
    for (const water of island.waters) {
      const s = new Stream(water);
      const [x, y] = s.spot(s.count - 1, 0);
      if (holds(shore, x, y)) spots.push({ x, y });
    }
  }
  return {
    area: "Land",
    name: "Rivers reach the sea",
    why: "A boat can always get in and out.",
    found: spots.length === 0 ? "yes" : `${spots.length} do not`,
    wanted: "yes",
    score: spots.length === 0 ? 1 : 0,
    spots,
  };
}

function basics(lands: Land[], settings: Settings): Finding {
  const wanted = (
    [
      ["bank", "bank-density"],
      ["safehouse", "safehouses"],
      ["hospital", "emergency-services"],
      ["police", "emergency-services"],
      ["chop-shop", "car-services"],
      ["respray", "car-services"],
      ["store", "stores"],
    ] as const
  ).filter(([, name]) => numberOf(settings, name) > 0);
  const lacking = new Set<string>();
  const spots = lands.flatMap(({ island }) => {
    const gone = wanted.filter(([kind]) => !island.places.some((p) => p.kind === kind));
    for (const [kind] of gone) lacking.add(kind);
    return gone.length > 0 ? [island] : [];
  });
  return {
    area: "Places",
    name: "Every island has the basics",
    why: "A bank, a safehouse, a hospital, police, stores, a chop shop and a respray.",
    found: spots.length === 0 ? "yes" : `no ${[...lacking].join(", ")}`,
    wanted: "yes",
    score: spots.length === 0 ? 1 : 0,
    spots,
  };
}

/** How much longer the way over the road is than a straight line. */
function detours(lands: Land[]): Finding {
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
function junctions(lands: Land[], city: City): Finding {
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
function straights(lands: Land[]): Finding {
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
function corners(lands: Land[]): Finding {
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
function order(lands: Land[]): Finding {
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
function waysOut(city: City, lands: Land[]): Finding {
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

/** Every zone has about the share of the land it was given. */
function shares(lands: Land[], settings: Settings): Finding {
  const off = lands.map(({ blocks }) => {
    const all = blocks.reduce((sum, b) => sum + b.size, 0);
    let gap = 0;
    let named = 0;
    let have = 0;
    for (const zone of ZONES) {
      const share = settings[`${zone}-share`];
      const own = blocks.filter((b) => b.zone === zone).reduce((sum, b) => sum + b.size, 0) / all;
      if (zone === "airport") continue;
      if (typeof share !== "number") continue;
      named += share / 100;
      have += own;
      gap += abs(own - share / 100);
    }
    // The suburbs take what is left.
    return (gap + abs(max(0, 1 - named) - (1 - have))) / 2;
  });
  return {
    area: "Zones",
    name: "Zones have the size you asked for",
    why: "How much land lies in another zone than the settings say.",
    found: percent(mean(off)),
    wanted: "less than 12%",
    score: mean(off.map((o) => max(0, 1 - max(0, o - 0.12) / 0.12))),
    spots: lands.flatMap((l, k) => ((off[k] as number) > 0.12 ? [l.island] : [])),
  };
}

function riverNear(lands: Land[]): Finding {
  const gaps = lands.flatMap(({ island, blocks }) => {
    const river = island.waters.find((w) => w.kind === "river");
    if (!river) return [];
    const s = new Stream(river);
    const spots = Array.from({ length: s.count }, (_, i) => {
      const [x, y] = s.spot(i, 0);
      return { x, y };
    });
    const town = blocks.filter((b) => b.zone === "downtown");
    return [{ island, gap: min(...town.map((b) => nearest(b, spots)), 9999) }];
  });
  return {
    area: "Land",
    name: "The river passes downtown",
    why: "A boat brings you into the middle of the city.",
    found: `${round(mean(gaps.map((g) => g.gap)))} m`,
    wanted: "within 500 m",
    score: mean(gaps.map((g) => within(max(g.gap, 500), 0, 500))),
    spots: gaps.filter((g) => g.gap > 500).map((g) => g.island),
  };
}

function richView(lands: Land[], city: City): Finding {
  const good = lands.map(({ blocks }) => {
    const rich = blocks.filter((b) => b.zone === "rich-side");
    const coast = blocks.filter((b) => b.zone === "leisure-coast");
    return (
      rich.length === 0 ||
      rich.some((b) => nearest(b, coast) < 350 || heightAt(city.terrain, b.x, b.y) > 6)
    );
  });
  return {
    area: "Zones",
    name: "The rich have a view",
    why: "The rich side lies next to the beach or on a hill.",
    found: `${good.filter(Boolean).length} of ${good.length} islands`,
    wanted: "all",
    score: mean(good.map(Number)),
    spots: lands.flatMap((l, k) => (good[k] ? [] : [l.island])),
  };
}

/** Land inside a block that lies far from any road. */
function deadZones(lands: Land[]): Finding {
  const spots: { spot: Spot; deep: number }[] = [];
  let [dead, all] = [0, 0];
  const STEP = 45;
  for (const { blocks } of lands) {
    for (const { p, zone, size } of blocks) {
      if (EMPTY.includes(zone)) continue;
      all += size;
      // Nothing in here can lie far from the edge.
      if (size < 60_000) continue;
      const [x0, x1] = [min(...p.x), max(...p.x)];
      const [y0, y1] = [min(...p.y), max(...p.y)];
      let worst = { spot: { x: x0, y: y0 }, deep: 0 };
      for (let x = x0; x < x1; x += STEP) {
        for (let y = y0; y < y1; y += STEP) {
          if (!holds(p, x, y)) continue;
          const deep = toEdge(p, x, y);
          if (deep < 150) continue;
          dead += STEP * STEP;
          if (deep > worst.deep) worst = { spot: { x, y }, deep };
        }
      }
      if (worst.deep > 0) spots.push(worst);
    }
  }
  spots.sort((a, b) => b.deep - a.deep);
  const part = dead / max(1, all);
  return {
    area: "Roads",
    name: "No dead middles",
    why: "City land more than 150 m from any road is a hole in the map.",
    found: `${(part * 100).toFixed(1)}%`,
    wanted: "less than 3%",
    score: max(0, 1 - max(0, part - 0.03) / 0.015),
    spots: spots.map((s) => s.spot),
  };
}
function toEdge(p: Poly, x: number, y: number): number {
  let best = Infinity;
  const n = p.x.length;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const [ax, ay] = [p.x[i] as number, p.y[i] as number];
    const [ex, ey] = [(p.x[j] as number) - ax, (p.y[j] as number) - ay];
    const t = min(1, max(0, ((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey || 1)));
    best = min(best, hypot(ax + ex * t - x, ay + ey * t - y));
  }
  return best;
}

/** One design that is everywhere makes a zone look like a copy. */
function repeats(lands: Land[]): Finding {
  const tops: { land: Land; part: number }[] = [];
  for (const land of lands) {
    const { buildingKind, buildingZone } = land.island;
    ZONES.forEach((zone, z) => {
      if (EMPTY.includes(zone)) return;
      const count = new Map<number, number>();
      let all = 0;
      buildingZone.forEach((own, b) => {
        if (own !== z) return;
        const kind = buildingKind[b] as number;
        count.set(kind, (count.get(kind) ?? 0) + 1);
        all++;
      });
      if (all >= 40) tops.push({ land, part: max(...count.values()) / all });
    });
  }
  const part = mean(tops.map((t) => t.part));
  return {
    area: "Zones",
    name: "Different buildings",
    why: "How much of a zone is its most common building.",
    found: percent(part),
    wanted: "less than 33%",
    score: mean(tops.map((t) => within(max(t.part, 0.33), 0, 0.33))),
    spots: [...new Set(tops.filter((t) => t.part > 0.4).map((t) => t.land.island))],
  };
}

function landmarks(lands: Land[]): Finding {
  const spots: Spot[] = [];
  let all = 0;
  for (const { island, blocks } of lands) {
    const own = island.districts.filter((d) => d.theme >= 0);
    all += own.length;
    const stands = own.flatMap((d) => (d.landmark >= 0 ? [blocks[d.landmark] as Spot] : []));
    for (const d of own) if (d.landmark < 0) spots.push(d);
    stands.forEach((s, i) => {
      if (stands.slice(0, i).some((o) => far(o, s) < 350)) spots.push(s);
    });
  }
  return {
    area: "Zones",
    name: "A landmark in every district",
    why: "You know where you are by what you see, never two next to each other.",
    found: percent(1 - spots.length / max(1, all)),
    wanted: "at least 90%",
    score: within(min(1 - spots.length / max(1, all), 0.9), 0.9, 1),
    spots,
  };
}

/** How many blocks lie close enough to something. */
function reach(
  lands: Land[],
  o: {
    name: string;
    why: string;
    metres: number;
    to: (l: Land) => Spot[];
    from: (zone: ZoneName) => boolean;
    wanted: number;
  },
): Finding {
  const spots: { spot: Spot; gap: number }[] = [];
  const parts = lands.map((land) => {
    const to = o.to(land);
    const own = land.blocks.filter((b) => o.from(b.zone));
    let near = 0;
    for (const b of own) {
      const gap = nearest(b, to);
      if (gap <= o.metres) near++;
      else spots.push({ spot: b, gap });
    }
    return near / max(1, own.length);
  });
  spots.sort((a, b) => b.gap - a.gap);
  return {
    area: "Places",
    name: o.name,
    why: `${o.why} Within ${round(o.metres / 50) * 50} m.`,
    found: percent(mean(parts)),
    wanted: `at least ${percent(o.wanted)}`,
    score: mean(parts.map((p) => within(min(p, o.wanted), o.wanted, 1))),
    spots: apart(
      spots.map((s) => s.spot),
      o.metres * 0.6,
    ),
  };
}

/** The drive from the middle of the main island to the middle of every other one. */
function trips(city: City, lands: Land[]): Finding {
  const seconds = (land: Land) => {
    const cost = (e: number) => 1 / speedOn(land.ways.road(e));
    return (from: number) => land.ways.from(from, cost).far;
  };
  /** Per island: the best time so far, from the main one. */
  const best = new Map<number, number>([[lands[0]?.island.index ?? 0, 0]]);
  const heads = city.bridges.flatMap(({ line, from, to, road }) => {
    const [a, b] = [
      lands.find((l) => l.island.index === from),
      lands.find((l) => l.island.index === to),
    ];
    if (!a || !b) return [];
    let long = 0;
    for (let i = 3; i < line.length; i += 3) {
      long += hypot(
        (line[i] as number) - (line[i - 3] as number),
        (line[i + 1] as number) - (line[i - 2] as number),
      );
    }
    const end = (i: number): Spot => ({ x: line[i] as number, y: line[i + 1] as number });
    const over = long / speedOn(road);
    const [first, last] = [end(0), end(line.length - 3)];
    const inside = (l: Land, spot: Spot) => seconds(l)(closestTo(l.ways, spot))[l.hub] as number;
    const time = inside(a, first) + over + inside(b, last);
    return [{ from, to, time }];
  });
  for (let k = 0; k < lands.length; k++) {
    for (const { from, to, time } of heads) {
      for (const [a, b] of [
        [from, to],
        [to, from],
      ] as const) {
        const now = best.get(a);
        if (now !== undefined && now + time < (best.get(b) ?? Infinity)) best.set(b, now + time);
      }
    }
  }
  const others = lands.slice(1);
  const times = others.map((l) => (best.get(l.island.index) ?? 1e4) / 60);
  return {
    area: "Play",
    name: "Another island is a short drive",
    why: "From the main downtown to the middle of every other island.",
    found: `${max(...times).toFixed(1)} min at most`,
    wanted: "at most 6 min",
    score: mean(times.map((t) => within(max(t, 6), 0, 6))),
    spots: others.flatMap((l, k) => ((times[k] as number) > 6 ? [l.island] : [])),
  };
}

/** Only one of every group of spots that lie close together. */
function apart(spots: Spot[], gap: number): Spot[] {
  const out: Spot[] = [];
  for (const s of spots) {
    if (out.length >= 60) break;
    if (out.every((o) => far(o, s) > gap)) out.push(s);
  }
  return out;
}
