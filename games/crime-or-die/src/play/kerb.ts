/** What stands round a player, one by one. `nearby.ts` finds it. */
import type { Box } from "../drive/car";
import type { FenceKind } from "../drive/fencekind";
import type { Rgb, Vehicle } from "../drive/vehicles";
import type { ZoneName } from "../map/settings";

/** Which car stands on a parking place: the drawer knows, because it painted it there. */
export type ParkedLook = (zone: ZoneName, dice: number) => { vehicle: Vehicle; colour: Rgb };

/** A small thing on the kerb: a parked car, a tree or something that breaks. */
export interface Kerb {
  key: string;
  x: number;
  y: number;
  dx: number;
  dy: number;
  dice: number;
  zone: ZoneName;
  what: "car" | "tree" | "loose" | "block";
  /** A street lamp. */
  pole?: boolean;
  /**
   * Nothing takes it away and it does not burn: a tree of another land. Those are drawn by the square, and the drawer does not ask which of
   * them are gone.
   */
  stays?: boolean;
  /** How high a tree is, in metres. Not given: as those in the city. */
  high?: number;
  /** Metres from its middle that you cannot get through on foot. */
  round?: number | undefined;
  /** For a vehicle on a place of its own: which one. */
  name?: string | undefined;
  /** For a block: how long and how wide. */
  size?: readonly [number, number] | undefined;
  /** How high it stands: below zero on the floor of a storm drain. */
  h: number;
  /** What it is made of, for the pieces that fly when a car drives through it. */
  made?: string | undefined;
  /** For containers: how many stand on top of each other. */
  box?: number | undefined;
  /** For what can stand before a shop it does not fit: its number in `SPOT`. */
  front?: number | undefined;
}
/** One panel of a fence. `piece`: it belongs to a building that is open to the street, or stands in there. */
export interface Panel extends Box {
  key: string;
  kind: FenceKind;
  piece?: boolean;
}
/** A wall that stands on ground of its own. Without a height it goes for everybody. */
export interface Wall extends Box {
  h?: number;
  /** In a car park building: see `GarageWall`. */
  low?: boolean;
  bar?: boolean;
  /** What is left of a wall of an open building. For a car that is a panel, because it can break. */
  piece?: boolean;
}
