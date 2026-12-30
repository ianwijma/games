/** What the map maker makes. Metres; x runs east and y runs south; (0, 0) is the main island. */
import type { FarPart } from "./farislands";
import type { PolySet } from "./poly";

/** Road classes, also the tags on the edges of blocks. */
export const ROAD = { none: 0, highway: 1, boulevard: 2, avenue: 3, street: 4 } as const;

/**
 * What the shore looks like at a point of the coast. park: green, with coves and rocky points.
 * wall: the city right at the water. rocks: a bank of loose stone. marsh: mud and reeds.
 */
export const SHORE = {
  park: 0,
  sand: 1,
  quay: 2,
  wall: 3,
  cliff: 4,
  rocks: 5,
  marsh: 6,
} as const;

/** Numbers per building in `Island.buildings`: see `BUILDING`. */
export const BUILDING_STRIDE = 9;
/**
 * x, y: the centre. ux, uy: the direction of the front, so the front faces (uy, -ux).
 * width: along the front. depth, height: metres. dice: 0 to 1, for small differences.
 * corner: which sides are on a street too: 1 the left one, 2 the right one, 3 both.
 */
export const BUILDING = {
  x: 0,
  y: 1,
  ux: 2,
  uy: 3,
  width: 4,
  depth: 5,
  height: 6,
  dice: 7,
  corner: 8,
} as const;

export interface Label {
  text: string;
  x: number;
  y: number;
  /** An island's own name is drawn bigger than the name of a district. */
  big: boolean;
  /** What the district is about. */
  sub?: string;
}

/** A part of an island with its own name. Its blocks point at it: `Ground.blockDistrict`. */
export interface District {
  name: string;
  zone: number;
  /** A place in `THEMES`, or -1 for a district without one. */
  theme: number;
  /** The block its landmark stands on, or -1. */
  landmark: number;
  x: number;
  y: number;
}

/** The outline of an island, known before anything on it. */
export interface Coast {
  index: number;
  name: string;
  /** An islet is one zone all over: that zone's number. -1 for a normal island. */
  theme: number;
  x: number;
  y: number;
  /** Points of the water line, as x, y pairs. */
  shore: Float32Array;
  /** Per point of `shore`: a `SHORE` value. */
  shoreKind: Uint8Array;
  /**
   * Points of the outer edge of the city, as x, y pairs; the same count and order as `shore`. The
   * coast road runs just inside it.
   */
  city: Float32Array;
  /** Per point, in metres: sand from the water inland, then rock, then the rest up to `city`. */
  sand: Float32Array;
  rock: Float32Array;
  /** Per point: how far the land stands above the sea. The rock or a wall covers that height. */
  drop: Float32Array;
  /** The straight sides of the harbour, as pairs of points: from and to. */
  quays: [number, number][];
  /** Points where a wall runs into the sea to hold the sand of a beach. */
  groynes: number[];
  /** An island without a bridge: what is on it, and the point of the shore where a ferry can lie. Not given: a normal island. */
  far?: { parts: FarPart[]; dock: number };
}

