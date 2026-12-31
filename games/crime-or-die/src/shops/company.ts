/**
 * The people round whoever plays that live on every page by themselves: those in a shop, on a floor of a mall or in a
 * station. What somebody does to them goes over the wire by the number of the place and their number in it. No screen.
 */
import type { Rng } from "../map/num";
import type { Trouble } from "../people/temper";
import type { Person } from "./inside";
import type { Point, Room, Stand } from "./layout";
import type { Foe } from "./nerves";
import type { Unit } from "./units";

export interface Company {
  /** This place as a number, the same on every device. Never 0, because that is the street. */
  readonly id: number;
  /** Number so much is always the same one, or the same place for a customer. Whoever is `gone` is not in there now. */
  readonly people: readonly Person[];
  /** From the map to the place, and back, for a spot and for a direction. */
  toRoom(x: number, y: number): Point;
  toMap(a: number, b: number): [number, number];
  wayOnMap(da: number, db: number): [number, number];
  /** Whether a spot on the map lies in it. */
  covers(x: number, y: number): boolean;
  /** Metres from the street to the floor somebody stands on. In a shop that is 0. */
  heightOf(p: Person): number;
  /** Number so much goes down, pushed this way. `hurts`: for longer. `foe`: who did it. */
  floor(n: number, vx: number, vy: number, hurts: boolean, burns: boolean, foe?: Foe | null): void;
  /** A blow that leaves them standing. */
  stagger(n: number, vx: number, vy: number, foe?: Foe | null): void;
  /** Something bad happens there, such as a shot, or it burns. */
  panic(at: Point, what?: Trouble | "fire", foe?: Foe | null): void;
}

/** What those who come, go and get scared need of the shop they are in: see `comings.ts` and `nerves.ts`. It is an `Inside`. */
export interface ShopFloor {
  readonly unit: Unit;
  readonly room: Room;
  readonly rng: Rng;
  readonly people: readonly Person[];
  browse(): Stand;
  way(from: Point, to: Point): Point[] | null;
  turns(p: Person, to: Stand, dt: number): void;
  sees(p: Point, q: Point): boolean;
}

/** Stations have a number below this, and shops one above it. */
export const HALLS = 100_000;
export const hallId = (island: number, stop: number): number => 1 + island * 1000 + stop;
/** Which island and which stop that number stands for. */
export const stopOf = (id: number): { island: number; stop: number } => ({
  island: Math.floor((id - 1) / 1000),
  stop: (id - 1) % 1000,
});
/** Whether this is the number of a station. */
export const isHall = (place: number): boolean => place > 0 && place < HALLS;
/** The number of a shop, out of a hash of its name. */
export const shopId = (hash: number): number => (hash < HALLS ? hash + HALLS : hash);
