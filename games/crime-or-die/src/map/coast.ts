/**
 * Step 1b: how the land meets the sea. The coast is a row of stretches: a beach in a bay, cliffs, a
 * green shore with coves, a sea wall, marsh, a harbour. Each has its own width between the road and
 * the water, and they meet at headlands. Everything is measured per direction from the centre.
 */
import { clamp, cos, Rng, ringNoise, sin, TAU, turn } from "./num";
import { numberOf, type Settings, ZONES } from "./settings";
import { FIELD_EDGE, SHORE } from "./types";

const INDUSTRY = ZONES.indexOf("industry");

/** Directions in which the coast is measured, evenly round the island. */
export const RAYS = 2048;

/** A stretch of one kind of coast, from one ray to another. `to` can be more than RAYS. */
export interface Stretch {
  kind: number;
  from: number;
  to: number;
  /** Metres along the water, roughly. */
  long: number;
}

/** All per ray, in metres. */
export interface Shoreline {
  /** From the centre to the water, and to the outer edge of the city. */
  water: Float64Array;
  road: Float64Array;
  /** A `SHORE` value, or `FIELD_EDGE`. */
  kind: Uint8Array;
  /** Sand at the water, and rock behind it or at the water itself. */
  sand: Float32Array;
  rock: Float32Array;
  /** How far the land stands above the sea. */
  drop: Float32Array;
  stretches: Stretch[];
  /** The straight sides of the harbour, from ray to ray. */
  quays: [number, number][];
  /** Rays where a wall runs into the sea to hold the sand. */
  groynes: number[];
}

/** Which way things lie on this island, as angles. */
export interface Sides {
  working: number;
  leisure: number;
  rich: number;
  poor: number;
  hills: number;
  /** The working side is no harbour, but a wall where one ferry lies. */
  dock?: boolean;
}
/** Metres of that wall. */
const DOCK = 310;

const wrap = (i: number): number => ((i % RAYS) + RAYS) % RAYS;
const angleOf = (ray: number): number => (wrap(ray) / RAYS) * TAU;

/** A running average round the island, `half` rays to both sides, a few times over. */
function blur(values: Float64Array, half: number, times: number): Float64Array {
  let now = values;
  const n = values.length;
  for (let t = 0; t < times && half > 0; t++) {
    const next = new Float64Array(n);
    let sum = 0;
    for (let k = -half; k <= half; k++) sum += now[(k + n * 2) % n] as number;
    for (let i = 0; i < n; i++) {
      next[i] = sum / (half * 2 + 1);
      sum += (now[(i + half + 1) % n] as number) - (now[(i - half + n * 2) % n] as number);
    }
    now = next;
  }
  return now;
}

/** Kinds for the coast that is neither harbour nor beach, with the setting that says how much. */
const REST: [kind: number, setting: string][] = [
  [SHORE.park, "park-coast"],
  [SHORE.cliff, "cliff-coast"],
  [SHORE.wall, "sea-wall-coast"],
  [SHORE.rocks, "rocky-coast"],
  [SHORE.marsh, "marsh-coast"],
];

/** How well a kind of coast suits a side of the island: 1 is normal. */
function suits(kind: number, angle: number, sides: Sides): number {
  const near = (side: number, wide: number) => clamp(1 - turn(angle, side) / wide, 0, 1);
  switch (kind) {
    case SHORE.cliff:
      return (
        0.5 + near(sides.hills, 1.1) * 3 + near(sides.rich, 0.8) - near(sides.working, 1.3) * 0.5
      );
    case SHORE.marsh:
      return 0.3 + near(sides.hills, 1) * 1.5 + near(sides.poor, 0.8);
    case SHORE.wall:
      return 0.6 + near(sides.rich, 0.9) + near(sides.leisure, 1.4);
    case SHORE.rocks:
      return 0.6 + near(sides.poor, 1) * 2 + near(sides.working, 1.4);
    default:
      return 1 + near(sides.rich, 1);
  }
}

