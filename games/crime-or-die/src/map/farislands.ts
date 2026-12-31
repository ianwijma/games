/**
 * Islands without a bridge (rows 498 to 504): you only get there over the water. They come after all others, with dice of their own,
 * so the rest of a city stays exactly where it is without them. This picks which ones there are, how big they are and where they lie.
 * What is on them is in files of their own, such as `reserve.ts`. See docs/crime-or-die/new-islands.md.
 */
import { RAYS } from "./coast";
import { clamp, cos, Rng, sin, TAU } from "./num";
import { cityRadiusAt, type Plan, radiusAt } from "./plan";
import { numberOf, type Settings, ULTRA, ZONES } from "./settings";
import { islandName, shape } from "./shape";
import { type City, type Island, SHORE } from "./types";

/** What can be on such an island. One island can have more than one of them. */
export const FAR_PARTS = ["mansions", "casino", "prison", "smugglers", "nature"] as const;
export type FarPart = (typeof FAR_PARTS)[number];

interface Wish {
  parts: FarPart[];
  /** Metres from end to end. */
  size: number;
}

/** How the parts go together, per value of the setting. */
const TOGETHER: Readonly<Record<string, readonly (readonly FarPart[])[]>> = {
  two: [["mansions", "casino"]],
  none: [],
};

/** The islands that the settings ask for. */
export function wishesOf(settings: Settings): Wish[] {
  const metres = (name: string) => numberOf(settings, name) * 1000;
  const out: Wish[] = [];
  // This one first: so it stays where it is, whatever else there is.
  if (settings["nature-island"] === true) {
    out.push({ parts: ["nature"], size: metres("nature-island-size") });
  }
  for (const parts of TOGETHER[String(settings["boat-islands"])] ?? []) {
    out.push({ parts: [...parts], size: metres("rich-island-size") });
  }
  // And this one last, for the same reason. The smugglers come on it later.
  if (settings["prison-island"] === true) {
    out.push({ parts: ["prison"], size: metres("prison-island-size") });
  }
  return out;
}
/** Without a road along the sea but at the ferry, and nobody lives there: no lamps, no beach life, no places for cars. */
export const isWild = (far: { parts: readonly FarPart[] } | undefined): boolean =>
  far?.parts.some((p) => p === "nature" || p === "prison") === true;
/** How much the size of an island differs from what the settings say, from city to city. */
const VARIES = [0.87, 1.15] as const;

/**
 * The islands that you can drive to, where a wanted car can stand and somebody can have a job. Those without a bridge come after all of
 * these, so the numbers here are those of the city.
 */
export const drivable = ({ islands }: Pick<City, "islands">): readonly Island[] =>
  islands.filter((i) => !i.far);

/** The zone that the coast and the crowd of such an island go by. */
const zoneOf = (parts: readonly FarPart[]): number =>
  parts.includes("mansions") || parts.includes("casino") ? ULTRA : ZONES.indexOf("countryside");

/** What the coast looks like: a rich island has beaches, a rough one has rocks. */
function coastFor(settings: Settings, parts: readonly FarPart[]): Settings {
  const own = (more: Record<string, number>): Settings => {
    // What somebody switched off for the whole map stays off here too.
    const on = Object.entries(more).filter(([name]) => numberOf(settings, name) > 0);
    return { ...settings, ...Object.fromEntries(on) };
  };
  if (parts.includes("nature")) {
    return own({ "beach-coast": 34, "sea-wall-coast": 0, "marsh-coast": 20 });
  }
  if (parts.includes("mansions") || parts.includes("casino")) {
    return own({ "beach-coast": 30, "marsh-coast": 0, "coast-park-width": 60 });
  }
  // Round and small, so there is room for the wall of the prison.
  return own({
    ...{ "beach-coast": 6, "sea-wall-coast": 0, "rocky-coast": 40, "cliff-coast": 45 },
    ...{ "coast-stretch": 10, "coast-lobe-size": 6, "coast-wildness": 40, "coast-park-width": 40 },
  });
}

type Spot = readonly [x: number, y: number];
/** What an island may not lie on: bridges and the railway, as lines over the sea. */
export type Ways = readonly (readonly Spot[])[];

