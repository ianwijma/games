/** What a setting is, and the zones. Everybody but the files in here takes this from `map/settings.ts`. */

export type Value = number | string | boolean;
export type Settings = Record<string, Value>;

interface Base {
  /** Also its name in the link, so it is written out in full. */
  name: string;
  label: string;
  group: string;
  hint?: string;
}
export interface NumberSetting extends Base {
  kind: "number";
  value: number;
  /** What the slider covers: the range that gives a normal city. */
  low: number;
  high: number;
  /** What the number box accepts: as wild as the generator can take. */
  min: number;
  max: number;
  step: number;
  unit?: string;
  /** The slider moves in ever bigger steps. For amounts from a few to very many. */
  curve?: boolean;
}
export interface ChoiceSetting extends Base {
  kind: "choice";
  value: string;
  options: { value: string; label: string }[];
  /** Values that depend on the map, so they cannot be in the list. `pattern` is a regular expression. */
  more?: { pattern: string; example: string; label: string };
}
export interface ToggleSetting extends Base {
  kind: "toggle";
  value: boolean;
}
export interface TextSetting extends Base {
  kind: "text";
  value: string;
}
export type Setting = NumberSetting | ChoiceSetting | ToggleSetting | TextSetting;

/** The zones, in the order of the zone numbers the map stores. */
export const ZONES = [
  "downtown",
  "waterfront",
  "rich-side",
  "poor-side",
  "suburbs",
  "industry",
  "leisure-coast",
  "countryside",
  "parks",
  "airport",
  "ultra-rich",
] as const;
export type ZoneName = (typeof ZONES)[number];
export const PARKS = 8;
/** Not shared out like the other zones: `airport.ts` picks its place. */
export const AIRPORT = 9;
/** Neither is this one: it is the rich island, and only that (row 502). See `richisland.ts`. */
export const ULTRA = 10;
export const SUBURBS = 4;

export const ZONE_LABELS: Record<ZoneName, string> = {
  downtown: "Downtown",
  waterfront: "Old waterfront",
  "rich-side": "Rich side",
  "poor-side": "Poor side",
  suburbs: "Suburbs",
  industry: "Industry and port",
  "leisure-coast": "Leisure coast",
  countryside: "Countryside",
  parks: "Parks",
  airport: "Airport",
  "ultra-rich": "Ultra rich side",
};

type Extra = Partial<Pick<NumberSetting, "unit" | "hint" | "curve">>;

/** A setting with a slider. */
export function num(
  group: string,
  name: string,
  label: string,
  value: number,
  [low, high]: [number, number],
  [min, max]: [number, number],
  step: number,
  extra: Extra = {},
): NumberSetting {
  return { kind: "number", group, name, label, value, low, high, min, max, step, ...extra };
}
