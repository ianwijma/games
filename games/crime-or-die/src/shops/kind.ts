/** What a kind of shop is made of, and how big everything is that can stand in one. The kinds are in `kinds.ts`. */
import type { ZoneName } from "../map/settings";
import type { UpId } from "./upids";

export type Rgb = readonly [number, number, number];

/** Everything that can stand in a shop: metres along its front, metres deep, metres high. */
export const THING_SIZE = {
  shelf: [4, 1, 1.4],
  wallshelf: [2, 0.5, 2],
  fridge: [2, 1, 2],
  freezer: [3, 1, 0.9],
  fruit: [2, 1, 0.9],
  pallet: [1.5, 1.5, 1.3],
  rack: [6, 1.5, 3.4],
  gunwall: [2, 0.5, 2],
  glasscase: [2, 1, 1],
  rail: [2, 1, 1.5],
  wallrail: [2, 0.5, 1.8],
  goods: [2, 1, 0.9],
  dummy: [0.5, 0.5, 1.8],
  booth: [2, 2, 1],
  cafe: [2, 2, 0.8],
  stool: [0.5, 0.5, 0.7],
  highbar: [3, 1, 1.1],
  fryer: [1.5, 1, 1.1],
  oven: [2, 2, 1.8],
  worktop: [2, 1, 0.9],
  drinks: [1.5, 1, 1.7],
  washer: [1, 1, 1],
  dryer: [1, 1, 1.9],
  chairs: [2, 0.5, 0.8],
  barberchair: [1, 1.5, 1.1],
  mirrors: [2, 0.5, 1.7],
  bed: [2, 1, 0.8],
  screen: [2, 0.5, 1.7],
  sofa: [2, 1, 0.8],
  plant: [1, 1, 1.4],
  crates: [1, 1, 1.2],
  barrel: [1, 1, 1],
  tyres: [1, 1, 1.1],
  engine: [1.5, 1, 1.1],
  tvwall: [3, 0.5, 2],
  desk: [2, 1, 0.8],
  cage: [1, 1, 1.2],
  aquarium: [2, 0.5, 1.4],
  arcadegame: [1, 1, 1.8],
  trolleys: [3, 1, 1],
  atm: [1, 0.5, 1.6],
  safe: [1, 1, 1],
  toilet: [1, 1, 0.8],
  crane: [2, 1.5, 1.2],
  woodpile: [4, 1, 1.6],
  paint: [2, 0.5, 1.9],
  fitting: [1.5, 1.5, 2],
  shoewall: [2, 0.5, 1.9],
  books: [2, 0.5, 2],
  tapes: [3, 1, 1.2],
  pills: [2, 0.5, 2],
  bottles: [2, 0.5, 2],
  // One of these tells you where you are.
  bear: [2, 2, 2.4],
  rooster: [1.5, 1.5, 2.6],
  burger: [2, 2, 1.6],
  tent: [3.5, 2.5, 1.7],
  ammoisle: [2, 1, 1],
  train: [2.5, 1.5, 0.9],
  ballpit: [3, 3, 0.7],
  kayak: [1, 4, 0.8],
  escalator: [2.5, 7, 1.6],
  piano: [2, 2, 1.1],
  fountain: [2, 2, 1.2],
  forklift: [1.5, 3, 2],
  bedroom: [4, 4, 1.2],
  kitchen: [4, 3, 1.4],
  living: [4, 3.5, 1.1],
  lamps: [2, 2, 2],
  rugs: [2, 1.5, 0.7],
  bikes: [3, 1.5, 1.1],
  jukebox: [1, 1, 1.6],
  trainer: [2, 1, 1.3],
  tuba: [1, 1, 1.4],
  owl: [1, 1, 1.5],
  gnomes: [1.5, 1, 0.7],
  playpen: [2.5, 2, 0.7],
  slushies: [1.5, 1, 1.5],
  coffee: [1.5, 1, 1.4],
  sacks: [1.5, 1, 0.8],
  icebox: [1.5, 1, 1],
  popcorn: [1, 1, 1.7],
  samples: [1.5, 1, 1.2],
  // Electronics, games and tools.
  laptops: [2.5, 1, 1.1],
  headphones: [2, 0.5, 1.9],
  consoles: [1.5, 1, 1.9],
  figures: [2, 1, 1.5],
  timber: [4, 1, 2.4],
  mower: [1.5, 1, 1],
  barbecue: [1.5, 1, 1.2],
  stall: [1.5, 1.5, 1.9],
  basins: [2, 0.5, 1.7],
  // Banks.
  boxwall: [2, 0.5, 2],
  cashshelf: [1, 1, 1.4],
  counting: [2, 1, 1],
  writingtable: [1.5, 0.5, 1.1],
  pillar: [1, 1, 3],
  // Post, butchers, florists and restaurants.
  parcels: [2, 1, 1.7],
  lockers: [2, 0.5, 1.9],
  rope: [3, 0.5, 1],
  icecase: [2, 1, 1],
  hams: [2, 0.5, 2],
  flowers: [1, 1, 1.1],
  wheels: [1.5, 1, 1.3],
  coffin: [2.5, 1, 0.9],
  cloth: [2, 0.5, 1.9],
  boards: [2, 0.5, 2.2],
  guitars: [2, 0.5, 1.9],
  copier: [1.5, 1, 1.2],
  traybar: [3, 1, 1.2],
  grilltable: [2, 2, 0.8],
  linen: [2, 2, 0.8],
  // Arcades: see `draw/arcadethings.ts`, and `draw/gamethings.ts` for what somebody can play.
  fighter: [1, 1, 1.8],
  lightgun: [1, 1, 1.8],
  cocktail: [1, 1, 0.7],
  racer: [1, 2, 1.9],
  racers: [4, 2, 1.9],
  moto: [1, 2, 1.8],
  jetski: [1, 2, 1.6],
  dance: [2, 2.5, 2.1],
  drums: [1.5, 1.5, 1.9],
  gunbooth: [2, 2.5, 2.3],
  photobooth: [1.5, 1, 2],
  hammer: [1, 1, 1.4],
  roller: [1, 3, 1.1],
  hoops: [1, 2.5, 2.5],
  bigwheel: [1.5, 1, 1.4],
  stopper: [1.5, 1.5, 1.9],
  boxer: [1, 1.5, 2.1],
  horserace: [5, 3, 1.2],
  /** The same race for two, for an arcade where that one does not fit. */
  derby: [2, 1, 1.7],
  claw: [1, 1, 1.9],
  claws: [2, 1, 1.9],
  giantclaw: [2.5, 2.5, 2.9],
  capsules: [2, 0.5, 1.5],
  pusher: [1, 1, 1.9],
  roundpusher: [2, 2, 2.2],
  pennycarousel: [4, 4, 2.4],
  evidence: [1, 1, 1.9],
  picklock: [1, 1, 1.6],
  changer: [1, 0.5, 1.5],
  prizewall: [3, 0.5, 2.1],
  hockey: [1.5, 2.5, 0.9],
  pinball: [1, 1.5, 1.8],
  pool: [1.5, 2.5, 0.8],
  foosball: [1, 1.5, 0.9],
  darts: [1, 0.5, 2.1],
  // Casinos and clubs.
  blackjack: [2.5, 2, 0.9],
  roulette: [3, 2, 0.9],
  craps: [4, 2, 1],
  poker: [3.5, 2, 0.8],
  moneywheel: [2.5, 2.5, 1.9],
  sicbo: [3, 1.5, 0.8],
  twoup: [5, 5, 0.3],
  slot: [1, 1.5, 1.6],
  bandit: [1, 1.5, 1.5],
  slotring: [4, 4, 2.8],
  robotroulette: [3, 3, 1],
  taxman: [1.5, 1.5, 2.2],
  stage: [3.5, 6, 0.7],
  smallstage: [3, 3, 0.7],
  dancefloor: [8, 6, 0.1],
  djbooth: [2, 1.5, 1.2],
  velvet: [2.5, 2.5, 0.9],
  longtable: [4, 1.5, 0.8],
  baccarat: [4, 2, 0.8],
  podium: [1, 1, 1.2],
  pitrope: [2, 0.5, 1],
  roundbar: [6, 6, 1.1],
  // Hotels: see `draw/hotelthings.ts`.
  doublebed: [2, 2, 0.8],
  shower: [1, 1, 2],
  tvbench: [2, 0.5, 1.1],
  suitcases: [1, 0.5, 0.7],
  cleancart: [1.5, 1, 1],
  pod: [1, 2, 1.8],
  // Police stations: see `draw/policethings.ts`.
  workdesk: [2, 1, 1.2],
  console: [2, 1, 1.4],
  lectern: [1, 1, 1.2],
  cabinets: [2, 1, 1.4],
  evidencerack: [2, 1, 1.9],
  screenwall: [4, 0.5, 2],
  caseboard: [2, 0.5, 2],
  wantedboard: [2, 0.5, 2],
  presswall: [4, 0.5, 2.4],
  custodydesk: [4, 1, 1.3],
  cuffbench: [2, 0.5, 0.5],
  fingerprinter: [1, 1, 1.6],
  heightwall: [2, 0.5, 2.2],
  cellbed: [2, 1, 0.6],
  steeltoilet: [1, 1, 0.8],
  celltable: [1, 1, 0.8],
  platepress: [4, 2, 1.6],
  altar: [2, 1, 1],
  steeltable: [2, 2, 0.8],
  labbench: [3, 1, 1.3],
  gymbench: [2, 2, 1.2],
  parked: [5, 2, 1.6],
  sink: [1, 1, 1],
  kennel: [2, 2, 1.2],
  rangebooth: [1, 1, 1.4],
  targets: [1, 1, 1.8],
  // Hospitals: see `draw/hospitalthings.ts`.
  hospitalbed: [1, 2, 1],
  stretcher: [1, 2, 0.9],
  dripstand: [1, 1, 1.8],
  medcart: [1, 1, 1],
  crashcart: [1, 1, 1.2],
  wardmachine: [1, 1, 1.4],
  optable: [2, 1, 1],
  optools: [2, 1, 1],
  carm: [2, 1, 1.5],
  basin: [1, 1, 1.1],
  xraytable: [3, 2, 1],
  ctscanner: [3, 2, 1.9],
  baycurtain: [3, 1, 2],
  sterileshelf: [2, 1, 1.8],
  analyser: [2, 2, 1.4],
  bloodfridge: [2, 1, 2],
  passbox: [2, 2, 1.8],
  bigwasher: [2, 2, 1.8],
  ironer: [4, 2, 1.2],
  rollcage: [1, 1, 1.5],
  hospitalstove: [2, 2, 1.2],
  foodline: [5, 1, 1],
  wastebins: [2, 1, 1.1],
  coldwall: [3, 1, 1.9],
  morguewall: [3, 2, 1.9],
  slab: [2, 1, 0.9],
  numbers: [1, 1, 1.2],
  wardcounter: [4, 1, 1.1],
  pillrobot: [6, 2, 1.8],
  wheelchair: [1, 1, 1],
  ambulancebay: [6, 2.5, 2.8],
  lightwell: [9, 7, 1.1],
  giftshelf: [2, 1, 1.6],
  skeleton: [1, 1, 1.9],
  saint: [4, 4, 2.7],
  magnet: [4, 3, 2.1],
  oprobot: [2, 1, 2.3],
  partytable: [2, 1, 1.4],
  finds: [3, 1, 1.2],
  treadmill: [2, 1, 1.4],
  walkbars: [12, 1, 1],
  eyechart: [2, 0.5, 2],
  goldbed: [2, 2, 1.2],
} as const satisfies Record<string, readonly [number, number, number]>;
export type ThingName = keyof typeof THING_SIZE;