/** Cuts the coast into stretches: the harbour, the beaches, and a mix of the rest in between. */
function stretchesOf(
  settings: Settings,
  rng: Rng,
  sides: Sides,
  mean: number,
  theme: number,
): Stretch[] {
  const around = mean * TAU;
  const perRay = around / RAYS;
  const share = (name: string) => clamp(numberOf(settings, name) / 100, 0, 1);
  const raysOf = (angle: number) => Math.round((angle / TAU) * RAYS);
  // An islet of villas has no harbour, and one full of works has nothing else.
  const islet = sides.dock ? Math.min(0.1, DOCK / around) : theme === INDUSTRY ? 0.7 : 0;
  const port = theme < 0 ? share("harbour-coast") : islet;
  const harbour = Math.round(RAYS * port);
  const beach = Math.min(RAYS - harbour, Math.round(RAYS * share("beach-coast")));
  const out: Stretch[] = [];
  const add = (kind: number, from: number, to: number) => {
    if (to > from) out.push({ kind, from, to, long: (to - from) * perRay });
  };
  /** Cuts a part of the coast into pieces: many short ones and now and then a long one. */
  const pieces = (from: number, to: number, least: number, most: number, pull = 1) => {
    const ends = [from];
    let at = from;
    for (;;) {
      let t = rng.next();
      for (let k = 1; k < pull; k++) t *= rng.next();
      const next = Math.max(8, Math.round((least + (most - least) * t) / perRay));
      if (at + next * 1.5 > to) break;
      at += next;
      ends.push(at);
    }
    ends.push(to);
    return ends;
  };
  // The harbour starts at ray h0; everything else follows round the island from there.
  const h0 = raysOf(sides.working) - Math.floor(harbour / 2);
  if (harbour > 0) add(sides.dock ? SHORE.wall : SHORE.quay, h0, h0 + harbour);
  let b0 = raysOf(sides.leisure) - Math.floor(beach / 2);
  while (b0 < h0 + harbour) b0 += RAYS;
  b0 = Math.min(b0, h0 + RAYS - beach);
  b0 = Math.max(b0, h0 + harbour);
  const rest = (from: number, to: number) => {
    if (to - from < 2) return;
    const ends = pieces(from, to, 380, 1100);
    let last = -1;
    for (let k = 0; k + 1 < ends.length; k++) {
      const [a, b] = [ends[k] as number, ends[k + 1] as number];
      const weights = REST.map(([kind, name]) => {
        const much = numberOf(settings, name) * suits(kind, angleOf((a + b) / 2), sides);
        return kind === last ? much * 0.25 : much;
      });
      const all = weights.reduce((s, w) => s + w, 0);
      let roll = rng.next() * all;
      let pick = 0;
      while (pick < weights.length - 1 && roll >= (weights[pick] as number)) {
        roll -= weights[pick] as number;
        pick++;
      }
      last = all > 0 ? ((REST[pick] as [number, string])[0] as number) : SHORE.park;
      add(last, a, b);
    }
  };
  rest(h0 + harbour, b0);
  if (beach > 0) {
    const ends = pieces(b0, b0 + beach, 240, 2100, 2);
    for (let k = 0; k + 1 < ends.length; k++) {
      add(SHORE.sand, ends[k] as number, ends[k + 1] as number);
    }
  }
  rest(b0 + beach, h0 + RAYS);
  return out;
}

/** Metres from the ring road of a town in the middle of a land to the line where the land takes over. */
const MARGIN = 46;
/** The edge of such a town. There is no sea, so no sand, no rock and no drop: only a strip of grass behind its ring road. */
export function layFieldEdge(outline: Float64Array, mean: number): Shoreline {
  const perRay = (mean * TAU) / RAYS;
  const rays = (metres: number) => Math.max(1, Math.round(metres / perRay));
  // The road follows the big shape of the edge, as along a coast.
  const calm = blur(outline, rays(70), 3);
  const road = new Float64Array(RAYS);
  for (let i = 0; i < RAYS; i++) {
    const w = outline[i] as number;
    road[i] = Math.max(Math.min((calm[i] as number) - MARGIN, w - MARGIN * 0.7), w * 0.45);
  }
  const none = () => new Float32Array(RAYS);
  return {
    ...{
      water: outline,
      road: blur(road, rays(26), 2),
      kind: new Uint8Array(RAYS).fill(FIELD_EDGE),
    },
    ...{ sand: none(), rock: none(), drop: none(), stretches: [], quays: [], groynes: [] },
  };
}

