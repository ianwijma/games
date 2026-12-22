/** Ready-made settings. Only what differs from the defaults. */
import { MAP_SETTINGS, type Settings } from "./settings";

export interface Preset {
  name: string;
  settings: Settings;
}

/**
 * Street things are counted over the whole map, so a smaller map needs fewer of them to look as full
 * as the first preset. Each number is a part of the normal amount.
 */
function crowd(streets: number, gardens: number, parks: number): Settings {
  const out: Settings = {};
  for (const s of MAP_SETTINGS) {
    if (s.kind !== "number" || !s.curve) continue;
    const part = s.name.startsWith("garden-")
      ? gardens
      : s.name.startsWith("park-")
        ? parks
        : streets;
    out[s.name] = Math.round((s.value * part) / 50) * 50;
  }
  return out;
}

export const PRESETS: Preset[] = [
  { name: "Dusk City", settings: {} },
  {
    name: "One island",
    settings: { ...crowd(0.5, 0.45, 0.9), "island-count": 1, seed: "solo-1" },
  },
  {
    name: "Old town",
    settings: {
      ...crowd(0.23, 0.05, 0.18),
      seed: "old-town",
      "island-count": 1,
      "hub-size": 3,
      "main-road-plan": "none",
      "street-order": 10,
      "road-angle": 22,
      "road-bend": 160,
      "road-bend-length": 700,
      "big-block-size": 300,
      "downtown-share": 0,
      "waterfront-share": 45,
      "poor-side-share": 30,
    },
  },
  {
    name: "Tower jungle",
    settings: {
      ...crowd(0.33, 0.03, 0.4),
      seed: "towers",
      "island-count": 1,
      "hub-size": 4,
      "downtown-share": 60,
      "downtown-floors-max": 110,
      "downtown-floors-min": 20,
      "industry-share": 5,
    },
  },
  {
    name: "Garden suburbs",
    settings: {
      ...crowd(0.77, 2, 1.1),
      seed: "lawns",
      "island-count": 2,
      "downtown-share": 2,
      "poor-side-share": 3,
      "industry-share": 4,
      "parks-share": 14,
      "road-bend": 220,
    },
  },
  {
    name: "Strict grid",
    settings: {
      ...crowd(0.57, 0.6, 0.87),
      seed: "grid",
      "island-count": 1,
      "main-road-plan": "cross",
      "street-order": 100,
      "road-angle": 0,
      "road-bend": 0,
    },
  },
  {
    name: "Twelve islands",
    settings: {
      ...crowd(0.88, 0.47, 1.8),
      seed: "archipelago",
      "island-count": 12,
      "hub-size": 4,
      "island-size-min": 1,
      "island-size-max": 2.5,
      "water-between": 400,
    },
  },
  { name: "A million hydrants", settings: { seed: "splash", "fire-hydrants": 1000000 } },
];