/** Ground that lies on top of a lot or a block: alleys, paths and what is in a park. */
export const PATH = {
  alley: 0,
  paved: 1,
  dirt: 2,
  water: 3,
  clearing: 4,
  fence: 5,
  flowers: 6,
  pitch: 7,
  court: 8,
  /** Asphalt of a car park or a filling station. */
  lot: 9,
  hedge: 10,
  planks: 11,
  sand: 12,
  rubber: 13,
  wheat: 14,
  crops: 15,
  soil: 16,
  picket: 17,
  /** Sea, where people dug a basin into the land. */
  basin: 18,
  /** Concrete: a quay, and piers that stand in the water. */
  quay: 19,
  /** Loose stone under rails. */
  ballast: 20,
  /** Black and red dust round heaps of coal and ore. */
  coal: 21,
  ore: 22,
  rock: 23,
  /** The side of a quay or a pier, seen from above. */
  wall: 24,
  grass: 25,
  /** A running track. */
  track: 26,
  /** Water of a river, and its bank below the city. For these the tags say how deep: `SUNK`. */
  river: 27,
  bank: 28,
  stones: 29,
  /** The floor and the sides of a storm channel, and what runs down the middle of it. */
  channel: 30,
  slope: 31,
  puddle: 32,
  ramp: 33,
  /** Asphalt on a bridge. */
  deck: 34,
  /** More of what grows on farmland. */
  hay: 35,
  rapeseed: 36,
  maize: 37,
  vines: 38,
  orchard: 39,
  tulips: 40,
  /** Where planes drive, the weaker edge along it, and the yellow line down the middle. */
  taxi: 41,
  shoulder: 42,
  marking: 43,
  /** The floors of a quarry, and the steep sides between them. The tags say how deep: `SUNK`. */
  pit: 44,
  pitwall: 45,
  /** A wooden fence round a garden. `fence` is wire, or a railing in a park and at the water. */
  boards: 46,
  /** The floor of the cutting of the railway, and its upright walls. The tags say how deep: `SUNK`. */
  trackbed: 47,
  retaining: 48,
  /** A golf course, from the shortest grass to the longest: the green, the light and the dark stripe of a fairway, and what lies beside it. */
  green: 49,
  fairway: 50,
  stripe: 51,
  semirough: 52,
  bunker: 53,
} as const;
/** Fields with rows, which run along the longest side of the field. */
export const ROWS: number[] = [
  PATH.wheat,
  PATH.crops,
  PATH.soil,
  PATH.hay,
  PATH.rapeseed,
  PATH.maize,
  PATH.vines,
  PATH.orchard,
  PATH.tulips,
];
/** Where you swim. */
export const WATER: number[] = [PATH.water, PATH.basin, PATH.river];
/**
 * Ground that lies below the city. The tag of every point is how far below, in quarter metres, up to
 * 63. Add `FADES` to a point where it turns see-through, for a river that runs out into the sea.
 */
export const SUNK: number[] = [
  PATH.river,
  PATH.bank,
  PATH.stones,
  PATH.channel,
  PATH.slope,
  PATH.puddle,
  PATH.ramp,
  PATH.pit,
  PATH.pitwall,
  PATH.trackbed,
  PATH.retaining,
];
export const FADES = 128;

/** What a lot of its own kind is: a park, a block of fields, the landmark of a district. */
export const PARK = {
  none: 0,
  sports: 1,
  walking: 2,
  forest: 3,
  green: 4,
  farmland: 5,
  landmark: 6,
  // Wild land: see `nature.ts`.
  grassland: 7,
  woodland: 8,
  wetland: 9,
  savannah: 10,
  bushland: 11,
  sandy: 12,
  red: 13,
  golf: 14,
} as const;

/** Numbers per sports field in `Built.fields`: centre, direction, width, depth, sport. */
export const FIELD_STRIDE = 7;
/** `parking`, `rails` and `apron` are no sports, but they are lines on the ground just the same. */
export const SPORT = {
  football: 0,
  baseball: 1,
  basketball: 2,
  volleyball: 3,
  tennis: 4,
  parking: 5,
  /** Railway tracks side by side. */
  rails: 6,
  /** The strip along a quay where the cranes ride: two rails and lanes for trucks. */
  apron: 7,
  /** The lanes of a running track; the football field inside it is a field of its own. */
  track: 8,
  /** Rows of containers as a painting, for when you are too far away to see the real ones. */
  stacks: 9,
  runway: 10,
  /** The strip past the end of a runway where nobody may land: yellow arrows towards the runway. */
  blast: 11,
  /** Where a plane parks, with its nose in the direction of the field. */
  stand: 12,
  /** A round field on a farm, watered by an arm that turns round the middle. */
  watered: 13,
  /** A place for one bus at the bus station. */
  busbay: 14,
} as const;
/** One place in a stack of containers: how long and how wide, in metres. */
export const STACK = { long: 12.9, wide: 2.7 } as const;
/** Metres from one railway track to the next. */
export const RAIL_GAP = 5;
/** A car park has rows this deep: places, a lane, places. And places this wide. In metres. */
export const PARKING = { row: 16, place: 5, wide: 2.7 } as const;