/** Turns the smooth outline of an island into a real coast. */
export function layShoreline(
  settings: Settings,
  seed: number,
  index: number,
  outline: Float64Array,
  mean: number,
  sides: Sides,
  theme: number,
): Shoreline {
  const rng = new Rng(seed, 13, index);
  const perRay = (mean * TAU) / RAYS;
  const rays = (metres: number) => Math.max(1, Math.round(metres / perRay));
  // A small island has no room for a deep port, a wide park along the water or deep bays.
  const fit = clamp(mean / 1100, 0.22, 1);
  const wild = (numberOf(settings, "coast-wildness") / 100) * clamp(fit * 2, 0.5, 1);
  const beachWide = numberOf(settings, "beach-width") * Math.sqrt(fit);
  const parkWide = numberOf(settings, "coast-park-width") * fit;
  const portDeep = numberOf(settings, "port-depth") * fit;
  const cliffHigh = numberOf(settings, "cliff-height");
  const water = Float64Array.from(outline);
  /** What the road keeps from the water. */
  const wanted = new Float64Array(RAYS);
  const least = new Float64Array(RAYS);
  const kind = new Uint8Array(RAYS);
  const sand = new Float32Array(RAYS);
  const rock = new Float32Array(RAYS);
  const drop = new Float32Array(RAYS);
  const stretches = stretchesOf(settings, rng, sides, mean, theme);
  const groynes: number[] = [];
  const bump = (channel: number, ray: number, metres: number) =>
    ringNoise(
      seed,
      channel * 1000 + index,
      wrap(ray) / RAYS,
      Math.max(5, Math.min(RAYS / 3, Math.round((mean * TAU) / metres))),
    );
  /** How far the water comes in or goes out, on top of the outline. */
  const shift = new Float64Array(RAYS);

  for (const s of stretches) {
    const count = s.to - s.from;
    const each = (visit: (i: number, x: number, metres: number) => void) => {
      for (let k = 0; k < count; k++)
        visit(wrap(s.from + k), (k + 0.5) / count, (k + 0.5) * perRay);
    };
    each((i) => {
      kind[i] = s.kind;
    });
    switch (s.kind) {
      case SHORE.quay: {
        each((i) => {
          wanted[i] = portDeep;
          least[i] = Math.min(60, portDeep);
          drop[i] = 3;
        });
        break;
      }
      case SHORE.sand: {
        // A bay between two rocky points, hollowed out most in its sheltered half. A long beach is a
        // wide beach: about 1.85 times the root of its length, measured on real ones.
        // Even on a wild coast a bay is no deeper than a quarter of its length.
        const sag = Math.min(clamp(s.long * rng.range(0.1, 0.25), 10, 230) * wild, s.long * 0.25);
        /** Over how many metres a point turns into the bay. The deeper the bay, the blunter. */
        const blunt = clamp(sag * 1.7, 130, Math.max(130, s.long * 0.38));
        const sheltered = rng.next() < 0.5;
        const luck = rng.range(0.7, 1.45);
        const wide = 1.85 * Math.sqrt(s.long) * luck * (beachWide / 55);
        const points = rng.range(16, 46);
        const back = rng.range(8, 46);
        // Walls of rock or wood that hold the sand. It piles up on one side of each of them.
        const walls = s.long > 520 && rng.next() < 0.3 ? rng.range(110, 180) : 0;
        if (walls > 0) {
          for (let m = walls; m < s.long - 90; m += walls) {
            groynes.push(wrap(s.from + Math.round(m / perRay)));
          }
        }
        each((i, x, m) => {
          const u = sheltered ? x : 1 - x;
          const t = Math.sqrt(u) * 0.6 + u * 0.4;
          const bay = 4 * t * (1 - t);
          const off = Math.min(x, 1 - x) * s.long;
          const ends = clamp(off, 0, 130) / 130;
          const taper = ends * ends * (3 - 2 * ends);
          const turned = clamp(off, 0, blunt) / blunt;
          const into = turned * turned * (3 - 2 * turned);
          const tooth = walls > 0 ? (((m / walls) % 1) - 0.5) * 17 * taper : 0;
          shift[i] = -sag * bay * into + (1 - taper) * points * Math.min(wild, 1.3) + tooth;
          const full = wide * (0.72 + 0.34 * bay) * (0.9 + 0.22 * bump(41, i, 210)) + tooth;
          sand[i] = Math.max(0, full * taper);
          rock[i] = (1 - taper) * (12 + bump(46, i, 45) * 5);
          wanted[i] = wide + 14 + back * (0.6 + 0.5 * bump(42, i, 640)) * wild;
          least[i] = 14;
          drop[i] = (1 - taper) * 3;
        });
        break;
      }
      case SHORE.park: {
        // Coves with a small beach, rocky points in between.
        const coves: { at: number; half: number; deep: number; wide: number }[] = [];
        for (let at = rng.range(60, 330); at < s.long - 60; ) {
          const half = rng.range(28, 92);
          at += half;
          if (at > s.long - 50) break;
          // About a third as deep as it is wide, with 13 to 29 m of sand.
          const deep = half * rng.range(0.45, 0.78);
          coves.push({ at, half, deep, wide: 1.85 * Math.sqrt(half * 2) * rng.range(0.7, 1.2) });
          at += half + rng.range(170, 640);
        }
        each((i, _, m) => {
          const rough = bump(43, i, 64) * 8 + bump(44, i, 26) * 4;
          shift[i] = (6 + rough + bump(45, i, 320) * 30) * wild;
          rock[i] = 6 + (bump(46, i, 45) + 1) * 4;
          drop[i] = 2 + (bump(47, i, 260) + 1) * 2.5;
          wanted[i] = parkWide * (0.8 + 0.42 * bump(48, i, 620));
          least[i] = 24;
          for (const c of coves) {
            const d = Math.abs(m - c.at) / c.half;
            if (d >= 1) continue;
            const bay = (1 - d * d) * (1 - d * d * 0.3);
            shift[i] = (shift[i] as number) * d - c.deep * bay * wild;
            sand[i] = c.wide * Math.sqrt(bay);
            rock[i] = (rock[i] as number) * clamp(d * 3 - 1.9, 0, 1);
            drop[i] = (drop[i] as number) * d;
          }
        });
        break;
      }
      case SHORE.cliff: {
        each((i, x) => {
          const ends = clamp(Math.min(x, 1 - x) * s.long, 0, 130) / 130;
          const high = cliffHigh * (0.35 + 0.65 * ends) * (0.8 + 0.45 * bump(51, i, 210));
          // Points of hard rock and gullies where the soft rock fell into the sea.
          const jag = bump(52, i, 130) * 33 + bump(53, i, 58) * 17 + bump(58, i, 30) * 7;
          shift[i] = (12 + jag + bump(54, i, 420) * 40) * wild;
          drop[i] = Math.max(3, high);
          rock[i] = 6 + high * (0.5 + 0.34 * bump(55, i, 74)) + (bump(59, i, 34) + 1) * 3.4;
          // Here and there a strip of sand at the foot, in a gully.
          const cove = bump(56, i, 420) - 0.32 - bump(52, i, 130) * 0.2;
          sand[i] = cove > 0 ? Math.min(15, cove * 50) * ends : 0;
          wanted[i] = parkWide * (0.72 + 0.4 * bump(57, i, 520)) + (rock[i] as number);
          least[i] = (rock[i] as number) + 18;
        });
        break;
      }
      case SHORE.wall: {
        // The city comes right up to the water, with straight walls and wide steps.
        each((i) => {
          shift[i] = 0;
          wanted[i] = 13 + (bump(61, i, 500) + 1) * 6;
          least[i] = 11;
          drop[i] = 3.5;
        });
        break;
      }
      case SHORE.rocks: {
        each((i) => {
          shift[i] = bump(63, i, 130) * 4 * wild;
          rock[i] = 7 + bump(64, i, 30) * 1.6;
          wanted[i] = 20 + (bump(65, i, 420) + 1) * 10;
          least[i] = 17;
          drop[i] = 2.5;
        });
        break;
      }
      default: {
        // Marsh: a ragged edge with mud and reeds, and a road that stays well away from it.
        each((i, x) => {
          const ends = clamp(Math.min(x, 1 - x) * s.long, 0, 120) / 120;
          const ragged = bump(71, i, 95) * 24 + bump(72, i, 36) * 11;
          shift[i] = ragged * ends * wild;
          sand[i] = (6 + (bump(73, i, 70) + 1) * 9) * ends;
          wanted[i] = parkWide * (0.75 + 0.55 * ends) + 20;
          least[i] = 30;
        });
      }
    }
  }

  // Bays and points run into each other; only a sea wall and a quay keep their hard corners. Sand
  // gets narrower until it is gone, instead of stopping.
  const built = (i: number) => kind[i] === SHORE.quay || kind[i] === SHORE.wall;
  for (const all of [sand, rock, drop]) {
    const calm = blur(Float64Array.from(all), rays(9), 2);
    for (let i = 0; i < RAYS; i++) {
      if (!built(i)) all[i] = calm[i] as number;
      else if (all !== drop) all[i] = 0;
    }
  }
  const soft = blur(shift, rays(6), 2);
  for (let i = 0; i < RAYS; i++) water[i] = (water[i] as number) + (soft[i] as number);
  const quays: [number, number][] = [];
  for (const s of stretches) {
    if (s.kind !== SHORE.quay) continue;
    const corners = straighten(water, s, perRay, rng, 330, 820);
    for (let k = 0; k + 1 < corners.length; k++) {
      quays.push([wrap(corners[k] as number), wrap(corners[k + 1] as number)]);
    }
  }
  const wall = rays(16);
  for (const s of stretches) {
    if (s.kind !== SHORE.wall) continue;
    const own = { ...s, from: s.from + wall, to: s.to - wall };
    // Straight pieces with a corner now and then. Where a ferry lies it is one piece.
    if (sides.dock && s === stretches[0]) straighten(water, own, perRay, rng, DOCK, DOCK * 2);
    else straighten(water, own, perRay, rng, 90, 210);
  }

  // The road follows the big shape of the coast. It never comes closer than each kind allows.
  const calm = blur(water, rays(70), 3);
  const keep = blur(wanted, rays(85), 2);
  const inner = new Float64Array(RAYS);
  for (let i = 0; i < RAYS; i++) {
    const w = water[i] as number;
    const near = Math.min((calm[i] as number) - (keep[i] as number), w - (least[i] as number));
    inner[i] = Math.max(near, w * 0.45);
  }
  // A dent for one cove would make a kink in the road, so take the lowest of a few and smooth that.
  const low = new Float64Array(RAYS);
  const reach = rays(26);
  for (let i = 0; i < RAYS; i++) {
    let m = Infinity;
    for (let k = -reach; k <= reach; k++) m = Math.min(m, inner[wrap(i + k)] as number);
    low[i] = m;
  }
  const road = blur(low, Math.max(1, Math.floor(reach / 2)), 2);

  for (let i = 0; i < RAYS; i++) {
    road[i] = Math.min(road[i] as number, (water[i] as number) - 10.5);
    // Sand and rock never reach the road.
    const room = Math.max(0, (water[i] as number) - (road[i] as number) - 17);
    const both = (sand[i] as number) + (rock[i] as number);
    if (both <= room || both === 0) continue;
    sand[i] = ((sand[i] as number) * room) / both;
    rock[i] = ((rock[i] as number) * room) / both;
  }
  return { water, road, kind, sand, rock, drop, stretches, quays, groynes };
}

