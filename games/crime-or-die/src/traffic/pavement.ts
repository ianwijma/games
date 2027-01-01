/** The numbers of the pavement: where people walk on it, how busy it is at every hour, and how fast they are off the road. */
import type { ZoneName } from "../map/settings";
import type { Kind } from "../people/look";

/** Metres of kerb from one place for a person to the next. */
export const KERB_PLACE = 11;
/** More than this many never walk at once. When a view holds more places, every place gets fewer. */
export const MOST = 1100;
/** How many one place gives on average, because some walk together. */
export const TOGETHER = 1.5;
/** Metres from the kerb that people walk, one of these each. */
export const LANES = [1.0, 1.6, 2.2, 0.7, 2.7];
export const BODY = 0.35;
/** Who flies into somebody with this many metres per second or more hurts them both. What is left of their own speed then. */
export const [CLASH, KEEPS] = [7, 0.65];
/** Metres from the pavement to the door of a shop: over a car park that is a bit. How fast somebody walks that part. */
export const [NEAR_DOOR, TO_DOOR] = [34, 1.8];

/** How fast they get off a road, in metres per second. */
export function briskOf({ pace, quick = 1 }: Kind): number {
  return quick < 1 ? Math.max(1.2, Math.min(1.9, pace * 1.25)) : Math.max(1.9, Math.min(3, pace));
}

/** How busy it is, compared with an ordinary street. Downtown you wade through the crowd. */
export const CROWD: Record<ZoneName, number> = {
  downtown: 7,
  "leisure-coast": 4.5,
  waterfront: 2.6,
  "poor-side": 2,
  "rich-side": 1.6,
  airport: 1,
  parks: 1,
  suburbs: 0.8,
  industry: 0.4,
  countryside: 0.12,
  // There are more people at work in the gardens than on the road.
  "ultra-rich": 0.3,
};
/** How busy it is over the day: the hour, and which part of everybody is outside. */
const DAY: readonly (readonly [hour: number, part: number])[] = [
  [0, 0.2],
  [3, 0.05],
  [5, 0.08],
  [7, 0.6],
  [8.5, 1],
  [10, 0.8],
  [12.5, 1.1],
  [15, 0.9],
  [17.5, 1.15],
  [20, 0.8],
  [22, 0.4],
  [24, 0.2],
];
/** Where people go out: there it stays busy until late. */
const LATE = new Set<ZoneName>(["downtown", "leisure-coast"]);
export function outside(hour: number, zone: ZoneName): number {
  let k = 0;
  while (k < DAY.length - 2 && (DAY[k + 1]?.[0] ?? 24) <= hour) k++;
  const [[h0, p0], [h1, p1]] = [DAY[k] as [number, number], DAY[k + 1] as [number, number]];
  const part = p0 + ((p1 - p0) * (hour - h0)) / (h1 - h0);
  const late = LATE.has(zone) ? (hour > 19 ? 0.55 : hour < 4 ? 0.55 - hour * 0.12 : 0) : 0;
  return Math.max(part, late);
}
