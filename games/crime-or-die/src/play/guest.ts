/** Somebody who plays, as the town sees them, and their body. */
import type { Box } from "../drive/car";
import type { Haul } from "../features/burglary/types";
import type { Friend } from "../people/health";
import type { Company } from "../shops/company";
import type { Foe } from "../shops/person";
import type { Walker } from "../traffic/walker";
import type { Gain } from "./combo";
import type { Drop } from "./drop";
import type { Law } from "./law";
import type { End } from "./lives";
import type { Loose } from "./loose";
import type { Muzzle } from "./muzzle";
import type { Nearby } from "./nearby";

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
  /** They hide in a big bin: see `features/bins/player.ts`. */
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
  /** Breaks the shop windows round a spot, with a weapon or a car. Of an explosion see `features/glass/rules.ts`. */
  cracks?(x: number, y: number, reach: number, vx: number, vy: number): number;
  /** How much their picture shakes. */
  shake: number;
  /** Where they look: at themselves, or at the hook of the crane they work. */
  focus(): { x: number; y: number };
  /** Whether this hangs on their hook or lies on their forks. */
  holds(car: Loose): boolean;
  /** Something that drives or falls touches them, with this speed. */
  struck(b: Box, vx: number, vy: number): void;
  /** Something explodes here. `car` is what it was, or null. `shop`: where, 0 is the street. `h`: how high, on the street. */
  blasted(x: number, y: number, reach: number, car: Loose | null, shop?: number, h?: number): void;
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
