/**
 * Ore patches. Two kinds, both random access (no step reads the whole map):
 *
 * - Start patches: one per ore kind plus a forest, placed from the seed and the pit centre alone,
 *   so the starter supply holds on every seed.
 * - Regional patches: per region of 64 x 64 tiles, `orePatchesMin` to `orePatchesMax` candidates per
 *   kind, each kept or rejected on its own. A patch never leaves its region.
 */
import { TUNING, WORLD } from "../tuning";
import { hash } from "./hash";
import { GROUND, noiseGround } from "./noise";

/** Ore kinds in order; the index is the kind number. */
export const ORE_KINDS = ["iron-ore", "copper-ore", "coal", "stone"] as const;
export type OreKind = (typeof ORE_KINDS)[number];

export interface Disc {
  cx: number;
  cy: number;
  r: number;
}

export interface StartOre extends Disc {
  /** Index into `ORE_KINDS`. */
  kind: number;
}

export interface StartPatches {
  ore: StartOre[];
  forest: Disc;
}

/** "blocked": water or mountain inside the patch or its margin at every centre that was ground. */
export type PatchFate = "kept" | "no-ground" | "near-pit" | "blocked";

/** One candidate regional patch and what became of it. */
export interface RegionPatch extends Disc {
  /** Index into `ORE_KINDS`. */
  kind: number;
  /** Which of the region's candidates of this kind (0 or 1). */
  index: number;
  fate: PatchFate;
}

export interface PatchSettings {
  side: number;
}

const SALT_COUNT = 11;
const SALT_RADIUS = 12;
const SALT_X = 13;
const SALT_Y = 14;
const SALT_START_PROBE = 21;
const SALT_START_RADIUS = 22;
const SALT_START_FOREST = 23;

// -- lookup counting (tests) ------------------------------------------------------------------

export type Lookup = { what: "region"; rx: number; ry: number } | { what: "start" };

let observer: ((lookup: Lookup) => void) | null = null;

/** Tests count which patch sets a chunk reads. Pass null to stop. */
export function observeLookups(fn: ((lookup: Lookup) => void) | null): void {
  observer = fn;
}

// -- the pit -----------------------------------------------------------------------------------

/** The pit centre tile on both axes: the pit covers `centre - 1` to `centre + 1`. */
export function pitCentre(side: number): number {
  return (side - (side % 2)) / 2;
}

/** True when the disc has a tile within `WORLD.startClear` tiles of the pit centre tile. */
export function discReachesPit(d: Disc, centre: number): boolean {
  const dx = d.cx - centre;
  const dy = d.cy - centre;
  const limit = WORLD.startClear + d.r + 1;
  if (dx * dx + dy * dy > limit * limit) return false;
  const clear = WORLD.startClear * WORLD.startClear;
  for (let oy = -d.r; oy <= d.r; oy++) {
    for (let ox = -d.r; ox <= d.r; ox++) {
      if (ox * ox + oy * oy > d.r * d.r) continue;
      const tx = dx + ox;
      const ty = dy + oy;
      if (tx * tx + ty * ty <= clear) return true;
    }
  }
  return false;
}

export function inDisc(d: Disc, x: number, y: number): boolean {
  const dx = x - d.cx;
  const dy = y - d.cy;
  return dx * dx + dy * dy <= d.r * d.r;
}

/**
 * True when every tile of the disc and of `WORLD.oreClearMargin` tiles around it is on the map and
 * is ground in the noise (no water, no mountain). Reads the noise only, so it stays chunk-local.
 */
export function isOpenLand(seed: number, side: number, centre: number, d: Disc): boolean {
  const reach = d.r + WORLD.oreClearMargin;
  for (let oy = -reach; oy <= reach; oy++) {
    for (let ox = -reach; ox <= reach; ox++) {
      if (ox * ox + oy * oy > reach * reach) continue;
      const x = d.cx + ox;
      const y = d.cy + oy;
      if (x < 0 || y < 0 || x >= side || y >= side) return false;
      if (noiseGround(seed, x, y, centre) !== GROUND) return false;
    }
  }
  return true;
}

// -- start patches -------------------------------------------------------------------------------

/** Quarter `q` of the plane around the pit: its own frame (u, v) back to offsets (dx, dy). */
function toWorld(q: number, u: number, v: number): [number, number] {
  if (q === 0) return [u, v];
  if (q === 1) return [-v, u];
  if (q === 2) return [-u, -v];
  return [v, -u];
}

/**
 * The hash maps straight into the allowed range, so no probing and no fallback. In the quarter's
 * own frame the centre is (u, v) with u + v = m and 2m/7 <= v <= 5m/7, which keeps it at least
 * about 21.8 degrees (tan 0.4) from both edges. Then m^2/2 <= u^2 + v^2 <= 29 m^2 / 49, so a
 * range of m keeps the distance within 13 + r .. 28 - r.
 */
