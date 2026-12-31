/**
 * The town that everybody plays in: cars that came loose, trailers, wreckage, fire and who buys stolen
 * things. It works on top of the traffic: a car that is hit or taken leaves the traffic and becomes a real
 * one with weight. It knows who plays as `guests`, but not how they walk or drive. No screen, no keys and no
 * dice of its own, so the device of one player can run it for all of them.
 */
import type { Watched } from "../casino/eyes";
import type { TableView } from "../casino/table";
import { type Float, knocked } from "../drive/boat";
import { deckOf } from "../drive/boatseats";
import {
  type Boost,
  type Box,
  type Car,
  collide,
  collideTrailer,
  couples,
  drive,
  HANDS_OFF,
  hang,
  harm,
  harmAfloat,
  inBox,
  ON_WATER,
  parked,
  STEP,
  type Steering,
  speedOf,
  type Trailer,
  turnTo,
} from "../drive/car";
import { drifts, isGliding, LEE, type Moor } from "../drive/drift";
import {
  blast,
  crashTips,
  giveHeft,
  type Heft,
  hasHeft,
  heave,
  isSettled,
  lies,
} from "../drive/heft";
import {
  boxPaint,
  colourOf,
  DRIVES,
  HITCH,
  isBoat,
  ON_ROUND,
  type Rgb,
  seatsIn,
  TANKERS,
  TRAILERS,
  TRAMCAR,
  type TrailerName,
  type Vehicle,
  vehicleOf,
} from "../drive/vehicles";
import type { House } from "../map/finder";
import { hash, hashText, unit } from "../map/num";
import { type Carry, DAZED, LOUD, numberOfArm, PANIC } from "../people/arms";
import { type Look, lookOf, YARD_FOLK } from "../people/folk";
import type { Friend } from "../people/health";
import { BRAWLS, type Tool, toolOf } from "../people/temper";
import { type Cart, cartSize } from "../shops/carts";
import type { Caller, Leaver } from "../shops/comings";
import { type Company, isHall, shopId } from "../shops/company";
import { asksSide, denDoor, densOf } from "../shops/den";
import { HURT, Inside } from "../shops/inside";
import { GUN } from "../shops/lawconsts";
import type { Rect } from "../shops/layout";
import type { Foe } from "../shops/nerves";
import {
  type Breaks,
  frontKey,
  liftKey,
  type Piece,
  paysFor,
  SORTS,
  shutIn,
} from "../shops/pieces";
import { onMapOf, type Unit } from "../shops/units";
import type { UpId } from "../shops/upids";
import type { Blaze, Jet } from "../traffic/brigade";
import { Body, type Flow } from "../traffic/flow";
import { sideOf, type Walker } from "../traffic/people";
import { BODY_OF, planesAt } from "../traffic/planes";
import { isOn, type Plank } from "../traffic/planks";
import { paintOf, type Rounder } from "../traffic/rounds";
import type { Hauler } from "../traffic/works";
import { ashore, bank, boxOfRound, levelOf, rams, sail } from "./afloat";
import { isSoldier, isTank, OFFICER, paddingOf, type Shooter } from "./army";
import { bitesAt } from "./bites";
import type { Mouth, Strip } from "./blocks";
import { Blows } from "./blows";
import { Burglaries, type Haul } from "./burglary";
import { Callers } from "./callers";
import { Casinos, type Sits } from "./casinos";
import type { Flying } from "./chopper";
import { chopsOf, garageOnRight } from "./chops";
import { Combos, type Gain, type Hit, jumpOf, wreckOf } from "./combo";
import { Crews } from "./crew";
import { Dealers, type Pad } from "./dealers";
import { Depths } from "./depths";
import { detour } from "./detour";
import { type Dock, docksOf } from "./docks";
import { Dolls, SHOP_FLOOR } from "./dolls";
import { Drivers } from "./drivers";
import { FerryCars } from "./ferrycars";
import type { Floor, Premises } from "./floor";
import { type Deal, type Garage, placeOf, tuneOf } from "./garage";
import { type Giver, giversOf, type Today } from "./givers";
import { Ground } from "./ground";
import { DENTS, HURTS, TOUCH } from "./gunship";
import { APART, Floors, type Ramp, TRUCK_RAMP } from "./height";
import { aimed, type Hit as Errand } from "./hitlist";
import { Holdups } from "./holdups";
import { type HoseLine, Hoses } from "./hoses";
import { type Does, type JobId, type JobSight, Jobs } from "./jobs";
import { ARMOUR, CREEPS, chanceOf, type Law, STEEL, type Strength } from "./law";
import { type End, shooterOf } from "./lives";
import { Machines } from "./machines";
import { type Marina, marinasOf } from "./marinas";
import { Mess } from "./mess";
import {
  boxOfKerb,
  CLOSE,
  type Kerb,
  type Nearby,
  type ParkedLook,
  pushOut,
  STRIP,
  Stands,
  type Wall,
} from "./nearby";
import { PATROL } from "./patrol";
import { Police } from "./police";
import { type RaceAsk, type RaceSight, Races } from "./races";
import { hangsOn, leansOn, MOST_RAFTS, type Pose, type Raft, Rafts } from "./rafts";
import { farmer, matesOn, ridersOf, skipper } from "./riders";
import { Sea } from "./sea";
import { type Line, seatHit, seatOf } from "./seats";
import { Shards } from "./shards";
import { type Pool, Shells } from "./shells";
import { Ships } from "./ships";
import { boxAhead, type Muzzle, trace } from "./shots";
import { fellIn, isSinking, isUnder, sinks } from "./sinking";
import { glide } from "./solid";
import { bobs, Spills } from "./spills";
import { Spread } from "./spread";
import { hasRoom, stockOf, TRUCK_NEAR } from "./stock";
import { dogsOf, Strays } from "./strays";
import { type BagMark, type Drop, Supplies } from "./supplies";
import { type Trains, takesAlong } from "./tracks";
import { holdsSpikes, PLAIN, type Tune } from "./tuning";
import { raised, type SharedSteps } from "./upgrades";
import { type Floating, isShip, type Rider, SHIP } from "./vessel";
import { whichOf } from "./wanted";
import { type WaterDoor, waterDoorsOf } from "./waterdoor";

export interface Loose extends Car {
  /** Its own number, for who hears about it from somewhere else. */
  id: number;
  /** What it was before it came loose: a parking place, or one in the traffic. Empty: nothing. */
  from: string;
  colour: Rgb;
  dice: number;
  /** Seconds until it explodes, once it burns. */
  fuse: number;
  /** Seconds since somebody sat in it. */
  idle: number;
  /** Who still sits in it, and seconds until the next one gets out. */
  aboard: Look[];
  next: number;
  /** The first one of them is the driver. */
  driven: boolean;
  /** How many of those who came along are still on the deck of a boat: see `matesOn`. */
  mates?: number;
  /** Something close by is about to explode. */
  scared: boolean;
  /** Whoever drove it jumped out, so nobody brakes. */
  wild: boolean;
  /** Metres above the street, or below it, and metres per second up. */
  h: number;
  vh: number;
  /** A wreck that was hosed down. */
  doused: boolean;
  /** How far the arm of a digger is turned while it swings, or the turret of a tank, in radians. */
  arm?: number | undefined;
  /** Its turret holds still now, because a shell comes. Whoever drives it does not play. */
  locks?: boolean;
  /** Who drove it or pushed it last. They get the money for what it breaks. */
  by: Guest | null;
  /** When it last went through something in a building or the wall of an upper floor, and through a real wall. */
  broke: number;
  walled: number;
  /** How often it got better. Damage only grows in between, so who hears both sides knows which is newer. */
  mends: number;
  /** Its springs, and how it leans or lies. Null: it stands flat on its wheels, and that costs nothing. */
  heft: Heft | null;
  /** How a boat lies in the water, once it was moved or somebody saw it: see `drive/boat.ts`. */
  float?: Float;
  /** A boat that is tied up or at anchor (row 479). Without it the wind takes it along. */
  moor?: Moor | null;
  /** How far it went down in the water, from 0 to 1: the wreck of a boat, or a car that fell in. See `sinking.ts` and `depths.ts`. */
  sunk?: number;
  /** A car that fell in before it ever exploded: it keeps its colour. */
  whole?: boolean;
  /** Whoever drives it turned its lamps off (feedback 311). */
  dim?: boolean;
  /** Its nitro burns now. */
  burst?: boolean;
  /** Supplies that somebody stole and put on it: how many. See `stock.ts`. */
  load?: number;
}
/** A trailer that nobody pulls. */
export interface Dropped extends Trailer {
  id: number;
  dice: number;
  /** The lorry that dropped it is still close by, so it does not click on again at once. */
  near: boolean;
  /** As `Loose.sunk`. */
  sunk?: number;
}
/** All you have to know of a trailer that stands somewhere. */
export type Standing = Pick<Dropped, "id" | "kind" | "x" | "y" | "dir"> & { dice?: number };
export function standing({ id, kind, x, y, dir, dice = 0.5 }: Standing): Dropped {
  const still = { vx: 0, vy: 0, spin: 0, out: 0, hx: x, hy: y, line: dir };
  const size = { long: TRAILERS[kind].long, wide: HITCH.wide, mass: 9000 };
  return { id, kind, x, y, dir, dice, near: false, ...still, ...size };
}

export interface Hero {
  x: number;
  y: number;
  dx: number;
  dy: number;
  /** Metres per second, and metres walked. */
  v: number;
  steps: number;
  /** The car they drive. */
  car: Loose | null;
  /** The car they sit in while somebody else has the wheel. Never both. */
  rides: Loose | null;
  swims: boolean;
  /** Seconds they still lie on the ground. */
  down: number;
  /** How high the ground is where they are: 0 is the street, a storm drain lies below it. */
  h: number;
  /** Above that ground, when something threw them. */
  z: number;
  vz: number;
  vx: number;
  vy: number;
  /** Thrown out of a car or off a bike: head first with waving arms, instead of over and over. */
  flails: boolean;
}
/** The car they sit in, at the wheel or not. */
export const carOf = ({ car, rides }: Pick<Hero, "car" | "rides">): Loose | null => car ?? rides;

/** Somebody who plays, as the town sees them. */
export interface Guest {
  /** In a room: their name on the list of players. */
  readonly id?: string;
  readonly hero: Hero;
  /** What stands round them. */
  readonly near: Nearby;
  /** In a shop or on a train: nothing on the street touches them. */
  readonly away: boolean;
  /** They hide in a big bin: see `bins.ts`. */
  readonly binned?: boolean;
  /** The other players they see on this page. */
  readonly friends?: readonly Friend[];
  /** The shop, the floor or the station they are in, as a number (`Company.id`), or 0 for the street. */
  readonly shop: number;
  /** Who is around them there. Only the page of who plays there knows that. */
  readonly company?: Company | null;
  /** Who they are for the people of a shop, so those can hit back. */
  foeIn?(place: Company): Foe;
  /** The shop they are in, when this one came in there from the street. Also only on their page. */
  shares?(w: Walker): Company | null;
  /** Everybody in the shop with this number, when it is ready on their page. */
  knows?(shop: number): Company | null;
  /** Everybody runs out of this shop, because of somebody there. */
  hearsOf?(shop: number, x: number, y: number): void;
  /** Breaks the shop windows round a spot, with a weapon or a car. Of an explosion see `shards.ts`. */
  cracks?(x: number, y: number, reach: number, vx: number, vy: number): number;
  /** How much their picture shakes. */
  shake: number;
  /** Where they look: at themselves, or at the hook of the crane they work. */
  focus(): { x: number; y: number };
  /** Whether this hangs on their hook or lies on their forks. */
  holds(car: Loose): boolean;
  /** Something that drives or falls touches them, with this speed. */
  struck(b: Box, vx: number, vy: number): void;
  /** Something explodes here. `car` is what it was, or null. `shop`: where, 0 is the street. */
  blasted(x: number, y: number, reach: number, car: Loose | null, shop?: number): void;
  /** On their feet on the street, so somebody they hurt can hit back. */
  readonly fair: boolean;
  /** What is in their hands, as `threatOf` counts it. */
  readonly threat: number;
  /** The car they sit in, for who is angry enough to go for that. */
  readonly sitsIn?: Loose | null;
  /** They have something in their hands that shoots. */
  readonly shoots?: boolean;
  /** They lean on the horn of the car they drive. */
  readonly horn?: boolean;
  /** They walk around with so much cash that everybody sees it (row 84). */
  readonly flashy?: boolean;
  /** Somebody they hurt hits back, or the police shoot at them. `how`: what it is called when it is the last bit. */
  mugged(much: number, vx: number, vy: number, how: End): void;
  /** Somebody who does not play shoots: only to look at. `shop`: in there, or 0 for the street. */
  glimpse(from: Muzzle, arm: number, shop?: number): void;
  /** Their own rocket goes off in the shop they are in. Only their page knows who stands there. */
  quake(x: number, y: number, reach: number): void;
  /** Their own car hits something, so hard in metres per second. */
  bumped(hard: number): void;
  /** Money for them. `found`: it is what somebody else lost. */
  earned(much: number, found?: boolean): void;
  /** What damage just brought them, there: to show it. */
  gains?(gain: Gain, x: number, y: number): void;
  /** Somebody does not get up again because of them. `who`: what kind of person. */
  kills?(who: string): void;
  /** What they have on them, for who runs a casino. And they pay so much of it. */
  readonly cash?: number;
  spends?(much: number): void;
  /** They walk over something. True when they can use it, and then it is theirs. */
  takes(drop: Drop): boolean;
  /** An officer, and nobody who plays. */
  readonly police?: true;
  /** What they know about the police. The town writes it down. */
  readonly law?: Law;
  /** On the way to the hospital or to a cell, so nobody can do anything to them. */
  readonly gone?: boolean;
  /** They lie there without any health, and need a friend. The police leave them alone. */
  readonly helpless?: boolean;
  /** In the back of a patrol car they do not want to wait until it is at the station. */
  readonly givesIn?: boolean;
  /** They hit number so much of the people in there. */
  offends?(place: Company, person: number): void;
  /** They are caught, and go in the back of this car. */
  cuffed?(car: Loose): void;
  /** Somebody stopped that car, so they are free again. */
  freed?(): void;
  /** They are at the station, with nothing left in their pockets. */
  jailed?(): void;
  /** What they found in a room of a hotel, and whether somebody heard them. */
  hauled?(haul: Haul): void;
}

/** Something that burns: a tree, or what is left of a car. */
export interface Fire extends Blaze {
  tree: Kerb | null;
  car: Loose | null;
}

export interface Effect {
  kind: "blast" | "smoke" | "money" | "glass" | "shout" | "party" | "plunge";
  x: number;
  y: number;
  /** When it began, in seconds. */
  since: number;
  size: number;
  /** How high the ground is there. */
  h?: number;
  /** In which station of the metro it is, or 0: see `Mess.place`. */
  place?: number;
}
/** Seconds that something of it can be seen. */
export const lastsFor = ({ kind, size }: Effect): number => {
  if (kind === "plunge") return size >= SWIMS ? SWIMS_FOR : 1.6;
  return kind === "blast" ? 11 : kind === "party" ? 2.6 : 1.6;
};
/** Something you see happen, and nothing else: it changes nobody. `h` is how high the ground is there. */
export type Sight =
  | { kind: "blast"; x: number; y: number; h: number; size: number }
  /** `plunge`: somebody jumps in the water. */
  | {
      kind: "money" | "glass" | "shout" | "party" | "plunge";
      x: number;
      y: number;
      h: number;
      size: number;
    }
  /** `nick`: a few drops, and whoever stands there flinches. */
  | { kind: "splash" | "nick" | "topple"; x: number; y: number; h: number; vx: number; vy: number }
  /** Somebody lets go of so many dogs. `dice` says which ones. */
  | {
      kind: "dogs";
      x: number;
      y: number;
      h: number;
      vx: number;
      vy: number;
      many: number;
      dice: number;
    }
  | {
      kind: "shatter";
      x: number;
      y: number;
      h: number;
      vx: number;
      vy: number;
      /** What it was made of. */
      made: string;
    };

/** From this speed on, in metres per second, something that drives throws you away. */
export const HIT = 2.5;
/** Metres round whoever plays where boats on their round make waves. */
const AWASH = 150;
/** So many times as heavy as what bumps into it, and a boat does not feel that. */
const TOWERS = 15;
/** Metres the water of a fire engine reaches. */
const CANNON = 19;
/** From this speed on, straight at it, a car goes through the wall of an upper floor. */
const THROUGH = 9;
/** Seconds after which somebody feels a blow no more, and until the same person in a shop pays again. */
const [FORGETS, PAYS_AGAIN] = [6, 20];
/** Knocked out with fists twice within so many seconds is twice in a row. Then only an ambulance helps. */
const IN_A_ROW = 45;
/** Metres a rocket reaches between the walls of a shop. */
export const BOOM = 7;
/** A bang that is smaller than this comes with stars. Then there is no ball of fire, or nobody would see them. */
export const STARS = 4.5;
/** Metres per second from which a car goes in through a shop window or a door. Through a wall: see `SORTS`. */
const WEAK = 8;
/** Seconds in which two walls, or two pieces of one, are the same blow. The second takes so much of the speed: the first had the rest. */
const [ONE_BLOW, SECOND] = [0.15, 0.55];
/** Metres to the next piece of the same wall, for who drives along it. */
const ALONG = 1.9;
/** The same as `ONE_BLOW`, for this car: slower it takes longer to the next piece. */
const sameBlow = (car: Box): number => Math.max(ONE_BLOW, ALONG / Math.max(1, speedOf(car)));
type Pair = readonly [number, number];
/** Metres above or below the street from which something can be on the tracks of the railway. */
const ON_STREET = 0.3;
/** Dollars for what somebody breaks on the street (feedback 209). What a building pays is in `shops/pieces.ts`. */
const SMASHED = { small: 4, pole: 10, fence: 3, cart: 40, pier: 8 } as const;
/** Metres per second from which a boat breaks a pier: slower it only bumps against it, however heavy it is. */
const PLOUGHS = 2.2;
/** And for somebody who is knocked over (row 14). */
const PERSON = 25;
/** Seconds after an explosion in which the next one belongs to it, and the most that all of them together take. */
const [CHAIN, LONGEST] = [1.6, 10];
/** Which sort of piece of a building this is, by its name. */
const sortOf = (key: string): string => key.slice(0, key.indexOf(":"));
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
/** Whether a spot lies in a shop, or at most so many metres from it. */
function within(u: Unit, x: number, y: number, more: number): boolean {
  const [dx, dy] = [x - u.x, y - u.y];
  const [a, b] = [dx * u.ux + dy * u.uy, dy * u.ux - dx * u.uy];
  return a > -more && a < u.wide + more && b > -more && b < u.deep + more;
}
/** Which way and how hard something hits somebody, whether they stay down for long, and whether they burn. */
export interface Shove {
  vx: number;
  vy: number;
  hurts: boolean;
  burns: boolean;
}
/** A shot of the police: see `Town.shootsAt`. */
export interface Shot {
  own?: Loose | null;
  floor?: Premises | null;
  /** The shop that whom they shoot at is in, while they are on the street themselves. */
  into?: Floor | null;
  gun?: Shooter;
}
export const BODY = 0.35;
/** Metres from the trunk of a tree that its leaves hide somebody from the air. */
const CROWN = 2.4;
/** What a driver who got out does to your car with every blow, and from how much damage on they only shout. */
const BASHES: Partial<Record<Tool, number>> = { fists: 1.5, cane: 1.5, knife: 1, bat: 6 };
const BASHED = 70;
/** Loose cars for every player: the ones that stood still longest go, when nobody is close. */
const MOST_LOOSE = 24;
const TOW = vehicleOf("goliard");
/** How much a tram can take, in kilos of what hits it: less than it weighs, or nobody would ever do it. */
const TRAM_TOUGH = 6000;
/** How much of a blow is left when a boat hits a quay or a ship. */
const SOFT = 0.7;
/** The damage of a race boat that goes over backwards. */
const OVER = 14;
/** From this hard on, in metres per second, people fall off the deck of a boat that is hit. */
const FALLS_IN = 2.2;
/** So hard that nobody stays on deck. */
const ALL_OFF = 9;
/** The size of a splash from which on somebody comes up again and swims off. What is over it says who that is. */
export const SWIMS = 2;
/** Seconds after which they are gone. */
export const SWIMS_FOR = 15;
/** Metres per second at most that somebody gets who is hit off a bike: then they land about twelve metres further. */
const OFF_BIKE = 11;
/** How much more it costs a car when it is a tank that drives into it. */
const CRUSHES = 2.5;
/** Longer than this, and an explosion sets everything on fire that it pushes away. */
const BIG = 6.9;

/** How far an explosion reaches, in metres, and what it pays. */
export interface Bang {
  /** Within this it all explodes too, one after the other. */
  wrecks: number;
  /** Within this it all flies away. */
  pushes: number;
  /** What it pushes away burns, and explodes a bit later. */
  spreads: boolean;
  pays: number;
  /** So many times as much of it gets through armour. */
  pierces?: number;
}
/** The bigger it is, the further it reaches: a motorbike 5 m, a car 9, a bus 18. Fuel beats everything. */
export function bangOf(car: Pick<Loose, "vehicle" | "long" | "trailer">): Bang {
  if (car.trailer?.kind === "tank") return { wrecks: 25, pushes: 40, spreads: true, pays: 1000 };
  if (TANKERS.has(car.vehicle.name)) return { wrecks: 20, pushes: 32, spreads: true, pays: 1000 };
  if (car.vehicle.name === TRAMCAR) return { wrecks: 14, pushes: 23, spreads: true, pays: 600 };
  const long = car.long + (car.trailer ? car.trailer.long * 0.6 : 0);
  const wrecks = 1.6 + 0.72 * long;
  return { wrecks, pushes: wrecks * 1.75, spreads: long > BIG, pays: 350 };
}
export const TRACTOR = vehicleOf("clodhopper");

