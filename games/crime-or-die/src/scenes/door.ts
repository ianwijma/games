/**
 * The only file of the scenes that imports the game. The scenes of a pull request are played on that pull request and on its
 * base, each through its own door. So when code moves, only the paths in here change, and never a name.
 *
 * Every list of scenes has its own part at the end, so that two who add to it do not meet. The rules: README.md.
 */
import { Blackjack } from "../casino/blackjack";
import { Pusher } from "../casino/pusher";
import { Slots } from "../casino/slots";
import { Rides } from "../draw/rides";
import { Finder } from "../map/index";
import { Blocks } from "../play/blocks";
import { Burglaries } from "../play/burglary";
import { Callers } from "../play/callers";
import { Casinos } from "../play/casinos";
import { Combos } from "../play/combo";
import { Concourse } from "../play/concourse";
import { Cutters } from "../play/cutters";
import { Dealers } from "../play/dealers";
import { Dolls } from "../play/dolls";
import { FerryCars } from "../play/ferrycars";
import { Floor } from "../play/floor";
import { Ground } from "../play/ground";
import { Floors } from "../play/height";
import { Hoses } from "../play/hoses";
import { Jobs } from "../play/jobs";
import { Mess } from "../play/mess";
import { Nearby, Stands } from "../play/nearby";
import { Police } from "../play/police";
import { Races } from "../play/races";
import { Samples } from "../play/samples";
import { Sea } from "../play/sea";
import { Ships } from "../play/ships";
import { Spills } from "../play/spills";
import { Spread } from "../play/spread";
import { StationFloor } from "../play/stationfloor";
import { StationPlan } from "../play/stationplan";
import { StationWalk } from "../play/stationwalk";
import { Supplies } from "../play/supplies";
import { SwingShift } from "../play/swing";
import { Town } from "../play/town";
import { Travels } from "../play/travel";
import { Vessel } from "../play/vessel";
import { World } from "../play/world";
import { Aims } from "../room/aims";
import { LiveCity, Visitor } from "../room/city";
import { Mirror, MirrorFlow } from "../room/mirror";
import { Page } from "../room/testroom";
import { Carts } from "../shops/carts";
import { Inside } from "../shops/inside";
import { Alleys } from "../traffic/alleys";
import { Crowd } from "../traffic/crowd";
import { Decks } from "../traffic/decks";
import { Fences } from "../traffic/fences";
import { Ferries, FerryLine } from "../traffic/ferries";
import { Flow } from "../traffic/flow";
import { Freight } from "../traffic/freight";
import { Hollows } from "../traffic/hollows";
import { Junctions } from "../traffic/junctions";
import { Line } from "../traffic/line";
import { Overpasses } from "../traffic/overpasses";
import { People } from "../traffic/people";
import { Piers } from "../traffic/piers";
import { Roads } from "../traffic/roads";
import { Rounds } from "../traffic/rounds";
import { Works } from "../traffic/works";
import type { Shape } from "./snap";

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

type Moves = Readonly<Record<string, string>>;
/**
 * State that moved in the code, and where it was: `{ "systems.races": "races" }`. With that the fingerprint has it under its old
 * name, and is the same as on the base. Whoever moves state adds their own line. See README.md.
 */
export const MOVED: { town: Moves; guest: Moves; host: Moves; player: Moves } = {
  /** `Town`, and all that is in it: that of the host and that of every page. */
  town: {},
  /** `Visitor`: a player as the host knows them. */
  guest: {},
  /** `LiveCity`. */
  host: {},
  /** `World`: a player on their own page. */
  player: {},
};

type Kind = abstract new (...given: never[]) => object;
type Fields = readonly (readonly [Kind, fields: string])[];
/**
 * The fields that a fingerprint leaves out. Everything that is not named here is in it. One more line here is something that
 * nobody guards any more, so it needs a reason that a reviewer agrees with.
 */