/** Single things. A map stores the number of a name, so new ones go at the end. */
const SPOT_LIST = {
  street: "lamp bench tree bush person tent fire crate hatch fountain",
  yard: "dumpster trash barrel pallet container truck car wreck tyres spool tank silo crane digger",
  yard2: "pipes cone vent",
  coast:
    "gantry ship boat bollard towel parasol lifeguard kiosk palm rock wheel lighthouse lounger",
  home: "stall planter statue table trampoline shed playset clothesline wheelie hoop pump canopy",
  farm: "bales tractor windmill grave",
  harbour:
    "hall mast goliath coal ore gravel scrap conveyor bigtank wagon loco newcars gate beacon",
  ships: "tanker cruiser ferry trawler tug barge",
  funfair: "coaster carousel droptower swings arcade tickets seastack",
  shops: "terrace sign icecream rack fruit billboard",
  roofs: "aircon solar watertower helipad roofbar poolroof hottub dish",
  sport: "stand dugout goal scoreboard skatepark clubhouse",
  hills: "boulder radiomast observatory telescope cabin",
  channel: "culvert",
  airport: "jet propplane heli jetbridge baggage stairs fueltruck runlight windsock radar",
  filling: "petroltruck",
  fields: "fruittree",
  runways: "taxideck",
  landmarks:
    "obelisk bigsign customsdome clockhall domedvilla library marketroof archway paintedslab carpole bandstand grandstand filmtank bucketwheel",
  places:
    "markbank marksafe markhospital markpolice markchop markspray markstore ramptruck dirtramp waterdoor",
  transit: "bus bushall buscanopy",
  campus: "schoolbus ambulance",
  nature:
    "acacia gum pine deadtree stump logs reeds cactus tuft turbine termite oilpump bones redrock column",
  styles: "lanterngate glassdome",
  quays:
    "icehouse netshed clubdeck drystack boatlift boatstand racetrailer nets houseboat davit pittent racestand startlights buoy",
  golf: "golfflag teemarker golfcart dearcar guardpost widepost",
  prison: "carstop",
} as const;
type Words<S extends string> = S extends `${infer A} ${infer B}` ? A | Words<B> : S;
export type SpotName = Words<(typeof SPOT_LIST)[keyof typeof SPOT_LIST]>;
/** A single thing with its own place, unlike the street things that are spread evenly. */
export const SPOT = Object.fromEntries(
  Object.values(SPOT_LIST)
    .flatMap((names) => names.split(" "))
    .map((name, i) => [name, i]),
) as Record<SpotName, number>;
/**
 * x, y, which way it faces, and how high the floor it stands on is: 0, that of a roof, or less than
 * 0 on a river or in a storm channel.
 */
export const SPOT_STRIDE = 5;

export const WATER_STRIDE = 7;
/** A river you can sail on, a dry storm channel you can drive in, or the cutting that a railway lies in. */
export interface Water {
  kind: "river" | "channel" | "railway";
  /**
   * The middle line from the source to the sea, `WATER_STRIDE` numbers per point: x, y, half the
   * width of the water, and what one metre to the left and one metre to the right is, as x and y.
   * The first point lies inland, the last one out at sea. `Stream` reads it.
   */
  line: Float32Array;
  /** Metres from the middle line to the road on the left and on the right bank. */
  banks: [number, number];
  /** The class of the road along both banks. */
  road: number;
  /** The part of the line where it runs through the city, as point numbers. After it comes the coast. */
  town: [number, number];
  /** It starts inland, at a source. If not, it runs from one coast to another. */
  rises: boolean;
  /** Up to this point the banks are rocks and grass, after it walls. */
  wild: number;
  /** Metres from the ground down to the water, or to the floor of the channel. */
  deep: number;
  /** Ways to drive into a channel, from the road on its bank. */
  ramps: Ramp[];
  /** For a railway: the point where its floor begins to go up, to the bridge over the sea. */
  climbs?: number;
}
export interface Ramp {
  /** Where on the line the top lies, as a point number with a fraction, and where the foot. */
  top: number;
  foot: number;
  /** 1 on the left bank, -1 on the right. */
  side: number;
}

/** A low bridge that takes a road over a river or a channel. */
export interface Crossing {
  /** Where the road leaves one bank and reaches the other. */
  ax: number;
  ay: number;
  bx: number;
  by: number;
  /**
   * The banks need not lie square to the road. So many metres further along for every metre to the
   * left of the middle of the road, the bank is reached.
   */
  skew: number;
  /** A road class. */
  road: number;
  /** Which of `waters` it crosses. */
  water: number;
  /** A highway on legs runs over it, so nothing tall can stand on it. */
  below?: boolean;
}

/** Numbers per point of a deck or a ramp: x, y and metres above the road. */
export const VIADUCT_STRIDE = 3;
/** Numbers per leg: x, y, the direction of the deck, and how high it lies there. */
export const VIADUCT_LEG = 5;

/** A way up to a highway on legs, or down from it. */
export interface ViaductRamp {
  /** Whose way it is on: 1 for who drives along the line, -1 for who drives back. */
  way: 1 | -1;
  /** Off the highway. Otherwise it is a way onto it. */
  off: boolean;
  /** Between which metres of the deck it lies. */
  from: number;
  to: number;
  /** Its middle, in the direction of the deck, whichever way it goes. */
  path: Float32Array;
}