function placeStartOre(seed: number, kind: number, centre: number): StartOre {
  const r =
    WORLD.startPatchRadiusMin +
    (hash(seed, SALT_START_RADIUS, kind, 0) %
      (WORLD.startPatchRadiusMax - WORLD.startPatchRadiusMin + 1));
  const nearDistance = WORLD.startClear + 1 + r;
  const farDistance = WORLD.startReach - r;
  let mLo = 1;
  while (mLo * mLo < 2 * nearDistance * nearDistance) mLo++;
  let mHi = mLo;
  while (29 * (mHi + 1) * (mHi + 1) <= 49 * farDistance * farDistance) mHi++;
  const m = mLo + (hash(seed, SALT_START_PROBE, kind, 0) % (mHi - mLo + 1));
  const vLo = Math.floor((2 * m + 6) / 7);
  const vHi = Math.floor((5 * m) / 7);
  const v = vLo + (hash(seed, SALT_START_PROBE, kind, 1) % (vHi - vLo + 1));
  const [dx, dy] = toWorld(kind, m - v, v);
  return { kind, cx: centre + dx, cy: centre + dy, r };
}

function placeStartForest(seed: number, centre: number): Disc {
  const edge = hash(seed, SALT_START_FOREST, 0, 0) % 4;
  const [dx, dy] = toWorld(edge, WORLD.startForestDistance, 0);
  return { cx: centre + dx, cy: centre + dy, r: WORLD.startForestRadius };
}

const startCache = new Map<string, StartPatches>();

/**
 * The start patches: the four ores (iron, copper, coal, stone), each in its own quarter turn around
 * the pit, at least 13 + r and at most 28 - r tiles from its centre, and one forest on a quarter edge
 * where no ore can reach it. Depends on the seed and the side only.
 */
export function startPatches(seed: number, settings: PatchSettings): StartPatches {
  observer?.({ what: "start" });
  const key = `${seed},${settings.side}`;
  const known = startCache.get(key);
  if (known) return known;
  const centre = pitCentre(settings.side);
  const made: StartPatches = {
    ore: ORE_KINDS.map((_, kind) => placeStartOre(seed, kind, centre)),
    forest: placeStartForest(seed, centre),
  };
  if (startCache.size >= 32) startCache.clear();
  startCache.set(key, made);
  return made;
}

// -- regional patches -------------------------------------------------------------------------------

/**
 * All candidate patches of region (rx, ry), each with its fate. A kind has 1 or 2 candidates. A
 * candidate takes the first of up to four hashed centres whose tile is ground in the noise and whose
 * disc plus a margin of `oreClearMargin` tiles holds no water or mountain, and lies on the map. None
 * with ground: rejected ("no-ground", at its first centre). Some ground but every disc or margin
 * wet or rocky: rejected ("blocked", at the first ground centre). A patch reaching within 12 tiles
 * of the pit centre is rejected too ("near-pit").
 */
export function regionPatches(
  seed: number,
  rx: number,
  ry: number,
  settings: PatchSettings,
): RegionPatch[] {
  observer?.({ what: "region", rx, ry });
  const g = regionGeometry(rx, ry, settings.side);
  const out: RegionPatch[] = [];
  for (let kind = 0; kind < ORE_KINDS.length; kind++) {
    const count = candidateCount(seed, kind, g);
    for (let index = 0; index < count; index++) out.push(resolveCandidate(seed, g, kind, index));
  }
  return out;
}

/** What one region's candidates are drawn from. */
interface RegionGeometry {
  side: number;
  centre: number;
  regionKey: number;
  x0: number;
  y0: number;
  spanX: number;
  spanY: number;
}

function regionGeometry(rx: number, ry: number, side: number): RegionGeometry {
  const x0 = rx * WORLD.region;
  const y0 = ry * WORLD.region;
  return {
    side,
    centre: pitCentre(side),
    regionKey: ry * 4096 + rx,
    x0,
    y0,
    spanX: Math.max(1, Math.min(WORLD.region, side - x0) - 2 * WORLD.patchMargin),
    spanY: Math.max(1, Math.min(WORLD.region, side - y0) - 2 * WORLD.patchMargin),
  };
}

const candidateCount = (seed: number, kind: number, g: RegionGeometry): number =>
  TUNING.orePatchesMin +
  (hash(seed, SALT_COUNT, kind, g.regionKey) % (TUNING.orePatchesMax - TUNING.orePatchesMin + 1));

