/** What the map maker makes. Metres; x runs east and y runs south; (0, 0) is the main island. */
import type { PolySet } from "./poly";
import type { Terrain } from "./terrain";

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
  /** An island's own name is drawn bigger than a zone name. */
  big: boolean;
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
  /**
   * Only on a map made from a sketch: it is flat right up to a straight edge. Behind that lies
   * nothing at all, or the sea.
   */
  edge?: "void" | "sea";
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
  /** Water that runs down the land. */
  river: 27,
  /** White water at the foot of a waterfall. */
  foam: 28,
  /** Wide water round a waterfall: like a basin, but white where it is steep. */
  rapids: 29,
} as const;
/** Where you swim. */
export const WATER: number[] = [PATH.water, PATH.basin, PATH.river, PATH.rapids];

/** What kind of green a lot is. `none` for every lot that is not a park. */
export const PARK = { none: 0, sports: 1, walking: 2, forest: 3, green: 4 } as const;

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
  edge: "roadblock",
  /** The same names as in `LANDMARKS`. */
  west: "eiffel arch liberty bigben colosseum pisa stonehenge christ opera moai",
  east: "pyramid pyramidsmall sphinx taj tokyotower skytree torii toriirow castle pagoda buddha",
} as const;
type Words<S extends string> = S extends `${infer A} ${infer B}` ? A | Words<B> : S;
export type SpotName = Words<(typeof SPOT_LIST)[keyof typeof SPOT_LIST]>;
/** A single thing with its own place, unlike the street things that are spread evenly. */
export const SPOT = Object.fromEntries(
  Object.values(SPOT_LIST)
    .flatMap((names) => names.split(" "))
    .map((name, i) => [name, i]),
) as Record<SpotName, number>;
/** x, y, which way it faces, and how high the floor it stands on is: 0, or that of a roof. */
export const SPOT_STRIDE = 5;

/** Streets are not stored as shapes: whatever is city and not a block is road. */
export interface Ground {
  index: number;
  /** One polygon per block, up to the kerb. Kind = zone. Tag = the road along that edge. */
  blocks: PolySet;
  labels: Label[];
}

export interface Built {
  index: number;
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
  /** Sports fields, for the lines on them. Their ground is a path too. */
  fields: Float32Array;
  spots: Float32Array;
  /** Per spot: a `SPOT` value. */
  spotKind: Uint8Array;
  /** Only on a map made from a sketch: roads that leave the ground. See `DECK_STRIDE`. */
  decks?: Float32Array;
  tunnels?: Tunnel[];
}

/**
 * A straight piece of bridge: x, y and height of one end, the same of the other end, half the width
 * and the road class. Heights are above the sea, not above the ground.
 */
export const DECK_STRIDE = 8;

/** A road under the ground, from one mouth to the other. */
export interface Tunnel {
  road: number;
  half: number;
  /** x, y, x, y… */
  line: number[];
}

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

export interface City {
  islands: Island[];
  bridges: Bridge[];
  widths: Widths;
  pavement: number;
  /** How many metres of a parked car stand on the pavement. */
  parkedOver: number;
  /** For street things: the seed of that step and how many of each kind. */
  thingSeed: number;
  thingCounts: number[];
  /** Only on a map made from a sketch: hills and nature. Without it the map is flat. */
  terrain?: Terrain;
  /** Same code on two devices = exactly the same map. */
  code: string;
}

/** What the generator hands out while it works, in this order. */
export type Step =
  | {
      type: "coast";
      coasts: Coast[];
      bridges: Bridge[];
      widths: Widths;
      pavement: number;
      terrain?: Terrain;
    }
  | { type: "ground"; ground: Ground }
  | { type: "built"; built: Built }
  | { type: "done"; city: City };