/**
 * Where a thing goes. `wall` with its back to one, `rows` in lines with an aisle between them, `island`
 * free on the floor, `corner`, `staff` against the wall behind the counter, `kitchen` free behind the
 * counter, `counter` near the till, `back` in the room behind. `tasting`: see `samples.ts`.
 */
export type Rule =
  | ("wall" | "rows" | "island" | "corner" | "staff" | "kitchen" | "counter" | "back")
  | "tasting";

export interface Fixture {
  thing: ThingName;
  rule: Rule;
  /** At least and at most so many. Left out: as many as fit, less those `fill` skips. */
  count?: readonly [number, number];
  fill?: number;
  /** For rows: metres between two of them. */
  aisle?: number;
  /** For rows: along the street instead of away from it. */
  across?: boolean;
  /** One colour out of the shop's own list, or mixed goods. */
  tone?: number;
  /** What counts as the same thing. One of these has to be there, and only what is missing from `count` comes. */
  same?: readonly ThingName[];
  /** So many of `same` have to be there, or the room is made again. Left out: one. */
  least?: number;
  /** One for every so many square metres of the shop, but never fewer or more than `count`. */
  per?: number;
}

/**
 * `snack` and `cure`: better health, see `people/health.ts`. `vest`: armour. `room`: the key of a hotel room.
 * `floor`: the lift goes there. `bullets` and every weapon by its name: see `people/arms.ts`.
 */
