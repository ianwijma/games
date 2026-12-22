/** Ready-made settings. Only what differs from the defaults. */
import type { Settings } from "./settings";

export interface Preset {
  name: string;
  settings: Settings;
}

export const PRESETS: Preset[] = [
  { name: "Dusk City", settings: {} },
  { name: "One island", settings: { "island-count": 1, seed: "solo-1" } },
  {
    name: "Old town",
    settings: {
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
      seed: "lawns",
      "island-count": 2,
      "downtown-share": 2,
      "poor-side-share": 3,
      "industry-share": 4,
      "parks-share": 14,
      "road-bend": 220,
      "garden-trees": 120000,
    },
  },
  {
    name: "Strict grid",
    settings: {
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
