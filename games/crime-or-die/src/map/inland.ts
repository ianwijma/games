/**
 * What a town in the middle of a land does not get, because there is no sea: themes about boats and lighthouses, and names with a wharf or a
 * bay in them. All of it stands here and not in the lists themselves, so those stay as they are for every city at the sea. How its edge is
 * made: `fieldedge.ts`.
 */
import { ZONE_LABELS, type ZoneName } from "./settings";
import type { Theme } from "./themes";

/** Themes that need a sea, by their name. Boat Town and Painted Rows have a lighthouse as their landmark. */
const AT_SEA: ReadonlySet<string> = new Set([
  "Fish Quays",
  "Pier Fair",
  "Boat Town",
  "Painted Rows",
]);
export const needsSea = ({ name }: Theme): boolean => AT_SEA.has(name);

/** Words of the water in names of districts. */
const WET: ReadonlySet<string> = new Set(["Wharf", "Dock", "Basin"]);
export const dryWords = (words: readonly string[]): string[] => words.filter((w) => !WET.has(w));

/** The second words of the name of such a town, where an island is a "Point" or a "Bay". */
export const INLAND_PLACES = "Cross Heath Moor Hollow Field Green Hill Gate".split(" ");

const LABELS: Partial<Record<ZoneName, string>> = { waterfront: "Old town", industry: "Industry" };
/** What a zone is called on the screen. */
export const zoneLabel = (zone: ZoneName, isInland = false): string =>
  (isInland ? LABELS[zone] : undefined) ?? ZONE_LABELS[zone];