export type Effect =
  | "snack"
  | "cure"
  | "vest"
  | "pistol"
  | "smg"
  | "shotgun"
  | "molotov"
  | "rocket"
  | "flamer"
  | "grenade"
  | "minigun"
  | "launcher"
  | "fireworks"
  | "revolver"
  | "rifle"
  | "sniper"
  | "bullets"
  | "hair"
  // Something for on top, and something for their legs. Both in a colour that they pick: see `wear.ts`.
  | "clothes"
  | "trousers"
  | "shoes"
  | "repair"
  // Another colour for the car they drove last, so the police do not know it any more. Or only other number plates.
  | "paint"
  | "plates"
  | "bag"
  | "coffee"
  // With alcohol in it: see `play/drink.ts`.
  | "booze"
  | "room"
  | "floor"
  // Ten seconds in a bed of a hospital.
  | "patch"
  // The next step of something that stays better: see `play/upgrades.ts`.
  | "upgrade"
  // Something with a car of the team, or something in it that gets better: see `play/garage.ts`.
  | ("garage" | "nitro" | "tyres");
export interface Goods {
  name: string;
  price: number;
  /** It costs nothing: they get so much for it. */
  gives?: number;
  /** What it does now. `bag`: you carry it, for when there is something to do with it. */
  does: Effect;
  /** Whoever stands at the till has it already, and one is enough. */
  theirs?: boolean;
  /** Which step of which upgrade this is, and what it does. */
  up?: { id: UpId; step: number; says: string };
  /** How many steps of it they have, of what gets better for a car. */
  steps?: number;
  /** What it does, when that does not follow from anything else. */
  tells?: string;
  /** It is on this button since a moment ago, so nobody can have meant it yet. */
  soon?: boolean;
}