const WITHOUT: Fields = [
  // 1. It is somewhere else in the fingerprint.
  [Town, "loose trailers guests"],
  [Flow, "bodies"],
  [People, "walkers"],
  [LiveCity, "city town flow guests settings used"],
  [Page, "city world mirror flow"],
  // 2. It is the map, or follows from the map and from what is in `taken`.
  [Town, "far floors ground trains"],
  [Stands, "city dens fences floating garages heaps look moored slats spots totals watched"],
  [Nearby, "carts doors houses kerbs panels rails stands walls"],
  [Flow, "crowd decks finder highways hollows lines near roads services spot"],
  [Works, "coasts crew hauls hollows machines"],
  [Rounds, "actors decks"],
  [Ferries, "lines"],
  [Dealers, "works"],
  [Travels, "stations vehicles"],
  [Concourse, "exits plan trains walk"],
  [Vessel, "inner plan slabs walls"],
  [Inside, "room taken unit"],
  // 3. Somebody worked it out once and keeps it. When that happened says nothing: the next one gets the same. See `also` too.
  [Town, "asking berths byWater havens sturdy"],
  [Stands, "blocks kerbs rooms shown sorted units walls wounds"],
  [Flow, "chores due soon ways zones"],
  [People, "due near rings"],
  [Works, "cells grounds lands later spots ways"],
  [Rounds, "known lane later"],
  [Freight, "yards"],
  [Carts, "blocks open totals"],
  [Dealers, "pads"],
  [Travels, "cells planner"],
  [World, "everyMall everyShop unexplored"],
  [Inside, "all burnt closed fresh gaps known left lost squares"],
  [Sea, "made"],
  [Supplies, "parts"],
  [Spread, "floors known"],
  [Police, "denIds floors stations stops"],
  [Blocks, "mouths"],
  [Cutters, "sailing"],
  [Hoses, "floors known"],
  [Callers, "free"],
  [Dolls, "spare"],
  [FerryCars, "known"],
  [Aims, "known leaves streets"],
  [LiveCity, "streets"],
];
/** Maps and sets in which the game only looks things up. Of all others the order counts, because the game goes through them. */
const UNORDERED: Fields = [
  [Town, "brawls chains known sailed worn"],
  [Flow, "known live out"],
  [People, "out"],
  [Junctions, "late on"],
  [Works, "mine"],
  [Rounds, "taken"],
  [Carts, "smashed"],
  [Stands, "bitten opened"],
  [Casinos, "coughs games houses visits"],
  [Blackjack, "missed"],
  [Pusher, "tables"],
  [Slots, "cards"],
  [Callers, "looks panics watched"],
  [Combos, "areas models"],
  [Burglaries, "rooms"],
  [Dolls, "causes"],
  [Hoses, "leaving"],
  [Jobs, "passed"],
  [Mess, "bled wet winces"],
  [Races, "best medals wins"],
  [Samples, "until"],
  [Ships, "bumps sails"],
  [Spills, "charred"],
  [Spread, "heat"],
  [SwingShift, "heard knocks tried"],
  [World, "offered"],
  [Travels, "halls"],
  [Inside, "opened worn"],
  [Aims, "cars"],
  [LiveCity, "back"],
  [Visitor, "told"],
  [Mirror, "byId lit"],
  [MirrorFlow, "riders timetable"],
];
/** Of the class of something and of all classes that one extends. */
function fieldsFor(list: Fields) {
  const known = new Map<unknown, ReadonlySet<string> | undefined>();
  return (o: object): ReadonlySet<string> | undefined => {
    const kind = o.constructor;
    if (known.has(kind)) return known.get(kind);
    const all = list.flatMap(([k, fields]) => (o instanceof k ? fields.split(" ") : []));
    const own = all.length > 0 ? new Set(all) : undefined;
    known.set(kind, own);
    return own;
  };
}

