/** What falls out of the sky, and where on earth that is normal. */
import { ZONES, type ZoneName } from "./settings";
import { type Terrain, wildAt } from "./terrain";

export const SKIES = ["clear", "rain", "storm", "snow", "sandstorm", "fog", "ash"] as const;
export type Sky = (typeof SKIES)[number];

const LOCAL: Partial<Record<ZoneName, Sky>> = {
  jungle: "storm",
  mangrove: "storm",
  "rice-fields": "rain",
  plantation: "rain",
  grassland: "rain",
  woodland: "rain",
  wetland: "fog",
  "pine-forest": "fog",
  desert: "sandstorm",
  "red-desert": "sandstorm",
  tundra: "snow",
  snow: "snow",
  lava: "ash",
};
/** Per zone number the place in `SKIES` of the weather that belongs there. */
export const LOCAL_SKY: number[] = ZONES.map((name) => SKIES.indexOf(LOCAL[name] ?? "clear"));

/** How much of the grip of dry asphalt is left. */
export const GRIP: Record<Sky, number> = {
  clear: 1,
  rain: 0.72,
  storm: 0.58,
  snow: 0.38,
  sandstorm: 0.68,
  fog: 0.92,
  ash: 0.6,
};

/** "local": the weather that belongs to the nature at that spot. */
export function skyAt(sky: Sky | "local", terrain: Terrain | undefined, x: number, y: number): Sky {
  if (sky !== "local") return sky;
  return SKIES[LOCAL_SKY[wildAt(terrain, x, y)] ?? 0] ?? "clear";
}