export interface ShopKind {
  id: string;
  name: string;
  slogan: string;
  /** The word on the sign: at most eleven letters, and only those of the font in `draw/signs.ts`. */
  sign: string;
  /** The board, and the letters that shine. */
  colours: readonly [Rgb, Rgb];
  /** Metres wide and deep it takes, walls included. */
  wide: readonly [number, number];
  deep: readonly [number, number];
  /** How often it opens in a zone, compared with the others. */
  zones: Partial<Record<ZoneName, number>>;
  /** Building designs it wants, with how much more it wants them. `only`: it opens nowhere else. */
  fits?: Record<string, number>;
  only?: boolean;
  floor: { colour: Rgb; pattern: "plain" | "tiles" | "check" | "planks" | "border" | "stars" };
  wall: Rgb;
  /** Colours of what it sells. */
  tones: readonly Rgb[];
  /** How bright it is inside, and in which colour. */
  light: Rgb;
  /** Metres of the room behind the shop. */
  back: readonly [number, number];
  /** Where you pay: a counter at the back or along a side, a row of tills at the front. */
  till: "back" | "side" | "row";
  /** Metres between the counter and the wall behind it. */
  staffRoom: number;
  staff: readonly [number, number];
  guests: readonly [number, number];
  things: readonly Fixture[];
  goods: readonly Goods[];
  /** The bites that its stands with free samples hand out, one kind at each: see `samples.ts`. */
  samples?: readonly string[];
  /** Plates ride past on a belt: see `belt.ts`. */
  belt?: boolean;
  /** Tables in pits, slots in banks and a cage: see `casino.ts`. */
  casino?: CasinoFloor;
  /** How the tables stand, for a place where you eat: see `dining.ts`. */
  dining?: DiningStyle;
  /** Every one of them has a name of its own, made from this. */
  family?: Family;
}

export interface CasinoFloor {
  /** What the pits are filled with. One that is in here twice comes twice as often. */
  tables: readonly ThingName[];
  /** Of these there is at least one, when there is room for it (feedback 332). */
  every?: readonly ThingName[];
  machine: ThingName;
  /** What else stands between the pits, when there is room for it. */
  also: readonly ("bar" | "poker" | "salon" | "ring" | "race")[];
  /** The carpet below a pit, and below the salon. */
  rug: Rgb;
}

export interface Dining {
  /** In the middle of the room, and along the walls. */
  table: ThingName;
  wall?: ThingName;
  /** Which part of the places for a table has one. */
  full: number;
  /** Half metres between two tables: across the room, and from the door to the back. */
  gap: readonly [number, number];
  /** A bar at the window for who eats alone. */
  window?: boolean;
  /** No more than so many tables. */
  most?: number;
}
export const STYLES = {
  /** You take it with you. */
  away: { table: "cafe", full: 0.8, gap: [2, 1], window: true, most: 4 },
  /** Trays, booths, bright light. */
  fast: { table: "cafe", wall: "booth", full: 0.9, gap: [2, 1], window: true },
  /** An ordinary place with a waiter. */
  casual: { table: "cafe", wall: "cafe", full: 0.88, gap: [2, 1] },
  /** Linen and candles, close together. */
  cosy: { table: "linen", wall: "linen", full: 0.85, gap: [2, 1] },
  /** Room between the tables: that is what you pay for. */
  fine: { table: "linen", full: 0.92, gap: [4, 3] },
  /** Long tables you share. */
  hall: { table: "longtable", full: 1, gap: [2, 2] },
  /** A fire in every table. */
  grill: { table: "grilltable", wall: "grilltable", full: 0.88, gap: [2, 1] },
} as const satisfies Record<string, Dining>;
export type DiningStyle = keyof typeof STYLES;

export interface Family {
  /** Whose shop it is. At most eight letters, because it goes on the sign too. */
  owners: readonly string[];
  /** The whole name: `{o}` becomes the owner, `{a}` and `{b}` a word from those lists. */
  names: readonly string[];
  a?: readonly string[];
  b?: readonly string[];
  slogans: readonly string[];
}