/** A highway on legs, over a road at street level. */
export interface Viaduct {
  line: Float32Array;
  /** It goes round, and its last point is its first one. Otherwise both ends touch the road. */
  ring: boolean;
  /** Half the width of the deck. */
  half: number;
  ramps: ViaductRamp[];
  legs: Float32Array;
}

/** The main roads of an island as points with pieces of road between them. `Ways` reads it. */
export interface Network {
  /** x, y in pairs: where roads meet, and every 45 metres or so in between. */
  nodes: Float32Array;
  /** Three numbers per piece: from which point, to which point, and the class of the road. */
  edges: Uint32Array;
}

/** `train`: the railway between two islands. New ones go at the end: a saved level knows them by number. */
export const SYSTEMS = ["tram", "express", "metro", "bus", "train"] as const;
export type System = (typeof SYSTEMS)[number];
export interface TransitStop {
  system: System;
  /** The middle of the stop, on the middle line of the road. */
  x: number;
  y: number;
  /** The direction the line runs in here. */
  dx: number;
  dy: number;
  /** Metres from the middle to the kerb. */
  half: number;
  /** The first line that stops here, and how many metres along its path. */
  line: number;
  at: number;
  /** "Quince Plaza". Stops of other systems next to each other have the same name: you change there. */
  name: string;
  /** The zone it lies in, and a number of its own from 0 to 1. They decide what a station looks like. */
  zone: number;
  dice: number;
}

/** From one number to a bigger one. */
export type Span = readonly [from: number, to: number];
/**
 * A spot in a station: metres along the line, metres to the left of that direction (where the trains
 * run that way too), and how high. 0 is the street in the middle of the station.
 */
export type StationSpot = readonly [a: number, b: number, z: number];
/** A level floor you can walk on. */
export interface StationFloor {
  /** A landing is the small room between stairs and a passage. */
  kind: "platform" | "hall" | "refuge" | "landing";
  a: Span;
  b: Span;
  z: number;
}
/**
 * A straight way from one spot to another. Stairs lie open, a shaft is a stair between walls. A bridge
 * is in the open air, a ramp is a slope at the end of a platform, a crossing is a zebra on the road.
 */
export interface StationWay {
  kind: "stairs" | "shaft" | "passage" | "bridge" | "ramp" | "crossing";
  from: StationSpot;
  to: StationSpot;
  wide: number;
  /** A way to the street: which of `Transit.kerbs` it comes out at. */
  kerb?: number;
  /** A passage on the way there. It ends at a door of the hall, where the sign of that exit hangs. */
  leads?: number;
}
export const STATION_THINGS = [
  "gates",
  "fence",
  "column",
  "pylon",
  "kiosk",
  "machine",
  "bench",
  "board",
  "roof",
  "shelter",
  "pole",
  "buffer",
  "coach",
  "wagon",
] as const;
/** What stands on those floors. You walk round it, through gates, and under a roof. */
export interface StationThing {
  kind: (typeof STATION_THINGS)[number];
  a: Span;
  b: Span;
  z: number;
}
export const STATION_PLANS = {
  metro: [
    "two-doors",
    "sides",
    "island",
    "end-halls",
    "three-platforms",
    "pylons",
    "below",
    "below-sides",
  ],
  express: ["straight", "footbridge", "street-hall", "middle", "hall-below"],
  tram: ["boulevard", "thin", "staggered", "island-stop", "cape", "raised", "road", "end"],
  /** The small stop, the end of the line on the other island, and the big one with many tracks. */
  train: ["halt", "terminus", "central"],
} as const;
export type StationPlan = (typeof STATION_PLANS)[keyof typeof STATION_PLANS][number];
/** How one stop of one line is built. Plans and sizes: docs/crime-or-die/research/26 and 27. */
export interface Station {
  stop: number;
  line: number;
  plan: StationPlan;
  /** A place in `STATION_LOOKS`: its colours and materials. */
  look: number;
  /** The middle, the direction of the line there, and how high the ground is. */
  x: number;
  y: number;
  dx: number;
  dy: number;
  ground: number;
  /** How high the rails are, and metres from the middle of the line to the middle of each track. */
  rails: number;
  apart: number;
  /** Tracks that no line uses, in the big station of the railway: metres to the left of the middle. */
  sidings?: number[];
  floors: StationFloor[];
  ways: StationWay[];
  things: StationThing[];
}
export interface TransitLine {
  system: System;
  /** "T1", "M2". Lines called "X" go on to the next island, which has the other half. */
  name: string;
  /** For those: the name of that island. */
  to?: string;
  /**
   * For the metro: how many lines can lie above it. No two on an island have the same, so each has a
   * depth and a floor of its own, and they never meet. 0 for everything else.
   */
  layer: number;
  /** x, y in pairs, from end to end. */
  path: Float32Array;
  /** Numbers in `Transit.stops`, in order. */
  stops: number[];
  /**
   * The road under it, `PART_STRIDE` numbers each: from how many metres along the path until how many,
   * and half the width of the road. That is 0 on a crossing. Empty for the metro.
   */
  parts: Float32Array;
  /** What carries an elevated line, `LEG_STRIDE` numbers each: x, y, the direction, half the gap. */
  legs?: Float32Array;
  /**
   * How the rails lie, `RAIL_STRIDE` numbers each: how many metres along the path, how high, and metres
   * from the middle to each of the two tracks. In between it goes in a straight line. Empty for a bus.
   */
  rails: Float32Array;
  /** How it turns round at the start of its path, and at the end. */
  ends: readonly [LineEnd, LineEnd];
}
/**
 * What happens where a line ends. Both directions have a track or a side of the road of their own, so
 * everything has to get over to the other one.
 * - `loop`: round to the other platform, below the ground or over the next block: x, y in pairs from the
 *   track where it comes in to the track where it goes out, and how high the rails are. Over the ground
 *   it stands on legs: x, y and its direction there, four numbers each.
 * - `switch`: it leaves by the track it came in on, and changes over between these two distances.
 * - `road`: it turns round on the junction. For a bus.
 * - `sea`: it goes on to the next island.
 */
