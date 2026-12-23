/**
 * What grows by itself at a place on earth. From the average temperature and the rain of a year, the
 * way biologists do it, plus the few things only a map can tell: where the sand is red.
 */
import type { ZoneName } from "../map/settings";

/** The weather of one place over a year. */
export interface Climate {
  lat: number;
  lon: number;
  /** Metres above the sea of the place it was measured for. */
  height: number;
  /** Degrees, the average of the whole year. */
  warm: number;
  /** Millimetres of rain and snow in the whole year. */
  rain: number;
}

/** South, north, west, east. */
type Region = [number, number, number, number];
const within = (all: Region[], lat: number, lon: number): boolean =>
  all.some(([s, n, w, e]) => lat > s && lat < n && lon > w && lon < e);

/** Iron in the sand: the Australian outback, the Kalahari and the Namib, and the American southwest. */
const RED: Region[] = [
  [-40, -10, 112, 154],
  [-30, -17, 13, 27],
  [34, 40, -114, -106],
];
/** Where flat roofs of mud and stone are what an old desert town looks like. */
const FLAT_ROOFS: Region[] = [
  [9, 38, -18, 64],
  [12, 34, 64, 76],
];

export const isRed = (lat: number, lon: number): boolean => within(RED, lat, lon);
export const hasFlatRoofs = (lat: number, lon: number): boolean => within(FLAT_ROOFS, lat, lon);

/** The weather at a spot: that of the places round it, the nearest most, corrected for the height. */
export function climateAt(
  all: Climate[],
  lat: number,
  lon: number,
  height: number,
): { warm: number; rain: number } | null {
  if (all.length === 0) return null;
  const narrow = Math.cos((lat * Math.PI) / 180);
  let [warm, rain, sum] = [0, 0, 0];
  for (const c of all) {
    const [dy, dx] = [c.lat - lat, (c.lon - lon) * narrow];
    const near = 1 / (dx * dx + dy * dy + 1e-4) ** 1.5;
    // Every kilometre up is six and a half degrees colder.
    warm += (c.warm - ((height - c.height) * 6.5) / 1000) * near;
    rain += c.rain * near;
    sum += near;
  }
  return { warm: warm / sum, rain: rain / sum };
}

/** What nature makes of it. `volcano`: there is one close by, so bare ground is lava. */
export function natureOf(
  { warm, rain }: { warm: number; rain: number },
  lat: number,
  lon: number,
  volcano = false,
): ZoneName {
  if (warm < -7) return rain > 150 ? "snow" : "rock";
  if (warm < 0) return volcano ? "lava" : rain > 1800 ? "snow" : "tundra";
  // High up a volcano in a warm country nothing has had the time to grow.
  if (volcano && Math.abs(lat) < 45 && warm < 10) return warm < 7 ? "lava" : "bushland";
  if (warm < 6) {
    if (rain < 350) return volcano ? "lava" : "tundra";
    return "pine-forest";
  }
  const dry = isRed(lat, lon) ? "red-desert" : "desert";
  if (warm < 18) {
    if (rain < 200) return dry;
    if (rain < 480) return "bushland";
    // People turned most of the woods into meadows. The woods that are left are on the map.
    return "grassland";
  }
  if (rain < (isRed(lat, lon) ? 420 : 220)) return dry;
  if (rain < 700) return isRed(lat, lon) || lat > 28 || lat < -28 ? "bushland" : "savanna";
  if (rain < 1000) return "savanna";
  return "jungle";
}

/** Woods, grass and scrub on the map look different in every climate. */
export function localKind(zone: ZoneName, nature: ZoneName | null): ZoneName {
  if (!nature) return zone;
  const hot = nature === "jungle" || nature === "savanna";
  const dry = nature === "desert" || nature === "red-desert";
  if (zone === "woodland") {
    if (nature === "jungle") return "jungle";
    if (nature === "pine-forest" || nature === "tundra" || nature === "snow") return "pine-forest";
    return hot || dry || nature === "bushland" ? "bushland" : zone;
  }
  if (zone === "grassland" && (dry || nature === "tundra" || nature === "savanna")) {
    return dry ? "bushland" : nature;
  }
  if (zone === "bushland" && nature === "tundra") return "tundra";
  if (zone === "bushland" && nature === "grassland") return "woodland";
  if (zone === "countryside" && nature === "jungle") return "plantation";
  return zone;
}