type Spot = { x: number; y: number };
/** Whether a car came over the spikes on its way from one spot to where it is now. One of its wheels is enough. */
export function crosses(o: Strip, from: Spot, car: Spot & { wide: number; long: number }): boolean {
  if (!o.out) return false;
  const [c, s] = [Math.cos(o.dir), Math.sin(o.dir)];
  /** Metres past the strip, and to its side. */
  const at = ({ x, y }: Spot): [number, number] => {
    const [dx, dy] = [x - o.x, y - o.y];
    return [dx * c + dy * s, dy * c - dx * s];
  };
  const [[a0, b0], [a1, b1]] = [at(from), at(car)];
  // Its wheels are at both ends of it.
  const reach = car.long * 0.35;
  if (Math.min(a0, a1) > reach || Math.max(a0, a1) < -reach || Math.hypot(a1 - a0, b1 - b0) > 25) {
    return false;
  }
  const part = a0 === a1 ? 1 : Math.max(0, Math.min(1, -a0 / (a1 - a0)));
  return Math.abs(b0 + (b1 - b0) * part) < o.long / 2 + car.wide / 2;
}

export class Town {
  readonly loose: Loose[] = [];
  readonly trailers: Dropped[] = [];
  readonly effects: Effect[] = [];
  readonly fires: Fire[] = [];
  /** Blood, fire and wreckage. */
  readonly mess = new Mess();
  readonly stands: Stands;
  readonly ground: Ground;
  readonly floors: Floors;
  readonly dealers: Dealers;
  /** What lies on the street to pick up. */
  readonly supplies: Supplies;
  /** Rockets and burning bottles in the air, and the fire they leave. */
  readonly shells = new Shells(this);
  /** The arms and legs of who was thrown over, on a page that somebody looks at. */
  readonly dolls = new Dolls(this);
  /** Dogs that ran away from whoever walked them. */
  readonly strays = new Strays();
  /** Off, until whoever runs this town says how strong they are. */
  readonly police = new Police(this);
  /** Whoever drives a car that was hit, and does not get out at once. */
  readonly drivers = new Drivers(this);
  /** Cars of the game that go with the ferry. */
  readonly passengers = new FerryCars(this);
  /** The sailors of the container ships. */
  readonly crews = new Crews(this);
  /** Who plays in a casino, and what those have to lose. */
  readonly casinos = new Casinos(this);
  /** Who walks into a shop, and who comes out of it. */
  readonly callers = new Callers(this);
  readonly holdups = new Holdups(this);
  readonly burglaries = new Burglaries(this);
  readonly jobs = new Jobs(this);
  readonly races = new Races(this);
  readonly guests: Guest[] = [];
  /** Spikes on the road, and the bridges that the police closed. */
  readonly strips: Strip[] = [];
  readonly closed: Mouth[] = [];
  /** The waves of the weather, and the wakes of boats. */
  readonly sea: Sea;
  /** How much grip the weather leaves: 1 when it is dry. */
  grip = 1;
  /** Seconds since it began. */
  now = 0;
  /** Whether what one player does to another one hurts. The owner decides, also during the round (row 48). */
  friendlyFire = true;
  /** How many bullets somebody can carry: a setting of the world (row 336). */
  carry: Carry = "normal";
  /** What of a building a car can go through: a setting of the world (row 375). */
  breaks: Breaks = "walls";
  /** Whether houses and offices break too. They have no inside, so for now they do not (row 373). */
  fronts = false;
  /** The container ships close to somebody, with everything on their deck. */
  readonly ships = new Ships(this);
  /** Parts of piers that float around. */
  readonly rafts = new Rafts();
  /** The oil of a container ship, and how one is lost. */
  readonly spills = new Spills(this);
  /** Cars that fell in the water. */
  readonly depths = new Depths(this);
  /** Loose cars by what they were before. */
  readonly known = new Map<string, Loose>();
  private made = 0;

  constructor(
    readonly flow: Flow,
    look: ParkedLook,
    diceOf?: (spot: number) => number,
  ) {
    asksSide(garageOnRight);
    this.stands = new Stands(flow, look, diceOf);
    // Nothing stands on the way into a chop shop.
    for (const c of chopsOf(flow.city, flow.works)) this.stands.clearWay(c, c.back + 1, c.wall);
    this.ground = new Ground(flow);
    this.sea = new Sea(flow.city);
    this.ground.carries = (x, y, h) => this.ships.under(x, y, h) !== null;
    this.ground.floats = (x, y, h) => this.rafts.under(x, y, h) !== null;
    this.mess.isSea = (x, y) => this.ground.at(x, y).water;
    this.stands.onPier = (key, gone) => {
      if (!this.ground.planks.tell(key, gone)) return;
      if (!gone) this.rafts.back(key);
      // Where somebody can stand is another place now.
      this.ground.forget();
      this.berths.clear();
    };
    this.floors = new Floors(flow.hollows, flow.decks, this.stands.garages, flow.highways);
    this.dealers = new Dealers(
      flow.city,
      flow.works,
      () => flow.time,
      () => this.docks(),
    );
    this.supplies = new Supplies(this);
    flow.rescue.avoids = (w) => this.police.inWar(w);
    flow.people.glide = (w, dt) => {
      const { indoors } = w;
      if (!indoors) return glide(this, this.nearTo(w.x, w.y), w, w.low, dt);
      // In a shop they slide until something is in the way.
      const to = { x: w.x + w.vx * dt, y: w.y + w.vy * dt };
      if (indoors.passes(w, to)) Object.assign(w, to);
      else Object.assign(w, { vx: 0, vy: 0 });
      if (indoors.lands) w.low = indoors.lands(w);
      return 0;
    };
    flow.people.deckAt = (x, y, h) => this.ships.under(x, y, h)?.plan.deck ?? null;
    flow.people.onClash = (o, vx, vy) => this.splash(o.x, o.y, vx, vy, o.low);
    // Only guests are ever anybody's foe: see `punch`.
    flow.people.onBlow = (w, foe) => this.mugs(w, foe as Guest);
    flow.people.keepOut = (w) => this.keepOut(w);
    flow.people.detour = (w, to, but) => this.detour(w, to, but);
    flow.people.onHurt = (w, vx, vy) => this.unleash(w, vx, vy);
    flow.duty = () => {
      this.police.tick();
      this.passengers.tick();
      this.crews.tick();
    };
    flow.brigade.hosing = this.hoses;
  }

  // --- Who is here ---

  /** Whoever looks at a spot from the closest by. */
  closest(x: number, y: number): { guest: Guest; far: number } | null {
    let best: { guest: Guest; far: number } | null = null;
    for (const guest of this.guests) {
      const at = guest.focus();
      const far = Math.hypot(at.x - x, at.y - y);
      if (!best || far < best.far) best = { guest, far };
    }
    return best;
  }
  /** What stands round a spot, when somebody is close enough to know. */
  private nearTo(x: number, y: number): Nearby | null {
    return this.closest(x, y)?.guest.near ?? null;
  }
  /** What stands round something that explodes. */
  private far: Nearby | null = null;
  /** The same for an explosion that reaches so far: that can be a street away from whoever caused it (feedback 274). */
  private roundOf(x: number, y: number, reach: number): Nearby | null {
    const best = this.closest(x, y);
    if (!best) return null;
    const { near } = best.guest;
    if (Math.hypot(near.x - x, near.y - y) + reach < CLOSE) return near;
    this.far ??= this.stands.watch();
    this.far.look(x, y);
    return this.far;
  }
  /** The same for the police. */
  around(x: number, y: number): Nearby | null {
    return this.nearTo(x, y);
  }
  /** The loose car that something in the traffic became. */
  looseFrom(b: Body): Loose | null {
    return this.known.get(this.refOf(b)) ?? null;
  }
  /** Whether somebody in the crowd is one of these loose cars. */
  isCarOf(who: Body | Walker, ...cars: (Loose | null)[]): boolean {
    return "loose" in who && who.loose !== null && cars.includes(who.loose as Loose);
  }
  driverOf(car: Loose): Guest | null {
    return this.guests.find((g) => g.hero.car === car) ?? null;
  }
  /** Whether that is what this car was before it came loose: see `Loose.from`. */
  cameFrom(car: Loose, name: string): boolean {
    return car.from === name;
  }
  /** Whether its driver says where it is, so a deck does not carry it along. */
  tellsWhere(car: Loose): boolean {
    return this.driverOf(car) !== null;
  }
  /** The loose car with this number. */
  numbered(id: number): Loose | null {
    return this.loose.find((c) => c.id === id) ?? null;
  }
  /** Whether somebody who plays sits in it beside or behind the driver. */
  hasPassenger(car: Loose): boolean {
    return this.guests.some((g) => g.hero.rides === car);
  }
  /** Whether one more player fits in it. */
  hasSeat(car: Loose): boolean {
    // Nobody gets in with the police of their own free will, and a cash van is locked. But a tank has a hatch on top.
    if ((this.police.has(car) && !isTank(car)) || this.jobs.has(car)) return false;
    if (this.jobs.locked !== 0 && this.jobs.locked === car.id) return false;
    return this.guests.filter((g) => carOf(g.hero) === car).length < seatsIn(car.vehicle);
  }
  /** Whether other players sit in it, and this one does not. */
  protected holdsOthers(car: Loose, than: Guest): boolean {
    const seats = this.guests.filter((g) => carOf(g.hero) === car);
    return seats.length > 0 && !seats.includes(than);
  }
  /** Friendly fire is off, and this one would break a car with other players in it. */
  protected spares(car: Loose, by: Guest | null): boolean {
    return !this.friendlyFire && by !== null && this.holdsOthers(car, by);
  }
  /** They sit down beside whoever drives it. */
  rideAlong(who: Guest, car: Loose) {
    who.hero.rides = car;
  }
  /** Nobody can sit in it any more. */
  private putOut(car: Loose) {
    for (const { hero } of this.guests) if (hero.rides === car) hero.rides = null;
  }
  /** On a hook, or in the hands of a buyer. */
  isHeld(c: Loose): boolean {
    return this.dealers.has(c) || this.guests.some((g) => g.holds(c));
  }
  /** Money for who did it. When there is only one, it was them. `found`: somebody else earned it before. */
  earn(who: Guest | null, much: number, x: number, y: number, found = false) {
    const to = who ?? (this.guests.length === 1 ? this.guests[0] : null);
    // Whoever lies there earns nothing, also not from what still explodes because of them (feedback 170).
    if (!to || to.police || to.helpless) return;
    to.earned(much, found);
    this.show({ kind: "money", x, y, h: 0, size: much });
  }

  /** Somebody bought something, or has other clothes or hair now. For who keeps count for all of them. */
  pay(_price: number) {}
  /** The police took all they had on them. */
  lose(_much: number) {}
  /** An ambulance or the police take them: this life is over. For who counts what everybody did: see `lives.ts`. */
  ends(_how: End) {}
  /**
   * All they have on them falls there, in a bag (row 342): they put it down, or `lost`, because nobody helped them up. It
   * remembers whose it was.
   */
  leaveBag(who: Guest, much: number, x: number, y: number, _lost = false) {
    if (much <= 0) return;
    const { shop, away, hero } = who;
    // On a train or a platform nobody could go back for it, so there it ends up on the street.
    const under = away && shop === 0;
    const at = under ? { ...this.ground.pavement(x, y), h: 0 } : { x, y, h: hero.h };
    this.supplies.drop("cash", at, { much, shop, of: who, whose: who.id });
  }
  /** They pick up this bag. */
  grab(who: Guest, bag: Drop) {
    this.supplies.grab(who, bag.id);
  }
  /** What a friend who is down has on them falls beside them, in a bag. */
  rob(_friend: string) {}
  /** Where all the bags lie, for the maps and for Navigate: everybody knows of them, however far. */
  get bags(): readonly BagMark[] {
    return this.supplies.bagsFor(this.guests[0]);
  }
  /** The tellers in the banks take cash now. Only by day, in a game with a quota. */
  tellers = false;
  /** Somebody hands a teller all they have on them. */
  deposit() {}
  /** Dollars the team has, for what is on sale in a safehouse. Null: there is no team, and everybody pays with their own cash. */
  wallet: number | null = null;
  /** Somebody buys something with that. */
  spends(_price: number) {}
  private steps: SharedSteps | null = null;
  /** How far what the team earns got better: see `upgrades.ts`. Null: there is no team. */
  get shared(): SharedSteps | null {
    return this.steps;
  }
  set shared(steps: SharedSteps | null) {
    this.steps = steps;
    this.dealers.better = steps?.cars ?? 0;
    this.jobs.better = steps?.jobs ?? 0;
  }
  /** They want this step of an upgrade. False: nobody else keeps count of that, so it is theirs right away. */
  betters(_id: UpId, _step: number): boolean {
    return false;
  }
  /** The garage of the safehouses, and whether a car can go out now. Null: nobody keeps one. */
  garage: { places: Garage; day: boolean } | null = null;
  /** Somebody wants something with a place in there. For who keeps count for all of them. */
  deals(_place: number, _deal: Deal) {}
  /** What was built into a car of the team. Any other car has nothing. */
  tuneOf({ from }: Loose): Tune {
    const place = placeOf(from);
    return place < 0 ? PLAIN : tuneOf(this.garage?.places[place]);
  }
  /** The jobs of today of whoever looks at this town: see `hitlist.ts`. The device that runs it for everybody has none. */
  hits: readonly Errand[] = [];
  /** What damage pays by now: see `combo.ts`. */
  readonly combos = new Combos<Guest>();
  /** Money for what somebody broke, or for who they hurt. All of it at once is one amount. */
  harms(by: Guest | null, hits: Hit | readonly Hit[], x: number, y: number) {
    const who = by ?? (this.guests.length === 1 ? (this.guests[0] ?? null) : null);
    if (!who || who.police || who.helpless) return;
    const area = this.flow.finder.areaAt(x, y);
    const all = "what" in hits ? [hits] : hits;
    for (const hit of all) if (hit.who) who.kills?.(hit.who);
    const name = area ? `${area.island} ${area.name}` : "";
    const gain = this.combos.pays(who, all, this.now, who.law?.heat ?? 0, name);
    const much = raised(gain.much, this.steps?.damage ?? 0);
    if (much <= 0) return;
    this.earn(who, much, x, y);
    who.gains?.({ ...gain, much }, x, y);
  }
  /** Their car was in the air for so many seconds, and has all its wheels on the ground again. */
  jumped(by: Guest, seconds: number) {
    const hit = jumpOf(seconds);
    if (hit) this.harms(by, hit, by.hero.x, by.hero.y);
  }

  // --- A job for the whole group: see `jobs.ts` ---

  /** All jobs of today, and which of those can still begin. Whoever runs or shows the world says so. */
  today: (Today & { open: readonly JobId[] }) | null = null;
  private asking: { key: string; all: Giver[] } | null = null;
  /** The people in the city who have one. */
  get givers(): Giver[] {
    const { today, flow, ground } = this;
    if (!today) return [];
    const { day, home, jobs, open } = today;
    const key = `${day} ${home.x} ${home.y} ${jobs.join()}`;
    if (this.asking?.key !== key) {
      const onFoot = (x: number, y: number) => ground.pavement(x, y);
      this.asking = { key, all: giversOf(flow.city, flow.works, onFoot, today) };
    }
    return this.asking.all.filter((g) => open.includes(g.id));
  }

  /** What somebody in the crew sees of it. Null: they are not in one. */
  jobOf(by: Guest): JobSight | null {
    return this.jobs.sight(by);
  }
  /** They do something for it, or hold on to something for as long as `on`. */
  jobDoes(by: Guest, what: Does, on = true) {
    this.jobs.does(by, what, on);
  }

  // --- A boat race: see `races.ts` ---

  /** What somebody sees of the one they are in, or that a friend asks them for. */
  raceOf(by: Guest): RaceSight | null {
    return this.races.sight(by);
  }
  /** They want to begin or join one, or to stop. False: not here, or not now. */
  asksRace(by: Guest, what: RaceAsk): boolean {
    return this.races.asks(by, what);
  }

  // --- In a warehouse ---

  /** Somebody pulls the chain of its big door. Up it goes, and until the next day the hall is a part of the street. */
  liftGate(_by: Guest | null, unit: Unit) {
    const { stands } = this;
    const gate = stands.roomIn(unit).pieces.filter((p) => p.gate && !stands.taken.has(p.key));
    if (gate.length === 0) return;
    for (const key of [liftKey(unit), frontKey(unit)]) stands.take(key, unit.x, unit.y);
    for (const p of gate) {
      stands.take(p.key, ...onMapOf(unit, (p.a0 + p.a1) / 2, (p.b0 + p.b1) / 2));
    }
  }

  // --- A hold-up: see `holdups.ts` ---

  /** They point a gun at whoever stands behind the till of this shop: which one of that floor, or -1 when it has only one. */
  holdsUp(by: Guest, floor: Unit, stall: number) {
    this.holdups.begins(by, floor, stall);
  }
  /** They let go of it: they have this part of what was in there. */
  letsTillGo(by: Guest, part: number) {
    this.holdups.ends(by, part);
  }

  // --- In a hotel: see `burglary.ts` ---

  /** They broke this door open. */
  opensRoom(by: Guest, floor: Unit, number: number, kicked: boolean) {
    this.burglaries.opens(by, floor, number, kicked);
  }
  /** They went through this room. */
  searchesRoom(by: Guest, floor: Unit, number: number) {
    const haul = this.burglaries.searches(by, floor, number);
    if (haul) by.hauled?.(haul);
  }

  // --- In a casino: see `casinos.ts` ---

  /** They sit down there to play. */
  sitDown(by: Guest, at: Sits) {
    this.casinos.sit(by, at.unit, at.place.n, at.stool);
  }
  standUp(by: Guest) {
    this.casinos.stand(by);
  }
  /** What they want at the table or the machine they sit at, and for how many dollars. */
  bets(by: Guest, what: number, much: number) {
    this.casinos.ask(by, what, much);
  }
  /** They let go of the dice: throw `n` of the table they sit at. */
  throwsDice(by: Guest, n: number, hand: readonly number[]) {
    this.casinos.throws(by, n, hand);
  }
  /** How it stands there. Null: they do not sit anywhere, or nobody heard of it yet. */
  tableOf(by: Guest): TableView | null {
    return this.casinos.view(by);
  }
  /** Somebody won so much. Everybody in there sees it. */
  wins(_by: Guest, much: number, { x, y }: Sits & { x: number; y: number }) {
    this.show({ kind: "money", x, y, h: 0, size: much });
  }
  /** What they see of who works in the casino they are in, and what of a hidden card. Null: they are in none. */
  watched(by: Guest): Watched | null {
    return this.casinos.watched(by);
  }
  /** From behind the dealer they tell the table which card is hidden. */
  cough(by: Guest) {
    this.casinos.cough(by);
  }
  /** The doors behind which they were thrown out. */
  barred(by: Guest): readonly number[] {
    return this.casinos.barred(by);
  }
  /** Other clothes or other hair, so nobody knows them any more (row 344). Here only one plays. */
  dress(_top: Rgb | null, _hair: Rgb | null, _legs: Rgb | null) {
    const [who] = this.guests;
    if (who) this.unknown(who);
  }
  /** Neither the police nor a casino know who this is. */
  unknown(who: Guest) {
    this.police.forgetsLooks(who);
    this.casinos.forgets(who);
  }
  /** Whoever sits in the back of a patrol car does not want to wait until it is there. */
  yields() {}
  /** How strong the police are here, and whether there are any at all. */
  forces(): Strength {
    return this.police.strength;
  }
  policed(): boolean {
    return this.forces() !== "off";
  }
  /** An officer in a station saw what somebody did there. Only the page of who plays there knows that. */
  suspects(who: Guest, heat: number) {
    this.police.raided(who, heat);
  }
  /** Officers in a station got hold of somebody. They are there already, so nobody has to drive. */
  caught(who: Guest) {
    this.police.forgives(who);
  }
  /** They helped this friend long enough. Whoever keeps count lets them get up. */
  helpUp(_friend: string) {}

  // --- What you see ---

  /**
   * Shows something. Whoever runs this for others passes it on as well. `_car`: what exploded. `_of`: whose
   * rocket it was.
   */
  show(s: Sight, _car?: Loose, _of?: Guest) {
    const { mess } = this;
    const { x, y, h } = s;
    const before = mess.floor;
    mess.floor = h;
    if ("size" in s) {
      const { place } = mess;
      this.effects.push({ kind: s.kind, x, y, h, place, since: this.now, size: s.size });
      mess.noise(s.kind, x, y, s.size);
      if (s.kind === "blast") {
        if (s.size >= STARS) mess.wreckage(x, y, s.size);
        this.dolls.blast(x, y, s.size);
        for (const w of this.flow.people.walkers) {
          if (Math.hypot(w.x - x, w.y - y) < s.size) this.dolls.because(w, "blast");
        }
        for (const g of this.guests) g.shake = Math.min(0.9, g.shake + s.size / 24);
      }
    } else if ("made" in s) mess.shatter(x, y, s.vx, s.vy, s.made);
    else if (s.kind === "splash") {
      mess.splash(x, y, s.vx, s.vy);
      mess.noise("hit", x, y, Math.hypot(s.vx, s.vy));
    } else if (s.kind === "nick") {
      mess.nick(x, y, s.vx, s.vy);
      mess.noise("nick", x, y);
      // Whoever stands there, also on the page of somebody who only looks on.
      let [who, least] = [null as Walker | null, 1.2];
      for (const w of this.flow.people.walkers) {
        const far = Math.hypot(w.x - x, w.y - y);
        if (far < least && Math.abs(w.low - h) < 1) [who, least] = [w, far];
      }
      if (who) {
        mess.flinch(who);
        this.dolls.flinch(who, who.x, who.y, who.low, who.dx, who.dy, s.vx, s.vy);
      }
    } else if (s.kind === "dogs") {
      this.strays.loosen(s, this.now);
      mess.noise("dogs", x, y);
    } else mess.topple(x, y, s.vx, s.vy);
    mess.floor = before;
  }
  /** Whoever walks dogs lets go of them as soon as somebody hurts them. They never get them back. */
  protected unleash(w: Walker, vx: number, vy: number) {
    const many = dogsOf(w);
    if (many === 0) return;
    w.look.item = "none";
    const { x, y, low: h, look } = w;
    this.show({ kind: "dogs", x, y, h, vx, vy, many, dice: look.dice });
  }
  /** A small one. */
  flash(kind: "money" | "glass" | "shout" | "plunge", x: number, y: number, size = 1) {
    this.show({ kind, x, y, h: this.depth, size });
  }
  /** In a station: how high the floor lies above the street of who does something now. */
  depth = 0;
  splash(x: number, y: number, vx: number, vy: number, h: number) {
    this.show({ kind: "splash", x, y, h, vx, vy });
  }

