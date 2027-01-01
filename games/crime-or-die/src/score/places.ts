/** How far everything is, and how long a trip takes. */
import type { Ways } from "../map/network";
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
  min,
  nearest,
  percent,
  round,
  type Spot,
  within,
} from "./common";

const closestTo = (ways: Ways, spot: Spot): number => {
  let best = 0;
  for (let k = 1; k < ways.count; k++) {
    if (far(at(ways, k), spot) < far(at(ways, best), spot)) best = k;
  }
  return best;
};

/** Metres per second on a road, from map.md section 9. */
const speedOn = (road: number): number => (road === ROAD.highway ? 35 : 15);

/** How many blocks lie close enough to something. */
export function reach(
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
export function trips(city: City, lands: Land[]): Finding {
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
