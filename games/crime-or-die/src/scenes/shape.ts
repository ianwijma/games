/**
 * What is in the fingerprint of a town and what is not, and what of it had another name. These are the rules of the lock: README.md.
 *
 * It is a part of the door, so the scenes of a pull request are held against a base with the rules of that base. And everybody but the door
 * takes them from `door.ts`: see `doorfiles.mjs`.
 */
// biome-ignore-all lint/complexity/useLiteralKeys: only by `o["name"]` TypeScript lets us look at a private field, and checks its name.
import { Blackjack } from "../casino/blackjack";
import { Pusher } from "../casino/pusher";
import { Slots } from "../casino/slots";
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
import { Combos } from "../play/combo";
import { Concourse } from "../play/concourse";
import { Floor } from "../play/floor";
import { Ground } from "../play/ground";
import { Floors } from "../play/height";
import { Buying } from "../play/indoors/buying";
import { Holes } from "../play/indoors/holes";
import { Lifts } from "../play/indoors/lifts";
import { Selling } from "../play/indoors/selling";
import { Welcome } from "../play/indoors/welcome";
import { Mess } from "../play/mess";
import { Nearby, Stands } from "../play/nearby";
import { Paths } from "../play/paths";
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
import { Mirror } from "../room/mirror";
import { MirrorFlow } from "../room/mirror/flow";
import { PathsOnPage } from "../room/pathnews";
import { Page } from "../room/testroom";
import { Visitor } from "../room/visitor";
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
import { Rides } from "../traffic/rides";
import { Roads } from "../traffic/roads";
import { Rounds } from "../traffic/rounds";
import { Works } from "../traffic/works";
import { digest, type Shape } from "./snap";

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
  // `lands`: the lands beside the city. What somebody does there is with who does it, as in the city.
  [Ground, "flow lands piers rivers shores world"],
  [Paths, "lands"],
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
  // `boxed`: how many of `lands` are in the box `world`. It catches up before anybody reads that box.
  [Ground, "boxed known pieces"],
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
  [Visitor, "paths told"],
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

/**
 * Nobody cut or broke anything on a land beside the city, and nobody was told of any. In a release there is no land, so then this is always so.
 * **Only as long as nothing happened:** with the first cut all of it is in the fingerprint, and so is a field that somebody adds.
 *
 * - `Paths` of a town, of the host and of every page: no piece of a land is in there, and there never was one.
 * - `PathsOnPage`: what a page heard of that from the owner's device. Nothing came in.
 * - `paths` of a `Visitor`: how much of it that player heard of. Null: nothing, because in a world without a land nobody is told. See `without`.
 */
const isUncut = (o: object): boolean => {
  const has = (names: string) => Object.keys(o).every((name) => names.split(" ").includes(name));
  if (o instanceof Paths) {
    const isNew = o["all"].size === 0 && o.stamp === 0 && o.clears === 0;
    return isNew && has("all lands onCut stamp clears");
  }
  if (!(o instanceof PathsOnPage)) return false;
  return o["list"].length === 0 && o["handled"] === 0 && has("list handled town");
};
const PATHS: ReadonlySet<string> = new Set(["paths"]);
/** What a player heard of the lands, while that is nothing. */
const heardNothing = (o: object) => o instanceof Visitor && o.paths === null;

/** How the fingerprint looks at the things of the game. */
export const SHAPE: Shape = {
  without: (o) => (saysLane(o) ? OUT : heardNothing(o) ? PATHS : withoutIn(o)),
  unordered: fieldsFor(UNORDERED),
  named(o) {
    if (Array.isArray(o) || o instanceof Map || o instanceof Set) return undefined;
    // Nearly every part of a town knows its town again.
    if (o instanceof Town || o instanceof LiveCity || MAP.some((k) => o instanceof k)) return null;
    if (keepsNothing(o) || isUncut(o)) return null;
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