  // --- Cars that come loose ---

  /** The next number for a car or a trailer. Two bytes on the wire, so one day it begins again. */
  private number(): number {
    const used = (id: number) =>
      this.loose.some((c) => c.id === id) || this.trailers.some((t) => t.id === id);
    do this.made = (this.made % 65535) + 1;
    while (used(this.made));
    return this.made;
  }

  free(
    vehicle: Vehicle,
    colour: Rgb,
    dice: number,
    x: number,
    y: number,
    dir: number,
    from = "",
  ): Loose {
    const car = this.add(this.number(), vehicle, colour, dice, x, y, dir, from);
    if (this.loose.length > MOST_LOOSE * Math.max(1, this.guests.length)) {
      const far = this.loose
        .filter((c) => !this.driverOf(c) && !this.police.owns(c) && !this.stays(c))
        .filter((c) => (this.closest(c.x, c.y)?.far ?? Infinity) > 70)
        .sort((a, b) => b.idle - a.idle)[0];
      if (far) this.remove(far);
    }
    return car;
  }
  /** It is never tidied up, also when nobody is around: a part of a job, or somebody paid for it or is looking for it. */
  private stays(car: Loose): boolean {
    if (this.jobs.keeps(car) || this.passengers.has(car)) return true;
    if (car.moor && car.damage < 100 && [...this.moored.values()].includes(car)) return true;
    const { from } = car;
    return car.damage < 100 && (placeOf(from) >= 0 || whichOf(from) >= 0 || aimed(from) >= 0);
  }
  /** A car that was loose before, under the number it had: this town goes on from a save. */
  again(
    id: number,
    vehicle: Vehicle,
    state: Pick<Loose, "colour" | "dice" | "from" | "x" | "y" | "dir"> & Partial<Loose>,
  ): Loose {
    const { colour, dice, x, y, dir, from } = state;
    // New ones get other numbers than those that are known somewhere.
    this.made = Math.max(this.made, id);
    const car = Object.assign(this.add(id, vehicle, colour, dice, x, y, dir, from), state);
    car.driven = false;
    if (car.damage >= 100 && car.fuse < 0 && !car.doused) this.kindle(null, car);
    return car;
  }
  /** The same for a trailer that nobody pulls. */
  leaveAgain(t: Standing) {
    this.made = Math.max(this.made, t.id);
    this.trailers.push(standing(t));
  }
  private add(
    id: number,
    vehicle: Vehicle,
    colour: Rgb,
    dice: number,
    x: number,
    y: number,
    dir: number,
    from: string,
  ): Loose {
    const car: Loose = Object.assign(parked(vehicle, x, y, dir), {
      id,
      from,
      colour,
      dice,
      fuse: Infinity,
      idle: 0,
      aboard: [] as Look[],
      next: 0.9,
      driven: true,
      scared: false,
      wild: false,
      h: 0,
      vh: 0,
      doused: false,
      by: null,
      broke: -9,
      walled: -9,
      mends: 0,
      heft: null,
    });
    this.loose.push(car);
    if (from) this.known.set(from, car);
    return car;
  }
  /** It is gone for good. */
  remove(car: Loose) {
    const n = this.loose.indexOf(car);
    if (n >= 0) this.loose.splice(n, 1);
    if (this.known.get(car.from) === car) this.known.delete(car.from);
    this.putOut(car);
  }

  /** A parked car that is hit or taken. */
  unpark(k: Kerb): Loose {
    this.stands.take(k.key, k.x, k.y);
    const { vehicle, colour } = k.name
      ? {
          vehicle: vehicleOf(k.name),
          // The same throw as in `draw/props.ts`.
          colour: colourOf(vehicleOf(k.name), (k.dice * 613 * 7) % 1),
        }
      : this.stands.look(k.zone, k.dice);
    const car = this.free(vehicle, colour, k.dice, k.x, k.y, Math.atan2(k.dy, k.dx), k.key);
    car.h = k.h;
    return car;
  }

  /** Somebody steps on a boat that lies at its pier. It stays tied up there, until somebody has the wheel. */
  boards(k: Kerb): Loose {
    const boat = this.unpark(k);
    boat.moor = { x: boat.x, y: boat.y, rope: 0 };
    return boat;
  }
  /** What one in the traffic is called, for `Loose.from`. */
  protected refOf(b: Body): string {
    return `body:${b.id}`;
  }
  /** A car or a bus out of the traffic. */
  outOfTraffic(b: Body): Loose | null {
    const { vehicle } = b;
    if (!vehicle) return null;
    this.flow.take(b);
    const dir = Math.atan2(b.dy, b.dx);
    const back = b.trailer ? b.long / 2 - vehicle.long / 2 : 0;
    const [x, y] = [b.x + b.dx * back, b.y + b.dy * back];
    const car = this.free(vehicle, b.colour, b.dice, x, y, dir, this.refOf(b));
    [car.vx, car.vy, car.h] = [b.dx * b.v, b.dy * b.v, b.h];
    if (b.trailer) hang(car, b.trailer, dir);
    // The medics of an ambulance can be out already.
    if (!this.flow.rescue.isOut(b)) {
      const zone = this.flow.finder.zoneAt(b.x, b.y) ?? "suburbs";
      car.aboard = ridersOf(b, zone, this.flow.hour);
    }
    return car;
  }
  /** What each tram took so far, by its number in the traffic. */
  private readonly worn = new Map<number, number>();
  /** Something runs into a tram. It never gives way, until it has had enough: then it burns. */
  batter(b: Body, much: number, by: Guest | null, x: number, y: number) {
    if (much <= 0) return;
    const worn = (this.worn.get(b.id) ?? 0) + much;
    this.worn.set(b.id, worn);
    if (worn < 85) return;
    const far = (c: Loose) => Math.hypot(c.x - x, c.y - y);
    const [hit] = this.derail(b, by).sort((p, q) => far(p) - far(q));
    if (hit) hit.damage = 100;
  }
  /** A tram leaves its rails. Each of its cars is on its own from here on. */
  derail(b: Body, by: Guest | null): Loose[] {
    this.worn.delete(b.id);
    this.flow.take(b);
    const vehicle = vehicleOf(TRAMCAR);
    const zone = this.flow.finder.zoneAt(b.x, b.y) ?? "suburbs";
    return boxesOf(b)
      .reverse()
      .map((box, k) => {
        const from = k === 0 ? this.refOf(b) : `${this.refOf(b)}:${k}`;
        const car = this.free(vehicle, b.colour, b.dice, box.x, box.y, box.dir, from);
        [car.vx, car.vy, car.h, car.by] = [box.vx, box.vy, b.h, by];
        car.aboard = ridersOf(b, zone, this.flow.hour, vehicle, k);
        car.driven = k === 0;
        return car;
      });
  }

  /** Tractors at work close by. */
  tractors(x: number, y: number): Rounder[] {
    const all = this.flow.rounds.at(this.flow.time, x - 15, y - 15, x + 15, y + 15);
    return all.filter((r) => r.tractor);
  }
  /** A tractor somebody takes or runs into. The machine behind it stays in the field. */
  offField(r: Rounder): Loose {
    this.flow.rounds.take(r);
    const from = `field:${r.id}`;
    this.stands.took?.(from, r.x, r.y);
    const dir = Math.atan2(r.dy, r.dx);
    const car = this.free(TRACTOR, colourOf(TRACTOR, r.dice), r.dice, r.x, r.y, dir, from);
    [car.vx, car.vy] = [r.dx * r.v, r.dy * r.v];
    car.aboard = [farmer(r.dice)];
    return car;
  }

  /** Boats on their round close by. Not the big ships: see `ships.ts`. */
  floaters(x: number, y: number): Rounder[] {
    const { rounds, time } = this.flow;
    const all = rounds.at(time, x - 25, y - 25, x + 25, y + 25);
    return all.filter((r) => r.boat && r.boat !== "boxship");
  }
  /** One that somebody takes or runs into. Whoever steers it sails on, until somebody else has the wheel. */
  offRound(r: Rounder): Loose {
    const vehicle = vehicleOf(ON_ROUND[r.boat ?? ""] ?? "splashback");
    this.flow.rounds.leave(r);
    const from = `field:${r.id}`;
    this.stands.took?.(from, r.x, r.y);
    const car = this.free(vehicle, paintOf(r), r.dice, r.x, r.y, Math.atan2(r.dy, r.dx), from);
    [car.vx, car.vy] = [r.dx * r.v, r.dy * r.v];
    [car.aboard, car.driven, car.mates] = [[skipper(r.dice)], true, matesOn(vehicle, r.dice)];
    this.ships.sailsOn(car, r);
    return car;
  }
  /** A ferry that somebody takes the wheel of: it leaves its timetable. */
  offLine(n: number): Loose {
    return this.ships.offLine(n);
  }
  /** Whoever steers a boat steps onto the closest pier, or dives off it. And so does everybody in a car that fell in the water. */
  private overboard(car: Loose): Walker | null {
    const look = car.aboard.shift();
    car.driven = false;
    if (!look) return null;
    const { x, y, dry } = ashore(car, this.ground, () => true);
    if (dry) return this.flow.people.join(x, y, look);
    // Out of a car they come one after the other, and each swims another way.
    this.flash("plunge", x, y, SWIMS + (isBoat(car) ? car.dice : look.dice));
    return null;
  }
  /** Somebody takes a boat with people on deck: they all jump. */
  protected allJump(car: Loose) {
    if ((car.mates ?? 0) > 0) this.fallsIn(car, ALL_OFF);
  }

  /**
   * A boat is hit so hard that whoever is not at the wheel or in the cabin falls in the water, and swims off (feedback 302): some
   * of them, or all when it was hard. Off an open boat the skipper too. Only the owner's device says who.
   */
  protected fallsIn(car: Loose, hard: number) {
    const all = car.mates ?? 0;
    const deck = deckOf(car.vehicle);
    const stay = hard > FALLS_IN * 2 ? 0 : Math.floor(all / 2);
    const [c, s] = [Math.cos(car.dir), Math.sin(car.dir)];
    /** Over the closest side, so many metres along the boat. */
    const dives = (a: number, b: number) => {
      const out = Math.sign(b || (hard * 7) % 1 || 1) * (car.wide / 2 + 0.9);
      const [x, y] = [car.x + c * a - s * out, car.y + s * a + c * out];
      this.flash("plunge", x, y, SWIMS + Math.abs((car.dice * 91 + a + b) % 1));
    };
    for (let n = stay; n < all; n++) {
      const at = deck[n];
      if (at) dives(at.a, at.b);
    }
    car.mates = stay;
  }

  /** Tractors and forklifts that go round in a yard close by. */
  haulers(x: number, y: number): Hauler[] {
    const { works, time } = this.flow;
    return works.haulers(time, x - 22, y - 22, x + 22, y + 22);
  }
  outOfYard(h: Hauler): Loose {
    this.flow.works.taken.set(h.id, this.flow.time);
    const from = `yard:${h.id}`;
    this.stands.took?.(from, h.x, h.y);
    const v = vehicleOf(h.vehicle);
    const dir = Math.atan2(h.dy, h.dx);
    const car = this.free(v, colourOf(v, h.dice), h.dice, h.x, h.y, dir, from);
    [car.vx, car.vy, car.h] = [h.dx * h.v, h.dy * h.v, h.h];
    if (h.trailer?.load != null) hang(car, "container", Math.atan2(h.trailer.dy, h.trailer.dx));
    car.aboard = [lookOf(YARD_FOLK.checker, Math.floor(h.dice * 1e6))];
    return car;
  }

  /** The bodies of planes on the ground close by that come and go, and how fast they move. */
  planes(x: number, y: number): Box[] {
    return planesAt(this.flow.city, this.flow.time, [x - 40, y - 40, x + 40, y + 40])
      .filter((p) => p.z < 2)
      .map((p) => {
        const [long, wide] = p.small ? BODY_OF.small : BODY_OF.big;
        const [vx, vy] = [p.dx * p.v, p.dy * p.v];
        const dir = Math.atan2(p.dy, p.dx);
        return { x: p.x, y: p.y, dir, long, wide, vx, vy, spin: 0, mass: 0 };
      });
  }

  // --- Who sits in them ---

  /** How high the ground is for who gets out there, of a car that is `h` metres up: a highway, the deck of a ferry, or the street. */
  private floorBeside(x: number, y: number, h: number): number {
    const { highways } = this.flow;
    const holds = highways.carries(x, y, h) || this.ships.onFerry(x, y, h) !== null;
    return holds ? h : Math.min(0, h);
  }
  /** Somebody who gets out there, or falls out. On a ferry the closest street can be far away. */
  private joins(car: Loose, x: number, y: number, look: Look): Walker | null {
    const far = this.ships.onFerry(car.x, car.y, car.h) ? 4000 : 60;
    return this.flow.people.join(x, y, look, undefined, far);
  }

  /** The next one gets out and runs off: the driver on the left, everybody else on the right. */
  letOut(car: Loose, danger: boolean): Walker | null {
    if (isBoat(car) || fellIn(car)) return this.overboard(car);
    const { x: hx, y: hy } = this.closest(car.x, car.y)?.guest.hero ?? car;
    const driver = car.driven;
    const look = car.aboard.shift();
    if (!look) return null;
    car.driven = false;
    const walls = this.nearTo(car.x, car.y)?.wallsAt(car.h) ?? [];
    const [c, s] = [Math.cos(car.dir), Math.sin(car.dir)];
    const long = car.long > 9 ? car.long * 0.36 : driver ? 0.3 : -0.5;
    const first = driver ? -1 : car.long > 9 || car.aboard.length % 2 === 0 ? 1 : -1;
    for (const side of [first, -first]) {
      const off = side * (car.wide / 2 + 0.55);
      const [x, y] = [car.x + c * long - s * off, car.y + s * long + c * off];
      if (walls.some((w) => !w.bar && inBox(w, x, y, BODY))) continue;
      const w = this.joins(car, x, y, look);
      if (!w) return null;
      w.low = this.floorBeside(x, y, car.h);
      // Away from the door, and a bit away from whoever pulled them out.
      const far = Math.hypot(x - hx, y - hy) || 1;
      const [ax, ay] = [-s * side + ((x - hx) / far) * 0.4, c * side + ((y - hy) / far) * 0.4];
      const back = danger ? 0.5 * Math.sign(long || 1) : 0;
      const [ux, uy] = [ax + c * back, ay + s * back];
      const len = Math.hypot(ux, uy) || 1;
      this.flow.people.away(w, ux / len, uy / len, danger ? 2.6 : 0.7);
      // Its medics turn round again for whoever lies there.
      if (car.vehicle.name === "ambulance") this.flow.rescue.enlist(w, car);
      return w;
    }
    return null;
  }

  /**
   * Bullets go through a car (feedback 283). Whoever sits in their way is dead, and falls out of it. Of one gun every bullet can hit
   * another one. The steel of a tank stops them, and on a boat nobody sits.
   */
  shootsInto(car: Loose, lines: readonly Line[], by: Guest | null) {
    const { name } = car.vehicle;
    if (STEEL[name] || name === TRAMCAR || isBoat(car) || this.spares(car, by)) return;
    const own = this.police.unitOf(car);
    // Not the crew of a boat: see above.
    const unit = own && "shotAt" in own ? own : null;
    for (const line of lines) {
      // Once the driver is gone the first one of those who are left sits beside that seat.
      const first = car.driven || unit ? 0 : 1;
      const n = seatHit(car, first, car.aboard.length, line);
      const look = car.aboard[n];
      if (n < 0 || !look) continue;
      if (unit) unit.shotAt(n);
      else car.aboard.splice(n, 1);
      this.fallsOut(car, look, seatOf(car, first + n), line.way + car.dir, by, unit !== null);
      if (n === 0 && car.driven) {
        // It rolls on into whatever is there.
        [car.driven, car.wild] = [false, true];
        if (speedOf(car) > 1) car.by = by ?? car.by;
      }
      // The others do not wait for the next one.
      if (!unit) [car.scared, car.next] = [true, 0.35];
    }
  }
  /** The body of who sat there lands beside the car, on the side where they sat, with some of its speed. */
  private fallsOut(
    car: Loose,
    look: Look,
    seat: { a: number; b: number },
    way: number,
    by: Guest | null,
    duty: boolean,
  ) {
    const [c, s] = [Math.cos(car.dir), Math.sin(car.dir)];
    const [px, py] = [Math.cos(way), Math.sin(way)];
    // Off a bike they go the way of the bullet.
    const side = Math.sign(seat.b) || Math.sign(py * c - px * s) || 1;
    const walls = this.nearTo(car.x, car.y)?.wallsAt(car.h) ?? [];
    const spots = [side, -side].map((k) => {
      const off = k * (car.wide / 2 + 0.45);
      return { k, x: car.x + c * seat.a - s * off, y: car.y + s * seat.a + c * off };
    });
    const free = spots.find((o) => !walls.some((w) => !w.bar && inBox(w, o.x, o.y, BODY)));
    const { k, x, y } = free ?? (spots[0] as (typeof spots)[number]);
    const w = this.joins(car, x, y, look);
    if (!w) return;
    w.low = this.floorBeside(x, y, car.h);
    // An officer still counts as one in this moment.
    w.duty = duty;
    this.dolls.because(w, "shot");
    const [vx, vy] = [car.vx * 0.6 - s * k * 2.4 + px * 1.6, car.vy * 0.6 + c * k * 2.4 + py * 1.6];
    this.runDown(w, vx, vy, by, true);
    w.duty = false;
  }

  /** Everybody wants out of a car that was stolen, hit or burns, but nobody jumps while it drives. */
  private empties(car: Loose) {
    if (car.aboard.length === 0) return;
    const burns = car.scared || car.fuse !== Infinity;
    if (!burns && (this.ships.has(car) || this.passengers.has(car))) return;
    if (speedOf(car) > (burns ? 3 : 1.4)) return;
    car.next -= STEP;
    if (car.next > 0) return;
    // Some are too scared to move. But nobody stays in the water.
    if (burns && !fellIn(car) && car.aboard.length === 1 && car.dice < 0.3) return;
    this.letOut(car, burns);
    car.next = burns ? 0.3 : car.long > 9 ? 0.5 : 0.7;
  }

  /** Something here is about to explode. Whoever stands in traffic close by leaves the car and runs. */
  private flee(car: Loose) {
    const { flow } = this;
    flow.people.alarm(car.x, car.y, 13);
    car.next = 0.2;
    for (const b of [...flow.bodies]) {
      const far = Math.hypot(b.x - car.x, b.y - car.y, b.h - car.h);
      if (!b.vehicle || b.v > 2.5 || b.stop !== null || far > 12 || b.dice < 0.2) continue;
      const other = this.outOfTraffic(b);
      if (!other) continue;
      other.next = 0.2 + b.dice * 0.8;
      other.scared = true;
    }
  }

  /** Somebody gets in. Whoever drove it is pulled out, and the others get out when it stands still. */
  board(who: Guest, car: Loose) {
    const { police } = this;
    const jacked = car.driven && car.aboard.length > 0;
    // One that somebody stole before is nobody's any more.
    const theft = car.from !== "" && car.by === null;
    if (!police.stolen(car, who)) {
      const driver = car.driven ? this.letOut(car, false) : null;
      if (jacked) police.crime(who, "jacking", car.x, car.y, driver);
      else if (theft) police.crime(who, "theft", car.x, car.y);
    }
    car.driven = false;
    this.allJump(car);
    this.ships.letGo(car);
    [car.idle, car.wild, car.by] = [0, false, who];
    // Who sees that runs off, or stands and looks.
    this.flow.people.alarm(car.x, car.y, 7, 0, "blow");
  }
  /** A garage makes it as good as new, unless it is a wreck. */
  mend(car: Loose) {
    if (car.damage < 100 && this.loose.includes(car)) this.heal(car, 0);
  }
  /** Another colour. The police do not know it any more (row 122). */
  respray(car: Loose, colour: Rgb) {
    car.colour = colour;
    this.police.forgets(car);
  }
  /** Whether its lights are on, because the police are on their way to something in it. */
  hasSiren(car: Loose): boolean {
    return this.police.has(car) && this.police.unitOf(car)?.siren === true;
  }
  private heal(car: Loose, damage: number) {
    [car.damage, car.fuse, car.flat] = [damage, Infinity, false];
    car.mends++;
  }

  /** Whether somebody of the police or the army sits in it now. */
  crewed(car: Loose): boolean {
    return this.police.has(car);
  }

  // --- The police in the air ---

