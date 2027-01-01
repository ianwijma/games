/** How good the land, its zones and its buildings are. */
import { holds, type Poly } from "../map/poly";
import { type Settings, ZONES } from "../map/settings";
import { Stream } from "../map/stream";
import { heightAt } from "../map/terrain";
import type { City } from "../map/types";
import {
  abs,
  EMPTY,
  type Finding,
  far,
  hypot,
  type Land,
  max,
  mean,
  min,
  nearest,
  percent,
  round,
  type Spot,
  within,
} from "./common";

/** Every zone has about the share of the land it was given. */
export function shares(lands: Land[], settings: Settings): Finding {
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

export function riverNear(lands: Land[]): Finding {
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

export function richView(lands: Land[], city: City): Finding {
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
export function deadZones(lands: Land[]): Finding {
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
export function repeats(lands: Land[]): Finding {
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

export function landmarks(lands: Land[]): Finding {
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
