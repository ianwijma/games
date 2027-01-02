/**
 * How good a map is to play on, from docs/crime-or-die/map.md section 11. Musts are yes or no. The
 * others give 1 on target and fall in a straight line to 0 where a value is off by half its target.
 *
 * Here they are asked. The map maker shows the musts that failed first, and then the others. Within each of those two the weakest comes
 * first, and equals keep this order. The checks are beside this file, by subject.
 */
import { finish } from "../map/bites";
import { numberOf, type Settings, type ZoneName } from "../map/settings";
import type { City } from "../map/types";
import {
  abs,
  type Check,
  EMPTY,
  type Finding,
  type Land,
  landOf,
  max,
  mean,
  min,
  percent,
  round,
  type Score,
  type Spot,
  within,
} from "./common";
import { deadZones, landmarks, repeats, richView, riverNear, shares } from "./land";
import { basics, joined, rivers, whole, zones } from "./musts";
import { reach, trips } from "./places";
import { corners, detours, junctions, order, straights, waysOut } from "./roads";

const HOMES: ZoneName[] = ["rich-side", "poor-side", "suburbs"];

export const scoreMap = (city: City, settings: Settings): Score =>
  finish(scoreInBites(city, settings));

/** The same, one check at a time: see `map/bites.ts`. */
export function* scoreInBites(city: City, settings: Settings): Generator<void, Score> {
  const big: Land[] = [];
  for (const island of city.islands) {
    if (island.theme >= 0) continue;
    big.push(landOf(island));
    yield;
  }
  const checks: Check[] = [];
  // Only the spot itself goes out, not all of the island or the block it was found in.
  const plain = (s: Spot): Spot => {
    const island = city.islands.find((i) => i === s);
    if (!island) return { x: s.x, y: s.y };
    const wide = island.shore.reduce((most, v, i) => max(most, abs(v - (i % 2 ? s.y : s.x))), 0);
    return { x: s.x, y: s.y, height: wide * 2.2 };
  };
  const add = (c: Finding, weight: number, must: boolean) => {
    checks.push({ ...c, spots: c.spots.map(plain), weight, must });
  };
  const must = (c: Finding) => add(c, 0, true);
  const judge = (weight: number, c: Finding) => add(c, weight, false);
  const setting = (name: string) => numberOf(settings, name);
  const perIsland = (score: (l: Land) => number) => mean(big.map(score));

  // --- Musts ---
  yield must(whole(big));
  yield must(joined(city, big));
  yield must(zones(big, settings));
  yield must(rivers(big));
  yield must(basics(big, settings));

  // --- Roads ---
  yield judge(2, detours(big));
  yield judge(3, junctions(big, city));
  yield judge(1, straights(big));
  yield judge(1, corners(big));
  yield judge(2, order(big));
  yield judge(2, waysOut(city, big));

  // --- Land and zones ---
  yield judge(2, shares(big, settings));
  if (big.some((l) => l.island.waters.some((w) => w.kind === "river"))) {
    yield judge(1, riverNear(big));
  }
  yield judge(1, richView(big, city));
  yield judge(2, deadZones(big));
  yield judge(2, repeats(big));
  if (setting("district-themes") > 0) yield judge(1, landmarks(big));

  // --- Places ---
  const density = setting("bank-density") / 100;
  if (density > 0) {
    yield judge(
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
    yield judge(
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
  yield judge(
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
  if (big.length > 1) yield judge(3, earning(big));
  if (city.bridges.length > 0 && big.length > 1) yield judge(2, trips(city, big));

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