  /** Their helicopter, when there is one. */
  get flying(): Flying | null {
    return this.police.chopper.flying;
  }
  /** Whether something hangs over somebody, so nobody sees them from the air: a roof, a bridge or a tree. */
  covered({ near }: Guest, x: number, y: number, h: number): boolean {
    if (this.floors.covered(x, y, h)) return true;
    const under = (k: Kerb) => Math.hypot(k.x - x, k.y - y) < CROWN && Math.abs(k.h - h) < 2;
    return near.kerbs.some((k) => k.what === "tree" && under(k));
  }
  /** A bullet or a rocket hits the helicopter. */
  hitAir(much: number, by: Guest | null) {
    const { flying } = this;
    if (!flying || flying.falls) return;
    this.show({ kind: "glass", x: flying.x, y: flying.y, h: flying.h, size: 1 });
    this.police.chopper.hit(much, by);
  }
  /** A bullet out of the helicopter of the army comes down here (feedback 231). Whoever is on that spot feels it, player or not. */
  rains(x: number, y: number) {
    const near = (o: { x: number; y: number }) => Math.hypot(o.x - x, o.y - y) < TOUCH;
    const cars = new Set<Loose>();
    for (const g of this.guests) {
      const { hero } = g;
      if (g.shop !== 0 || g.away || g.gone || this.covered(g, x, y, hero.h)) continue;
      const car = carOf(hero);
      if (!car) {
        if (near(hero)) g.mugged(HURTS, 0, 0, "army");
      } else if (inBox(car, x, y, 0.2)) cars.add(car);
    }
    for (const car of cars) {
      car.damage = Math.min(100, car.damage + DENTS * (ARMOUR[car.vehicle.name] ?? 1));
      this.flash("glass", x, y);
    }
    for (const w of this.flow.people.walkers) {
      if (near(w) && !w.indoors && !isSoldier(w.kind.name)) this.punch(w, 50, 0, 0, null, true);
    }
  }

  // --- What the police put on the road ---

  /** A patrol car out of nowhere, where nobody looks. */
  patrolCar(x: number, y: number, dir: number): Loose {
    const vehicle = vehicleOf("patrol");
    return this.free(vehicle, colourOf(vehicle, 0.5), 0.5, x, y, dir);
  }
  /** Where every car of a player was a moment ago: it can go a few metres between two reports. */
  private readonly rolled = new WeakMap<Loose, { x: number; y: number }>();
  /** Whoever drives over spikes has flat tyres. The police know where they lie. */
  protected spikes() {
    for (const { hero } of this.guests) {
      const { car } = hero;
      if (!car) continue;
      const from = this.rolled.get(car) ?? { x: car.x, y: car.y };
      this.rolled.set(car, { x: car.x, y: car.y });
      if (car.flat || Math.abs(car.h) > 0.5 || !this.strips.some((o) => crosses(o, from, car))) {
        continue;
      }
      if (isTank(car) || holdsSpikes(this.tuneOf(car))) continue;
      car.flat = true;
      this.show({ kind: "shatter", x: car.x, y: car.y, h: 0, vx: 0, vy: 0, made: "metal" });
    }
  }

  // --- What a hook or a fork takes ---

  /** What a hook or a fork finds at a spot, `h` metres up: it comes loose there. */
  liftable(x: number, y: number, h: number): Loose | null {
    for (const k of this.nearTo(x, y)?.kerbs ?? []) {
      if (Math.abs(k.x - x) + Math.abs(k.y - y) > 16) continue;
      if (k.what === "car") {
        const v = this.stands.vehicleAt(k);
        if (inBox(boxOfKerb(k, v), x, y, 0.3) && touches(k.h + v.high, h)) return this.unpark(k);
      } else if (k.box) {
        const pile = vehicleOf(`steelbox${k.box}`);
        if (inBox(boxOfKerb(k, pile), x, y, 0.3) && touches(pile.high, h)) return this.unstack(k);
      }
    }
    if (h > 4) return null;
    for (const b of this.flow.bodies) {
      if (!b.vehicle || b.kind === "tram" || Math.abs(b.x - x) + Math.abs(b.y - y) > 16) continue;
      if (b.h > 1) continue;
      if (boxesOf(b).some((box) => inBox(box, x, y, 0.3))) return this.outOfTraffic(b);
    }
    return null;
  }
  /** Containers that stood still until now. What lies below the top one stays behind. */
  unstack(k: Kerb): Loose {
    this.stands.take(k.key, k.x, k.y);
    const levels = k.box ?? 1;
    const dir = Math.atan2(k.dy, k.dx);
    const add = (n: number, paint: number, from: string) => {
      const look = boxPaint(k.dice, paint);
      const box = this.free(vehicleOf(`steelbox${n}`), look, k.dice, k.x, k.y, dir, from);
      box.driven = false;
      return box;
    };
    if (levels > 1) add(levels - 1, 1, `${k.key}:rest`);
    const top = add(1, levels, k.key);
    top.h = (levels - 1) * 2.6;
    return top;
  }

  /** Something heavy that comes down on whatever is below it. */
  protected crush(car: Loose, hard: number) {
    const box = { ...car, long: car.long + 0.4, wide: car.wide + 0.4 };
    for (const w of this.flow.people.walkers) {
      if (!inBox(box, w.x, w.y, 0.2) || Math.abs(w.low - car.h) > APART) continue;
      const [dx, dy] = [w.x - car.x, w.y - car.y];
      const far = Math.hypot(dx, dy) || 1;
      this.flow.people.hit(w, (dx / far) * 12, (dy / far) * 12);
      this.splash(w.x, w.y, dx, dy, w.low);
    }
    for (const b of [...this.flow.bodies]) {
      if (Math.abs(b.h - car.h) > 4) continue;
      if (b.vehicle && b.kind !== "tram" && boxesOf(b).some((o) => overlap(box, o))) {
        this.outOfTraffic(b);
      }
    }
    for (const k of this.nearTo(car.x, car.y)?.kerbs ?? []) {
      if (!inBox(box, k.x, k.y, 0.5)) continue;
      if (k.what === "car") this.unpark(k);
      else if (k.what === "loose") this.smash(k, 1, 1);
    }
    for (const o of this.loose) {
      if (o === car || Math.abs(o.h - car.h) > 4 || !overlap(box, o)) continue;
      // Whoever dropped it did that, and what follows from it.
      if (!this.driverOf(o)) o.by = car.by ?? o.by;
      o.damage = Math.min(100, o.damage + (hard * car.mass) / (o.mass * 0.35 + 400));
    }
    for (const g of this.guests) {
      const { hero } = g;
      if (!carOf(hero) && !g.away && inBox(box, hero.x, hero.y, 0.3)) g.struck(car, 6, 3);
      const spot = g.focus();
      const close = 1 - Math.min(1, Math.hypot(spot.x - car.x, spot.y - car.y) / 60);
      g.shake = Math.max(g.shake, Math.min(0.6, (hard * car.mass * close) / 90000));
    }
    this.flash("glass", car.x, car.y);
    this.flow.people.alarm(car.x, car.y, 14, 0, "blow");
  }

  // --- Trailers ---

  /** Leaves the trailer behind. Only when it stands still. */
  uncouple(car: Loose): boolean {
    if (!car.trailer || speedOf(car) > 2) return false;
    const { dice, trailer } = car;
    this.trailers.push({ ...trailer, id: this.number(), vx: 0, vy: 0, spin: 0, dice, near: true });
    car.trailer = null;
    return true;
  }
  /** Something was put on its trailer, or taken off: then another kind hangs there, on the same spot. `dice`: how it looks. */
  hangs(car: Loose, kind: TrailerName, dice = car.dice) {
    hang(car, kind, car.trailer?.dir ?? car.dir);
    car.dice = dice;
  }
  /** Backs onto a trailer that stands there. */
  couple(car: Loose) {
    if (car.trailer || car.vehicle !== TOW) return;
    for (const t of this.trailers) {
      const far = Math.hypot(
        car.x - Math.cos(car.dir) * HITCH.behind - t.x - Math.cos(t.dir) * HITCH.middle,
        car.y - Math.sin(car.dir) * HITCH.behind - t.y - Math.sin(t.dir) * HITCH.middle,
      );
      if (far > 3) t.near = false;
      if (t.near || !couples(car, t)) continue;
      this.trailers.splice(this.trailers.indexOf(t), 1);
      hang(car, t.kind, t.dir);
      return;
    }
  }
  /** The bare back of a lorry fits under the front of a trailer. */
  private fits(car: Loose, t: Dropped): boolean {
    if (car.trailer || car.vehicle !== TOW) return false;
    const [dx, dy] = [car.x - t.x, car.y - t.y];
    const side = Math.abs(dy * Math.cos(t.dir) - dx * Math.sin(t.dir));
    return Math.abs(turnTo(car.dir, t.dir)) < 0.7 && side < 1.6;
  }

  // --- Every step ---

  /** Before anybody moves: the clock, and the ramps they can drive up. */
  begin() {
    this.now += STEP;
    this.waves();
    this.spills.begin();
    this.ships.begin();
    const ramps = this.guests.flatMap(({ hero }) => this.rampsNear(hero.x, hero.y));
    this.floors.ramps = [...ramps, ...this.ships.floors];
  }
  /** Those that went over the water in this step by what somebody wants, or by how fast they went. */
  private readonly sailed = new Set<object>();
  /** The sea, and what every boat leaves behind on it. */
  private waves() {
    const { sea, sailed, flow } = this;
    const near = (x: number, y: number, far: number) => (this.closest(x, y)?.far ?? far) < far;
    const boats = this.loose.filter(isBoat);
    const rounds = () =>
      this.guests.flatMap((g) => {
        const { x, y } = g.focus();
        return flow.rounds.at(flow.time, x - AWASH, y - AWASH, x + AWASH, y + AWASH);
      });
    const ferries = flow.ferries.all(this.ships.clock ?? flow.time);
    sea.step(flow.time, boats, near, rounds, (car) => sailed.has(car), ferries);
    sailed.clear();
  }
  /** After everybody moved: one step of `STEP` seconds for everything else. */
  step() {
    this.trade();
    this.supplies.step();
    this.shells.step(true);
    this.goesAdrift();
    this.spills.step();
    this.fall();
    this.spread.step(STEP);
    this.blows.step();
    this.paysOut();
    this.drivers.step(STEP);
    this.casinos.step();
    this.callers.step();
    this.holdups.step(STEP);
    this.burglaries.step(STEP);
    this.jobs.step();
    this.races.step();
    for (const c of [...this.loose]) {
      // On a hook it hangs straight, and out of the water.
      if (this.isHeld(c)) {
        c.heft = null;
        this.depths.lifts(c);
      } else if (this.depths.step(c)) continue;
      else if (this.police.has(c)) this.manned(c, this.police.unitOf(c)?.wish ?? HANDS_OFF);
      else if (this.drivers.has(c)) this.manned(c, this.drivers.wishOf(c));
      else if (this.jobs.has(c)) this.manned(c, this.jobs.wishOf(c));
      else if (this.races.has(c)) this.manned(c, this.races.wishOf(c));
      else if (this.ships.has(c)) this.manned(c, this.ships.wishOf(c));
      else if (!this.driverOf(c) || this.reels(c)) this.roll(c);
    }
    this.ships.step(STEP);
    this.spikes();
    this.police.fly(STEP);
    for (const t of this.trailers) if (t.sunk === undefined) this.slide(t, 5);
    this.depths.drags();
    for (const c of [...this.loose]) {
      this.burn(c);
      const has = this.police.has(c) || this.drivers.has(c) || this.jobs.has(c);
      if (!has && !this.races.has(c)) this.empties(c);
      // Whoever plays feels it on their own page.
      if (Math.abs(c.h) > ON_STREET && !this.driverOf(c)) this.rammed(c);
    }
    this.blaze();
    this.dirty();
    for (let i = this.effects.length - 1; i >= 0; i--) {
      const e = this.effects[i] as Effect;
      if (this.now - e.since > lastsFor(e)) this.effects.splice(i, 1);
    }
    this.tell();
  }

  /** Somebody who does not play is at the wheel: an officer, or whoever drives on. It drives as that of a player does. */
  private manned(car: Loose, wish: Steering) {
    const { damage } = car;
    if (isBoat(car)) {
      car.idle = 0;
      this.sails(car, wish);
      const knows = this.police.has(car) || this.races.has(car);
      if (knows) car.damage = damage + (car.damage - damage) * 0.25;
      return;
    }
    const under = this.ground.at(car.x, car.y, car.h < -APART, car.h);
    car.idle = 0;
    const from = { x: car.x, y: car.y };
    const go = () => drive(car, wish, under.grip * this.grip, under.drag);
    if (hasHeft(car)) this.heave(car, go);
    else {
      if (this.floors.flies(car)) this.slide(car, 0);
      else go();
      this.land(car, from.x, from.y);
    }
    // They know how to drive: what they run into themselves costs them less.
    this.crash(car);
    car.damage = damage + (car.damage - damage) * 0.25;
  }

  /** Every ramp close by. Those on trucks move. */
  private rampsNear(x: number, y: number): Ramp[] {
    const out = this.stands.heaps.filter((r) => Math.abs(r.x - x) + Math.abs(r.y - y) < 60);
    for (const b of this.flow.bodies) {
      if (b.vehicle?.name !== "ramptruck" || Math.abs(b.x - x) + Math.abs(b.y - y) > 60) continue;
      out.push({ x: b.x, y: b.y, dx: b.dx, dy: b.dy, ...TRUCK_RAMP });
    }
    for (const c of this.loose) {
      if (c.vehicle.name !== "ramptruck") continue;
      out.push({ x: c.x, y: c.y, dx: Math.cos(c.dir), dy: Math.sin(c.dir), ...TRUCK_RAMP });
    }
    return out;
  }

  /** Blood under who lies there, and on the wheels that drive through it. */
  protected dirty() {
    const { mess, flow } = this;
    mess.step(STEP);
    this.dolls.step();
    this.strays.step(STEP, this.now, (s, dt) => glide(this, this.nearTo(s.x, s.y), s, s.h, dt));
    for (const w of flow.people.walkers) {
      mess.floor = w.low;
      if (w.state === "lie") {
        const { x, y, size } = this.dolls.pool(w) ?? { x: w.x, y: w.y, size: w.hurt ? 1.1 : 0.3 };
        mess.rests(w, x, y, size);
      } else if (w.state !== "fly") mess.gotUp(w);
    }
    if (mess.stains.length === 0) return;
    for (const c of this.loose) {
      const v = speedOf(c);
      mess.floor = c.h;
      if (v > 1) mess.tread(c, c.x, c.y, c.vx / v, c.vy / v, c.long, c.wide / 2 - 0.25);
    }
    mess.floor = 0;
    for (const b of flow.bodies) {
      if (b.v <= 1 || b.h >= 1 || (this.closest(b.x, b.y)?.far ?? Infinity) > 50) continue;
      mess.tread(b, b.x, b.y, b.dx, b.dy, b.long, b.wide / 2 - 0.25);
    }
  }

  private readonly shadows = new WeakMap<Guest, Body>();
  /** Lets the traffic and the people see what they have to stay away from. */
  private tell() {
    const { flow } = this;
    const list: Flow["others"] = [];
    const put = (b: Box, who: Body, h = 0) => {
      const r = b.wide / 2;
      const [c, s] = [Math.cos(b.dir), Math.sin(b.dir)];
      const parts = Math.max(1, Math.ceil((b.long - 2 * r) / 1.8));
      for (let k = 0; k <= parts; k++) {
        const a = -b.long / 2 + r + ((b.long - 2 * r) * k) / parts;
        list.push({ x: b.x + c * a, y: b.y + s * a, r, who, h });
      }
    };
    const { highways } = flow;
    for (const c of this.loose) {
      // On a ramp or down in a storm drain nobody on the street minds them.
      const high = Math.abs(c.h) > 0.25;
      if (high && !highways.carries(c.x, c.y, c.h) && !this.ships.ferryUnder(c)) continue;
      const driver = this.driverOf(c);
      const who = driver ? this.shadowOf(driver) : new Body(-2e9, "car", c.long, c.wide, 0);
      const v = speedOf(c);
      [who.v, who.loose, who.horns] = [v, c, driver?.horn === true];
      [who.dx, who.dy] = v > 1 ? [c.vx / v, c.vy / v] : [Math.cos(c.dir), Math.sin(c.dir)];
      put(c, who, c.h);
      if (c.trailer) put(c.trailer, who, c.h);
    }
    for (const t of this.trailers) put(t, new Body(-2e9, "car", t.long, t.wide, 0));
    for (const { hero, away } of this.guests) {
      // Drivers brake for them, but no harder than a car can. In the air nobody can do a thing.
      const stands =
        Math.abs(hero.h) < 0.25 ||
        highways.carries(hero.x, hero.y, hero.h) ||
        this.ships.ferryUnder(hero) !== null;
      if (carOf(hero) || away || hero.z > 0 || !stands) continue;
      const who = new Body(-2e9, "car", 0.7, 0.7, 0);
      [who.dx, who.dy, who.v] = [hero.dx, hero.dy, Math.min(4, hero.v)];
      list.push({ x: hero.x, y: hero.y, r: 0.4, who, h: hero.h });
    }
    flow.others = list;
  }
  /** The same one every step, so who waits for them knows them again. */
  private shadowOf(g: Guest): Body {
    let own = this.shadows.get(g);
    if (!own) {
      own = new Body(-1e9, "car", 4.5, 1.9, 0);
      this.shadows.set(g, own);
    }
    return own;
  }

  // --- Driving into things ---

  /** Follows the ground, falls and comes down. The springs take most of a landing. */
  land(car: Loose, fx: number, fy: number) {
    const hard = this.floors.settle(car, fx, fy);
    if (car.trailer) Object.assign(car.trailer, { h: car.h });
    this.landed(car, hard);
  }
  /**
   * One step of a car that has weight: over the ground as `go` says, and otherwise through the air or over its
   * roof. `steers`: which way whoever sits in it rolls it back.
   */
  heave(car: Loose, go: () => void, steers = 0) {
    const f = car.heft ?? giveHeft(car);
    const { landed, hit } = heave(car, f, (x, y, h) => this.floors.at(x, y, h), go, steers);
    this.landed(car, landed);
    if (hit < 3) return;
    // Its roof, its side or a bumper on the street.
    const driver = this.driverOf(car);
    driver?.bumped(hit);
    car.damage = Math.min(100, car.damage + harm(hit * 0.8, car.mass, 0) * 0.5);
    if (driver) driver.shake = Math.max(driver.shake, Math.min(0.5, hit * 0.05));
    if (hit > 5) this.flash("glass", car.x, car.y);
    this.grinds(car);
  }
  /** Sparks where it scrapes. Only for who looks. */
  protected grinds(car: Loose) {
    this.mess.ping(car.x, car.y, car.h);
    this.mess.noise("scrape", car.x, car.y, 1, car.h);
  }
  private landed(car: Loose, hard: number) {
    if (hard < 5) return;
    const driver = this.driverOf(car);
    if (hard > 6 && !driver) this.crush(car, hard);
    // From as high as a crane nothing drives on.
    const deep = hard > 9 ? (hard - 9) ** 1.5 * 5 : 0;
    car.damage = Math.min(100, car.damage + harm(hard * 0.8, car.mass, 0) * 0.5 + deep);
    if (driver) driver.shake = Math.max(driver.shake, Math.min(0.5, hard * 0.03));
  }

  /** Where the trains are, for who is on the tracks of the railway. */
  trains: Trains | null = null;
  /** A train that runs into a car: how hard, or 0. */
  rammed(car: Loose): number {
    const hard = this.trains ? takesAlong(this.trains, car, this.flow.time) : 0;
    if (hard > 4) this.flash("glass", car.x, car.y);
    return hard;
  }