/**
 * Replaces a stretch by straight sides, like a quay that people built. Returns the rays of its
 * corners. They are multiples of 4, so an island with fewer points keeps them.
 */
function straighten(
  water: Float64Array,
  s: Stretch,
  perRay: number,
  rng: Rng,
  least: number,
  most: number,
): number[] {
  const count = s.to - s.from;
  if (count < 8) return [];
  // On a small island one long side would cut the whole island in two.
  const fewest = Math.ceil(count / (RAYS / 9));
  const sides = Math.max(1, fewest, Math.round((count * perRay) / rng.range(least, most)));
  const corner = (k: number) => {
    const wobble = k > 0 && k < sides ? rng.range(-0.18, 0.18) : 0;
    return Math.round((s.from + (count * (k + wobble)) / sides) / 4) * 4;
  };
  const corners = Array.from({ length: sides + 1 }, (_, k) => corner(k));
  const from = Float64Array.from(water);
  for (let k = 0; k < sides; k++) {
    const [a, b] = [corners[k] as number, corners[k + 1] as number];
    const [ra, rb] = [from[wrap(a)] as number, from[wrap(b)] as number];
    const [ax, ay] = [cos(angleOf(a)) * ra, sin(angleOf(a)) * ra];
    const [ex, ey] = [cos(angleOf(b)) * rb - ax, sin(angleOf(b)) * rb - ay];
    for (let i = a; i <= b; i++) {
      const [c, n] = [cos(angleOf(i)), sin(angleOf(i))];
      const cross = c * ey - n * ex;
      if (Math.abs(cross) < 1e-6) continue;
      water[wrap(i)] = (ax * ey - ay * ex) / cross;
    }
  }
  return corners;
}
