/**
 * The only file of the scenes that imports the game. The scenes of a pull request are played on that pull request and on its
 * base, each through its own door. So when code moves, only the paths in here change, and never a name.
 *
 * Every list of scenes has its own part at the end, so that two who add to it do not meet. The rules: README.md.
 */
// biome-ignore-all lint/complexity/useLiteralKeys: only by `o["name"]` TypeScript lets us look at a private field, and checks its name.
import { createRandom, GameError } from "@games/game";
import { Blackjack } from "../casino/blackjack";
import { Pusher } from "../casino/pusher";
import { Slots } from "../casino/slots";
import { inBox } from "../drive/car";
import { vehicleOf } from "../drive/vehicles";
import { Army } from "../features/army/rules";
import { Hopping, Mooring } from "../features/boats/player";
import { Burgling } from "../features/burglary/player";
import { Burglaries } from "../features/burglary/rules";
import { Callers } from "../features/callers/rules";
import { Playing } from "../features/casino/player";
import { Casinos } from "../features/casino/rules";
import { Dealers } from "../features/dealers/rules";
import { Docks } from "../features/docks/rules";
import { FerryCars } from "../features/ferrycars/rules";
import { Finds } from "../features/finds/rules";
import { Hoses } from "../features/fire/rules-hoses";
import { Spread } from "../features/fire/rules-spread";
import { Nitro } from "../features/garages/player";
import { Care, Fallen, Helping, Waking } from "../features/health/player";
import { FirstAid } from "../features/health/rules";
import { Helicopters } from "../features/helicopters/rules";
import { Aims } from "../features/hitlist/host";
import { Robbing } from "../features/holdups/player";
import { Rooms } from "../features/hotels/player";
import { Chores } from "../features/jobs/player";
import { Jobs } from "../features/jobs/rules";
import { SwingShift } from "../features/jobs/rules-swing";
import type { JobId } from "../features/jobs/types";
import { Oil } from "../features/oil/rules";
import { Caught } from "../features/police/player";
import { Police } from "../features/police/rules";
import { Blocks } from "../features/police/rules-blocks";
import { Cutters } from "../features/police/rules-cutters";
import { Races } from "../features/races/rules";
import { Rafts } from "../features/rafts/rules";
import { Ragdolls } from "../features/ragdolls/rules";
import { Safehouses } from "../features/safehouses/rules";
import { OnDeck } from "../features/ships/player";
import { Ships } from "../features/ships/rules";
import { Spills } from "../features/ships/rules-spills";
import { Transit } from "../features/transit/player";
import { Travels } from "../features/transit/rules";
import { Warehouses } from "../features/warehouses/rules";
import { Finder } from "../map/finder";
import { onMap } from "../map/stations";
import { type City, SPOT, SPOT_STRIDE, type Station } from "../map/types";
import { ARMS, NONE, numberOfArm } from "../people/arms";
import { CREW, FOLK, lookOf } from "../people/folk";
import { Combos } from "../play/combo";
import { Concourse } from "../play/concourse";
import { feels as feelsOf } from "../play/feels";
import { Floor } from "../play/floor";
import { Ground } from "../play/ground";
import { Floors } from "../play/height";
import { Buying } from "../play/indoors/buying";
import { beforeDoor } from "../play/indoors/doors";
import { Holes } from "../play/indoors/holes";
import { Lifts } from "../play/indoors/lifts";
import { Selling } from "../play/indoors/selling";
import { Welcome } from "../play/indoors/welcome";
import { Mess } from "../play/mess";
import { Nearby, Stands } from "../play/nearby";
import { Patrol } from "../play/patrol";
import { Sailing } from "../play/sailing";
import { Samples } from "../play/samples";
import { Sea } from "../play/sea";
import { StationFloor } from "../play/stationfloor";
import { StationPlan } from "../play/stationplan";
import { StationWalk } from "../play/stationwalk";
import { Town } from "../play/town";
import { Vessel } from "../play/vessel";
import { World } from "../play/world";
import { Climbing } from "../play/world/climbing";
import { Finding } from "../play/world/finding";
import { Harm } from "../play/world/harm";
import { Payouts } from "../play/world/payouts";
import { Special } from "../play/world/special";
import { Wearing } from "../play/world/wearing";
import { LiveCity } from "../room/city";
import { weatherIn } from "../room/clock";
import { game } from "../room/game";
import type { Action as Asks } from "../room/head";
import { Mirror } from "../room/mirror";
import { MirrorFlow } from "../room/mirror/flow";
import { readWorld, type SavedWorld } from "../room/saved";
import { Page, type TestRoom } from "../room/testroom";
import { Visitor } from "../room/visitor";
import type { Mood } from "../room/wire";
import { Carts } from "../shops/carts";
import { across, BAYS, BOARD } from "../shops/den";
import { roomOf } from "../shops/floors";
import { Inside } from "../shops/inside";
import type { Depot } from "../shops/roomparts";
import type { Unit } from "../shops/unit";
import { onMapOf } from "../shops/units";
import { warehousesOf } from "../shops/warehouse";
import type { Weather } from "../sky/weather";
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
import { Rides } from "../traffic/rides";
import { Roads } from "../traffic/roads";
import { Rounds } from "../traffic/rounds";
import type { Walker } from "../traffic/walker";
import { aheadOf } from "../traffic/ways";
import { Works } from "../traffic/works";
import { digest, type Shape } from "./snap";
import { visitAirport, visitMarina, visitStop } from "../play/world/visits";

// --- For the kit ---

export { STEP } from "../drive/car";
export { vehicleOf } from "../drive/vehicles";
export { makeCity } from "../map/generate";
export { defaults, type Settings } from "../map/settings";
export type { City } from "../map/types";
export { actionsOf } from "../play/actions";
export type { Loose } from "../play/loose";
export { PLAIN, testSpot } from "../play/testspot";
export type { Town } from "../play/town";
export type { Wish } from "../play/wish";
export type { World } from "../play/world";
export type { SavedWorld } from "../room/saved";
export { type Page, TestRoom } from "../room/testroom";
export { type Controls, readNear, type TownEvent } from "../room/wire";

/** What is loose in a town, what drives there by itself, and who walks there. The town of a page has the same. */
export const thingsIn = ({ loose, trailers, flow }: Town) => ({
  ...{ cars: loose, trailers, traffic: flow.bodies, walkers: flow.people.walkers },
});
/** The weather over a page before its first picture. Every new sky of the live page (`draw/weather.ts`) begins with the same one. */
export { clearSky } from "../sky/weather";
/**
 * That of a moment. `mood`: what a page knows of who changed the weather or the clock. The live page works it out in `Sky.move`:
 * `draw/weather.test.ts` holds the two together.
 */