  /** Everything one moving car runs into. */
  crash(car: Loose) {
    const driver = this.driverOf(car);
    const near = driver?.near ?? this.nearTo(car.x, car.y);
    if (!near) return;
    const v = speedOf(car);
    const floats = isBoat(car);
    const hurt = (hard: number, other: number) => {
      // Up in a truck you hardly feel a car that you push aside.
      const heavy = car.mass > 5000 && other > 0;
      driver?.bumped(heavy ? hard * Math.min(1, (2 * other) / (car.mass + other)) : hard);
      if (hard < 2) return;
      // A house does less to a tank than to anything else.
      const tough = isTank(car) ? 0.2 : 1;
      const much = floats && other > 0 ? harmAfloat : harm;
      car.damage = Math.min(100, car.damage + much(hard, car.mass, other) * tough);
      if (driver) driver.shake = Math.min(0.35, driver.shake + hard * 0.018);
      if (hard > 6) this.flash("glass", car.x, car.y);
    };
    if (!floats) this.breakIn(car, near, driver);
    for (const w of near.wallsAt(car.h)) {
      if (w.bar && car.vehicle.high < 2.75) continue;
      if (w.low && this.over(car, w, driver)) continue;
      // Of an open building that is a panel: see `ram`.
      if (w.piece) continue;
      const { vx, vy } = car;
      const hard = collide(car, w);
      hurt(hard, 0);
      if (hard > 4 && driver?.cracks) {
        // Whichever end of it hits the shop window.
        const end = (Math.sign(vx * Math.cos(car.dir) + vy * Math.sin(car.dir)) * car.long) / 2;
        const [ex, ey] = [car.x + Math.cos(car.dir) * end, car.y + Math.sin(car.dir) * end];
        driver.cracks(ex, ey, 1.3, vx * 0.5, vy * 0.5);
      }
      crashTips(car, car.vx - vx, car.vy - vy);
      if (car.trailer) hurt(collideTrailer(car, w) * 0.5, 0);
    }
    for (const c of near.carts) {
      if (v < 2 || !inBox(car, c.x, c.y, 0.9)) continue;
      // Lunch is over.
      this.trample(c, car.vx, car.vy, driver);
      if (driver) driver.shake = Math.min(0.35, driver.shake + 0.12);
      const keep = car.mass > 5000 ? 0.97 : 0.85;
      [car.vx, car.vy] = [car.vx * keep, car.vy * keep];
    }
    for (const k of near.kerbs) {
      if (Math.abs(k.x - car.x) + Math.abs(k.y - car.y) > car.long + 7) continue;
      if (Math.abs(k.h - car.h) > APART) continue;
      if (k.what === "car") {
        const probe = { ...car };
        if (collide(probe, boxOfKerb(k, this.stands.vehicleAt(k))) === 0) continue;
        this.meet(car, this.unpark(k), hurt);
        continue;
      }
      // A block is one of the walls.
      if (k.what === "block") continue;
      if (!inBox(car, k.x, k.y, k.what === "tree" ? 0.3 : 0.15)) continue;
      if (k.what === "tree") {
        const still = { dir: 0, vx: 0, vy: 0, spin: 0, mass: 0 };
        hurt(collide(car, { x: k.x, y: k.y, long: 0.7, wide: 0.7, ...still }), 0);
      } else if (v > 2) {
        // It breaks, and costs a bit of speed. A lamp falls over.
        this.smash(k, car.vx, car.vy, driver);
        const keep = car.mass > 5000 ? 0.985 : 0.93;
        [car.vx, car.vy] = [car.vx * keep, car.vy * keep];
      }
    }
    if (!floats) this.ram(car, near, driver, hurt);
    for (const o of [...this.loose]) {
      if (o !== car && !this.isHeld(o)) this.meet(car, o, hurt);
    }
    for (const r of this.haulers(car.x, car.y)) {
      if (Math.abs(r.h - car.h) > APART) continue;
      if (boxesOfHauler(r).some((b) => collide({ ...car }, b) > 0)) this.outOfYard(r);
    }
    for (const b of [...this.flow.bodies]) {
      // Over it or under it nothing touches.
      if (Math.abs(b.h - car.h) > APART) continue;
      if (Math.abs(b.x - car.x) + Math.abs(b.y - car.y) > (b.long + car.long) * 0.8 + 4) continue;
      if (onRampOf(b, car.x, car.y, car.h)) continue;
      const boxes = boxesOf(b);
      const hits = boxes.some((box) => {
        const own = { ...car };
        return collide(own, { ...box }) > 0 || (own.x !== car.x && b.kind !== "tram");
      });
      if (!hits) continue;
      if (b.kind === "tram") {
        // A tram does not give way: it pushes you along.
        let most = 0;
        for (const box of boxes) {
          const hard = collide(car, { ...box, mass: 0 });
          hurt(hard, 0);
          most = Math.max(most, hard);
        }
        this.batter(b, harm(most, TRAM_TOUGH, car.mass), driver ?? car.by, car.x, car.y);
        continue;
      }
      const other = this.outOfTraffic(b);
      if (other) this.meet(car, other, hurt);
    }
    // What follows is all at street level.
    if (Math.abs(car.h) > APART) return;
    for (const r of this.tractors(car.x, car.y)) {
      if (collide({ ...car }, boxOfTractor(r)) > 0) this.offField(r);
    }
    for (const p of this.planes(car.x, car.y)) hurt(collide(car, p), 0);
    for (const t of this.trailers) {
      if (this.fits(car, t)) continue;
      hurt(collide(car, t), t.mass);
      if (car.trailer) collideTrailer(car, t);
    }
    if (v < 3) return;
    for (const w of this.flow.people.walkers) {
      if (Math.abs(w.x - car.x) + Math.abs(w.y - car.y) > car.long + 2) continue;
      // On the deck of a ship, for one.
      if (Math.abs(w.low - car.h) > APART) continue;
      const boxes = car.trailer ? [car, car.trailer] : [car];
      if (!boxes.some((b) => inBox(b, w.x, w.y, 0.3))) continue;
      // Officers know where the others drive, and step aside.
      if (w.duty && this.police.has(car)) continue;
      if (!this.runDown(w, car.vx, car.vy, driver ?? car.by)) continue;
      const keep = car.mass / (car.mass + 75);
      [car.vx, car.vy] = [car.vx * keep, car.vy * keep];
    }
  }

  /**
   * Somebody on foot is hit by a car, or knocked out. True when it counts, and then it pays. `blow`: it was no
   * car, and whether they need an ambulance.
   */
  runDown(w: Walker, vx: number, vy: number, by: Guest | null, blow: boolean | null = null) {
    const stood = w.state !== "fly" && w.state !== "lie";
    const counts = this.flow.people.hit(w, vx, vy, false, blow);
    if (stood && w.state === "fly") {
      this.splash(w.x, w.y, vx, vy, w.low);
      this.wrongs(by, w);
    }
    const dead = w.hurt ? { who: w.kind.name } : {};
    if (counts) this.harms(by, { what: "person", much: PERSON, ...dead }, w.x, w.y);
    return counts;
  }
  /** Somebody hurt this one, and the police may see that or hear of it. */
  private wrongs(by: Guest | null, w: Walker) {
    const officer = w.duty && !w.hired;
    if (officer && w.hurt) this.police.enraged(by);
    else if (officer) this.police.provoked(by);
    else this.police.crime(by, "blow", w.x, w.y, w);
  }
  /** Something else knocks somebody on foot over. True when they fell. */
  knockDown(w: Walker, vx: number, vy: number, soft: boolean): boolean {
    const before = w.state;
    this.flow.people.hit(w, vx, vy, soft);
    if (w.state === before) return false;
    // Who gets up again still feels it, so less is needed for the next time.
    [w.bruises, w.struck] = [Math.min(90, w.bruises + Math.hypot(vx, vy) * 8), this.now];
    this.splash(w.x, w.y, vx, vy, w.low);
    return true;
  }
  /** A blow or a bullet, `much` of the 100 somebody can take. True when they go down. */
  punch(w: Walker, much: number, vx: number, vy: number, by: Guest | null, hurts: boolean) {
    if (w.state === "fly" || w.state === "lie") return false;
    // Who was left alone for a while has forgotten the last one.
    if (this.now - w.struck > FORGETS) w.bruises = 0;
    [w.bruises, w.struck] = [w.bruises + much * paddingOf(w.kind.name), this.now];
    if (by) w.foe = by;
    if (w.bruises >= 100) {
      w.bruises = 0;
      // Nobody gets up by themselves from a second time in a row (feedback 171).
      const again = this.now - w.floored < IN_A_ROW;
      w.floored = this.now;
      this.runDown(w, vx, vy, by, hurts || again);
      return true;
    }
    const v = Math.hypot(vx, vy) || 1;
    this.flow.people.stagger(w, vx / v, vy / v, DAZED);
    this.nick(w.x, w.y, vx, vy, w.low);
    this.wrongs(by, w);
    return false;
  }
  /** A driver who got out goes for the car that hit theirs (feedback 205). A knife goes into a tyre. */
  private bashes(w: Walker, car: Loose, tool: Tool) {
    // They want to make a point, not to blow it up.
    if (car.damage < BASHED) car.damage = Math.min(BASHED, car.damage + (BASHES[tool] ?? 0));
    if (tool === "knife" && !isTank(car)) car.flat = true;
    const { x, y } = sideOf(w, car);
    this.flash(tool === "bat" ? "glass" : "shout", x, y);
  }
  /** Somebody on the street hits back, with whatever they have on them. */
  private mugs(w: Walker, foe: Guest) {
    const tool = toolOf(w.look);
    const { hurts, push, aims, reach } = BRAWLS[tool];
    const { sitsIn } = foe;
    const how = shooterOf(w.kind.name);
    if (sitsIn) {
      if (aims === undefined) this.bashes(w, sitsIn, tool);
      else this.shootsAt({ x: w.x, y: w.y, h: w.low }, foe, aims, how);
      return;
    }
    if (aims === undefined) {
      foe.mugged(hurts, w.dx * push, w.dy * push, how);
      return;
    }
    // Not everybody who has a gun can shoot.
    const [a, b] = [this.dice(), this.dice()];
    const off = a < aims ? 0 : (b < 0.5 ? -1 : 1) * (0.12 + b * 0.3);
    const dir = Math.atan2(w.dy, w.dx) + off;
    // From the end of the gun, or it would stop in whoever holds it.
    const at = { x: w.x + Math.cos(dir) * 0.6, y: w.y + Math.sin(dir) * 0.6, h: w.low, dir };
    const around = { near: foe.near, flow: this.flow, loose: this.loose, town: this };
    const { friend } = trace(around, at, reach + 4, [foe.hero]);
    const arm = numberOfArm(tool === "shotgun" ? tool : "pistol");
    this.crack({ x: w.x, y: w.y, h: w.low, dir }, arm);
    this.bang(w.x, w.y);
    if (friend) foe.mugged(hurts, Math.cos(dir) * push, Math.sin(dir) * push, how);
  }
  /**
   * One of the police shoots at somebody who plays, or at the car they sit in. `aims`: how likely it hits who stands still
   * close by. `how`: who shoots. `own`: the car it comes out of. `floor`: the shop both of them are in. `gun`: what with.
   */
  shootsAt(
    from: Omit<Muzzle, "dir">,
    at: Guest,
    aims: number,
    how: End,
    { own = null, floor = null, into = null, gun = OFFICER }: Shot = {},
  ) {
    const { x, y, h } = from;
    const { hero, near } = at;
    // Whoever steers a container ship stands on its deck, for everybody to see.
    const sits = carOf(hero);
    const car = sits && isShip(sits) ? null : sits;
    const goal = car ?? hero;
    const far = Math.hypot(goal.x - x, goal.y - y);
    const chance = chanceOf(aims * gun.aims, far, car ? speedOf(car) : hero.v, car !== null, gun);
    const [a, b] = [this.dice(), this.dice()];
    // Past them, by half their width or more: a car is wider than somebody on foot.
    const wide = (car ? 2.4 : 0.8) + b * 1.8;
    const off = a < chance ? 0 : (b < 0.5 ? -1 : 1) * Math.atan2(wide, Math.max(2, far));
    const dir = Math.atan2(goal.y - y, goal.x - x) + off;
    const [c, s] = [Math.cos(dir), Math.sin(dir)];
    this.crack({ x, y, h, dir }, numberOfArm(gun.arm), floor?.id);
    if (!floor) this.bang(x, y);
    if (off !== 0) return;
    const room = floor ?? into;
    if (room) {
      if (room.clear(from, hero)) at.mugged(gun.hurts, c * gun.push, s * gun.push, how);
      return;
    }
    const around = { near, flow: this.flow, loose: this.loose, town: this };
    const muzzle = { x: x + c * 0.6, y: y + s * 0.6, h, dir };
    const stop = trace(around, muzzle, far + 4, car ? [] : [hero], own);
    if (stop.friend) at.mugged(gun.hurts, c * gun.push, s * gun.push, how);
    if (!car) return;
    // Only when nothing else was in the way.
    const door = boxAhead(car, muzzle.x, muzzle.y, c, s);
    if (door === null || stop.far < door - 0.1 || car.damage >= 100) return;
    car.damage = Math.min(100, car.damage + gun.car * (ARMOUR[car.vehicle.name] ?? 1));
    this.flash("glass", car.x, car.y);
    // Whoever just sits there gets it through the window. Of a long shot there are no pieces of glass left to do that.
    const window = door < GUN.window && !isTank(car);
    if (speedOf(car) < CREEPS && window) at.mugged(gun.hurts, 0, 0, how);
  }
  /** Somebody who does not play shoots. Everybody has to see that. `shop`: in there, or 0 for the street. */
  protected crack(from: Muzzle, arm: number, shop = 0) {
    for (const g of this.guests) g.glimpse(from, arm, shop);
  }
  private thrown = 0;
  /** The clock is in it, or every game would begin with the same row of misses. */
  private dice(): number {
    return unit(hash(this.thrown++, Math.round(this.now / STEP), 5, 211));
  }
  /** Round the cars between somebody angry and who they are after. */
  private detour(w: Walker, to: { x: number; y: number }, but: object | null) {
    return this.wayRound(w, to, (w.foe as Guest | null)?.near ?? null, but);
  }
  /** The first spot on the way round the cars that stand between somebody and where they go. Null: there are none. */
  wayRound(
    w: Walker,
    to: { x: number; y: number },
    near: Nearby | null,
    but: object | null = null,
  ): { x: number; y: number } | null {
    if (!near) return null;
    const close = (b: { x: number; y: number }) => Math.abs(b.x - w.x) + Math.abs(b.y - w.y) < 24;
    const level = this.loose.filter((c) => c !== but && Math.abs(c.h - w.low) < 1);
    const boxes: Box[] = level.flatMap((c) => (c.trailer ? [c, c.trailer] : [c])).filter(close);
    for (const k of near.kerbs) {
      if (k.what === "car" && close(k)) boxes.push(boxOfKerb(k, this.stands.vehicleAt(k)));
    }
    const walls = near.wallsAt(w.low);
    return detour(w, to, boxes, BODY, (x, y) => !walls.some((b) => inBox(b, x, y, BODY * 0.8)));
  }
  /** Out of the walls and the cars round who they are after. */
  private keepOut(w: Walker) {
    const { near } = (w.foe as Guest | null) ?? {};
    if (!near) return;
    let [x, y] = [w.x, w.y];
    for (const b of near.wallsAt(w.low)) [x, y] = pushOut(b, x, y, BODY);
    for (const k of near.kerbs) {
      if (k.what !== "car" || Math.abs(k.x - x) + Math.abs(k.y - y) > 9) continue;
      [x, y] = pushOut(boxOfKerb(k, this.stands.vehicleAt(k)), x, y, BODY);
    }
    for (const c of this.loose) {
      if (Math.abs(c.h - w.low) < 1) [x, y] = pushOut(c, x, y, BODY);
    }
    [w.x, w.y] = [x, y];
  }
  /** A blow lands on somebody who stays up: they shout, flinch and bleed a little. */
  nick(x: number, y: number, vx: number, vy: number, h: number) {
    this.flash("shout", x, y);
    this.show({ kind: "nick", x, y, h, vx, vy });
  }
  /** Somebody beats a car. Enough of it and it burns. */
  dent(car: Loose, much: number, vx: number, vy: number, by: Guest | null) {
    if (this.spares(car, by)) return;
    if (this.police.owns(car)) this.police.provoked(by, car);
    // It rocks a bit.
    const push = Math.min(0.2, 90 / car.mass);
    [car.vx, car.vy] = [car.vx + vx * push, car.vy + vy * push];
    car.damage = Math.min(100, car.damage + much * (ARMOUR[car.vehicle.name] ?? 1));
    car.by = by;
    if (much >= 3) this.flash("glass", car.x, car.y);
    // A fist on the bonnet is a nudge, and a bat is not.
    if (by) this.drivers.upset(car, by, much, by.shoots === true);
  }
  private banged = Number.NEGATIVE_INFINITY;
  /** Where the last shot was, and when. */
  lastBang: { x: number; y: number; at: number } | null = null;
  /** Somebody shoots here. Whoever hears it runs. `by`: who plays and did that, also out of the window of a shop. */
  bang(x: number, y: number, by: Guest | null = null) {
    if (by && by.shop !== 0) this.police.bares(by);
    this.police.crime(by, "shots", x, y);
    if (by) this.callers.loud(by, 0, x, y);
    this.lastBang = { x, y, at: this.now };
    // A whole burst is one fright.
    if (this.now - this.banged < 0.25) return;
    this.banged = this.now;
    this.flow.people.alarm(x, y, LOUD, PANIC, "shot", by);
  }
  /** Sends off a rocket or a burning bottle, `far` metres. `out`: from the window on, out of the shop they are in. */
  launch(by: Guest, arm: number, from: Muzzle, far: number, out = false) {
    this.shells.launch(by, arm, from, far, by.near, out ? 0 : by.shop, carOf(by.hero));
  }
  /** The army does that, at somebody who plays. `own`: the tank it comes out of. Every page has to see it. */
  bombards(at: Guest, arm: number, from: Muzzle, far: number, own: Loose | null = null) {
    this.shells.launch(PATROL, arm, from, far, at.near, 0, own);
    this.bang(from.x, from.y);
  }

  // --- In a shop, on a floor of a mall, in a hotel ---

  /** What people in shops took already, and when somebody was paid for them last. By the shop and their number. */
  private readonly brawls = new Map<
    string,
    { bruises: number; struck: number; paid: number; floored: number; until: number }
  >();
  /** Whether this one in that shop still lies there. */
  isFloored(shop: number, n: number): boolean {
    return (this.brawls.get(`${shop}:${n}`)?.until ?? Number.NEGATIVE_INFINITY) > this.now;
  }
  /**
   * Counts a blow on somebody in a shop: whether they go down, and whether that is the second time in a row. The same
   * one does not pay twice in a row.
   */
  tally(
    shop: number,
    n: number,
    much: number,
    by: Guest | null,
    /** What kind of person that is, whether nobody gets up from this blow, and whether an explosion did it: see `fells`. */
    { who, hurts, blast = false }: { who: string; hurts: boolean; blast?: boolean },
  ): { down: boolean; again: boolean } {
    const { now } = this;
    if (this.brawls.size > 600) this.brawls.clear();
    const key = `${shop}:${n}`;
    const never = Number.NEGATIVE_INFINITY;
    const none = { bruises: 0, struck: never, paid: never, floored: never, until: never };
    const own = this.brawls.get(key) ?? none;
    this.brawls.set(key, own);
    if (now - own.struck > FORGETS) own.bruises = 0;
    [own.bruises, own.struck] = [own.bruises + much, now];
    if (own.bruises < 100) return { down: false, again: false };
    // In a casino everybody looks at that now, and not at the tables.
    if (by) this.casinos.scene(by);
    const again = now - own.floored < IN_A_ROW;
    [own.bruises, own.floored] = [0, now];
    if (hurts || again) own.until = now + HURT;
    if (by && now - own.paid > PAYS_AGAIN) {
      own.paid = now;
      const dead = hurts || again ? { who } : {};
      if (blast) this.fells(by, by.hero.x, by.hero.y, dead.who);
      else this.harms(by, { what: "person", much: PERSON, ...dead }, by.hero.x, by.hero.y);
    }
    return { down: true, again };
  }
  /** Who went down for good in a shop that no page had ready yet: they lie there when somebody comes in. By the shop. */
  private readonly fallen = new Map<number, { n: number; until: number }[]>();
  /** So that everybody who comes in finds them. */
  protected remembers(shop: number, n: number) {
    const { now, fallen } = this;
    for (const [id, all] of fallen) if (all.every((o) => o.until < now)) fallen.delete(id);
    fallen.set(shop, [...(fallen.get(shop) ?? []), { n, until: now + HURT }]);
  }
  /** Somebody is about to see this shop for the first time. */
  opens(place: Inside) {
    this.callers.opens(place);
    for (const { n, until } of this.fallen.get(place.id) ?? []) {
      if (until > this.now) place.lay(n, until - this.now);
    }
  }

  // --- In and out of a shop: see `callers.ts` ---