export type LineEnd =
  | { kind: "loop"; path: Float32Array; high: number; legs: Float32Array }
  | { kind: "switch"; from: number; to: number }
  | { kind: "road" }
  | { kind: "sea" };
export const PART_STRIDE = 3;
export const LEG_STRIDE = 5;
export const RAIL_STRIDE = 3;
/** The part of a stop that stands on the pavement: stairs or a shelter. Nothing else comes there. */
export interface Kerbside {
  system: System;
  /** On the kerb. The pavement lies to the left of the direction, the road to the right. */
  x: number;
  y: number;
  dx: number;
  dy: number;
  block: number;
  /** Which of `Transit.stops` it belongs to. */
  stop: number;
  /** The letter of the exit and where it brings you: "B", "Market side". Empty for a tram or a bus. */
  exit: string;
  leads: string;
  /**
   * Which trains you get to by this exit: 1 only those that run along with the line, -1 only those that
   * come back, 0 all of them.
   */
  serves: -1 | 0 | 1;
}
export interface Transit {
  lines: TransitLine[];
  stops: TransitStop[];
  kerbs: Kerbside[];
  stations: Station[];
  /** Seconds from one tram, train or bus of a line to the next. */
  every: Record<System, number>;
}

/** Streets are not stored as shapes: whatever is city and not a block is road. */
export interface Ground {
  index: number;
  /** One polygon per block, up to the kerb. Kind = zone. Tag = the road along that edge. */
  blocks: PolySet;
  waters: Water[];
  crossings: Crossing[];
  districts: District[];
  /** Per block: which of `districts` it belongs to, or -1. */
  blockDistrict: Int16Array;
  roads: Network;
  /** The same with every small street in it, for what drives there. */
  streets: Network;
  transit: Transit;
  /** Highways on legs. */
  viaducts: Viaduct[];
  /** The block with the bus station, or -1. */
  station: number;
  labels: Label[];
  /**
   * On an island without streets: its paths, as x, y pairs. People walk on the first one, which goes all the way round, instead of
   * round their block. Not given: an island with streets.
   */
  walks?: Float32Array[];
}

/** What the game uses a spot for. The generator shows them, and the score counts them. */
export type PlaceKind =
  | "bank"
  | "safehouse"
  /** The way a safehouse has out over the water. */
  | "jetty"
  | "hospital"
  | "police"
  | "chop-shop"
  | "respray"
  | "store"
  /** A truck with its ramp down on a main road, and a ramp of earth on a track. */
  | "jump"
  | "ramp";
export interface Place {
  kind: PlaceKind;
  x: number;
  y: number;
  /** Where a jump goes, or the water lies. */
  dx: number;
  dy: number;
  /** The building that has the job, and the block a jump lies along. Or -1. */
  building: number;
  block: number;
  /** Metres below the street, for a ramp on the floor of a storm channel. */
  deep?: number;
}

