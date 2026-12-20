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

export type PatchFate = "kept" | "no-ground" | "near-pit";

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

// -- start patches -------------------------------------------------------------------------------

/** Quarter `q` of the plane around the pit: (dx, dy) -> (u, v) with u, v > 0 inside it. */
function toLocal(q: number, dx: number, dy: number): [number, number] {
  if (q === 0) return [dx, dy];
  if (q === 1) return [dy, -dx];
  if (q === 2) return [-dx, -dy];
  return [-dy, dx];
}

function toWorld(q: number, u: number, v: number): [number, number] {
  if (q === 0) return [u, v];
  if (q === 1) return [-v, u];
  if (q === 2) return [-u, -v];
  return [v, -u];
}

/** A point is at least about 21.8 degrees (tan 0.4) from both edges of its quarter. */
function insideQuarter(q: number, dx: number, dy: number): boolean {
  const [u, v] = toLocal(q, dx, dy);
  return u > 0 && v > 0 && 5 * v >= 2 * u && 5 * u >= 2 * v;
}

function placeStartOre(seed: number, kind: number, centre: number): StartOre {
  const r =
    WORLD.startPatchRadiusMin +
    (hash(seed, SALT_START_RADIUS, kind, 0) %
      (WORLD.startPatchRadiusMax - WORLD.startPatchRadiusMin + 1));
  const nearDistance = WORLD.startClear + 1 + r;
  const farDistance = WORLD.startReach - r;
  const near = nearDistance * nearDistance;
  const far = farDistance * farDistance;
  const span = 2 * WORLD.startReach + 1;
  for (let i = 0; i < WORLD.startPatchProbes; i++) {
    const dx = (hash(seed, SALT_START_PROBE, kind * 1024 + 2 * i, 0) % span) - WORLD.startReach;
    const dy = (hash(seed, SALT_START_PROBE, kind * 1024 + 2 * i + 1, 0) % span) - WORLD.startReach;
    const d2 = dx * dx + dy * dy;
    if (d2 >= near && d2 <= far && insideQuarter(kind, dx, dy)) {
      return { kind, cx: centre + dx, cy: centre + dy, r };
    }
  }
  // Never reached in practice; a fixed point in the middle of the quarter keeps the promise.
  const [dx, dy] = toWorld(kind, 14, 14);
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
 * candidate takes the first of up to four hashed centres whose tile is ground in the noise; none:
 * rejected ("no-ground", at its first centre). A patch reaching within 12 tiles of the pit centre is
 * rejected too ("near-pit").
 */
export function regionPatches(
  seed: number,
  rx: number,
  ry: number,
  settings: PatchSettings,
): RegionPatch[] {
  observer?.({ what: "region", rx, ry });
  const side = settings.side;
  const centre = pitCentre(side);
  const regionKey = ry * 4096 + rx;
  const x0 = rx * WORLD.region;
  const y0 = ry * WORLD.region;
  const spanX = Math.max(1, Math.min(WORLD.region, side - x0) - 2 * WORLD.patchMargin);
  const spanY = Math.max(1, Math.min(WORLD.region, side - y0) - 2 * WORLD.patchMargin);
  const out: RegionPatch[] = [];
  for (let kind = 0; kind < ORE_KINDS.length; kind++) {
    const count =
      TUNING.orePatchesMin +
      (hash(seed, SALT_COUNT, kind, regionKey) % (TUNING.orePatchesMax - TUNING.orePatchesMin + 1));
    for (let index = 0; index < count; index++) {
      const slot = kind * 16 + index * 4;
      const r =
        WORLD.patchRadiusMin +
        (hash(seed, SALT_RADIUS, slot, regionKey) %
          (WORLD.patchRadiusMax - WORLD.patchRadiusMin + 1));
      let first: Disc | null = null;
      let chosen: Disc | null = null;
      for (let probe = 0; probe < WORLD.patchProbes; probe++) {
        const cx = x0 + WORLD.patchMargin + (hash(seed, SALT_X, slot + probe, regionKey) % spanX);
        const cy = y0 + WORLD.patchMargin + (hash(seed, SALT_Y, slot + probe, regionKey) % spanY);
        const disc = { cx, cy, r };
        first ??= disc;
        if (noiseGround(seed, cx, cy) === GROUND) {
          chosen = disc;
          break;
        }
      }
      if (!chosen) {
        out.push({ ...(first as Disc), kind, index, fate: "no-ground" });
      } else if (discReachesPit(chosen, centre)) {
        out.push({ ...chosen, kind, index, fate: "near-pit" });
      } else {
        out.push({ ...chosen, kind, index, fate: "kept" });
      }
    }
  }
  return out;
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