  /** On the page of `by` somebody went out of a door of this shop. */
  leaves(by: Guest, place: Inside, who: Leaver) {
    this.callers.leaves(by, place.unit, who);
  }
  /** Somebody from the street is in the door of this shop. */
  welcomes(shop: number, caller: Caller, door: number) {
    for (const g of this.guests) {
      const own = g.knows?.(shop);
      if (own instanceof Inside) own.comings.welcomes(caller, door);
    }
  }
  /** Everybody runs out of this shop, because of what happened there. `x, y`: who did that. */
  runsDry(shop: number, x: number, y: number) {
    for (const g of this.guests) g.hearsOf?.(shop, x, y);
  }
  /** Glass flies into somebody in a shop: see `shards.ts`. */
  cut(place: Company, n: number, much: number, blow: Shove, by: Guest | null) {
    const who = place.people[n]?.look.kind.name ?? "";
    const { down, again } = this.tally(place.id, n, much, by, {
      ...{ who, hurts: blow.hurts, blast: true },
    });
    if (down) this.remembers(place.id, n);
    this.brawled(place, n, down, { ...blow, hurts: blow.hurts || again });
  }
  /** A blow, a bullet or fire on somebody in a shop or a station. The people there live on every page by themselves. */
  brawl(place: Company, n: number, much: number, blow: Shove, by: Guest) {
    by.offends?.(place, n);
    const who = place.people[n]?.look.kind.name ?? "";
    const { down, again } = this.tally(place.id, n, much, by, { who, hurts: blow.hurts });
    this.brawled(place, n, down, { ...blow, hurts: blow.hurts || again }, by.foeIn?.(place));
  }
  /** Shows what it did to them. `foe`: who did it, for who hits back. */
  brawled(
    place: Company,
    n: number,
    down: boolean,
    { vx, vy, hurts, burns }: Shove,
    foe: Foe | null = null,
  ) {
    const p = place.people[n];
    if (!p || p.down > 0) return;
    const { mess } = this;
    const [x, y] = place.toMap(p.a, p.b);
    const h = place.heightOf(p);
    if (down) {
      place.floor(n, vx, vy, hurts, burns, foe);
      this.splash(x, y, vx, vy, h);
      // A pool under them, also when it is not the first time.
      mess.gotUp(p);
      if (!hurts) return;
      const before = mess.floor;
      mess.floor = h;
      mess.rests(p, x + vx * 0.2, y + vy * 0.2);
      mess.floor = before;
      return;
    }
    place.stagger(n, vx, vy, foe);
    this.nick(x, y, vx, vy, h);
    mess.flinch(p);
    const [dx, dy] = place.wayOnMap(p.da, p.db);
    this.dolls.flinch(p, x, y, h + SHOP_FLOOR, dx, dy, vx, vy, place);
  }
  /** Whether a weapon of this one does something to that one. */
  reaches(by: Guest | null, to: Guest): boolean {
    return this.friendlyFire || !by || by === to || by.police === true;
  }
  /** A rocket goes off in a shop or a station. It stays between those walls. Fireworks are a smaller one. */
  boom(x: number, y: number, h: number, shop: number, by: Guest | null, size = BOOM) {
    this.show({ kind: "blast", x, y, h, size });
    if (size < BOOM) this.show({ kind: "party", x, y, h, size });
    for (const g of this.guests) {
      if (g.shop === shop && this.reaches(by, g)) g.blasted(x, y, size, null, shop);
    }
    by?.quake(x, y, size);
    this.tears(x, y, h, shop, size, by);
  }
  /** What that does to the shop it goes off in. */
  protected tears(x: number, y: number, h: number, shop: number, size: number, by: Guest | null) {
    this.shards.blast(x, y, shop, size, by);
    this.wrecks(x, y, h, shop, size, by);
  }
  /** Who runs around on fire, until when, and who did it. */
  private readonly torched = new Map<Walker, { until: number; by: Guest | null }>();
  /** Sets somebody on fire. They run away from it, and fall a moment later. */
  torch(w: Walker, dx: number, dy: number, by: Guest | null) {
    if (this.torched.has(w) || w.state === "fly" || w.state === "lie") return;
    this.mess.ignite(w, 5);
    this.torched.set(w, { until: this.now + 1.1 + w.look.dice * 0.9, by });
    this.flow.people.panic(w, dx, dy);
  }
  /** Whoever burned long enough goes down. */
  private fall() {
    for (const [w, { until, by }] of this.torched) {
      if (until > this.now) continue;
      this.torched.delete(w);
      if (!this.mess.burns(w) || !this.flow.people.walkers.includes(w)) continue;
      // On the way they were going.
      const v = Math.hypot(w.vx, w.vy);
      const [ux, uy] = v > 0.2 ? [w.vx / v, w.vy / v] : [w.dx, w.dy];
      this.runDown(w, ux * 3, uy * 3, by, true);
    }
  }
  /** A tree begins to burn. */
  light(tree: Kerb) {
    this.kindle(tree, null);
  }
  /** Fire on another player. Their own device knows what that does to them. */
  scald(_friend: string, _much: number) {}
  /** A blow hits another player. Their own device knows what that does to them. */
  strike(_friend: string, _much: number, _vx: number, _vy: number) {}
  /** Pushes a loose car aside, as the arm of a digger does. */
  shove(car: Loose, vx: number, vy: number, by: Guest | null) {
    const push = Math.min(0.8, 1500 / car.mass);
    [car.vx, car.vy] = [car.vx + vx * push, car.vy + vy * push];
    car.spin += push * 2;
    car.damage = Math.min(100, car.damage + 14 * push);
    car.by = by;
  }

  /** Something small breaks and flies on with what hit it. A street lamp falls over. */
  smash(k: Kerb, vx: number, vy: number, by: Guest | null = null) {
    const { x, y, h } = k;
    const what = k.pole ? "pole" : "small";
    if (!this.stands.taken.has(k.key)) this.rubble(by, what, SMASHED[what], x, y);
    this.stands.take(k.key, x, y);
    if (k.pole) this.show({ kind: "topple", x, y, h, vx, vy });
    else this.show({ kind: "shatter", x, y, h, vx, vy, made: k.made ?? "metal" });
  }
  // --- Piers (row 469): see `traffic/planks.ts`, and `rafts.ts` for what floats away ---

  /** What stays whatever happens: a hatch to a safehouse, and where somebody buys boats. */
  private sturdy: readonly Spot[] | null = null;
  isSturdy(p: Plank): boolean {
    this.sturdy ??= [
      ...this.waterDoors,
      ...this.dealers.all.flatMap((d) => (d.what === "dock" && d.foot ? [d.foot] : [])),
    ];
    return this.sturdy.some((o) => isOn(p, o.x, o.y, 1.4));
  }
  /** A piece of a pier breaks, with what stands on it. Whoever stands there falls in the water. */
  splinter(p: Plank, vx: number, vy: number, by: Guest | null) {
    const { stands, flow } = this;
    const { x, y, key } = p;
    if (stands.taken.has(key)) {
      const raft = this.rafts.of(key);
      if (!raft) return;
      // It floats somewhere else by now.
      const [mx, my] = raft.toMap(x, y);
      this.rubble(by, "pier", SMASHED.pier, mx, my);
      this.show({ kind: "shatter", x: mx, y: my, h: 0, vx, vy, made: "boards" });
      this.flash("plunge", mx, my);
      this.comesOff(key);
      return;
    }
    this.rubble(by, "pier", SMASHED.pier, x, y);
    stands.take(key, x, y);
    this.show({ kind: "shatter", x, y, h: 0, vx, vy, made: "boards" });
    this.flash("plunge", x, y);
    for (const k of stands.kerbsNear(x, y)) {
      if (k.what !== "car" && !stands.taken.has(k.key) && isOn(p, k.x, k.y)) {
        stands.take(k.key, k.x, k.y);
      }
    }
    for (const w of [...flow.people.walkers]) {
      if (Math.abs(w.low) > 1 || !isOn(p, w.x, w.y)) continue;
      flow.people.leave(w);
      this.flash("plunge", w.x, w.y, SWIMS + w.look.dice);
    }
    this.hangsLoose(p);
  }
  /** What nothing holds to the land any more floats away (feedback 305). Only the device of the owner says so. */
  protected hangsLoose(p: Plank) {
    for (const part of this.ground.planks.loosenedBy(p)) {
      // What stays whatever happens stands on posts that hold the rest too.
      if (!part.some((o) => this.isSturdy(o))) this.castsOff(part);
    }
  }
  private castsOff(part: readonly Plank[]) {
    const { stands, flow, ground, rafts } = this;
    rafts.launch(part);
    for (const { key, x, y } of part) stands.take(key, x, y);
    for (const p of part) {
      // The jolt throws over what stands on it.
      for (const k of stands.kerbsNear(p.x, p.y)) {
        if (k.what === "car" || stands.taken.has(k.key) || !isOn(p, k.x, k.y)) continue;
        stands.take(k.key, k.x, k.y);
        if (k.pole) this.show({ kind: "topple", x: k.x, y: k.y, h: k.h, vx: 1, vy: 1 });
      }
    }
    // And who walks there jumps off.
    for (const w of [...flow.people.walkers]) {
      if (Math.abs(w.low) > 1 || w.state === "lie" || !part.some((p) => isOn(p, w.x, w.y)))
        continue;
      flow.people.leave(w);
      this.flash("plunge", w.x, w.y, SWIMS + w.look.dice);
    }
    // The boats that were tied to it float freely now (feedback 306).
    const holds = (x: number, y: number) => !ground.wet(x, y);
    const isNear = ({ x, y }: Spot) => rafts.near(x, y, 60);
    for (const k of stands.moored) {
      if (stands.taken.has(k.key) || !isNear(k)) continue;
      if (hangsOn(boxOfKerb(k, stands.vehicleAt(k)), part, holds)) this.unpark(k);
    }
    for (const c of this.loose) {
      if (c.moor?.rope === 0 && isNear(c) && hangsOn(c, part, holds)) this.slips(c);
    }
    while (rafts.all.length > MOST_RAFTS) {
      const [least] = [...rafts.all].sort((a, b) => a.planks.size - b.planks.size);
      if (!least) break;
      const { x, y } = least;
      this.show({ kind: "shatter", x, y, h: 0, vx: 0, vy: 0, made: "boards" });
      rafts.drop(least);
    }
  }
  /** Whether that is still a ship, or a part of a pier, that somebody can stand on. */
  isAfloat(on: Floating): boolean {
    return (
      (this.ships.decks as Floating[]).includes(on) || (this.rafts.all as Floating[]).includes(on)
    );
  }
  /** What a boat was tied to is gone. */
  protected slips(car: Loose) {
    for (const [who, own] of this.moored) if (own === car) this.moored.delete(who);
    car.moor = null;
  }
  /** A piece breaks off one that floats. What is left can be two of them. */
  protected comesOff(key: string) {
    this.rafts.loses(key);
  }
  private readonly rafted: { raft: Raft; was: Pose }[] = [];
  /** One step for the parts of piers that float, with all that lies on them. */
  private goesAdrift() {
    const { rafts, rafted, stands, sea, ground } = this;
    if (rafts.all.length === 0) return;
    rafted.length = 0;
    for (const raft of rafts.all) {
      rafted.push({ raft, was: { x: raft.x, y: raft.y, dir: raft.dir } });
    }
    const riders = rafted.map(({ raft }) => this.liesOn(raft));
    // Those that somebody steers say themselves where they are.
    const steered: Box[] = this.loose.filter((c) => isBoat(c) && this.driverOf(c));
    // And those on their round never give way.
    for (const { x, y, far } of rafts.all) {
      const reach = far + 20;
      const { rounds, time } = this.flow;
      for (const r of rounds.at(time, x - reach, y - reach, x + reach, y + reach)) {
        if (r.boat) steered.push(boxOfRound(r));
      }
    }
    rafts.step(ground.wet, (x, y) => sea.windAt(x, y, LEE), steered);
    rafted.forEach(({ raft, was }, k) => {
      raft.carry(was, riders[k] ?? []);
    });
    // About once a second: against a boat at a pier, and then that one is loose too.
    if (this.now % 1 >= STEP) return;
    for (const k of stands.moored) {
      if (stands.taken.has(k.key) || !rafts.near(k.x, k.y, 40)) continue;
      const box = boxOfKerb(k, stands.vehicleAt(k));
      if (rafts.all.some((r) => leansOn(box, r))) this.unpark(k);
    }
  }
  /** What goes along with one because it lies there. Whoever plays does that on their own page: see `World.carried`. */
  private liesOn(raft: Raft): Rider[] {
    const { mess, supplies, shells, flow } = this;
    const on = (o: Spot, h: number) => Math.abs(h) < 0.6 && raft.at(o.x, o.y) !== null;
    const cars = this.loose.filter((c) => !isBoat(c) && !this.driverOf(c) && on(c, c.h));
    return [
      ...[...mess.stains, ...shells.pools, ...supplies.all].filter((o) => on(o, o.h)),
      ...flow.people.walkers.filter((w) => on(w, w.low)),
      ...cars,
    ];
  }
  /** A boat goes through the pieces it hits, when it is heavy and fast enough. Those that hold stop it, as a quay does. */
  private ploughs(car: Loose, driver: Guest) {
    const { planks } = this.ground;
    const { rafts } = this;
    const tonnes = car.mass / 1000;
    if (speedOf(car) < PLOUGHS) return;
    const adrift = rafts.near(car.x, car.y, car.long / 2 + 2);
    if (!adrift && planks.near(car.x, car.y, car.long / 2 + 2).length === 0) return;
    const [c, s] = [Math.cos(car.dir), Math.sin(car.dir)];
    const [rows, cols] = [Math.ceil(car.long / 1.4), Math.ceil(car.wide / 1.2)];
    for (let i = 0; i <= rows; i++) {
      const a = 0.5 - i / rows;
      // Its bow is narrow.
      const half = a > 0.2 ? 0.5 - (a - 0.2) * 1.3 : 0.5;
      for (let j = 0; j <= cols; j++) {
        const [along, side] = [a * car.long, (j / cols - 0.5) * 2 * half * car.wide];
        // A metre further: what is dry is known by the metre, so the pier would stop it before it hits the pier.
        const v = speedOf(car);
        const on = Math.max(1.2 / Math.max(v, 1), STEP * 2);
        const x = car.x + c * along - s * side + car.vx * on;
        const y = car.y + s * along + c * side + car.vy * on;
        const floats = adrift ? rafts.plankAt(x, y) : null;
        const p = floats?.plank ?? planks.at(x, y);
        // One that floats gives way, and that takes a part of the blow.
        const gives = floats ? floats.raft.mass / (floats.raft.mass + car.mass) : 1;
        const energy = 0.5 * tonnes * v * v * gives;
        if (!p || p.holds > energy || v < PLOUGHS) continue;
        if (!floats && (planks.isAshore(p) || this.isSturdy(p))) continue;
        this.splinter(p, car.vx * 0.5, car.vy * 0.5, driver);
        const part = p.holds / energy;
        const keeps = 1 - clamp(0.45 / (tonnes + 3) + part * 0.3, 0.005, 0.4);
        [car.vx, car.vy] = [car.vx * keeps, car.vy * keeps];
        car.damage = Math.min(100, car.damage + clamp(part * 10 + 8 / (tonnes + 2), 0.1, 12));
        driver.shake = Math.min(0.35, driver.shake + 0.1);
      }
    }
  }

  /** Somebody drives through a food cart. */
  trample({ key, x, y }: Cart, vx: number, vy: number, by: Guest | null = null) {
    if (!this.flow.carts.smashed.has(key)) this.rubble(by, "cart", SMASHED.cart, x, y);
    this.stands.smashCart(key, x, y);
    for (const made of ["wood", "metal", "bags"]) {
      this.show({ kind: "shatter", x, y, h: 0, vx, vy, made });
    }
    this.flash("shout", x, y);
  }

  // --- Fire in a building: see `spread.ts` ---

  readonly spread = new Spread(this);
  /** What an explosion does to the shops round it: their windows, who is behind those, and fire. */
  readonly shards = new Shards(this);
  /** Firefighters who go in there with a hose: see `hoses.ts`. */
  private readonly hoses = new Hoses(this);
  /** What somebody sees of those hoses. */
  hosesFor(who: Pick<Guest, "shop" | "hero">): readonly HoseLine[] {
    return this.hoses.seenBy(who);
  }
  /** Whether somebody inside a building is on the same floor. The street and a ground floor are one picture. */
  isSeen(who: Pick<Guest, "shop" | "hero">, { indoors }: Walker): boolean {
    if (!indoors) return true;
    return indoors.level === 0 ? !this.hoses.isUp(who) : indoors.id === who.shop;
  }
  /** All fire on the ground: where bottles broke, and the floors that burn. */
  get flames(): Pool[] {
    const { all } = this.spread;
    if (all.length === 0) return this.shells.pools;
    return [...this.shells.pools, ...all];
  }
  /** The flame of a flamethrower ends there, in a shop or in one that is open to the street. */
  kindles(x: number, y: number, h: number, shop: number, by: Guest | null) {
    this.spread.light(x, y, h, shop, 1.1, 0.4, by);
    if (shop === 0) this.spills.oil.light(x, y, 1.1, by);
  }
  /** They pull a container open that floats beside their boat. */
  unboxes(by: Guest, box: Loose) {
    this.spills.opens(by, box);
  }
  /** Whether these two are in the same place there: a shop that somebody drove into belongs to the street. */
  together(a: number, b: number, x: number, y: number): boolean {
    if (a === b) return true;
    return a * b === 0 && this.stands.isOpenAt(a || b, x, y, 3);
  }
  /** Whether who walks on the street can see somebody and get at them: also in a shop that is open to it. */
  isOut({ away, shop, hero }: Guest): boolean {
    return !away || (shop !== 0 && this.stands.isOpenAt(shop, hero.x, hero.y, 3));
  }
  /** A bottle breaks against the front of a shop. When that is a window it goes in, and burns on the other side. */
  throughWindow(x: number, y: number, h: number, by: Guest | null) {
    if (Math.abs(h) > 1) return;
    const { stands } = this;
    for (const u of this.nearTo(x, y)?.doors ?? []) {
      const [dx, dy] = [x - u.x, y - u.y];
      const [a, b] = [dx * u.ux + dy * u.uy, dy * u.ux - dx * u.uy];
      if (a < -1 || a > u.wide + 1 || b < -1 || b > u.deep + 1 || stands.isOpen(u)) continue;
      const pane = stands.roomIn(u).pieces.find((p) => {
        const [ea, eb] = [a - clamp(a, p.a0, p.a1), b - clamp(b, p.b0, p.b1)];
        return p.pane !== undefined && p.outer && Math.hypot(ea, eb) < 0.6;
      });
      if (!pane) continue;
      const mid = { a: (pane.a0 + pane.a1) / 2, b: (pane.b0 + pane.b1) / 2 };
      const [px, py] = onMapOf(u, mid.a, mid.b);
      if (!stands.taken.has(pane.key)) this.tearDown(pane.key, px, py, 0, 0, "glass", by);
      // A step further in, wherever that is from this side.
      const [ia, ib] = [clamp(a, 1.2, u.wide - 1.2), clamp(b, 1.2, u.deep - 1.2)];
      const [ix, iy] = onMapOf(u, ia, ib);
      this.spread.catches(ix, iy, h, shopId(hashText(u.key)), 6, by);
      return;
    }
  }

  /** Through the low wall of an upper floor, and down. Only at speed. */
  private over(car: Loose, w: Wall, driver: Guest | null): boolean {
    const probe = { ...car };
    collide(probe, w);
    if (probe.x === car.x && probe.y === car.y) return false;
    // A moment later it is still in the wall it broke.
    if (this.now - car.broke < 0.8) return true;
    const into = Math.abs(car.vy * Math.cos(w.dir) - car.vx * Math.sin(w.dir));
    if (into < THROUGH) return false;
    car.broke = this.now;
    const { x, y, h, vx, vy } = car;
    this.show({ kind: "shatter", x, y, h, vx, vy, made: "wall" });
    [car.vx, car.vy] = [vx * 0.82, vy * 0.82];
    car.damage = Math.min(84, car.damage + 9);
    if (driver) driver.shake = Math.max(driver.shake, 0.3);
    return true;
  }