const candidateRadius = (seed: number, slot: number, g: RegionGeometry): number =>
  WORLD.patchRadiusMin +
  (hash(seed, SALT_RADIUS, slot, g.regionKey) % (WORLD.patchRadiusMax - WORLD.patchRadiusMin + 1));

const probeX = (seed: number, slot: number, probe: number, g: RegionGeometry): number =>
  g.x0 + WORLD.patchMargin + (hash(seed, SALT_X, slot + probe, g.regionKey) % g.spanX);

const probeY = (seed: number, slot: number, probe: number, g: RegionGeometry): number =>
  g.y0 + WORLD.patchMargin + (hash(seed, SALT_Y, slot + probe, g.regionKey) % g.spanY);

/** One candidate and its fate: the first probe on open land wins (see `regionPatches`). */
function resolveCandidate(
  seed: number,
  g: RegionGeometry,
  kind: number,
  index: number,
): RegionPatch {
  const slot = kind * 16 + index * 4;
  const r = candidateRadius(seed, slot, g);
  let first: Disc | null = null;
  let firstGround: Disc | null = null;
  let chosen: Disc | null = null;
  for (let probe = 0; probe < WORLD.patchProbes; probe++) {
    const disc = { cx: probeX(seed, slot, probe, g), cy: probeY(seed, slot, probe, g), r };
    first ??= disc;
    if (noiseGround(seed, disc.cx, disc.cy, g.centre) !== GROUND) continue;
    firstGround ??= disc;
    if (isOpenLand(seed, g.side, g.centre, disc)) {
      chosen = disc;
      break;
    }
  }
  if (!chosen) {
    return firstGround
      ? { ...firstGround, kind, index, fate: "blocked" }
      : { ...(first as Disc), kind, index, fate: "no-ground" };
  }
  return { ...chosen, kind, index, fate: discReachesPit(chosen, g.centre) ? "near-pit" : "kept" };
}

const MAX_CANDIDATES_CACHED = 8192;
let candidateCache: { seed: number; side: number; map: Map<number, RegionPatch> } | null = null;

/** `resolveCandidate`, remembered: the points of one overview cell share a region. */
function resolveCached(seed: number, g: RegionGeometry, kind: number, index: number): RegionPatch {
  let cache = candidateCache;
  if (!cache || cache.seed !== seed || cache.side !== g.side) {
    cache = { seed, side: g.side, map: new Map() };
    candidateCache = cache;
  } else if (cache.map.size >= MAX_CANDIDATES_CACHED) cache.map.clear();
  const key = g.regionKey * 8 + kind * 2 + index;
  let p = cache.map.get(key);
  if (!p) {
    p = resolveCandidate(seed, g, kind, index);
    cache.map.set(key, p);
  }
  return p;
}

/**
 * The kept regional patch covering tile (x, y), or null: the same answer as looking through
 * `regionSurvivors` in kind order, without resolving the region. A candidate can only cover the tile
 * when one of its (cheap, hashed) probe centres is within its radius, so only those few candidates
 * are resolved. Use it for point queries; chunks share one region lookup instead.
 */
export function keptPatchAt(
  seed: number,
  x: number,
  y: number,
  settings: PatchSettings,
): RegionPatch | null {
  const rx = (x - (x % WORLD.region)) / WORLD.region;
  const ry = (y - (y % WORLD.region)) / WORLD.region;
  const g = regionGeometry(rx, ry, settings.side);
  for (let kind = 0; kind < ORE_KINDS.length; kind++) {
    const count = candidateCount(seed, kind, g);
    for (let index = 0; index < count; index++) {
      const slot = kind * 16 + index * 4;
      const r = candidateRadius(seed, slot, g);
      const r2 = r * r;
      let near = false;
      for (let probe = 0; probe < WORLD.patchProbes && !near; probe++) {
        const dx = x - probeX(seed, slot, probe, g);
        const dy = y - probeY(seed, slot, probe, g);
        near = dx * dx + dy * dy <= r2;
      }
      if (!near) continue;
      const p = resolveCached(seed, g, kind, index);
      if (p.fate === "kept" && inDisc(p, x, y)) return p;
    }
  }
  return null;
}

const regionCache = new Map<string, RegionPatch[]>();

/** The kept patches of a region, in kind order. Cached; counts as one region lookup. */
export function regionSurvivors(
  seed: number,
  rx: number,
  ry: number,
  settings: PatchSettings,
): RegionPatch[] {
  const key = `${seed},${settings.side},${rx},${ry}`;
  const known = regionCache.get(key);
  if (known) {
    observer?.({ what: "region", rx, ry });
    return known;
  }
  const kept = regionPatches(seed, rx, ry, settings).filter((p) => p.fate === "kept");
  if (regionCache.size >= 256) regionCache.clear();
  regionCache.set(key, kept);
  return kept;
}
