/**
 * TRY-OUT for task 12, never merged. Every town in numbers: how long it takes, what is wrong with it, how well the gates fit, and what is
 * left in it of a sea. `node try-field/run.mjs measure [way,way] [times]`
 */
import { inspect } from "../cli/inspect";
import { generate, makeCity } from "../src/map/generate";
import { heightAt } from "../src/map/terrain";
import { holds, polyAt } from "../src/map/poly";
import { ZONES } from "../src/map/settings";
import { outline } from "../src/map/taken";
import { withQuays } from "../src/map/quays";
import { type City, PATH, SHORE, SPOT, SPOT_STRIDE } from "../src/map/types";
import { scoreMap } from "../src/score/score";
import { SEEDS, SIZES, townOf, WAYS } from "./towns";

const [, , ways = Object.keys(WAYS).join(), times = "3"] = process.argv;
const names = Object.fromEntries(Object.entries(SPOT).map(([name, n]) => [n, name]));
/** Things that only make sense at a sea or on it. */
const SEA = /boat|ship|ferry|lighthouse|towel|parasol|lounger|lifeguard|buoy|waterdoor|gantry|barge|tug|yacht|mooring|bollard/;
const WET: number[] = [PATH.basin, PATH.quay, PATH.wall];

function timed(size: number, seed: string, way: string): [city: City, best: number] {
  const settings = townOf(size, seed, way);
  let best = Infinity;
  for (let k = 0; k < Number(times); k++) {
    const start = performance.now();
    for (const _ of generate(settings));
    best = Math.min(best, performance.now() - start);
  }
  return [makeCity(settings), best];
}

function facts(city: City, size: number, seed: string, way: string, ms: number) {
  const [town] = city.islands;
  if (!town) throw new Error("no town");
  const whole = withQuays(city).islands[0] as typeof town;
  const [land, inside] = [outline(town.shore), outline(town.city)];
  const sea: Record<string, number> = {};
  let past = 0;
  whole.spotKind.forEach((kind, i) => {
    const [x, y] = [whole.spots[i * SPOT_STRIDE] as number, whole.spots[i * SPOT_STRIDE + 1] as number];
    const name = names[kind] ?? "?";
    if (SEA.test(name)) sea[name] = (sea[name] ?? 0) + 1;
    if (!holds(land, x, y)) past++;
  });
  let [pathsPast, wet] = [0, 0];
  for (let i = 0; i < whole.paths.kind.length; i++) {
    const p = polyAt(whole.paths, i);
    if (WET.includes(whole.paths.kind[i] as number)) wet++;
    if (p.x.some((x, k) => !holds(land, x, p.y[k] as number))) pathsPast++;
  }
  // How far the nearest point of the main roads is from where each gate meets the edge of the town.
  const { nodes } = town.roads;
  const gates = (town.field?.gates ?? []).map((g) => {
    let near = Infinity;
    for (let i = 0; i < nodes.length; i += 2) {
      const [dx, dy] = [(nodes[i] as number) - g.x, (nodes[i + 1] as number) - g.y];
      near = Math.min(near, Math.sqrt(dx * dx + dy * dy));
    }
    return { road: g.road, off: +g.off.toFixed(2), near: Math.round(near) };
  });
  let [high, lowest] = [0, 0];
  for (let i = 0; i < town.shore.length; i += 2) {
    high = Math.max(high, heightAt(city.terrain, town.shore[i] as number, town.shore[i + 1] as number));
  }
  // Main roads that stop without going anywhere: one piece of road at a point.
  const count = new Map<number, number>();
  for (let i = 0; i < town.streets.edges.length; i += 3) {
    for (const k of [0, 1]) {
      const n = town.streets.edges[i + k] as number;
      count.set(n, (count.get(n) ?? 0) + 1);
    }
  }
  for (const n of count.values()) if (n === 1) lowest++;
  const zones: Record<string, number> = {};
  let out = 0;
  town.blocks.kind.forEach((kind, b) => {
    const name = ZONES[kind] ?? "?";
    zones[name] = (zones[name] ?? 0) + 1;
    const p = polyAt(town.blocks, b);
    if (p.x.some((x, k) => !holds(inside, x, p.y[k] as number))) out++;
  });
  const score = scoreMap(city, townOf(size, seed, way));
  const lost = score.checks.filter((c) => c.must && c.score < 1).map((c) => `${c.name}: ${c.found}`);
  return {
    ...{ way, size, seed, ms: Math.round(ms), code: city.code, buildings: town.buildingKind.length },
    ...{ score: score.total, lost, mistakes: inspect(city).map((f) => `${f.count}x ${f.what} @${f.x},${f.y}`) },
    ...{ gates, deadEnds: lowest, edgeHigh: +high.toFixed(2), blocksOutside: out },
    ...{ sea, spotsPast: past, pathsPast, wetPaths: wet, airport: (zones.airport ?? 0) > 0, zones },
    ...{ places: Object.groupBy(town.places, (p) => p.kind), field: town.shoreKind.includes(SHORE.field) },
  };
}

// The first map in a program is twice as slow.
for (const way of ["coast", "ring"]) timed(5.5, "warm", way);
for (const size of SIZES) {
  for (const way of ways.split(",")) {
    for (const seed of SEEDS) {
      try {
        const [city, ms] = timed(size, seed, way);
        const { places, ...rest } = facts(city, size, seed, way, ms);
        const kinds = Object.fromEntries(Object.entries(places).map(([k, v]) => [k, v?.length]));
        console.log(JSON.stringify({ ...rest, places: kinds }));
      } catch (error) {
        console.log(JSON.stringify({ way, size, seed, error: String((error as Error).stack).slice(0, 600) }));
      }
    }
  }
}
