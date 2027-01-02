/** Step 1: the name of an island, its coast and its sides. */
import { layShoreline, RAYS, type Sides } from "./coast";
import { gatesIn, layFieldEdge, runThrough, towards } from "./fieldedge";
import { atan2, clamp, cos, Rng, ringNoise, sin, TAU, turn } from "./num";
import type { RoadPlan } from "./onplan";
import { type Plan, rayAt } from "./plan";
import { emptyPoly } from "./poly";
import { numberOf, type Settings } from "./settings";

const TRAITS =
  "Ember Copper Low Rook Marrow Tallow Vesper Cinder Gull Pike Amber Harrow Quill Sable Wick Brine Flint Soot Orla Tarn".split(
    " ",
  );
const PLACES = "Island Point Reach Holm Sound Rock Bay Haven".split(" ");

export function islandName(rng: Rng, taken: Set<string>, places = PLACES): string {
  for (let i = 0; i < 40; i++) {
    const name = `${TRAITS[rng.int(TRAITS.length)]} ${places[rng.int(places.length)]}`;
    if (!taken.has(name)) {
      taken.add(name);
      return name;
    }
  }
  const name = `Island ${taken.size + 1}`;
  taken.add(name);
  return name;
}

/** `dock`: the side where a ferry comes in, for an island without a bridge. The coast is a straight wall there, in a shallow bay. */
export function shape(
  settings: Settings,
  seed: number,
  index: number,
  size: number,
  theme: number,
  dock?: number,
): Plan {
  const rng = new Rng(seed, 11, index);
  const same = settings["same-direction"] === true && theme < 0;
  // Islands that point the same way are all stretched as much as they may be.
  // An islet stays round enough for a street: a wild one gets pinched where its bridges meet.
  const tame = (name: string, most: number) =>
    Math.min(numberOf(settings, name), theme < 0 ? Infinity : most) / 100;
  const most = tame("coast-stretch", 34);
  const stretch = 1 - most * (same ? rng.range(0.85, 1) : rng.range(0.3, 1));
  const own = rng.range(0, TAU);
  const spin = same ? (numberOf(settings, "island-direction") / 360) * TAU + TAU / 4 : own;
  const lobes = Math.round(numberOf(settings, "coast-lobes"));
  const lobeSize = tame("coast-lobe-size", 13);
  const rough = tame("coast-roughness", 6);
  /** Of a town in the middle of a land. Only the first island is one, and then it is the only one. */
  const gates = index === 0 ? gatesIn(settings) : null;
  const bay = gates ? 0 : tame("harbour-depth", 18);
  const bayWidth = (numberOf(settings, "harbour-width") / 360) * TAU;
  const anywhere = rng.range(0, TAU);
  const bayAt = dock ?? sideOf(settings, "harbour-side") ?? anywhere;
  const waves: { k: number; w: number; phase: number }[] = [];
  let total = 0;
  for (let k = 2; k <= lobes; k++) {
    const w = rng.range(0.4, 1) / Math.sqrt(k);
    waves.push({ k, w, phase: rng.range(0, TAU) });
    total += w;
  }
  // Bays and points of about 2400, 900 and 330 metres, whatever the size of the island. None is
  // deeper than a quarter of its width, or the coast would be all spikes.
  const swells = ([2400, 900, 330] as const).map((metres, k) => ({
    corners: Math.round(clamp((size * 2.8) / metres, 4, RAYS / 4)),
    deep: Math.min(rough * 2 * ([0.5, 0.33, 0.17][k] as number), (metres * 0.5) / size),
    channel: 200 + 1000 * k + index,
  }));
  const radius = new Float64Array(RAYS);
  let x0 = 0;
  let x1 = 0;
  let y0 = 0;
  let y1 = 0;
  for (let i = 0; i < RAYS; i++) {
    const angle = (i / RAYS) * TAU;
    const c = cos(angle - spin) * stretch;
    const s = sin(angle - spin);
    let r = stretch / Math.sqrt(c * c + s * s);
    let lobe = 0;
    for (const wave of waves) lobe += sin(wave.k * angle + wave.phase) * wave.w;
    let edge = 0;
    for (const w of swells) edge += ringNoise(seed, w.channel, i / RAYS, w.corners) * w.deep;
    r *= Math.max(0.2, 1 + (lobeSize * lobe * 1.6) / total + edge);
    const b = turn(angle, bayAt) / bayWidth;
    if (b < 1) r *= 1 - bay * (1 - b * b) * (1 - b * b);
    radius[i] = r;
    x0 = Math.min(x0, r * cos(angle));
    x1 = Math.max(x1, r * cos(angle));
    y0 = Math.min(y0, r * sin(angle));
    y1 = Math.max(y1, r * sin(angle));
  }
  const scale = size / Math.max(x1 - x0, y1 - y0);
  for (let i = 0; i < RAYS; i++) radius[i] = (radius[i] as number) * scale;
  /** Where the gates lie, seen from a spot in the town. */
  const aims = (x: number, y: number) => gates?.map((g) => towards(g, x, y)) ?? [];
  runThrough(radius, aims(0, 0));
  // Everything on an island is laid out from its city centre: roads, rivers and areas. So when that lies
  // somewhere else, the coast is measured again from there, and all of it follows.
  const place = theme < 0 ? cityPlace(settings, bayAt, new Rng(seed, 17, index)) : null;
  let working = bayAt;
  let [cx, cy] = [0, 0];
  if (place !== null) {
    const away = numberOf(settings, "downtown-away") / 100;
    const far = rayAt(radius, place) * away;
    [cx, cy] = [cos(place) * far, sin(place) * far];
    const bay = rayAt(radius, bayAt);
    working = atan2(sin(bayAt) * bay - cy, cos(bayAt) * bay - cx);
    radius.set(seenFrom(radius, cx, cy));
    // Seen from there a gate can hide behind a point of the edge, and then that is filled up around it.
    runThrough(radius, aims(cx, cy));
  }
  let mean = 0;
  for (let i = 0; i < RAYS; i++) mean += (radius[i] as number) / RAYS;
  const opposite = working + TAU / 2 + rng.range(-0.6, 0.6);
  const leisure = sideOf(settings, "beach-side") ?? opposite;
  const side = rng.next() < 0.5 ? 1 : -1;
  const sides: Sides = {
    working,
    leisure,
    rich: leisure + side * rng.range(0.2, 0.9),
    poor: working - side * rng.range(0.5, 1),
    hills: working + side * rng.range(1.3, 1.9),
    ...(dock !== undefined && { dock: true }),
  };
  const coast = gates
    ? layFieldEdge(radius, mean, aims(cx, cy))
    : layShoreline(settings, seed, index, radius, mean, sides, theme);
  const roads: RoadPlan = { kind: "none", shapes: [], whole: emptyPoly(), loop: 0 };
  const later = { anchors: [], roads, routes: [], airport: null, hill: null, towns: [] };
  const plan = { ...sides, index, name: "", x: 0, y: 0, coast, theme, mean, ...later };
  // Everywhere else 0, 0 is the city centre. Here it stays the middle of the town, because the land counts from there.
  return gates ? { ...plan, x: cx, y: cy, gates } : plan;
}

