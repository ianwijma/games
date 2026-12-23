/** Changing a sketch: what lies under the finger, and where a new road should join an old one. */
import { ZONE_COLOURS as LAYER } from "../draw/art";
import { landmarkOf } from "../map/landmarks";
import { ZONES, type ZoneName } from "../map/settings";
import { type Hill, inShape, type Ring, type Sketch } from "../sketch/index";

export type Tool =
  | "move"
  | "road"
  | "zone"
  | "water"
  | "river"
  | "beach"
  | "hill"
  | "landmark"
  | "erase";
/** A line, not a shape. */
export const isLine = (tool: Tool): boolean => tool === "road" || tool === "river";

export const ROAD_NAMES = ["", "Highway", "Boulevard", "Avenue", "Street"] as const;
export const ROAD_COLOURS = ["", "#f0ad4a", "#ff8fb8", "#f3ecf7", "#b9aac6"] as const;
/** As wide as the city maker builds them, in metres. */
export const ROAD_WIDE = [0, 24, 20, 14, 9] as const;
/**
 * In the order of `ZONES`: the same colours as the zone layer over the city. The name is always next
 * to it, so colour is never the only sign.
 */
export const ZONE_COLOURS = LAYER.map((c) => `rgb(${c.map((v) => Math.round(v * 255)).join(" ")})`);

/** The zones in the order you look for them. */
export const ZONE_GROUPS: { label: string; zones: ZoneName[] }[] = [
  {
    label: "Homes",
    zones: [
      "old-town",
      "city-blocks",
      "row-houses",
      "apartments",
      "suburbs",
      "rich-side",
      "poor-side",
      "medina",
      "shanty-town",
      "village",
    ],
  },
  {
    label: "Work and shops",
    zones: ["downtown", "waterfront", "industry", "shopping", "campus", "leisure-coast", "railway"],
  },
  {
    label: "Open",
    zones: ["parks", "square", "cemetery", "countryside", "rice-fields", "plantation"],
  },
  {
    label: "Nature",
    zones: [
      "grassland",
      "woodland",
      "wetland",
      "jungle",
      "mangrove",
      "savanna",
      "bushland",
      "desert",
      "red-desert",
      "salt-flat",
      "pine-forest",
      "tundra",
      "snow",
      "rock",
      "lava",
    ],
  },
];
/** What empty land can be, besides a town. */
export const WILD_CHOICES = ZONE_GROUPS[ZONE_GROUPS.length - 1]?.zones ?? [];

export const HILL_NAMES: Record<Hill["kind"], string> = {
  hill: "Hill",
  mountain: "Mountain",
  volcano: "Volcano",
};
/** Metres from foot to top. */
export const HILL_HIGH: Record<Hill["kind"], number> = { hill: 60, mountain: 320, volcano: 420 };
export const zoneNumber = (name: ZoneName): number => ZONES.indexOf(name);

type Spot = [number, number];

/** The spot on a road that is closest, when it lies within `reach` metres. */
export function snap(sketch: Sketch, x: number, y: number, reach: number): Spot | null {
  let best = reach * reach;
  let found: Spot | null = null;
  // The end or a corner of a road wins from the middle of it.
  for (const { line } of sketch.roads) {
    for (let i = 0; i < line.length; i += 2) {
      const [px, py] = [line[i] as number, line[i + 1] as number];
      const d = (px - x) ** 2 + (py - y) ** 2;
      if (d >= best) continue;
      best = d;
      found = [px, py];
    }
  }
  if (found) return found;
  for (const { line } of sketch.roads) {
    const near = nearest(line, x, y);
    if (near.far >= best) continue;
    best = near.far;
    found = near.at;
  }
  return found;
}

/** The closest spot on a line, and how far it is, squared. */
function nearest(line: Ring, x: number, y: number): { at: Spot; far: number } {
  let far = Infinity;
  let at: Spot = [x, y];
  for (let i = 0; i + 3 < line.length; i += 2) {
    const [ax, ay, bx, by] = line.slice(i, i + 4) as [number, number, number, number];
    const [ex, ey] = [bx - ax, by - ay];
    const long = ex * ex + ey * ey;
    const t = long === 0 ? 0 : Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey) / long));
    const [px, py] = [ax + ex * t, ay + ey * t];
    const d = (px - x) ** 2 + (py - y) ** 2;
    if (d >= far) continue;
    far = d;
    at = [px, py];
  }
  return { at, far };
}

const without = <T>(list: T[], i: number): T[] => list.filter((_, k) => k !== i);
const lastIndex = <T>(list: T[], test: (item: T) => boolean): number => {
  for (let i = list.length - 1; i >= 0; i--) if (test(list[i] as T)) return i;
  return -1;
};

/** The sketch without what lies here: what lies on top goes first. Null: nothing here. */
export function erase(sketch: Sketch, x: number, y: number, reach: number): Sketch | null {
  const landmarks = sketch.landmarks ?? [];
  const mark = lastIndex(landmarks, (l) => {
    const r = Math.max(reach, Math.max(...landmarkOf(l.kind).plot));
    return (l.x - x) ** 2 + (l.y - y) ** 2 < r * r;
  });
  if (mark >= 0) return { ...sketch, landmarks: without(landmarks, mark) };
  let best = Infinity;
  let road = -1;
  sketch.roads.forEach((r, i) => {
    const off = Math.sqrt(nearest(r.line, x, y).far) - (ROAD_WIDE[r.road] ?? 0) / 2;
    if (off > reach || off >= best) return;
    best = off;
    road = i;
  });
  if (road >= 0) return { ...sketch, roads: without(sketch.roads, road) };
  const rivers = sketch.rivers ?? [];
  const river = lastIndex(rivers, (r) => Math.sqrt(nearest(r.line, x, y).far) < reach + r.wide / 2);
  if (river >= 0) return { ...sketch, rivers: without(rivers, river) };
  const area = lastIndex(sketch.areas, (a) => inShape(a.shape, x, y));
  if (area >= 0) return { ...sketch, areas: without(sketch.areas, area) };
  const beach = lastIndex(sketch.beaches, (s) => inShape(s, x, y));
  if (beach >= 0) return { ...sketch, beaches: without(sketch.beaches, beach) };
  const cut = lastIndex(sketch.cuts, (s) => inShape(s, x, y));
  if (cut >= 0) return { ...sketch, cuts: without(sketch.cuts, cut) };
  const hills = sketch.hills ?? [];
  const hill = lastIndex(hills, (h) => inShape([h.ring], x, y));
  if (hill >= 0) return { ...sketch, hills: without(hills, hill) };
  return null;
}
