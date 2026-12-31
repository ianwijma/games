/** A shop with everything in it, and a floor of a mall with its shops. */
import type { Belt } from "./belt";
import type { Tables } from "./casino";
import type { FindWay } from "./duty";
import type { Grid } from "./grid";
import type { Rgb, ShopKind } from "./kind";
import type { BankParts, Care, CivicParts, Crew, Den, Depot, Lock, Rack } from "./roomparts";
import type { Placed, Point, Rect, Side, Stand } from "./spots";
import type { Unit } from "./unit";

export interface Till extends Rect {
  /** Where a customer pays, and where the one behind it stands. */
  pay: Stand;
  serve: Stand;
  /** In a mall: whose till it is. */
  of?: Unit;
}
export interface Room {
  kind: ShopKind;
  wide: number;
  deep: number;
  /** The middle of the front door, and half its width. */
  door: number;
  half: number;
  /** Where the shop ends and the back room begins, and the middle of the door between them. */
  split: number;
  inner: number;
  walls: Side[];
  counters: Rect[];
  tills: Till[];
  things: Placed[];
  /** Spots where a customer can look at something, all within reach of the door. */
  spots: Stand[];
  grid: Grid;
  /** For a sushi train. */
  belt?: Belt;
  /** For a casino: who works and plays at its tables. For a restaurant: who sits there. */
  tables?: Tables;
  /** For a floor of a mall: its shops, escalators and doors. */
  halls?: Halls;
  /** A counter in a food court: no glass and no door, you stand before it. */
  open?: boolean;
}

/** A shop in a mall: where it lies on its floor, and its own room. `flip`: its door looks the other way. */
export interface Stall {
  unit: Unit;
  room: Room;
  rect: Rect;
  flip: boolean;
}
/** An escalator: where you step on, and where you come off on the other floor. */
export interface Lift extends Stand {
  to: number;
  out: Stand;
  /** Stairs: nothing carries you, you walk. */
  stairs?: boolean;
}
/** A door to the street: its middle on the wall, and the way out. */
export interface Exit extends Stand {
  half: number;
}

export interface Halls {
  stalls: Stall[];
  lifts: Lift[];
  exits: Exit[];
  /** Behind the shops: storerooms nobody gets into. */
  dark: Rect[];
  /** What stands in the hall itself. */
  things: Placed[];
  /** How many of the walls of the room are those round the building. They come first. */
  outer: number;
  // Only in a hotel:
  /** The doors of the rooms, and floors in another colour. */
  locks?: Lock[];
  rugs?: (Rect & { colour: Rgb; pattern?: ShopKind["floor"]["pattern"] })[];
  /** Floor of ordinary shops with a door of their own on the street, or ground that is outside. */
  others?: Rect[];
  /** Where there is floor, when that is not everywhere. */
  floor?: Rect[];
  /** Who stands in here is in the lift. */
  cabin?: Rect;
  desk?: Rect & { colour: Rgb };
  /** Only in a bank: its counters, its vault and the doors nobody gets through. */
  bank?: BankParts;
  /** Only in a warehouse: its big door, and the room behind that. */
  depot?: Depot;
  /** Only in a safehouse. */
  den?: Den;
  /** Where somebody works who is not at a till, and where a guard stands. */
  posts?: Stand[];
  guards?: Stand[];
  // Only in a building where people work: what is drawn there in a way of its own, who goes round in it, what you can
  // take there, how somebody walks from one spot to another, and what the room at a spot is called.
  civic?: CivicParts;
  crew?: Crew[];
  racks?: Rack[];
  /** Only in a hospital: beds for whoever plays. */
  care?: Care;
  way?: FindWay;
  placeAt?: (p: Point) => string | null;
}