  /**
   * Fast enough against the outside of something you can walk into: what the nose hits breaks, and from then on that shop is
   * open to the street (feedback 187). Everything after that goes by `ram`. See docs/crime-or-die/driving-in.md.
   */
  private breakIn(car: Loose, near: Nearby, driver: Guest | null) {
    const big = car.mass > 5000;
    /** Metres per second that it takes. A shop window, or the door, gives way sooner than a wall. */
    const weak = WEAK / (big ? 2 : 1);
    const wall =
      this.breaks === "walls" ? SORTS.wall.breaks / (big ? 2 : 1) : Number.POSITIVE_INFINITY;
    if (this.breaks === "nothing" || Math.abs(car.h) > APART) return;
    // The walls of two shops against each other are one blow (feedback 360): the first one took the speed already.
    const again = this.now - car.walled < sameBlow(car);
    const less = again ? SECOND : 1;
    if (speedOf(car) < weak * less) return;
    const { stands } = this;
    const [c, s] = [Math.cos(car.dir), Math.sin(car.dir)];
    const ahead = (Math.sign(car.vx * c + car.vy * s) || 1) * (car.long / 2 + 0.3);
    const nose = [-0.45, 0, 0.45].map((k) => {
      const aside = k * car.wide;
      return [car.x + c * ahead - s * aside, car.y + s * ahead + c * aside] as const;
    });
    /** A step further on: that is where they have to fit. */
    const v = Math.hypot(car.vx, car.vy);
    const on = nose.map(([x, y]): Pair => [x + (car.vx / v) * 1.3, y + (car.vy / v) * 1.3]);
    /** The shops they hit, with what of them breaks. At the seam between two that is both of them. */
    const opens: { u: Unit; hits: Piece[]; stone: number }[] = [];
    const lies = (u: Unit, [x, y]: Pair): Pair => {
      const [dx, dy] = [x - u.x, y - u.y];
      return [dx * u.ux + dy * u.uy, dy * u.ux - dx * u.uy];
    };
    // A safehouse lies below its building: nobody drives into it.
    const shops = near.doors.filter((u) => !u.mall?.den);
    for (const u of shops) {
      const inRoom = nose.map((p) => lies(u, p));
      const at = (r: Rect, more: number) =>
        inRoom.some(
          ([a, b]) => a > r.a0 - more && a < r.a1 + more && b > r.b0 - more && b < r.b1 + more,
        );
      if (!at({ a0: 0, a1: u.wide, b0: 0, b1: u.deep }, 0.4) || stands.isOpen(u)) continue;
      const [va, vb] = [car.vx * u.ux + car.vy * u.uy, car.vy * u.ux - car.vx * u.uy];
      const { room, pieces } = stands.roomIn(u);
      /** How fast the car goes into this one, and not along it. */
      const into = (p: Rect) => Math.abs(p.a1 - p.a0 > p.b1 - p.b0 ? vb : va);
      const steel = SORTS.gate.breaks / (big ? 2 : 1);
      const needs = (p: Piece) => (p.pane ? weak : p.gate ? steel : wall) * less;
      const hits = pieces.filter((p) => p.wall && at(p, 0.25) && into(p) >= needs(p));
      // Right through the door there is nothing to break but the door.
      const doors = room.halls?.exits ?? [{ a: room.door, b: 0, da: 0, db: -1, half: room.half }];
      const enters = doors.some(({ a, b, da, db, half }) => {
        const [w, d] = db === 0 ? [0.7, half] : [half, 0.7];
        if (-(va * da + vb * db) < weak * less) return false;
        return at({ a0: a - w, a1: a + w, b0: b - d, b1: b + d }, 0);
      });
      if (hits.length === 0 && !enters) continue;
      const stone = Math.max(0, ...hits.filter((p) => !p.pane).map(into));
      opens.push({ u, hits, stone });
    }
    if (opens.length === 0) {
      if (this.fronts && v >= wall) this.bitesInto(car, near, driver, nose, wall);
      return;
    }
    // With a storeroom that nobody gets into right behind it, a wall is as hard as that of a house.
    const inOne = (r: Rect, [a, b]: Pair) => a > r.a0 && a < r.a1 && b > r.b0 && b < r.b1;
    const walls = near.wallsAt(car.h).filter((w) => !w.piece && !w.low && !w.bar);
    /** Of a mall or a hotel only what is its own, and not the plot of a shop in it. */
    const isIn = (u: Unit, p: Pair): boolean => {
      const at = lies(u, p);
      if (!inOne({ a0: 0, a1: u.wide, b0: 0, b1: u.deep }, at)) return false;
      return !(stands.roomIn(u).room.halls?.others ?? []).some((r) => inOne(r, at));
    };
    const free = on.every((p) => {
      const u = shops.find((o) => isIn(o, p));
      if (u) {
        if (!stands.isOpen(u) && !opens.some((o) => o.u === u)) return false;
        return !shutIn(stands.roomIn(u).room).some((r) => inOne(r, lies(u, p)));
      }
      // Past the corner of a building is the street again. And a strip along the shop is a part of its wall.
      return (
        opens.some((o) => within(o.u, p[0], p[1], STRIP)) ||
        !walls.some((w) => inBox(w, p[0], p[1]))
      );
    });
    if (!free) return;
    const { vx, vy } = car;
    for (const { u, hits } of opens) {
      this.tearDown(frontKey(u), car.x, car.y, vx, vy, "wall", driver);
      this.police.crime(driver, "wreck", car.x, car.y);
      for (const p of hits) {
        const [x, y] = onMapOf(u, (p.a0 + p.a1) / 2, (p.b0 + p.b1) / 2);
        this.tearDown(p.key, x, y, vx, vy, p.kind.name, driver);
      }
    }
    const stone = Math.max(...opens.map((o) => o.stone));
    const keeps = stone > 0 ? SORTS.wall.keeps : 0.88;
    const keep = (big ? Math.sqrt(keeps) : keeps) ** (again ? 0.3 : 1);
    [car.vx, car.vy, car.broke] = [vx * keep, vy * keep, this.now];
    if (stone > 0) car.walled = this.now;
    // A wall hurts as much as when it held (row 374), and glass is next to nothing.
    if (stone > 0) car.damage = Math.min(100, car.damage + (again ? 0 : harm(stone, car.mass, 0)));
    else car.damage = Math.min(84, car.damage + (big ? 3 : 5));
    driver?.bumped((1 - keep) * 16);
    if (driver) driver.shake = Math.max(driver.shake, 0.4);
    near.look(car.x, car.y);
  }
  /** An explosion right before the front of such a building does the same. */
  private blowsOpen(x: number, y: number, reach: number, by: Guest | null) {
    const { stands } = this;
    const near = this.fronts ? this.nearTo(x, y) : null;
    if (!near || near.doors.some((u) => within(u, x, y, 1))) return;
    for (const h of near.houses) {
      const round = (h.width + h.depth) / 2 + reach;
      if (Math.abs(h.x - x) > round || Math.abs(h.y - y) > round || stands.garages.of(h)) continue;
      for (const n of bitesAt(h, stands.blocksOf(h), [[x, y]], reach, null)) {
        if (stands.taken.has(n)) continue;
        this.tearDown(n, x, y, 0, 0, "wall", by);
        this.police.crime(by, "wreck", x, y);
      }
    }
  }
  /** The same against a building that nobody can walk into: a bite out of its front, and behind that it is solid. */
  private bitesInto(
    car: Loose,
    near: Nearby,
    driver: Guest | null,
    nose: readonly (readonly [number, number])[],
    least: number,
  ) {
    const { stands } = this;
    // Where a shop is, that decides: see above. Well before it, or a fast car would be here first.
    const free = nose.filter(([x, y]) => !near.doors.some((u) => within(u, x, y, 1.2)));
    if (free.length < nose.length) return;
    const { vx, vy } = car;
    for (const h of near.houses) {
      const round = (h.width + h.depth) / 2 + car.long;
      if (Math.abs(h.x - car.x) > round || Math.abs(h.y - car.y) > round) continue;
      // A car park has walls of its own.
      if (stands.garages.of(h)) continue;
      const names = bitesAt(h, stands.blocksOf(h), nose, 0.45, { vx, vy, least });
      const fresh = names.filter((n) => !stands.taken.has(n));
      if (fresh.length === 0) continue;
      for (const n of fresh) this.tearDown(n, car.x, car.y, vx, vy, "wall", driver);
      this.police.crime(driver, "wreck", car.x, car.y);
      const keep = car.mass > 5000 ? 0.8 : 0.6;
      [car.vx, car.vy, car.broke] = [vx * keep, vy * keep, this.now];
      // As every other wall (row 374).
      const into = Math.abs(vy * h.ux - vx * h.uy);
      const along = Math.abs(vx * h.ux + vy * h.uy);
      car.damage = Math.min(100, car.damage + harm(Math.max(into, along), car.mass, 0));
      driver?.bumped((1 - keep) * 16);
      if (driver) driver.shake = Math.max(driver.shake, 0.4);
      near.look(car.x, car.y);
      return;
    }
  }

  /** A car against the fences. Fast enough it goes through, and otherwise it stops there. */
  private ram(
    car: Loose,
    near: Nearby,
    driver: Guest | null,
    hurt: (hard: number, other: number) => void,
  ) {
    for (const p of near.panels) {
      if (Math.abs(p.x - car.x) + Math.abs(p.y - car.y) > car.long + p.long + 2) continue;
      // Jumping, it can pass over a low one. Down in a storm drain it passes below.
      if (car.h > p.kind.high - 0.2 || car.h < -1) continue;
      const probe = { ...car };
      collide(probe, p);
      if (probe.x === car.x && probe.y === car.y) continue;
      const [c, s] = [Math.cos(p.dir), Math.sin(p.dir)];
      let into = Math.abs(car.vy * c - car.vx * s);
      if (p.piece) {
        // A table also breaks when it is hit on its short side. A fence that long has none.
        const [dx, dy] = [car.x - p.x, car.y - p.y];
        const [on, off] = [Math.abs(dx * c + dy * s), Math.abs(dy * c - dx * s)];
        if (on - p.long / 2 > off - p.wide / 2) into = Math.abs(car.vx * c + car.vy * s);
      }
      const { breaks, heavy, keeps } = p.kind;
      const big = car.mass > 5000;
      /** A wall of a building that somebody drove into. */
      const stone = Boolean(p.piece && p.kind.solid);
      // The big door of a warehouse is a door.
      const may = p.kind === SORTS.gate ? this.breaks !== "nothing" : this.breaks === "walls";
      const holds = stone && !may;
      // Two pieces of one wall at the same time are one blow. A chair right before it is not a part of it.
      const since = this.now - (stone ? car.walled : car.broke);
      const again = Boolean(p.piece) && since < (stone ? sameBlow(car) : ONE_BLOW);
      const least = (big ? breaks / 2 : breaks) * (stone && again ? SECOND : 1);
      if (holds || (heavy && !big) || into < least) {
        hurt(collide(car, p), 0);
        continue;
      }
      let keep = big ? Math.sqrt(keeps) : keeps;
      if (again) keep **= 0.3;
      if (p.piece) car.broke = this.now;
      if (stone) car.walled = this.now;
      [car.vx, car.vy] = [car.vx * keep, car.vy * keep];
      // As in `breakIn`: a wall is a crash.
      if (stone) car.damage = Math.min(100, car.damage + (again ? 0 : harm(into, car.mass, 0)));
      else car.damage = Math.min(84, car.damage + (big ? 0.3 : (1 - keeps) * 8));
      driver?.bumped((1 - keeps) * 14);
      this.tearDown(p.key, p.x, p.y, car.vx, car.vy, p.kind.name, driver);
      if (driver) driver.shake = Math.min(0.35, driver.shake + 0.1);
    }
  }
  /** One panel of a fence goes, or a pane of a shop window: then it is made of "glass". */
  tearDown(
    key: string,
    x: number,
    y: number,
    vx: number,
    vy: number,
    made: string,
    by: Guest | null = null,
  ) {
    if (!this.stands.taken.has(key)) {
      const own = paysFor(key);
      this.rubble(by, own > 0 ? sortOf(key) : "fence", own || SMASHED.fence, x, y);
      // A slot machine has coins in it, and an alarm on it.
      const coins = by ? this.casinos.broken(key, by) : 0;
      if (by && coins > 0) {
        this.earn(by, coins, x, y, true);
        if (this.policed()) this.police.raided(by, 1);
      }
    }
    this.stands.take(key, x, y);
    this.show({ kind: "shatter", x, y, h: 0, vx, vy, made });
  }
  /**
   * What everybody broke in the last moment, and is not paid for yet: a whole shop at once is one amount. `dead`: who does not
   * get up again because of an explosion of theirs.
   */
  private readonly broke = new Map<
    Guest,
    { hits: Map<string, number>; dead: string[]; x: number; y: number; since: number }
  >();
  /** Until when one explosion of theirs can still set off the next. */
  private readonly chains = new Map<Guest, number>();
  /** Breaking things is what pays here (feedback 209). `what`: which sort of thing it was. */
  rubble(by: Guest | null, what: string, much: number, x: number, y: number, dead?: string) {
    if (!by || much <= 0) return;
    const none = { since: this.now, hits: new Map<string, number>(), dead: [] as string[] };
    const own = { ...(this.broke.get(by) ?? none), x, y };
    own.hits.set(what, (own.hits.get(what) ?? 0) + much);
    if (dead) own.dead.push(dead);
    this.broke.set(by, own);
  }
  /** An explosion of theirs knocks somebody out (feedback 274). `dead`: what kind of person, when they do not get up again. */
  private fells(by: Guest | null, x: number, y: number, dead?: string) {
    this.rubble(by, "person", PERSON, x, y, dead);
  }
  /**
   * One car after the other that explodes is still one amount, at the end of it. Otherwise it would be the same thing over and
   * over, and pay less every time (feedback 274).
   */
  private paysOut() {
    for (const [who, { hits, dead, x, y, since }] of this.broke) {
      const goesOn = (this.chains.get(who) ?? 0) > this.now && this.now - since < LONGEST;
      if (goesOn || this.now - since < 0.6) continue;
      this.broke.delete(who);
      const all = [...hits].map(([what, much]): Hit => ({ what, much }));
      for (const one of dead) all.push({ what: "person", much: 0, who: one });
      if (this.guests.includes(who)) this.harms(who, all, x, y);
    }
  }
  /** Everybody of the police in this shop falls who is so close to a spot. */
  throwsDown(x: number, y: number, shop: number, reach: number, by: Guest | null) {
    for (const w of [...this.flow.people.walkers]) {
      const [dx, dy] = [w.x - x, w.y - y];
      const far = Math.hypot(dx, dy) || 1;
      if (w.indoors?.id !== shop || far > reach) continue;
      this.runDown(w, (dx / far) * 5, (dy / far) * 5, by, true);
    }
  }
  /**
   * An explosion takes what stands round it: in the shop it was in, or of the front of a shop when it was on the street. Then
   * that is open from now on, as if somebody drove into it.
   */
  protected wrecks(x: number, y: number, h: number, shop: number, size: number, by: Guest | null) {
    const { stands } = this;
    if (isHall(shop) || stands.isDen(shop) || (shop === 0 && Math.abs(h) > APART)) return;
    if (shop === 0) this.blowsOpen(x, y, Math.min(3.9, size * 0.5) * 0.65, by);
    this.blows.blast(x, y, h, shop, size, by);
  }
  private readonly blows = new Blows(this);

  /**
   * One that was just pushed can stand against a wall. Then it cannot give way any more, and whatever pushed it
   * stops as if it hit that wall. Otherwise a lorry would drive right into it. Gives back how hard that was.
   */
  private pins(a: Loose, b: Loose): number {
    const near = this.driverOf(a)?.near ?? this.nearTo(b.x, b.y);
    if (!near || this.driverOf(b)) return 0;
    let stuck = false;
    for (const w of near.wallsAt(b.h)) {
      if (w.bar || w.low) continue;
      const { x, y } = b;
      collide(b, w);
      stuck ||= b.x !== x || b.y !== y;
    }
    return stuck ? collide(a, { ...b, vx: 0, vy: 0, spin: 0, mass: 0 }) : 0;
  }
  /** Two boats hit each other: both slide away over the water, and who stood on deck falls in. */
  private bumps(a: Loose, b: Loose, hard: number) {
    for (const [one, other] of [
      [a, b],
      [b, a],
    ] as const) {
      const share = other.mass / (one.mass + other.mass);
      if (one.float) knocked(one.float, hard, share);
      // Nobody on a ferry falls over because of a rubber boat.
      if ((one.mates ?? 0) > 0 && hard * Math.min(1, share * 2) > FALLS_IN) this.fallsIn(one, hard);
    }
  }
  /** Two that can both move run into each other. */
  meet(a: Loose, b: Loose, hurt: (hard: number, other: number) => void) {
    if (Math.abs(a.h - b.h) > APART || isUnder(a) || isUnder(b)) return;
    if (onRampOf(b, a.x, a.y, a.h) || onRampOf(a, b.x, b.y, b.h)) return;
    const [ax, ay, bx, by] = [a.vx, a.vy, b.vx, b.vy];
    const [px, py] = [b.x, b.y];
    const wet = isBoat(a) && isBoat(b);
    let hard = collide(a, b, wet ? ON_WATER : undefined);
    if (wet) this.bumps(a, b, hard);
    if (b.x !== px || b.y !== py) hard = Math.max(hard, this.pins(a, b));
    crashTips(a, a.vx - ax, a.vy - ay);
    crashTips(b, b.vx - bx, b.vy - by);
    if (a.trailer) hard = Math.max(hard, collideTrailer(a, b));
    if (b.trailer) hard = Math.max(hard, collide(a, b.trailer));
    if (hard <= 0) return;
    hurt(hard, b.mass);
    if (b.vehicle.family === "bike" && hard > 2) {
      // Whoever rides it falls off.
      const w = this.letOut(b, false);
      if (w) {
        const [wx, wy] = [a.vx * 0.9 + b.vx * 0.3, a.vy * 0.9 + b.vy * 0.3];
        // Close by, where you see them. At full speed they flew and slid forty metres, and looked gone (feedback 304).
        const less = Math.min(1, OFF_BIKE / (Math.hypot(wx, wy) || 1));
        this.flow.people.hit(w, wx * less, wy * less);
        this.splash(w.x, w.y, a.vx, a.vy, w.low);
      }
    }
    const driver = this.driverOf(a);
    /** What the police drive into themselves costs them less. */
    let tough = 1;
    if (driver && hard > 3 && this.police.owns(b)) {
      // Only when they drove into the police, and not the police into them.
      const [ex, ey] = [b.x - a.x, b.y - a.y];
      const far = Math.hypot(ex, ey) || 1;
      const [own, theirs] = [(ax * ex + ay * ey) / far, -(bx * ex + by * ey) / far];
      if (own > 4 && own > theirs * 1.3) this.police.provoked(driver, b);
      else tough = 0.25;
    }
    // Whoever chases somebody and pushes a car aside did not break it for money.
    if (!this.driverOf(b) && !this.police.has(b)) b.by = driver ?? a.by ?? b.by;
    const before = b.damage;
    // What a tank rolls over is worth nothing after that.
    if (isTank(a) && !isTank(b)) tough *= CRUSHES;
    b.damage = Math.min(100, b.damage + (wet ? harmAfloat : harm)(hard, b.mass, a.mass) * tough);
    if (driver && b.damage - before > 4) {
      this.harms(driver, { what: "dent", much: (b.damage - before) * 3 }, b.x, b.y);
    }
    if (driver) this.drivers.upset(b, driver, hard, false);
  }

  /** Somebody else drives it, but it was hit a moment ago and moves by itself on this page. */
  protected reels(_car: Loose): boolean {
    return false;
  }
  /** A car nobody sits in: it rolls out, and slides when it was pushed sideways. */
  protected roll(car: Loose) {
    car.idle += STEP;
    const { guest, far } = this.closest(car.x, car.y) ?? { guest: null, far: Infinity };
    if (far > 260 && car.idle > 20 && !this.stays(car)) {
      this.remove(car);
      return;
    }
    if (bobs(car)) {
      this.drifts(car);
      return;
    }
    if (fellIn(car)) {
      this.depths.floats(car);
      return;
    }
    if (isBoat(car)) {
      // A wreck explodes first, and then it goes under.
      if (isSinking(car)) this.goesUnder(car);
      if (isShip(car) ? speedOf(car) > 0.05 || Math.abs(car.spin) > 0.02 : isGliding(car)) {
        this.sails(car, HANDS_OFF);
      } else if (isShip(car)) [car.vx, car.vy, car.spin] = [0, 0, 0];
      else this.drifts(car);
      return;
    }
    const flies = this.floors.flies(car);
    // What falls straight down stands still too, until it lands.
    const falls = car.vh < -0.5;
    const quiet = speedOf(car) < 0.05 && Math.abs(car.spin) < 0.02;
    if (quiet && isSettled(car)) car.heft = null;
    // On its roof it has no wheels on the ground, but it does lie still.
    if (quiet && (car.heft ? car.heft.still > 0.6 : !flies && !falls)) {
      [car.vx, car.vy, car.spin] = [0, 0, 0];
      return;
    }
    if (car.heft || (flies && hasHeft(car))) this.heave(car, () => this.slide(car, 7));
    else {
      const from = { x: car.x, y: car.y };
      this.slide(car, flies ? 0 : 7);
      if (car.trailer) drive(car, HANDS_OFF, 1);
      this.land(car, from.x, from.y);
    }
    if (car.wild && speedOf(car) < 3) car.wild = false;
    if (guest && far < CLOSE) {
      // With nobody at the wheel it runs into everything.
      if (car.wild) this.crash(car);
      for (const w of guest.near.wallsAt(car.h)) {
        car.damage = Math.min(100, car.damage + harm(collide(car, w), car.mass, 0));
      }
      for (const o of this.loose) {
        if (o === car || this.driverOf(o) || this.isHeld(o)) continue;
        // What comes down from high up lands on it, instead of pushing it aside.
        if (car.vh < -5 || o.vh < -5) continue;
        if (Math.abs(o.h - car.h) < APART) collide(car, o);
      }
    }
  }

  /** One step of a wreck that goes down. */
  protected goesUnder(car: Loose) {
    const burnt = isUnder(car);
    if (sinks(car)) {
      this.flash("plunge", car.x, car.y);
      this.remove(car);
    } else if (!burnt && isUnder(car)) {
      // The water puts it out.
      car.doused = true;
      for (const f of this.fires) if (f.car === car) f.left = 0;
    }
  }