/**
 * On which side of an island the city centre lies, as an angle, or null for the middle. Cities mostly begin
 * where ships can land, so more often than not it is on the side of the harbour.
 */
function cityPlace(settings: Settings, harbour: number, rng: Rng): number | null {
  const chosen = String(settings["downtown-place"]);
  if (chosen === "centre") return null;
  if (chosen === "harbour") return harbour;
  const side = sideOf(settings, "downtown-place");
  if (side !== null) return side;
  const roll = rng.next();
  if (roll < 0.15) return null;
  return roll < 0.65 ? harbour + rng.range(-0.7, 0.7) : rng.range(0, TAU);
}

/**
 * The same coast, measured from another spot on the island. Where a bay hides behind a point seen from
 * there, the point wins: the bay is filled up.
 */
function seenFrom(radius: Float64Array, cx: number, cy: number): Float64Array {
  const out = new Float64Array(RAYS);
  const spot = (i: number) => {
    const angle = (i / RAYS) * TAU;
    const r = radius[i % RAYS] as number;
    return [cos(angle) * r - cx, sin(angle) * r - cy] as const;
  };
  for (let i = 0; i < RAYS; i++) {
    const [ax, ay] = spot(i);
    const [bx, by] = spot(i + 1);
    const from = atan2(ay, ax);
    let wide = atan2(by, bx) - from;
    if (wide > TAU / 2) wide -= TAU;
    if (wide < -TAU / 2) wide += TAU;
    const [first, last] = [Math.min(from, from + wide), Math.max(from, from + wide)];
    for (let k = Math.ceil((first / TAU) * RAYS); k <= Math.floor((last / TAU) * RAYS); k++) {
      const [ux, uy] = [cos((k / RAYS) * TAU), sin((k / RAYS) * TAU)];
      // Where the ray crosses this piece of coast.
      const [ex, ey] = [bx - ax, by - ay];
      const cross = ux * ey - uy * ex;
      const far =
        Math.abs(cross) < 1e-9 ? Math.sqrt(ax * ax + ay * ay) : (ax * ey - ay * ex) / cross;
      const n = ((k % RAYS) + RAYS) % RAYS;
      if (far > (out[n] as number)) out[n] = far;
    }
  }
  return out;
}

/** East is 0 and south is a quarter turn, because y runs south. */
const COMPASS = ["east", "south", "west", "north"];

/** A side of the island someone chose, as an angle. Null: roll for it. */
function sideOf(settings: Settings, name: string): number | null {
  const k = COMPASS.indexOf(String(settings[name]));
  return k < 0 ? null : (k * TAU) / 4;
}