export const skyAt = ({ settings }: LiveCity, moment: number, { sky, later }: Mood): Weather =>
  weatherIn(settings, moment, sky, later);
/** What a player on their own page feels of it. The live page calls the same function, first of all in `runPlay` of `draw/view.ts`. */
export const feels = ({ town }: World, weather: Weather) => feelsOf(town, weather);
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
  town: {
    ...{ "systems.drivers": "drivers", "systems.shells": "shells", "systems.races": "races" },
    "systems.callers": "callers",
    "systems.burglaries": "burglaries",
    // What only a page has of it was a field of the page itself.
    ...{ "systems.races.race": "race", "systems.races.raced": "raced" },
    ...{ "systems.docks.cranes": "cranes", "systems.docks.doubts": "doubts" },
    "systems.docks.had": "had",
    ...{ "systems.helicopters.air": "air", "systems.helicopters.told": "told" },
    "systems.banks.open": "tellers",
    "systems.holdups": "holdups",
    ...{ "systems.jobs": "jobs", "systems.jobs.cards": "today" },
    ...{ "systems.jobs.job": "job", "systems.jobs.barred": "locked" },
    ...{
      "systems.ships": "ships",
      "systems.ships.crews": "crews",
      "systems.ships.spills": "spills",
    },
    // The oil was one half of what a lost ship does, and goes back into the other half: see the `!` in README.md.
    ...{ "systems.oil": "spills!.oil", "systems.oil.charred": "spills!.charred" },
    "systems.oil.oiled": "oiled",
    "systems.ferrycars": "passengers",
    ...{ "systems.rafts": "rafts", "systems.rafts.rafted": "rafted" },
    "systems.rafts.floats": "floats",
    ...{ "systems.boats.moored": "moored", "systems.boats.sailed": "sailed" },
    "systems.boats.heldAt": "heldAt",
    // Who buys stolen things: a field of the town until it was a system.
    "systems.dealers": "dealers",
    ...{ "systems.casinos": "casinos", "systems.casinos.table": "table" },
    ...{ "systems.casinos.sat": "sat", "systems.casinos.shutFor": "shutFor" },
    // The rules have `eyes` of their own: those of each house.
    "systems.casinos.sees": "eyes",
    // Its counter had a name that the town calls in a system.
    ...{ "systems.ragdolls": "dolls", "systems.ragdolls.steps": "dolls!.tick" },
    "systems.drivein.fronts": "fronts",
    ...{ "systems.fire.spread": "spread", "systems.fire.hoses": "hoses" },
    ...{ "systems.fire.all": "fires", "systems.fire.lines": "lines" },
    "systems.glass": "shards",
    // The last two only a page has.
    ...{ "systems.finds": "supplies", "systems.finds.grabbed": "grabbed" },
    "systems.finds.sacks": "sacks",
    ...{ "systems.desk.strips": "strips", "systems.desk.closed": "closed" },
    // And so with `strength`.
    ...{ "systems.desk.rolled": "rolled", "systems.desk.strength": "strength" },
    // What the team had made better. Who buys and who works had a copy of their own of it: see `also`.
    shared: "steps",
    // Only a page has it.
    "systems.health.helped": "helped",
    // The pieces of a page, in `room/mirror/`.
    ...{ "traffic.puppets": "puppets", "street.folk": "folk" },
  },
  /** `Visitor`: a player as the host knows them. */
  guest: {},
  /** `LiveCity`. */
  host: {},
  /** `World`: a player on their own page. */
  player: {
    ...{ "climbs.climbing": "climbing", "climbs.above": "above", "climbs.leapt": "leapt" },
    ...{ "bottles.tanks": "tanks", "bottles.lit": "lit", "bottles.wild": "wild" },
    ...{ "belts.belt": "belt", "belts.helmet": "helmet", "belts.helmetsLost": "helmetsLost" },
    ...{ "mooring.berth": "berth" },
    ...{ "robbery.holdup": "holdup", "robbery.letGo": "letGo" },
    ...{ "payouts.gained": "gained", "payouts.chain": "chain", "payouts.air": "air" },
    ...{ "helping.tending": "tending", "chores.works": "works" },
    ...{ "extras.jet": "jet", "extras.wasSpecial": "wasSpecial" },
    ...{ "harm.how": "how", "harm.thrown": "thrown", "fallen.lost": "lost", "fallen.bill": "bill" },
    ...{ "waking.sentenced": "sentenced", "waking.woke": "woke" },
    ...{ "deck.stood": "stood", "deck.sentTo": "sentTo", "hopping.crossing": "crossing" },
    ...{ "transit.halls": "halls", "transit.turns": "turns" },
    ...{ "custody.arrested": "arrested", "custody.givesIn": "givesIn", "custody.grab": "grab" },
    ...{ "custody.looks": "looks", "custody.shots": "shots", "finding.found": "found" },
    // Of `Indoors`, on which a player is made.
    ...{ "holes.hole": "hole", "holes.broken": "broken", "holes.smelled": "smelled" },
    ...{ "holes.aimed": "aimed", "holes.glance": "glance" },
    ...{ "rooms.keys": "keys", "rooms.rented": "rented", "rooms.kick": "kick" },
    ...{ "burgling.breaking": "breaking", "burgling.haul": "haul" },
    ...{ "lifts.hoist": "hoist", "lifts.lifting": "lifting" },
    ...{ "welcome.refused": "refused", "welcome.because": "because" },
    ...{ "plays.seat": "seat", "plays.flung": "flung" },
    ...{ "care.inBed": "inBed", "care.gown": "gown" },
    ...{ "sells.samples": "samples", "sells.offered": "offered", "buys.picks": "picks" },
  },
};

type Kind = abstract new (...given: never[]) => object;
type Fields = readonly (readonly [Kind, fields: string])[];
/**
 * The fields that a fingerprint leaves out. Everything that is not named here is in it. One more line here is something that
 * nobody guards any more, so it needs a reason that a reviewer agrees with. The question to ask: does the game read it to decide
 * something, in an order or at a moment that a scene can see? Then it may not be here.
 */
