/**
 * A warehouse and a yard with supplies on paper, for the tests of the warehouses. Only where they are is made up: the hall is furnished by
 * the game, its big door has the pieces of the game, and what is taken counts as in `Stands`.
 */
import { vehicleOf } from "../../drive/vehicles";
import type { House } from "../../map/finder";
import { type City, SPOT } from "../../map/types";
import type { Kerb } from "../../play/kerb";
import type { Loose } from "../../play/loose";
import { roomOf } from "../../shops/floors";
import { type Piece, piecesOf } from "../../shops/pieces";
import type { Depot } from "../../shops/roomparts";
import type { Mall, Unit } from "../../shops/unit";
import { warehouseFloor } from "../../shops/warehouse";

/** A hall at a slant. Every building with a number of its own stands at the same spot, so only its name says which one it is. */
export function hallOn({ island = 0, index = 12 } = {}): Unit {
  const at = { x: 100, y: 200, ux: 0.6, uy: -0.8 };
  const house: House = { ...{ island, index, width: 60, depth: 40, height: 9 }, ...at };
  const title = { name: "Paper", slogan: "Made of it.", sign: "PAPER" };
  const site = { x: 103, y: 196, wide: 46, deep: 32, gate: 20, door: 15, side: false };
  const mall: Mall = {
    ...{ house, levels: 1, title, zone: "industry", seed: 4212 },
    warehouse: { site },
  };
  const [hall] = warehouseFloor(mall);
  if (!hall) throw new Error("No hall");
  return hall;
}
export const HALL = hallOn();
export const depotOf = (u: Unit): Depot => {
  const depot = roomOf(u).halls?.depot;
  if (!depot) throw new Error("No big door");
  return depot;
};
/** The pieces that its big door is made of. */
export const gateOf = (u: Unit): Piece[] => piecesOf(u, roomOf(u)).filter((p) => p.gate);

/** Two islands. What lies at a number on the one is something else on the other, and nobody pays for the bench. */
export const CITY = {
  islands: [
    { spotKind: [SPOT.pallet, SPOT.bench, SPOT.spool, SPOT.pallet] },
    { spotKind: [SPOT.tyres, SPOT.crate, SPOT.bench, SPOT.barrel] },
  ],
} as unknown as City;

/** What is gone, as in `play/nearby.ts`: what is gone already is no news. `said` has the rest, in the order that it was told. */
export function standsOn(said: unknown[][]) {
  const taken = new Set<string>();
  return {
    taken,
    roomIn: (u: Unit) => ({ room: roomOf(u), pieces: piecesOf(u, roomOf(u)) }),
    take(key: string, x: number, y: number) {
      if (taken.has(key)) return;
      taken.add(key);
      said.push(["take", key, x, y]);
    },
  };
}
export const thing = (key: string, x: number, y: number, h = 0): Kerb =>
  ({ key, x, y, h, dx: 1, dy: 0, dice: 0, what: "loose" }) as Kerb;
/** A car of the game that nobody sits in, and with nothing on it: not even a zero, as one that was never loaded. */
export const truck = (name: string, x: number, y: number, more: Partial<Loose> = {}): Loose =>
  ({
    ...{ vehicle: vehicleOf(name), x, y, vx: 0, vy: 0 },
    ...{ damage: 0, aboard: [], driven: false, ...more },
  }) as unknown as Loose;