/** Square metres from a spot to a line, about: to its points, which lie close enough together. */
function offWay(x: number, y: number, way: readonly Spot[]): number {
  let least = Infinity;
  for (let k = 0; k + 1 < way.length; k++) {
    const [[ax, ay], [bx, by]] = [way[k] as Spot, way[k + 1] as Spot];
    const [ex, ey] = [bx - ax, by - ay];
    const t = clamp(((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey || 1), 0, 1);
    const [dx, dy] = [ax + ex * t - x, ay + ey * t - y];
    least = Math.min(least, dx * dx + dy * dy);
  }
  return Math.sqrt(least);
}

/** Metres of water between the coast of an island and a round one of this size. */
function gapTo(p: Plan, x: number, y: number, r: number): number {
  let least = Infinity;
  for (let k = 0; k < 72; k++) {
    const angle = (k / 72) * TAU;
    const far = radiusAt(p, angle);
    const [dx, dy] = [p.x + cos(angle) * far - x, p.y + sin(angle) * far - y];
    least = Math.min(least, dx * dx + dy * dy);
  }
  return Math.sqrt(least) - r;
}

/** Where a landing for a ferry can be built: `quays.ts` wants the same of the shore. */
const LANDS = [SHORE.park, SHORE.wall, SHORE.rocks] as readonly number[];
/** How much of the coast in this direction has room for a landing, from 0 to 1. About 700 metres of it count. */
function roomAt({ coast, mean }: Plan, angle: number): number {
  const middle = Math.round((angle / TAU) * RAYS);
  const half = Math.min(RAYS / 8, Math.round((350 / (mean * TAU)) * RAYS));
  let good = 0;
  for (let k = -half; k <= half; k++) {
    const i = (((middle + k) % RAYS) + RAYS) % RAYS;
    const deep = (coast.water[i] as number) - (coast.road[i] as number);
    const isFlat = (coast.sand[i] as number) <= 3 && (coast.drop[i] as number) <= 6;
    if (LANDS.includes(coast.kind[i] as number) && isFlat && deep < 160) good++;
  }
  return good / (half * 2 + 1);
}

/** Metres that one keeps from a bridge, the railway and an airport: a ferry and a plane need room. */
const [BESIDE, FLIES] = [260, 500] as const;
/** So many islands are tried to lie next to. More would take too long on a map with hundreds. */
const TRIED = 10;

/**
 * The islands without a bridge, each beside one that is there already. `plans`: those that are there. A row of tries round every one,
 * and the best is close to the main island, but away from the other new ones, so they are not all on one side.
 */
export function farPlans(
  settings: Settings,
  plans: readonly Plan[],
  ways: Ways,
  seed: number,
  taken: Set<string>,
): Plan[] {
  const out: Plan[] = [];
  const hub = plans[0] as Plan;
  const water = numberOf(settings, "boat-islands-water");
  const mains = plans.filter((p) => p.theme < 0).slice(0, TRIED);
  for (const { parts, size: wanted } of wishesOf(settings)) {
    // Dice of its own, so it is the same one with and without the others.
    const rng = new Rng(seed, 90, FAR_PARTS.indexOf(parts[0] as FarPart));
    const size = wanted * rng.range(...VARIES);
    // A stretched island reaches further to one side than half its size.
    const r = size * 0.56;
    let best: { x: number; y: number; dock: number; score: number } | null = null;
    for (let out_ = 0; out_ < 12 && !best; out_++) {
      for (const p of mains) {
        const start = rng.range(0, TAU);
        for (let t = 0; t < 48; t++) {
          const angle = start + (t / 48) * TAU;
          const d = radiusAt(p, angle) + (water + out_ * 400) * rng.range(1, 1.25) + r;
          const [x, y] = [p.x + cos(angle) * d, p.y + sin(angle) * d];
          if (!isFree(x, y)) continue;
          let score = Math.sqrt((x - hub.x) * (x - hub.x) + (y - hub.y) * (y - hub.y));
          score += rng.range(0, 0.5) * hub.mean;
          // Across from a spot where a ferry can lie, or it has to sail round half the city.
          score += (1 - Math.min(1, roomAt(p, angle) * 2)) * hub.mean * 1.5;
          for (const o of out) {
            const off = Math.sqrt((x - o.x) * (x - o.x) + (y - o.y) * (y - o.y));
            score += Math.max(0, hub.mean * 2.6 - off) * 0.7;
          }
          if (!best || score < best.score) best = { x, y, dock: angle + TAU / 2, score };
        }
      }
    }
    if (!best) continue;
    const index = plans.length + out.length;
    const { x, y } = best;
    const dock = best.dock - TAU * Math.floor(best.dock / TAU);
    const plan = shape(coastFor(settings, parts), seed, index, size, zoneOf(parts), dock);
    plan.name = islandName(rng, taken);
    [plan.x, plan.y] = [x, y];
    plan.far = { parts, dock };
    out.push(plan);

    function isFree(px: number, py: number): boolean {
      for (const p of [...plans, ...out]) {
        const [dx, dy] = [p.x - px, p.y - py];
        // Far off for sure, whatever its coast looks like.
        if (Math.sqrt(dx * dx + dy * dy) > p.mean * 2.6 + r + water) continue;
        if (gapTo(p, px, py, r) < water * 0.95) return false;
        const { airport } = p;
        if (!airport) continue;
        const [ex, ey] = [airport.x - px, airport.y - py];
        if (Math.sqrt(ex * ex + ey * ey) < airport.half + r + FLIES) return false;
      }
      return ways.every((way) => offWay(px, py, way) > r + BESIDE);
    }
  }
  return out;
}

/** Where the road ends of a bridge lie on the map, for `Ways`. */
export const endOf = (p: Plan, angle: number): Spot => {
  const r = cityRadiusAt(p, angle);
  return [p.x + cos(angle) * r, p.y + sin(angle) * r];
};