/** What only the map decides. It would be the same in every second. */
const MAP: readonly Kind[] = [
  ...[Alleys, Crowd, Decks, Fences, FerryLine, Finder, Floors, Ground, Hollows, Line, Overpasses],
  ...[Piers, Rides, Roads, StationPlan, StationWalk],
];
type Any = Record<string, unknown>;
/** Something of the map that has no class, by the fields that only it has. Null: it does not even need a name. */
const THINGS = (
  [
    // The city, the room of a shop, the pavement round a block, and one side of a junction.
    ["islands terrain", () => null],
    ["grid tills", () => null],
    ["line zebras", () => null],
    ["stretch end", () => null],
    ["key house kind", (v) => `shop ${v.key}`],
    ["island index ux uy", (v) => `house ${v.island} ${v.index}`],
    ["island block zone shape", (v) => `block ${v.island} ${v.block}`],
    ["stretch way index", (v) => `lane ${v.id}`],
    ["ends road line", (v) => `road ${v.id}`],
    ["arms reach groups", (v) => `junction ${v.id}`],
    ["stop line floors rails", (v) => `station ${v.line} ${v.stop}`],
    ["phases legs timeOf", (v) => `service ${v.id}`],
    ["family drive name", (v) => `vehicle ${v.name}`],
    ["pace zones name", (v) => `kind ${v.name}`],
    ["key x y dx dy", (v) => `thing ${v.key}`],
    ["key a0 a1 b0 b1", (v) => `piece ${v.key}`],
  ] as [string, (v: Any) => string | null][]
).map(([fields, name]) => [fields.split(" "), name] as const);

/** How the fingerprint looks at the things of the game. */
export const SHAPE: Shape = {
  without: fieldsFor(WITHOUT),
  unordered: fieldsFor(UNORDERED),
  named(o) {
    if (Array.isArray(o) || o instanceof Map || o instanceof Set) return undefined;
    // Nearly every part of a town knows its town again.
    if (o instanceof Town || o instanceof LiveCity || MAP.some((k) => o instanceof k)) return null;
    if (o instanceof Floor) return `floor ${o.unit.key}`;
    if (o instanceof StationFloor) return `floor ${o.id}`;
    const thing = THINGS.find(([fields]) => fields.every((k) => k in o));
    return thing?.[1](o as Any);
  },
  /** Everybody in there and what they do is written out once. Everything else that knows this shop calls it by its name. */
  titled: (o) => (o instanceof Inside ? `inside ${o.unit.key}` : undefined),
  // Always by `o["name"]`: only like that TypeScript still checks the names of private fields.
  also(o) {
    if (o instanceof Inside) return { news: newsIn(o) };
    if (o instanceof FerryCars) return { lines: linesWith(o) };
    return undefined;
  },
};
/**
 * What broke in a shop and nobody told the people there yet: that makes them call the police or run. It is kept in two steps, and
 * when the first one happened depends on who looked.
 */
function newsIn(shop: Inside): readonly object[] {
  // biome-ignore lint/complexity/useLiteralKeys: see `also`.
  const [known, taken, fresh, lost] = [shop["known"], shop["taken"], shop["fresh"], shop["lost"]];
  // Nobody looked yet. Whatever is broken now they take for how it always was.
  if (known < 0 || known === taken.size) return [...fresh];
  // biome-ignore lint/complexity/useLiteralKeys: see `also`.
  const since = (shop["all"] ?? []).filter((p) => taken.has(p.key) && !lost.includes(p));
  return [...new Set([...fresh, ...since])];
}
/** The ferry lines where something of the game waits or sails. All of them are made at the first question, with nothing in them. */
function linesWith(cars: FerryCars): readonly object[] {
  // biome-ignore lint/complexity/useLiteralKeys: see `also`.
  return (cars["known"]?.lines ?? []).filter((line) => {
    // biome-ignore lint/complexity/useLiteralKeys: see `also`.
    const [sides, ships] = [line["sides"], line["ships"]];
    return ships.size > 0 || sides.some((s) => s.near || s.next > 0 || s.queue.length > 0);
  });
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
