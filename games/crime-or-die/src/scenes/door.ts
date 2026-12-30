/**
 * The only file of the scenes that imports the game. The scenes of a pull request are played on that pull request and on its
 * base, each through its own door. So when code moves, only the paths in here change, and never a name.
 *
 * Every list of scenes has its own part at the end, so that two who add to it do not meet. The rules: README.md.
 */
import { Rides } from "../draw/rides";
import { Finder } from "../map/index";
import { Concourse } from "../play/concourse";
import { Dealers } from "../play/dealers";
import { Ground } from "../play/ground";
import { Floors } from "../play/height";
import { Nearby, Stands } from "../play/nearby";
import { StationPlan } from "../play/stationplan";
import { StationWalk } from "../play/stationwalk";
import { Town } from "../play/town";
import { Travels } from "../play/travel";
import { Vessel } from "../play/vessel";
import { World } from "../play/world";
import { LiveCity } from "../room/city";
import { Page } from "../room/testroom";
import { Carts } from "../shops/carts";
import { Inside } from "../shops/inside";
import { Alleys } from "../traffic/alleys";
import { Crowd } from "../traffic/crowd";
import { Decks } from "../traffic/decks";
import { Fences } from "../traffic/fences";
import { Ferries, FerryLine } from "../traffic/ferries";
import { Flow } from "../traffic/flow";
import { Hollows } from "../traffic/hollows";
import { Line } from "../traffic/line";
import { Overpasses } from "../traffic/overpasses";
import { People } from "../traffic/people";
import { Piers } from "../traffic/piers";
import { Roads } from "../traffic/roads";
import { Rounds } from "../traffic/rounds";
import { Works } from "../traffic/works";

// --- For the kit ---

export { STEP } from "../drive/car";
export { vehicleOf } from "../drive/vehicles";
export { type City, defaults, makeCity, type Settings } from "../map/index";
export { actionsOf } from "../play/actions";
export { PLAIN, testSpot } from "../play/testspot";
export type { Loose, Town } from "../play/town";
export type { Wish, World } from "../play/world";
export type { SavedWorld } from "../room/saved";
export { type Page, TestRoom } from "../room/testroom";
export { type Controls, readNear, type TownEvent } from "../room/wire";

/** What is loose in a town, what drives there by itself, and who walks there. The town of a page has the same. */
export const thingsIn = ({ loose, trailers, flow }: Town) => ({
  ...{ cars: loose, trailers, traffic: flow.bodies, walkers: flow.people.walkers },
});
/** Everybody who plays, as the town knows them. */
export const playersIn = ({ guests }: LiveCity) =>
  [...guests].map(([id, v]): readonly [object, string] => [v, id]);

// --- What is in a fingerprint, and what is not ---

type Moves = Readonly<Record<string, string | null>>;
/**
 * State that moved in the code, and where it was: `{ "systems.races": "races" }`. With that the fingerprint has it under its old
 * name, and is the same as on the base. Null: it is new and says nothing about the game, such as a cache. See README.md.
 */
export const MOVED: { town: Moves; player: Moves; host: Moves } = {
  town: {},
  player: {},
  host: {},
};

type Kind = abstract new (...given: never[]) => object;
/**
 * The fields that a fingerprint leaves out: what is written out somewhere else in it, and what somebody worked out from the map
 * and keeps, also for other towns of that city. Everything that is not named here is in it.
 */
const WITHOUT: readonly (readonly [Kind, fields: string])[] = [
  // Somewhere else in the fingerprint.
  [Town, "loose trailers guests"],
  [Flow, "bodies"],
  [People, "walkers"],
  [LiveCity, "city town flow guests settings used"],
  [Page, "city world mirror flow"],
  // All of it follows from the map, and from what is in `taken`.
  [Town, "asking berths byWater far floors ground havens sturdy trains"],
  [Stands, "blocks city dens fences floating garages heaps kerbs look moored rooms shown slats"],
  [Stands, "sorted spots totals units walls watched"],
  [Nearby, "carts doors houses kerbs panels rails stands walls"],
  [Flow, "chores crowd decks due finder highways hollows lines near roads services soon spot ways"],
  [Flow, "zones"],
  [People, "due near rings"],
  [Works, "cells coasts crew grounds hauls hollows lands later machines spots ways"],
  [Rounds, "actors decks known lane later"],
  [Carts, "blocks open totals"],
  [Ferries, "lines"],
  [Dealers, "pads works"],
  [Travels, "cells planner stations vehicles"],
  [Concourse, "exits plan trains walk"],
  [Vessel, "inner plan slabs walls"],
  [World, "everyMall everyShop unexplored"],
  [Inside, "all burnt closed fresh gaps known left lost room squares taken unit"],
];
const known = new Map<unknown, ReadonlySet<string> | undefined>();
export function without(o: object): ReadonlySet<string> | undefined {
  const kind = o.constructor;
  if (known.has(kind)) return known.get(kind);
  const all = WITHOUT.flatMap(([k, fields]) => (o instanceof k ? fields.split(" ") : []));
  const own = all.length > 0 ? new Set(all) : undefined;
  known.set(kind, own);
  return own;
}

/** What only the map decides. It would be the same in every second. */
const MAP: readonly Kind[] = [
  ...[Alleys, Crowd, Decks, Fences, FerryLine, Finder, Floors, Ground, Hollows, Line, Overpasses],
  ...[Piers, Rides, Roads, StationPlan, StationWalk],
];
/** The name of something on the map, or null when nobody has to know that it is there. */
export function named(o: object): string | null | undefined {
  if (Array.isArray(o) || o instanceof Map || o instanceof Set) return undefined;
  // Nearly every part of a town knows its town again.
  if (o instanceof Town || o instanceof LiveCity || MAP.some((k) => o instanceof k)) return null;
  const v = o as Record<string, unknown>;
  const has = (names: string) => names.split(" ").every((name) => name in o);
  // The city, the room of a shop, and the pavement round a block.
  if (has("islands terrain") || has("grid tills") || has("line zebras")) return null;
  if (has("key house kind")) return `shop ${v.key}`;
  if (has("island index ux uy")) return `house ${v.island} ${v.index}`;
  if (has("island block zone shape")) return `block ${v.island} ${v.block}`;
  if (has("stretch way index")) return `lane ${v.id}`;
  if (has("ends road line")) return `road ${v.id}`;
  if (has("arms reach groups")) return `junction ${v.id}`;
  if (has("stretch end")) return null;
  if (has("stop line floors rails")) return `station ${v.line} ${v.stop}`;
  if (has("phases legs timeOf")) return `service ${v.id}`;
  if (has("family drive name")) return `${v.name}`;
  if (has("pace zones name")) return `${v.name}`;
  if (has("key x y dx dy")) return `thing ${v.key}`;
  return undefined;
}

// --- For every list ---

export { speedOf } from "../drive/car";
export { Finder, hashText } from "../map/index";
export { ARMS, NONE, numberOfArm } from "../play/arms";
export { freeShops, outside } from "../play/testshops";
export { homesOf } from "../room/homes";
export { roomOf } from "../shops/floors";
export type { Inside } from "../shops/inside";
export { inUnit, onMapOf, type Unit, unitsOf } from "../shops/units";
export { CREW, FOLK, lookOf } from "../traffic/folk";

// --- On the road (`road/`) ---

// --- On the water (`water/`) ---

export { fromShore, testShore } from "../play/testshore";

// --- Crime and police (`law/`) ---

export { Patrol } from "../play/patrol";

// --- Indoors and money (`indoors/`) ---

export { denDoor, densOf } from "../shops/den";