/** A stand that is kept free for planes that come and go, and the way to and from the runway. */
export interface Gate {
  x: number;
  y: number;
  /** Where the nose points. */
  dx: number;
  dy: number;
  /** x and y of every spot: from the taxiway behind the stand to the start of the runway, and back. */
  out: Float32Array;
  into: Float32Array;
}
/** The runway in use at an airport, in the direction they take off and land. */
export interface Airfield {
  small: boolean;
  ax: number;
  ay: number;
  bx: number;
  by: number;
  gates: Gate[];
  /** Bridges to a runway in the sea: x and y of both ends. */
  bridges: Float32Array[];
}

export interface Built {
  index: number;
  places: Place[];
  /** One for every airport with room for planes that move. */
  airfields: Airfield[];
  /** Kind = zone; a pocket park is a lot of the zone "parks". */
  lots: PolySet;
  /** Per lot: which building stands on it, or -1. */
  lotBuilding: Int32Array;
  buildings: Float32Array;
  /** Per building: its place in `DESIGNS`, which decides its shape and what it looks like. */
  buildingKind: Uint8Array;
  /** Per building: its zone. */
  buildingZone: Uint8Array;
  /** Per lot: a `PARK` value. */
  lotPark: Uint8Array;
  /** Kind = a `PATH` value. Later ones lie on top of earlier ones. */
  paths: PolySet;
  /** Per lot, two numbers: its first path and the one after its last. Trees stay off them. */
  lotPaths: Uint32Array;
  /** The first so many paths belong to no lot: the shore, the harbour, the river and its banks. */
  shorePaths: number;
  /** Sports fields, for the lines on them. Their ground is a path too. */
  fields: Float32Array;
  spots: Float32Array;
  /** Per spot: a `SPOT` value. */
  spotKind: Uint8Array;
  /** Where the paths and the spots begin that `quays.ts` added to the finished map. Not given: it added nothing. */
  later?: { paths: number; spots: number };
}
/** Whether a path belongs to no lot: see `shorePaths`. */
export const isShorePath = ({ shorePaths, later }: Built, i: number): boolean =>
  i < shorePaths || (later !== undefined && i >= later.paths);

export type Island = Coast & Ground & Built;

/** How a bridge is built. The two bridges between the same islands are never the same kind. */
export const BRIDGES = ["suspension", "cable-stayed", "arch", "truss", "lift", "causeway"] as const;
export type BridgeKind = (typeof BRIDGES)[number];

export interface Bridge {
  kind: BridgeKind;
  /** The islands it joins, in the direction of `line`. */
  from: number;
  to: number;
  /**
   * The middle line from coast road to coast road: x, y and half the width, for every point. It
   * leaves each island in the direction of the road it belongs to.
   */
  line: Float32Array;
  road: number;
}

/** Road widths in metres by road class. */
export type Widths = number[];

/**
 * How high the ground is, in metres, on a grid of `wide` by `high` points that lie `cell` metres
 * apart. The first point lies at x, y. Outside the grid it is flat: 0. `heightAt` reads it.
 */
export interface Terrain {
  x: number;
  y: number;
  cell: number;
  wide: number;
  high: number;
  up: Float32Array;
}

export interface City {
  islands: Island[];
  bridges: Bridge[];
  terrain: Terrain;
  widths: Widths;
  pavement: number;
  /** How many metres of a parked car stand on the pavement. */
  parkedOver: number;
  /** Of the junctions where two main roads meet, how many in a hundred have traffic lights. */
  trafficLights: number;
  /** For street things: the seed of that step and how many of each kind. */
  thingSeed: number;
  thingCounts: number[];
  /** Same code on two devices = exactly the same map. */
  code: string;
  /**
   * The code that this city would have without its islands without a bridge. All dice for what is inside a building or lies about roll by
   * this one (`diceOf`), so an island more changes nothing on the others. Not given: there are none, and it is `code`.
   */
  root?: string;
}

/** What the generator hands out while it works, in this order. */
export type Step =
  | {
      type: "coast";
      coasts: Coast[];
      bridges: Bridge[];
      terrain: Terrain;
      widths: Widths;
      pavement: number;
    }
  | { type: "ground"; ground: Ground }
  | { type: "built"; built: Built }
  /** Everything but the islands: those went out before. `Assembly` puts them together. */
  | { type: "done"; city: Omit<City, "islands"> };