const WITHOUT: Fields = [
  // 1. It is somewhere else in the fingerprint, or what is in it is: see `also`.
  [Town, "loose trailers"],
  [Flow, "bodies"],
  [People, "walkers"],
  [LiveCity, "city town flow settings"],
  [Page, "city world mirror flow"],
  [Crowd, "h head next r who x y"],
  [Freight, "yards"],
  [Rounds, "actors later"],
  [Works, "cells crew hauls later machines ways"],
  [FerryCars, "known"],
  [Town, "berths"],
  [Safehouses, "byWater"],
  [Rafts, "sturdy"],
  // The same number as `ticks` of the ships in `Spills`, and a test asks for that: `room/spills.test.ts`.
  [Oil, "ticks"],
  [Dealers, "pads"],
  [Cutters, "sailing"],
  [Aims, "known"],
  [Inside, "taken unit"],
  // The boxes of a ship are in `Stands.floating`.
  [Vessel, "inner walls"],
  // Whose part it is. All parts of a player that came after the first four have a line here: without it the part itself, which was
  // not there on the base, is left when `MOVED` has taken its state out.
  [Climbing, "me"],
  [Nitro, "me"],
  [Wearing, "me"],
  [Mooring, "me"],
  [Robbing, "me"],
  [Payouts, "me"],
  [Helping, "me"],
  [Chores, "me"],
  [Special, "me"],
  [Harm, "me"],
  [Fallen, "me"],
  [Waking, "me"],
  [OnDeck, "me"],
  [Hopping, "me"],
  [Transit, "me"],
  [Caught, "me"],
  [Finding, "me"],
  [Holes, "me"],
  [Rooms, "me"],
  [Lifts, "me"],
  [Welcome, "me"],
  [Playing, "me"],
  [Care, "me"],
  [Burgling, "me"],
  [Selling, "me"],
  [Buying, "me"],
  // The same for all patrol cars together: it holds nothing but the police, so nothing is hidden here. The cars themselves are in `units`.
  // As soon as it gets state of its own this line has to go.
  [Police, "patrols"],
  // The same kinds of police once more, in rows by what they answer. Each of them is a field of the police too, `blocks` to `army`, and is in the
  // fingerprint there. A row is made with the town and never changes, and what its order does is in every throw of the dice.
  [Police, "flies haves kinds owners"],
  // Three functions that the police are handed, always the same: they make the kinds, and look a car up in a list of numbers and words.
  [Police, "lists"],
  // Numbers that were given out, so that no two get the same. Which are free again depends on when memory was cleaned up.
  [LiveCity, "used"],
  // 2. It is the map. Nothing that happens changes it.
  [Town, "trains"],
  [Stands, "city dens fences garages heaps look moored slats totals"],
  [Flow, "decks finder highways hollows roads services spot"],
  [Floors, "decks garages highways hollows"],
  [Ground, "flow piers rivers shores world"],
  [Ferries, "lines"],
  [Travels, "stations vehicles"],
  [Concourse, "trains walk"],
  [StationPlan, "walk"],
  [Vessel, "plan slabs"],
  [Inside, "room"],
  [Works, "coasts hollows"],
  [Rounds, "decks lane"],
  // 3. A memo: worked out once from the map, or from what is in the fingerprint too, and thrown away when that changes. Whoever
  // asks sooner gets the same.
  [Town, "havens"],
  [Jobs, "asking"],
  [Stands, "blocks kerbs rooms shown sorted spots units walls watched wounds"],
  [Nearby, "carts doors houses kerbs panels rails stands walls"],
  [Ground, "known pieces"],
  [Flow, "chores lines soon ways zones"],
  [People, "rings"],
  [Works, "grounds lands spots"],
  [Rounds, "known"],
  [Carts, "blocks open totals"],
  [Travels, "cells planner"],
  [StationPlan, "known outs spots"],
  [StationFloor, "platforms"],
  [World, "everyMall everyShop unexplored"],
  [Inside, "all burnt closed fresh gaps known left lost squares"],
  [Sea, "made"],
  [Finds, "parts"],
  [Spread, "floors known"],
  [Police, "denIds floors stations"],
  [Blocks, "mouths"],
  [Hoses, "floors"],
  [Aims, "leaves streets"],
  [LiveCity, "streets"],
];
/** Maps and sets in which the game only looks things up. Of all others the order counts, because the game goes through them. */
const UNORDERED: Fields = [
  // `sailed` is of the boats, but `MOVED` shows it in the town, and this asks where it is shown.
  [Town, "brawls chains known sailed worn"],
  [Police, "stops"],
  [Sailing, "known"],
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
  [Callers, "free looks panics watched"],
  [Combos, "areas models"],
  [Burglaries, "rooms"],
  [Ragdolls, "causes"],
  [Hoses, "known leaving"],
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
  ...[Alleys, Decks, Fences, FerryLine, Finder, Hollows, Line, Overpasses, Piers, Rides, Roads],
  StationWalk,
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
    // Not by its number: that depends on which lane somebody asked for first.
    ["stretch way index", (v) => `lane ${(v.stretch as Any).id} ${v.way} ${v.index}`],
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

const withoutIn = fieldsFor(WITHOUT);
const OUT: ReadonlySet<string> = new Set(["out"]);
/** A crossing of a car says which lane is behind it, by the number of that lane. The lane itself is in the pieces of its way. */
const saysLane = (o: object) => "granted" in o && "out" in o && String(o.out).startsWith("lane ");

/**
 * Systems that have nothing but their town, and kinds of police that have nothing but the police. Nobody has to know that one is there, and
 * `MOVED` has nothing to put back. It may have a field `town` or `police`, and what `WITHOUT` names of it: as soon as somebody gives it another
 * one it is in the fingerprint. **But not a `#private` one, nor what stands behind a getter:** then all of the system is hidden. So each of them is here by
 * name. Whoever adds one says why, and a reviewer agrees.
 *
 * - The docks of the host: who works a crane, and what hangs on it, is with the players. Where its hook hangs is in `mine` of `Works`.
 * - The helicopters of the host: the one that flies is a kind of police. It is in the fingerprint there, as `police.chopper`.
 * - The army: how many tanks came and when the next one can is in the `files` of the police. Whom a medic helps and the gun of a tank are with
 *   their patrol, in `units`.
 * - The warehouses, on a page too: what is gone is in `taken` of `Stands`, and how much is on a truck is `load` of that car.
 * - The safehouses, on a page too: where their doors at the water are follows from the map, until a pier breaks. From then on they are in
 *   `aboutPiers`.
 * - Helping a friend up, on the host: how often somebody was helped is `helped` of each player. A page has that number in a field: see `MOVED`.
 */
const KEEPS_NOTHING = [Docks, Helicopters, Army, Warehouses, Safehouses, FirstAid];
const keepsNothing = (o: object): boolean =>
  KEEPS_NOTHING.some((Kind) => o instanceof Kind) &&
  Object.keys(o).every((name) => name === "town" || name === "police" || withoutIn(o)?.has(name));

/** How the fingerprint looks at the things of the game. */
export const SHAPE: Shape = {
  without: (o) => (saysLane(o) ? OUT : withoutIn(o)),
  unordered: fieldsFor(UNORDERED),
  named(o) {
    if (Array.isArray(o) || o instanceof Map || o instanceof Set) return undefined;
    // Nearly every part of a town knows its town again.
    if (o instanceof Town || o instanceof LiveCity || MAP.some((k) => o instanceof k)) return null;
    if (keepsNothing(o)) return null;
    if (o instanceof Floor) return `floor ${o.unit.key}`;
    const thing = THINGS.find(([fields]) => fields.every((k) => k in o));
    return thing?.[1](o as Any);
  },
  /** Everybody in there and what they do is written out once. Everything else that knows this shop calls it by its name. */
  titled: (o) => (o instanceof Inside ? `inside ${o.unit.key}` : undefined),
  also(o) {
    if (o instanceof Inside) return { news: newsIn(o) };
    if (o instanceof FerryCars) return { lines: linesWith(o) };
    if (o instanceof Town) return { piers: aboutPiers(o) };
    if (o instanceof Cutters)
      return { sailing: arePiersWhole(o["police"].town) ? undefined : o["sailing"] };
    if (o instanceof Aims) return { water: arePiersWhole(o["live"].town) ? undefined : o["known"] };
    if (o instanceof Freight) return { busy: busyYards(o) };
    if (o instanceof Crowd) return { at: circlesIn(o) };
    if (o instanceof LiveCity) return { settings: digest(o.settings) };
    if (o instanceof Rounds) return madeBy(o);
    if (o instanceof Works) return workedOut(o);
    // What its dice begin with was a field, and is asked of the city now.
    if (o instanceof Finds) return { seed: o["seed"] };
    // The same: how much better their deals are was a field, and is asked of the town now.
    if (o instanceof Dealers || o instanceof Jobs) return { better: o.better };
    // Which pieces of the piers are gone, the first one first.
    if (o instanceof Ground) return { holes: [...(o["pieces"]?.holes.keys() ?? [])] };
    // How far they are with a station, and where you can go from every spot. With `exits` and `ready` that says when its people
    // come and which way they take.
    if (o instanceof StationPlan) {
      const all = o.spots.map(({ x, y, at, next, out }) => [x, y, at.z, next, out]);
      return { spots: all.length, ways: digest(all) };
    }
    return undefined;
  },
};
/**
 * What broke in a shop and nobody told the people there yet: that makes them call the police or run. It is kept in two steps, and
 * when the first one happened depends on who looked.
 */
function newsIn(shop: Inside): readonly object[] {
  const [known, taken, fresh, lost] = [shop["known"], shop["taken"], shop["fresh"], shop["lost"]];
  // Nobody looked yet. Whatever is broken now they take for how it always was.
  if (known < 0 || known === taken.size) return [...fresh];
  const since = (shop["all"] ?? []).filter((p) => taken.has(p.key) && !lost.includes(p));
  return [...new Set([...fresh, ...since])];
}
/** The ferry lines where something of the game waits or sails. All of them are made at the first question, with nothing in them. */
function linesWith(cars: FerryCars): readonly object[] {
  return (cars["known"]?.lines ?? []).filter((line) => {
    const [sides, ships] = [line["sides"], line["ships"]];
    return ships.size > 0 || sides.some((s) => s.near || s.next > 0 || s.queue.length > 0);
  });
}
/** No piece of a pier is gone, and none of them floats around. */
const arePiersWhole = ({ ground, systems }: Town): boolean =>
  (ground["pieces"]?.holes.size ?? 0) === 0 && systems.rafts.all.length === 0;
/**
 * Where somebody gets in a boat, comes out of the water and sells one. All of that is worked out at the first question. As long as
 * the piers are whole everybody gets the same answer. After that it counts who asked already, so from then on it is in here.
 */
function aboutPiers(town: Town): object | undefined {
  if (arePiersWhole(town)) return undefined;
  const { rafts, dealers, safehouses } = town.systems;
  const [berths, doors, { sturdy }] = [town["berths"], safehouses["byWater"], rafts];
  return { berths: Object.fromEntries(berths), doors, sturdy, docks: dealers["pads"] };
}
/** When the next lorry can turn in at a gate. How a yard lies follows from the map, and is worked out at the first question. */
function busyYards(freight: Freight): Readonly<Record<string, number>> {
  const all = [...freight["yards"]].flatMap(([key, yard]) =>
    yard?.next ? [[key, yard.next]] : [],
  );
  return Object.fromEntries(all);
}
/**
 * The islands where nobody came near yet, and all boats and tractors of the others, in the order they were made. The game goes through
 * them in that order, for instance when oil burns.
 */
function madeBy(rounds: Rounds): Readonly<Record<string, unknown>> {
  return { pending: rounds["later"].map(({ box }) => box), actors: rounds["actors"] };
}
/**
 * The same for the squares of the city with cranes, diggers, tractors in a yard and people at work. There are hundreds of those, so
 * each kind is one number.
 */
function workedOut(works: Works): Readonly<Record<string, unknown>> {
  const { machines, crew } = works;
  const [hauls, pending] = [works["hauls"], [...works["later"].keys()]];
  // Where they put a road already: only the next one that is worked out looks at that.
  const ways = pending.length > 0 ? works["ways"] : [];
  const all = (list: readonly unknown[]) => `${list.length} ${digest(list)}`;
  return { pending, machines: all(machines), crew: all(crew), hauls: all(hauls), ways: all(ways) };
}
/** Where everything was when the traffic last looked. Who of two is hit first depends on their order. */
function circlesIn(crowd: Crowd<unknown>): readonly number[] {
  const { count } = { count: crowd["count"] };
  return [crowd["x"], crowd["y"], crowd["r"], crowd["h"]].flatMap((list) => list.slice(0, count));
}

/**
 * Only for a scene that asks for a warm city: works out at once what the game does when somebody comes near. That are the boats and
 * the tractors of every island, and who works where. Always in the same order, whatever was played there before.
 */
export function warmUp({ rounds, works }: Flow) {
  for (const work of [rounds.work(), works.work()]) while (!work.next().done);
}

// --- For every list ---

export { speedOf } from "../drive/car";
export { Finder } from "../map/finder";
export { hashText } from "../map/num";
export { ARMS, NONE, numberOfArm } from "../people/arms";
export { CREW, FOLK, lookOf } from "../people/folk";
export { homesOf } from "../play/homes";
export { freeShops, outside } from "../play/testshops";
export { roomOf } from "../shops/floors";
export type { Inside } from "../shops/inside";
export type { Unit } from "../shops/unit";
export { inUnit, onMapOf, unitsOf } from "../shops/units";
/**
 * The device of the owner loses its connection for so many seconds, as the runtime has it: nobody takes over, the city waits, and
 * nothing that somebody says gets there. Every page goes on with what it has. Then the same city goes on, and every page gets the whole
 * game again. `meanwhile`: halfway. What this leaves out of a session: README.md.
 */
export function ownerAway(room: TestRoom, seconds: number, meanwhile?: () => void) {
  const { live, pages } = room;
  room["up"].length = 0;
  // In place of the one of its class, until that is back.
  room["tick"] = () => {};
  try {
    room.run(seconds / 2);
    meanwhile?.();
    room.run(seconds / 2);
  } finally {
    Reflect.deleteProperty(room, "tick");
  }
  for (const map of [room["newest"], room["pending"]]) map.clear();
  for (const page of pages) {
    page.forget();
    page.mirror.epoch++;
    page.mirror.missed({ list: [...live.log], whole: true });
  }
}
/**
 * A guest loads their page again in the middle of a round. Their connection is gone for so many seconds, and the town has no controls of
 * them from the first moment on, as in the runtime. What comes back is a new page: it knows nothing, and what waited on the old one never
 * gets there. Of the head it only hears with a `Round`. The page of the owner has the city in it, so for that one there is `room.reload`.
 */
export function guestReloads(room: TestRoom, n: number, seconds: number) {
  const { live, pages, away } = room;
  const [owner, old] = [pages[0], pages[n]];
  if (!owner || !old || old === owner) throw new Error(`Player ${n} is no guest`);
  const { id } = old;
  const page = new Page(id, room["city"]);
  pages[n] = page;
  const [up, down] = [room["up"], room["down"]];
  for (const one of down.filter((m) => m.to === old)) down.splice(down.indexOf(one), 1);
  // Also what was on its way to the town, or that would be their newest controls for the whole break.
  for (const one of up.filter((m) => m.id === id)) up.splice(up.indexOf(one), 1);
  room["newest"].delete(id);
  away.add(id);
  room.run(seconds);
  away.delete(id);
  // What happened in between it never hears. What is gone comes as a list.
  room["pending"].delete(id);
  // In a session it is in the head, the same for everybody. After `room.reload` the page of the owner is new, and counts from 1 again.
  page.mirror.epoch = owner.mirror.epoch;
  page.mirror.missed({ list: [...live.log], whole: true });
}

// --- On the road (`road/`) ---

export { dealt } from "../features/garages/rules";
export { badgeOf, costOf, type Garage as TeamGarage, noGarage } from "../play/garage";
/** Where somebody stands who wants something with this place in the garage of a safehouse. */
export const beforeBay = (den: Unit, place: number): [x: number, y: number] => {
  const bay = BAYS[place];
  return onMapOf(den, across(den, 10), bay ? (bay.b0 + bay.b1) / 2 : 0);
};
export type { Wanted } from "../features/dealers/types";
export type { Dealer, Pad } from "../play/pads";
/** Everybody in a town who buys what is stolen, what they want today, and what they are busy with. */
export const buyersIn = (town: Town) => town.systems.dealers;
export { temperOf, toolOf } from "../people/temper";
/** Whoever sits in a car that somebody hit, and what they are up to now. */
export const driversIn = (town: Town) => town.systems.drivers;
export { pointAt } from "../map/along";
export { onMap } from "../map/stations";
export { RAIL_STRIDE, type Station } from "../map/types";
/** Somebody stands on a platform at once, or in the hall: `a` metres along that station and `b` metres from its middle. */
export function onPlatform(
  world: World,
  island: number,
  station: Station,
  a: number,
  b: number,
  kind: "platform" | "hall" = "platform",
) {
  const { travels, hero } = world;
  const { stop, floors } = station;
  const floor = floors.findIndex((f) => f.kind === kind && b >= f.b[0] && b <= f.b[1]);
  if (!travels || floor < 0) throw new Error(`No ${kind} there at stop ${stop}`);
  const walk = travels.walkOf(island, stop);
  const { x, y, at } = walk.onPlatform(station, floor, ...onMap(station, a, b));
  Object.assign(hero, { x, y, v: 0, down: 0, z: 0 });
  travels.now = { kind: "station", island, stop, walk, at };
}
/** Where somebody is on their way: nowhere, in a station (and on what they stand there), or on board. */
export const wayOf = ({ travels }: World): "street" | "ride" | "floor" | "way" | "rails" => {
  const now = travels?.now;
  return now?.kind === "station" ? now.at.on.kind : (now?.kind ?? "street");
};
/** Where somebody stands who reads what lies on the table with the jobs in a safehouse. */
export const beforeBoard = (den: Unit): [x: number, y: number] =>
  onMapOf(den, across(den, (BOARD.a0 + BOARD.a1) / 2), BOARD.b1 + 0.9);
/**
 * Somebody asks for a job on their screen, or says yes to one, and the game decides, as in a session without days. Null: they are in.
 * Otherwise what it says instead.
 */
export function asksJob(live: LiveCity, who: string, id: JobId): string | null {
  const random = createRandom(1);
  const config = { ...game.defaultConfig, mode: "roam" as const };
  const head = game.setup({ players: [], config, random, round: 1 });
  const seats = [...live.guests.keys()];
  const own = { world: live, tick: 0, random, seats, owner: "p0", timing: null };
  const ask: Asks = { type: "job", id, what: "join" };
  try {
    const scratch = game.createScratch(head, { tick: 0, seats });
    game.action?.(head, scratch, who, ask, { ...own, emit() {}, keep() {} });
    return null;
  } catch (e) {
    if (e instanceof GameError) return e.message;
    throw e;
  }
}
/** The job that the group does now, with its step and how much they brought. Null: none. */
export const jobIn = (town: Town) => town.systems.jobs.now;
/** All of the jobs of a town: who has one, how theirs stands, which cars are a part of it, and which of those nobody else can have. */
export const jobsOf = (town: Town): Jobs => town.systems.jobs;
/** The warehouse closest to a spot, and how its big door, its chain and the place for a van lie. */
export function depotOf(city: City, x: number, y: number): { hall: Unit; depot: Depot } {
  const far = (u: Unit) => Math.hypot(u.x - x, u.y - y);
  const [hall] = [...warehousesOf(city)].sort((p, q) => far(p) - far(q));
  const depot = hall && roomOf(hall).halls?.depot;
  if (!hall || !depot) throw new Error("No warehouse");
  return { hall, depot };
}
/** The bags with cash that lie somewhere, and what is in each. */
export const bagsIn = (town: Town) => town.systems.finds.bags;
/** All that lies there to pick up, where somebody took something, and a way to put something down. */
export const findsIn = (town: Town) => town.systems.finds;
/** The bags with cash that whoever plays there knows of, on their own page. */
export const bagsSeen = (town: Town) => town.systems.finds.marks;
/** The car park buildings that you can drive into. */
export const carParks = (world: World) => world.garages.all;
export { fencesOf } from "../traffic/fences";

// --- On the water (`water/`) ---

export { onLanding } from "../features/ferrycars/rules-lanes";
export { courseOf } from "../features/races/rules-course";
export type { Course, RaceSight } from "../features/races/types";
export { baysOf } from "../map/beaches";
export { type Flotsam, flotsamOf } from "../map/flotsam";
export { quaysOf, withQuays } from "../map/quays";
export { ROCKET } from "../play/flying";
export { fromShore, testShore } from "../play/testshore";
export { HELM, LADDER, SHIP, type Vessel } from "../play/vessel";
export type { Machine } from "../traffic/atwork";
export { CRAFT, LIES, onMapFrom } from "../traffic/ferries";
export type { Plank } from "../traffic/planks";

/**
 * The parts of a town that are about the water. When one of them moves, only its line changes, and no scene. The game works some of them
 * out at the first question, such as who buys boats. So each is only looked at when a scene takes it: take that one where it matters.
 */
export const waterOf = (town: Town) => ({
  get buyers() {
    return town.systems.dealers.all;
  },
  get ferries() {
    return town.flow.ferries;
  },
  get moored() {
    return town.stands.moored;
  },
  get oil() {
    return town.systems.oil;
  },
  get planks() {
    return town.ground.planks;
  },
  get rafts() {
    return town.systems.rafts;
  },
  get rounds() {
    return town.flow.rounds;
  },
  get ships() {
    return town.systems.ships;
  },
  get taken() {
    return town.stands.taken;
  },
  get wet() {
    return town.ground.wet;
  },
  get works() {
    return town.flow.works;
  },
});
/** What the page of somebody shows of a boat race. */
export const raceOf = (me: World) => me.race;
/** For a scene that asks what if: what of the game says another thing when they are in a race or beside one, and what it says then. */
export const inRace = (me: World, mine: boolean): [of: object, so: object] => [
  me.town.systems.races,
  { sight: () => ({ mine, phase: "counts" }) },
];
/** As if they had walked to where they are: who is suddenly somewhere else does not go along with a deck. */
export function walkedThere(me: World) {
  me["was"] = { x: me.hero.x, y: me.hero.y };
  me["stood"] = null;
}

// --- Crime and police (`law/`) ---

export { SQUAD } from "../features/army/rules-numbers";
export { Patrol, type Walker };

/** There is police in this world. The town and every page have to know it. */
export function policed({ live, pages }: TestRoom) {
  live.police = "normal";
  // The town asks for it in its next step, and a scene wants somebody right now.
  live.town.police.strength = "normal";
  for (const { mirror } of pages) mirror.systems.desk.strength = "normal";
}
/** No buses either. One that drives into the middle of it decides everything. */
export function withoutBuses({ flow }: Town) {
  Object.assign(flow, { services: [], bodies: flow.bodies.filter((b) => !b.service) });
}
/** The police want somebody this much, and know where they are. */
export const accuse = ({ police }: Town, who: Visitor, heat: number) => police.accuse(who, heat);
/** An officer in a station saw what this player did there. Only their own page knows that, and says it to the town. */
export const suspected = (me: World, heat: number) => me.town.systems.desk.suspects(me, heat);
/** What the police know about somebody. */
export const fileOn = ({ police }: Town, who: Visitor) => police.fileOf(who);
/** Every car of the police and the army, with who came in it. */
export const squadsIn = ({ police }: Town): readonly Patrol[] => police.units;
/** A car of theirs with its crew in it, that stands there and has nothing to do yet. */
export function squad(
  town: Town,
  name: string,
  crew: readonly (keyof typeof CREW)[],
  [x, y, dir]: readonly [x: number, y: number, dir: number],
): Patrol {
  const car = town.free(vehicleOf(name), [240, 240, 240], 0.4, x, y, dir);
  car.aboard = crew.map((kind, k) => lookOf(CREW[kind], k + 1));
  const unit = new Patrol(town.police);
  unit.adopt(car);
  town.police.units.push(unit);
  return unit;
}
/** So many metres from there, about that way, with room on both sides of a car and no building in between. */
export function openSpot(town: Town, at: { x: number; y: number }, far: number, to: number) {
  const walls = town.around(at.x, at.y)?.wallsAt(0) ?? [];
  for (let k = 0; k < 24; k++) {
    // A bit further to the left and to the right every time.
    const way = to + Math.ceil(k / 2) * (k % 2 ? 1 : -1) * (Math.PI / 12);
    const spot = { x: at.x + Math.cos(way) * far, y: at.y + Math.sin(way) * far };
    const isFree = walls.every((w) => !inBox(w, spot.x, spot.y, 2.5));
    if (isFree && town.police.clear(spot, at)) return spot;
  }
  throw new Error("No open spot there");
}
/** They go after somebody. `out`: on foot, so they get out first. */
export function chases(town: Town, unit: Patrol, who: Visitor, out = false) {
  if (out) unit.leaveCar();
  unit.chase(fileOn(town, who));
}
/** Everybody who came in that car: what they are, and themselves when they are on the street. */
export const crewOf = ({ officers }: Patrol) =>
  officers.map(({ look, w }) => ({ kind: look.kind.name, w }));
/** The helicopter over the town, or null. */
export const flyingOver = ({ systems }: Town) => systems.helicopters.flying;
/** What burns: bottles on the street, squares of a floor, and the fires that the fire brigade knows. */
export const burning = ({ systems: { shells, fire } }: Town) => ({
  ...{ pools: shells.pools, floors: fire.spread.all, blazes: fire.spread.blazes },
});
/** Every building that burns does so for so many seconds more already. How long it takes until somebody calls stays as it is. */
export function burnsLonger({ systems }: Town, seconds: number) {
  for (const b of systems.fire.spread.blazes) b.since -= seconds;
}
/** Somebody on the street is on fire. */
export const isOnFire = ({ mess }: Town, w: Walker): boolean => mess.burns(w);
/** How often somebody pulled the trigger, or wanted to throw, and had nothing left. */
export const clicksOf = ({ fight }: World): number => fight.clicks;
/** The firefighters, also those who are in the building with their hose. */
export const firefightersIn = ({ flow }: Town) =>
  flow.people.walkers.filter((w) => w.kind.name === "firefighter");
/** What flies now and did not come down yet. */
export const inTheAir = ({ systems }: Town) => systems.shells.all;
/** The bodies that a page works out. */
export const dollsOn = ({ town }: World) => town.systems.ragdolls;
/** Everything that is broken or gone, by its name. */
export const goneIn = ({ stands }: Town): ReadonlySet<string> => stands.taken;
/** Somebody gets this weapon with a box of bullets, has nothing else, and holds it. */
export function arm({ fight }: World, id: (typeof ARMS)[number]["id"]) {
  fight.wear(ARMS.map((a) => (a.gun ? (a.id === id ? a.gun.box : NONE) : 0)));
  fight.take(numberOfArm(id));
}
/** How often somebody hit or shot. */
export const blowsOf = ({ fight }: World): number => fight.blows;
/** Nothing hurts them, or it does again. */
export function neverHurt({ vitals }: World, on: boolean) {
  vitals.endless.health = on;
}
/** Whether they stand at a bin that they can climb into. */
export const isAtBin = ({ hideout }: World): boolean => hideout.here() !== null;
/** The spikes on the road, and the bridges that are closed. */
export const spikesIn = ({ systems: { desk } }: Town) => ({
  ...{ strips: desk.strips, closed: desk.closed },
});
/** The middle of the road so many metres further on, for who drives straight on. Null: it ends before that. */
export const roadAhead = (
  { flow }: Town,
  from: { x: number; y: number; dir: number },
  far: number,
) => aheadOf(flow, from, far);
/**
 * On a road that leads to a bridge, nearly straight on: so many metres before the spot where the police close it, and which way they
 * drive there.
 */
export function beforeBridge({ flow, police }: Town, far: number) {
  for (const { x, y, dx, dy } of police.blocks.ends) {
    const at = aheadOf(flow, { x, y, dir: Math.atan2(-dy, -dx) }, far);
    if (!at || Math.hypot(at.x - x, at.y - y) < far * 0.97) continue;
    return { x: at.x, y: at.y, dir: Math.atan2(-at.dy, -at.dx) };
  }
  throw new Error("No straight road to a bridge");
}
/** On a road that runs east, so many metres from a police station, with room for a patrol car behind it. */
export function nearStation(city: City, far: number): { x: number; y: number } {
  const finder = new Finder(city);
  const isOpen = (x: number, y: number) =>
    [-13, -9, -5, 0, 5, 8].every((d) => [-2, 0, 2].every((s) => !finder.blockAt(x + d, y + s)));
  for (const { places } of city.islands) {
    for (const p of places) {
      if (p.kind !== "police") continue;
      const round = (r: number) =>
        Array.from({ length: 72 }, (_, k) => (k / 72) * Math.PI * 2).map((way) => ({
          ...{ x: p.x + Math.cos(way) * r, y: p.y + Math.sin(way) * r },
        }));
      // Of some stations the road is so far away that a patrol only drives past it.
      if (!round(19).some(({ x, y }) => !finder.blockAt(x, y))) continue;
      const spot = [0, 4, 8, 12].flatMap((d) => round(far + d)).find(({ x, y }) => isOpen(x, y));
      if (spot) return spot;
    }
  }
  throw new Error("No open road close to a police station");
}
/** Metres to the closest police station. */
export function farFromStation({ police }: Town, at: { x: number; y: number }): number {
  const to = police.stationNear(at);
  return to ? Math.hypot(to.x - at.x, to.y - at.y) : Number.POSITIVE_INFINITY;
}
/** Right before every big bin on the ground, on the open side of its lid. */
export const binsOf = ({ islands }: City): readonly { x: number; y: number }[] =>
  islands.flatMap(({ spots, spotKind }) =>
    Array.from(spotKind).flatMap((kind, s) => {
      const [x = 0, y = 0, dx = 0, dy = 0, h = 0] = spots.subarray(s * SPOT_STRIDE);
      return kind === SPOT.dumpster && h < 0.5 ? [{ x: x + dy * 1.3, y: y - dx * 1.3 }] : [];
    }),
  );
/** Somebody who only stands there. */
export function bystander({ flow }: Town, x: number, y: number, kind = "walker"): Walker {
  const look = FOLK.find((k) => k.name === kind);
  const w = look && flow.people.join(x, y, lookOf(look, 7919));
  if (!w) throw new Error("No room for anybody there");
  return Object.assign(w, { state: "stand" as const, left: 60, x, y });
}

// --- Indoors and money (`indoors/`) ---

// What `round.ts` needs. Those of the safehouses are below.
export { createRandom, GameError } from "@games/game";
export { ready as readySquares } from "@games/wheels/slots";
export * as blackjack from "../casino/blackjack";
export * as board from "../casino/board";
export { NUMBERS } from "../casino/boards";
export * as claw from "../casino/claw";
export * as crooks from "../casino/crooks";
export * as dice from "../casino/dice";
export * as dome from "../casino/dome";
export type { GameName } from "../casino/games";
export { levelOf } from "../casino/house";
export * as poker from "../casino/poker";
export * as pusher from "../casino/pusher";
export * as score from "../casino/score";
export { dealersOf, placesOf } from "../casino/seats";
export * as slots from "../casino/slots";
export type { TableView } from "../casino/table";
export * as wheel from "../casino/wheel";
export { searchSpot } from "../features/burglary/rules";
export { todayOf } from "../features/jobs/round";
export { JOB_IDS } from "../features/jobs/rules-list";
export type { JobId } from "../features/jobs/types";
export { HELP_TIME, HOSPITAL } from "../people/health";
export { hasTill, isShut } from "../play/tills";
export { game, type Scratch } from "../room/game";
export type { Action, Head } from "../room/head";
export { tellsPage } from "../room/tells";
export { bankDoor, banksOf } from "../shops/bank";
export { across, denDoor, densOf } from "../shops/den";
export { levelsOf, towerOf } from "../shops/floors";
export { warehousesOf } from "../shops/warehouse";
/** Somebody is in this shop or on this floor now, on their own page. They have to stand close to it already. */
export function goesIn(me: World, { key, title }: Inside["unit"]): Inside {
  const shop = me.shops.get(key);
  if (!shop) throw new Error(`${title.name} is not furnished yet`);
  me.inside = shop;
  return shop;
}
/** Somebody called the police about them, and told what they look like. They are not there yet. */
export const isSought = ({ police }: Town, who: Visitor): boolean => police["sought"].has(who);
/** What the dice in all casinos of a town begin with. In a session the game throws it before anybody can play. */
export function secretOf({ systems }: Town, secret: number) {
  systems.casinos.secret = secret;
}
/** How it stands at the table where somebody plays, as their own page has it. */
export const tableOf = <T>({ table }: World): T => {
  if (!table) throw new Error("They do not play");
  return table as T;
};

// --- The long evening, the bots, and what always holds (`evening.ts`, `bots.ts`, `always.ts`) ---

/** Where the game itself can put somebody, as its cheats do. False: there is no such place in this city. */
export const SENDS = {
  airport: (me) => visitAirport(me),
  arcade: (me) => sendsToShop(me, "tokeneffort"),
  backroom: (me) => sendsToShop(me, "foldsons"),
  bank: (me) => sendsToBuilding(me, me.banks),
  boats: (me) => me.marinas.slice(0, 1).some((m) => visitMarina(me, m.n)),
  bus: (me) => visitStop(me, "bus"),
  cart: (me) => me.visitCart("cart-hotdog"),
  casino: (me) => ["embezzagio", "fulllouse"].some((kind) => sendsToShop(me, kind)),
  chop: (me) => me.visitDealer("chop"),
  coffee: (me) => sendsToShop(me, "coffee"),
  guns: (me) => sendsToShop(me, "guns"),
  hospital: (me) => sendsToBuilding(me, me.hospitals),
  hotel: (me) => sendsToBuilding(me, me.hotels),
  mall: (me) => sendsToBuilding(me, me.malls),
  metro: (me) => visitStop(me, "metro"),
  police: (me) => sendsToBuilding(me, me.stations),
  ship: (me) => me.cargoShips.slice(0, 1).some((s) => me.visitShip(s.id)),
  slots: (me) => sendsToShop(me, "lemons"),
  street: (me) => me.visitPavement(me.hero.x, me.hero.y),
  supermarket: (me) => sendsToShop(me, "supermarket"),
  tram: (me) => visitStop(me, "tram"),
  warehouse: (me) => sendsToBuilding(me, me.warehouses),
} satisfies Record<string, (me: World) => boolean>;
export type Place = keyof typeof SENDS;
/** Before the door, with their face to it. */
const sendsToShop = (me: World, kind: string) => me.visit(kind) !== null;
const sendsToBuilding = (me: World, all: readonly Unit[]) =>
  all.slice(0, 1).some((u) => me.visitMall(u.key));
/** What somebody could walk or drive to: cars, doors, people on the street, and what lies there. The closest are not first. */
export function aroundThem({ near, town }: World): { x: number; y: number }[] {
  return [
    ...near.kerbs.filter((k) => k.what === "car"),
    ...town.loose,
    ...near.doors.map(beforeDoor),
    ...town.flow.people.walkers,
    ...town.systems.finds.all,
  ];
}
type Rect = { a0: number; a1: number; b0: number; b1: number; less?: number };
/** How many metres a spot is inside a box of a room. Below zero: beside it. */
const inRect = ({ a0, a1, b0, b1, less = 0 }: Rect, a: number, b: number) =>
  Math.min(a - a0, a1 - a, b - b0, b1 - b) - less;
/**
 * How many metres somebody is in a wall, on their own page. Null: they are in none, or walls do not stop them now, because they sit
 * somewhere, fly, climb, or stand in a station. It only looks at what the game worked out already.
 */
export function deepInWall(me: World): number | null {
  const { hero, inside } = me;
  const isBusy = me.seat || me.inBed || me.binned || me.held || me.climbPart !== null;
  if (isBusy || me["hoist"] || me["lifting"] || me["machines"].run) return null;
  if (hero.car || hero.rides || hero.down > 0 || hero.z > 0 || hero.vz > 0) return null;
  const deep = (all: readonly number[]) => all.reduce((most, d) => Math.max(most, d), 0) || null;
  if (inside) {
    const { a, b } = inside.toRoom(hero.x, hero.y);
    const doors = inside["left"].filter((p) => !p.rope && !(p.lock && inside.isOpen(p.lock)));
    return deep([...(inside["closed"] ?? []), ...doors].map((w) => inRect(w, a, b)));
  }
  if (me.away) return null;
  const walls = me.near.wallsAt(hero.h).filter((w) => !w.bar);
  const depths = walls.map((w) => {
    const [dx, dy, c, s] = [hero.x - w.x, hero.y - w.y, Math.cos(w.dir), Math.sin(w.dir)];
    const [a, b] = [Math.abs(dx * c + dy * s), Math.abs(dy * c - dx * s)];
    return Math.min(w.long / 2 - a, w.wide / 2 - b);
  });
  return deep(depths);
}
/** The copy of every city in which saves are tried out, by its code. */
const copies = new Map<string, City>();
/**
 * A save of this room, and the save that the city makes which comes out of it: once before anybody is there, and once with everybody
 * back. Nothing of the room itself changes, and it is a copy of the city, so nothing is worked out sooner than it would be.
 */
export function savedAgain(
  { live, pages }: TestRoom,
  /** Without its harbours: that of the room has them, and a copy of that one would get them twice. */
  raw: City,
): { was: SavedWorld; empty: SavedWorld; back: SavedWorld } {
  // As it lies in the browser: text, and checked when it comes back.
  const kept = (city: LiveCity) => readWorld(JSON.parse(JSON.stringify(city.save())));
  const was = kept(live);
  const city = copies.get(raw.code) ?? { ...raw };
  copies.set(raw.code, city);
  const again = new LiveCity(city, live.settings, was.time);
  again.load(was);
  // Its traffic has no clock yet, and what was taken out of it is only away until a moment on that clock.
  again.flow.advance(was.time, []);
  const empty = kept(again);
  again.seats = pages.map((p) => p.id);
  for (const { id } of pages) again.join(id);
  return { was, empty, back: kept(again) };
}