  private readonly berths = new Map<string, Spot | null>();
  /** Where somebody stands dry who wants to get in a boat at a pier. Null: only from the water. */
  berth(k: Kerb): Spot | null {
    let at = this.berths.get(k.key);
    if (at === undefined) {
      const box = boxOfKerb(k, this.stands.vehicleAt(k));
      const { x, y, dry } = ashore(box, this.ground, () => true);
      at = dry ? { x, y } : null;
      this.berths.set(k.key, at);
    }
    return at;
  }
  private byWater: readonly WaterDoor[] | null = null;
  /** The hatches by the water that go to a safehouse. */
  get waterDoors(): readonly WaterDoor[] {
    if (this.byWater) return this.byWater;
    const { flow, ground, stands } = this;
    const inHouse = ({ x: hx, y: hy, ux, uy, width, depth }: House, x: number, y: number) => {
      const [ex, ey] = [x - hx, y - hy];
      const [along, deep] = [Math.abs(ex * ux + ey * uy), Math.abs(ey * ux - ex * uy)];
      return along < width / 2 + 0.6 && deep < depth / 2 + 0.6;
    };
    const blocked = (x: number, y: number) =>
      [...flow.finder.housesIn(x, y, x, y)].some((h) => inHouse(h, x, y)) ||
      stands
        .kerbsNear(x, y)
        .some((k) => k.what !== "car" && Math.hypot(k.x - x, k.y - y) < (k.round ?? 0.5) + 0.3) ||
      flow.roads
        .stretchesIn(x - 60, y - 60, x + 60, y + 60)
        .some((s) => s.line.nearest(x, y).off < s.half);
    const doors = densOf(flow.city).map((unit) => {
      const [x, y] = denDoor(unit);
      return [unit, { x, y }] as const;
    });
    const { moored } = stands;
    const shore = { moored, wet: ground.wet, blocked, berth: (k: Kerb) => this.berth(k) };
    this.byWater = waterDoorsOf(doors, shore);
    return this.byWater;
  }
  /** Where somebody buys boats: see `docks.ts`. */
  private docks(): Dock[] {
    const { ground, stands, flow } = this;
    // Not where a crane or a ship is at work.
    const blocked = (x: number, y: number) => !flow.works.isClear(x, y, 6);
    // A boat of the most usual size, along the pier.
    const boat = { long: 7, wide: 2.4, vx: 0, vy: 0, spin: 0, mass: 1 };
    return docksOf({
      ...{ moored: stands.moored, wet: ground.wet, blocked },
      berth: (k) => this.berth(k),
      foot: (x, y, dir) => {
        const at = ashore({ x, y, dir, ...boat }, ground, () => true);
        return at.dry ? { x: at.x, y: at.y } : null;
      },
    });
  }
  /** The closest place at a pier with water under it, where somebody can step into a boat. */
  mooringNear(x: number, y: number): Kerb | undefined {
    const { moored, taken } = this.stands;
    const far = (k: Kerb) => Math.hypot(k.x - x, k.y - y);
    return moored
      .filter((k) => !taken.has(k.key))
      .sort((p, q) => far(p) - far(q))
      .find((k) => this.ground.wet(k.x, k.y) && this.berth(k) !== null);
  }
  /** The closest boats at a pier that somebody can step into, and from where. What is easy to miss comes later. */
  boatsNear(x: number, y: number, most: number): (Spot & { label: string; key: string })[] {
    const { stands } = this;
    const far = (k: Kerb) => Math.hypot(k.x - x, k.y - y);
    const all = stands.moored.filter((k) => !stands.taken.has(k.key));
    const out: ReturnType<Town["boatsNear"]> = [];
    for (const k of all.sort((p, q) => far(p) - far(q))) {
      const at = this.berth(k);
      if (at) out.push({ key: k.key, label: stands.vehicleAt(k).label, ...at });
      if (out.length >= most) break;
    }
    return out;
  }
  private havens: readonly Marina[] | null = null;
  /** Where many boats lie together, the biggest ones first. */
  get marinas(): readonly Marina[] {
    this.havens ??= marinasOf(this.stands.moored);
    return this.havens;
  }
  /** The boat of such a place that somebody can step into from the closest to a spot, and from where. */
  berthAt({ boats }: Marina, x: number, y: number): (Spot & { key: string }) | null {
    const { taken } = this.stands;
    const far = (k: Kerb) => Math.hypot(k.x - x, k.y - y);
    for (const k of boats.filter((o) => !taken.has(o.key)).sort((p, q) => far(p) - far(q))) {
      const at = this.berth(k);
      if (at) return { ...at, key: k.key };
    }
    return null;
  }
  /** A boat that lies still: it goes with the wind, unless somebody tied it up (row 479). It bumps into nothing hard enough to break. */
  drifts(car: Loose) {
    const { ground, sea, flow } = this;
    drifts(car, sea.windAt(car.x, car.y, LEE), STEP, car.moor ?? null);
    if (car.moor?.rope === 0) return;
    car.h = levelOf(car, flow.decks);
    bank(ground.wet, car);
    rams(car, flow);
    for (const raft of this.rafts.all) raft.meets(car);
    for (const o of this.loose) {
      if (o === car || !isBoat(o) || this.isHeld(o) || isUnder(o) || isUnder(car)) continue;
      // What lies there tied up does not give way.
      if (Math.hypot(o.x - car.x, o.y - car.y) > (o.long + car.long) / 2) continue;
      collide(car, o.moor?.rope === 0 ? { ...o, vx: 0, vy: 0, spin: 0, mass: 0 } : o, ON_WATER);
    }
    for (const k of this.stands.kerbsNear(car.x, car.y)) {
      if (k.what !== "car" || this.stands.taken.has(k.key)) continue;
      if (Math.abs(k.h - car.h) > APART) continue;
      const box = boxOfKerb(k, this.stands.vehicleAt(k));
      if (Math.hypot(k.x - car.x, k.y - car.y) > (box.long + car.long) / 2) continue;
      collide(car, { ...box, vx: 0, vy: 0, spin: 0, mass: 0 });
    }
  }
  /** The last boat that everybody tied up or left at anchor: that one stays for the day (row 480). */
  private readonly moored = new Map<Guest, Loose>();
  /** Somebody ties a boat up, drops its anchor, or lets it go again: null. */
  moors(who: Guest, car: Loose, moor: Moor | null) {
    car.moor = moor;
    if (moor) this.moored.set(who, car);
    else if (this.moored.get(who) === car) this.moored.delete(who);
  }
  /** One step of a boat: the water, the shore, and everything it runs into. Nobody at the wheel: it glides on. */
  sails(car: Loose, wish: Steering, boost: Boost | null = null) {
    const { ground, sea } = this;
    this.sailed.add(car);
    const manned = wish !== HANDS_OFF;
    const at = this.driverOf(car);
    if (at && manned && !isShip(car)) this.ploughs(car, at);
    const loops = car.float?.loops ?? 0;
    const shore = sail(car, wish, { ground, decks: this.flow.decks, sea, manned, boost });
    // The wind got below it, and it went over backwards. Whoever steers it is strapped in.
    if ((car.float?.loops ?? 0) > loops) {
      car.damage = Math.min(100, car.damage + OVER);
      this.flash("shout", car.x, car.y);
    }
    // One on its round that feels a bump comes off it. Much bigger ones do not even notice.
    for (const r of this.floaters(car.x, car.y)) {
      const { mass } = DRIVES[vehicleOf(ON_ROUND[r.boat ?? ""] ?? "splashback").drive];
      if (mass > car.mass * TOWERS) continue;
      if (collide({ ...car }, boxOfRound(r)) > 1.5) this.offRound(r);
    }
    const adrift = this.rafts.all.map((raft) => raft.meets(car));
    const hard = Math.max(shore, rams(car, this.flow), ...adrift);
    this.crash(car);
    const driver = this.driverOf(car);
    // Back on the water after a jump.
    const slam = car.float?.slam ?? 0;
    if (driver && slam > 1) driver.shake = Math.max(driver.shake, Math.min(0.3, slam * 0.05));
    if (hard < 2) return;
    if (isShip(car)) this.ships.bumped(car, hard);
    // A bump against a quay costs less than one against a wall.
    driver?.bumped(hard * SOFT);
    car.damage = Math.min(100, car.damage + harm(hard * SOFT, car.mass, 0));
    if (driver) driver.shake = Math.min(0.35, driver.shake + hard * 0.014);
    if (hard > 7) this.flash("glass", car.x, car.y);
  }

  /** Friction of something that lies or stands on its tyres. */
  protected slide(b: Box, slow: number) {
    const [c, s] = [Math.cos(b.dir), Math.sin(b.dir)];
    let [u, v] = [b.vx * c + b.vy * s, b.vy * c - b.vx * s];
    const less = (much: number, by: number) =>
      Math.abs(much) < by ? 0 : much - Math.sign(much) * by;
    u = less(u, slow * 0.5 * STEP);
    v = less(v, slow * 2 * this.grip * STEP);
    [b.vx, b.vy] = [u * c - v * s, u * s + v * c];
    b.spin = less(b.spin * Math.exp(-1.6 * STEP), 1.5 * STEP);
    b.x += b.vx * STEP;
    b.y += b.vy * STEP;
    b.dir += b.spin * STEP;
  }

  // --- Who buys what they stole ---

  /** Hands a car to a buyer. Who still sat in it gets out. Gives back what it pays, or null. */
  sell(car: Loose, pad: Pad): number | null {
    const offer = this.dealers.offer(pad, car);
    if ("no" in offer || this.dealers.on(pad)) return null;
    while (car.aboard.length > 0) this.letOut(car, true);
    this.putOut(car);
    this.dealers.start(pad, car);
    return offer.price;
  }
  /** They put this thing out of a yard on that truck (L7). False: it does not go. */
  loadsUp(by: Guest, k: Kerb, car: Loose): boolean {
    const near = Math.hypot(car.x - k.x, car.y - k.y) < TRUCK_NEAR * 1.3;
    if (!near || !hasRoom(car) || this.stands.taken.has(k.key)) return false;
    if (!stockOf(this.flow.city, k.key)) return false;
    this.stands.take(k.key, k.x, k.y);
    car.load = (car.load ?? 0) + 1;
    // Nobody calls the police for a pallet. But they mind when they see it.
    this.police.crime(by, "theft", k.x, k.y);
    return true;
  }
  /** What is on it is sold, and they keep the truck. Gives back what that pays, or null. */
  unloads(car: Loose, pad: Pad): number | null {
    const price = this.dealers.loadOf(pad, car);
    if (price !== null) car.load = 0;
    return price;
  }
  protected trade() {
    for (const { car, pad } of this.dealers.step(STEP)) {
      this.remove(car);
      if (pad.what !== "press") continue;
      this.flash("glass", pad.x, pad.y, 2);
      for (const g of this.guests) {
        if (Math.hypot(g.hero.x - pad.x, g.hero.y - pad.y) < 25) g.shake = 0.4;
      }
    }
  }

  // --- Fire and water ---

  private burn(car: Loose) {
    // Steel does not burn. And a ship only burns when its oil does: see `spills.ts`.
    if (Machines.isBox(car)) car.damage = 0;
    if (isShip(car)) return;
    if (car.damage < 85) return;
    if (car.fuse === Infinity) {
      car.fuse = car.damage >= 100 ? 2.5 : 6;
      this.flee(car);
    }
    if (car.fuse < -1) return;
    if (isBoat(car)) this.spills.oil.light(car.x, car.y, car.long / 2, car.by);
    // In a shop it does not burn alone.
    this.spread.light(car.x, car.y, car.h, 0, car.long / 2 + 0.7, 0.2 * STEP, car.by);
    car.fuse -= STEP;
    if (car.damage >= 100 && car.fuse > 2.5) car.fuse = 2.5;
    if (car.fuse > 0) return;
    if (car.vehicle.name === TRAMCAR) {
      // Never two cars of a tram at once, or you would see one bang instead of three.
      const wait = this.lastTram + 0.4 - this.now;
      if (wait > 0) {
        car.fuse = wait;
        return;
      }
      this.lastTram = this.now;
    }
    this.explode(car);
  }
  /** When a car of a tram exploded last. */
  private lastTram = -9;

  /** A tree or a wreck begins to burn. */
  private kindle(tree: Kerb | null, car: Loose | null) {
    const at = tree ?? car;
    if (!at || this.fires.some((f) => f.tree === at || f.car === at)) return;
    const own = tree
      ? { high: 4.4, size: 2.6, left: 45, water: 4 }
      : { high: 0.8, size: 1.4, left: 150, water: 3 };
    this.fires.push({ x: at.x, y: at.y, h: at.h, since: this.flow.now, tree, car, ...own });
    if (this.fires.length > 30) this.fires.shift();
  }

  private blaze() {
    for (let i = this.fires.length - 1; i >= 0; i--) {
      const f = this.fires[i] as Fire;
      f.left -= STEP;
      if (f.car) [f.x, f.y, f.h] = [f.car.x, f.car.y, f.car.h];
      const gone = f.car !== null && !this.loose.includes(f.car);
      if (f.water > 0 && f.left > 0 && !gone) continue;
      if (f.car) f.car.doused = true;
      // Nobody came in time: only a black spot is left of the tree.
      else if (f.tree && f.water > 0) this.stands.take(f.tree.key, f.tree.x, f.tree.y);
      this.fires.splice(i, 1);
    }
    this.shards.step(
      STEP,
      this.fires
        .filter((f) => Math.abs(f.h) <= APART)
        .map((f) => ({ ...f, by: f.car?.by ?? null })),
    );
    this.flow.blazes = [...this.fires, ...this.spread.blazes];
  }

  /** Where the water of a fire engine goes: straight ahead. */
  protected jetOf(car: Loose): Jet {
    const [c, s] = [Math.cos(car.dir), Math.sin(car.dir)];
    const from = { x: car.x + c * 1.5, y: car.y + s * 1.5 };
    return { ...from, tx: from.x + c * CANNON, ty: from.y + s * CANNON };
  }
  /** The cannon of a fire engine is on, and everything in the way gets it. */
  spray(car: Loose): Jet {
    const [c, s] = [Math.cos(car.dir), Math.sin(car.dir)];
    const from = this.jetOf(car);
    const inJet = (x: number, y: number, more: number) => {
      const [dx, dy] = [x - from.x, y - from.y];
      const a = dx * c + dy * s;
      return a > 2 && a < CANNON + 1 && Math.abs(dy * c - dx * s) < 0.6 + a * 0.05 + more;
    };
    for (const w of this.flow.people.walkers) {
      if (!inJet(w.x, w.y, 0.3)) continue;
      this.mess.fires.delete(w);
      // It throws them over, but nobody needs an ambulance for that.
      this.flow.people.hit(w, c * 11, s * 11, true);
    }
    for (const o of this.loose) {
      if (o === car || Math.abs(o.h - car.h) > APART || !inJet(o.x, o.y, o.wide / 2)) continue;
      const push = (9000 / o.mass) * STEP;
      [o.vx, o.vy] = [o.vx + c * push, o.vy + s * push];
      // In time: it does not explode any more.
      if (o.damage < 100 && o.fuse !== Infinity) this.heal(o, 80);
    }
    for (const f of this.fires) if (inJet(f.x, f.y, f.size / 2)) f.water -= STEP * 2;
    for (const p of this.shells.pools) if (inJet(p.x, p.y, 1.5)) p.left -= STEP * 5;
    this.spread.quench((x, y) => inJet(x, y, 1.2));
    return from;
  }

  /** Bang. How big, that says `bangOf`. Who caused it also gets the money for all that follows from it. */
  private explode(car: Loose) {
    const bang = bangOf(car);
    const tank = car.trailer?.kind === "tank";
    car.damage = 100;
    car.fuse = -2;
    this.kindle(null, car);
    const { x, y } = car.trailer && tank ? car.trailer : car;
    if (tank) car.trailer = null;
    this.burst({ x, y, h: car.h }, bang, car.by, car);
  }
  /** An explosion at a spot. `car`: what exploded there, or null for a rocket. `safe`: the tank that shot it takes no harm. */
  burst(
    at: { x: number; y: number; h: number },
    bang: Bang,
    by: Guest | null,
    car: Loose | null,
    safe: Loose | null = null,
  ) {
    const { wrecks, pushes, spreads, pays, pierces = 1 } = bang;
    const { x, y, h } = at;
    const own = car ? undefined : (by ?? undefined);
    // Of the army: it leaves their own soldiers and what they drive alone, or one rocket would be the end of a squad.
    const theirs = !car && by?.police === true;
    this.show({ kind: "blast", x, y, h, size: pushes }, car ?? undefined, own);
    const away = (px: number, py: number): [number, number, number] => {
      const [dx, dy] = [px - x, py - y];
      const far = Math.hypot(dx, dy) || 1;
      return [dx / far, dy / far, far];
    };
    for (const g of this.guests) {
      // A car that explodes is nobody's weapon, whoever began it.
      if (!car && !this.reaches(by, g)) continue;
      g.blasted(x, y, pushes, car);
    }
    // Parked cars and those in traffic come loose first, then all of them fly.
    for (const k of this.roundOf(x, y, pushes)?.kerbs ?? []) {
      const [nx, ny, far] = away(k.x, k.y);
      if (far > pushes) continue;
      if (k.what === "car") this.unpark(k);
      else if (k.what === "tree") {
        if (far < wrecks * 1.3) this.kindle(k, null);
      } else if (k.what === "loose") {
        this.stands.take(k.key, k.x, k.y);
        if (k.pole) this.show({ kind: "topple", x: k.x, y: k.y, h: k.h, vx: nx, vy: ny });
      }
    }
    for (const b of [...this.flow.bodies]) {
      if (Math.abs(b.h - h) > 4) continue;
      if (b.kind === "tram") {
        // It is heavy: only fire right beside it, or a big one, throws it off its rails.
        const near = spreads ? pushes * 0.8 : wrecks;
        if (boxesOf(b).some((o) => inBox(o, x, y, near))) this.derail(b, by);
      } else if (away(b.x, b.y)[2] < pushes && b.vehicle) this.outOfTraffic(b);
    }
    if (Math.abs(h) < SHIP.deck + 3) this.spills.oil.light(x, y, Math.max(1.5, wrecks), by);
    for (const c of this.loose) {
      if (c === car) continue;
      // A ship of a hundred metres does not move because of that, but it does get a hole.
      if (isShip(c)) {
        this.spills.hit(c, x, y, bang, by);
        continue;
      }
      const [nx, ny, middle] = away(c.x, c.y);
      // Of something long the end can be close by.
      const far = Math.max(0, middle - Math.max(0, c.long / 2 - 2.5));
      if (far > pushes) continue;
      // What has springs goes up on the side of the blast, and over when it is close.
      if (hasHeft(c)) blast(c, x, y, pushes);
      else {
        const force = Math.min(12, ((1 - far / pushes) * 16 * 1500) / c.mass + 1);
        c.vx += nx * force;
        c.vy += ny * force;
        c.spin += (c.dice - 0.5) * 6;
      }
      if ((!car && this.spares(c, by)) || (c === safe && isTank(c))) continue;
      if (theirs && this.police.owns(c)) continue;
      const steel = STEEL[c.vehicle.name];
      const armour = steel ?? ARMOUR[c.vehicle.name];
      if (this.police.owns(c)) this.police.provoked(by, c);
      if (armour && far < wrecks) {
        // It takes more than one.
        c.by = by ?? c.by;
        c.damage = Math.min(100, c.damage + 110 * armour * pierces);
        if (c.damage >= 100) c.fuse = Math.min(c.fuse, 0.4 + c.dice * 0.6);
      } else if (far < wrecks) {
        c.by = by ?? c.by;
        c.damage = 100;
        // One after the other, so you see it roll on.
        c.fuse = Math.min(c.fuse, 0.4 + far / 40 + c.dice * 0.6);
      } else if (spreads && !steel && !this.driverOf(c) && !Machines.isBox(c)) {
        // It flies away on fire. A moment later it goes too, somewhere else.
        c.by = by ?? c.by;
        c.damage = Math.max(c.damage, 92);
        c.fuse = Math.min(c.fuse, 1 + 1.6 * (far / pushes) + c.dice * 1.3);
      } else {
        c.by ??= by;
        c.damage = Math.min(Math.max(84, c.damage), c.damage + 30 * (armour ?? 1));
      }
    }
    // Whoever was still in there comes out burning, each to another side.
    if (car) {
      const stayed = car.aboard.splice(0).slice(0, 7);
      stayed.forEach((look, k) => {
        const turn = car.dir + 1.2 + (k * 6.28) / stayed.length;
        this.flow.people.join(car.x + Math.cos(turn) * 1.4, car.y + Math.sin(turn) * 1.4, look);
      });
    }
    for (const w of this.flow.people.walkers) {
      const [nx, ny, far] = away(w.x, w.y);
      if (far >= pushes || (theirs && isSoldier(w.kind.name))) continue;
      const counts = this.flow.people.hit(w, nx * 16, ny * 16);
      if (w.state === "fly") this.mess.ignite(w, 5.5);
      if (counts) this.fells(by, w.x, w.y, w.hurt ? w.kind.name : undefined);
    }
    if (by) this.chains.set(by, this.now + CHAIN);
    // On a bridge over it the street does not notice.
    const low = Math.abs(h) <= APART;
    if (low) this.shards.blast(x, y, 0, pushes, by, car !== null);
    this.wrecks(x, y, h, 0, pushes, by);
    if (low) this.shards.lights(x, y, h, wrecks, by);
    this.flow.people.alarm(x, y, Math.max(LOUD, pushes * 2.4), PANIC);
    this.police.crime(by, "blast", x, y);
    const what = car ? wreckOf(car.vehicle.name) : "blast";
    if (pays > 0) this.harms(by, { what, much: pays }, x, y);
  }
}

export const boxOfTractor = (r: Rounder): Box => ({
  x: r.x,
  y: r.y,
  dir: Math.atan2(r.dy, r.dx),
  vx: 0,
  vy: 0,
  spin: 0,
  long: TRACTOR.long,
  wide: TRACTOR.wide,
  mass: 5000,
});

/** Whether two boxes lie over each other. Five spots along each are close enough. */
const overlap = (a: Box, b: Box): boolean =>
  [
    [a, b],
    [b, a],
  ].some(([p, q]) => {
    const [o, i] = [p, q] as [Box, Box];
    const [c, s] = [Math.cos(i.dir), Math.sin(i.dir)];
    return [-0.45, -0.22, 0, 0.22, 0.45].some((t) =>
      inBox(o, i.x + c * t * i.long, i.y + s * t * i.long, i.wide * 0.35),
    );
  });

/** Whether a hook at a height is about at the top of something. */
const touches = (top: number, h: number) => h < top + 0.8;

/** A yard vehicle, and its trailer. */
export function boxesOfHauler(h: Hauler): Box[] {
  const { long, wide } = vehicleOf(h.vehicle);
  const still = { vx: 0, vy: 0, spin: 0 };
  const own = { x: h.x, y: h.y, dir: Math.atan2(h.dy, h.dx), ...still, long, wide, mass: 6000 };
  const t = h.trailer;
  if (!t) return [own];
  const dir = Math.atan2(t.dy, t.dx);
  return [own, { x: t.x, y: t.y, dir, ...still, long: 12.2, wide: 2.5, mass: 9000 }];
}

/** One body of the traffic as boxes, one per car of a tram. */
export function boxesOf(b: Body): Box[] {
  const parts = b.kind === "tram" ? 3 : b.trailer ? 2 : 1;
  const spot = { x: 0, y: 0 };
  return Array.from({ length: parts }, (_, k): Box => {
    const long = b.long / parts;
    const s = b.s - b.long / 2 + (k + 0.5) * long;
    b.locate(s - long * 0.3, spot);
    const [px, py] = [spot.x, spot.y];
    b.locate(s + long * 0.3, spot);
    const dir = Math.atan2(spot.y - py, spot.x - px);
    const [vx, vy] = [Math.cos(dir) * b.v, Math.sin(dir) * b.v];
    const [x, y] = [(px + spot.x) / 2, (py + spot.y) / 2];
    return { x, y, dir, vx, vy, spin: 0, long, wide: b.wide, mass: 1500 * parts };
  });
}

/** Whether somebody comes up the ramp of a truck, or stands on it already. Then the truck is no wall. */
export function onRampOf(o: Loose | Body, x: number, y: number, h: number): boolean {
  if (o.vehicle?.name !== "ramptruck") return false;
  const [dx, dy] = "dir" in o ? [Math.cos(o.dir), Math.sin(o.dir)] : [o.dx, o.dy];
  const [ex, ey] = [x - o.x, y - o.y];
  const [a, b] = [ex * dx + ey * dy, ey * dx - ex * dy];
  if (h > 0.2) return a < TRUCK_RAMP.a1 + 3.5;
  return a < TRUCK_RAMP.a0 + 1.5 && Math.abs(b) < TRUCK_RAMP.half - 0.3;
}

export const boxOfCart = (c: Cart): Box => {
  const [long, wide] = cartSize(c.vendor);
  const dir = Math.atan2(c.dy, c.dx);
  return { x: c.x, y: c.y, dir, long, wide, vx: 0, vy: 0, spin: 0, mass: 0 };
};
