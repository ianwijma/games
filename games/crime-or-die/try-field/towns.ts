/** TRY-OUT for task 12, never merged. The towns that are compared: three sizes, five seeds each, and each of them in a few ways. */
import { defaults, type Settings } from "../src/map/settings";

export const SIZES = [3, 5.5, 10] as const;
export const SEEDS = ["field-1", "field-2", "field-3", "field-4", "field-5"] as const;

/** One town, and nothing else in the world. */
const ALONE: Partial<Settings> = {
  ...{ "island-count": 1, "islet-count": 0, "boat-islands": "none", railway: false },
  ...{ "nature-island": false, "prison-island": false },
};
/** No sea: so no hotels at a beach, and more open land, all round. */
const FIELD: Partial<Settings> = {
  ...{ "town-edge": "field", "leisure-coast-share": 0, "countryside-share": 18 },
};
/** What the settings of today can do by themselves: a coast with nothing on it, to lay land over. */
const BARE: Partial<Settings> = {
  ...{ "harbour-coast": 0, "beach-coast": 0, "cliff-coast": 0, "sea-wall-coast": 0, "rocky-coast": 0, "marsh-coast": 0 },
  ...{ "park-coast": 100, piers: 0, "funfair-piers": 0, marinas: 0, "river-route": "none", "channel-route": "none" },
  ...{ "leisure-coast-share": 0, "countryside-share": 18, "harbour-depth": 0 },
};

export const WAYS: Record<string, Partial<Settings>> = {
  coast: {},
  bare: BARE,
  ring: FIELD,
  open: { ...FIELD, "town-ring": "none" },
  river: { ...FIELD, "town-river": true },
};

export const townOf = (size: number, seed: string, way: string): Settings =>
  ({ ...defaults(), ...ALONE, "hub-size": size, seed, ...WAYS[way] }) as Settings;
