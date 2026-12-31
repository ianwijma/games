/**
 * Supplies out of yards and off building sites (L7 of the feedback): pallets, cable drums and the like, that somebody puts on a
 * truck of their own and sells. Machines somebody drives away themselves: see `dealers.ts`. Pure.
 */
import type { Vehicle } from "../drive/vehicles";
import { type City, SPOT } from "../map/types";
import type { Loose } from "./loose";

/** What is worth taking, and what it is called. */
const THINGS: Readonly<Partial<Record<number, string>>> = {
  [SPOT.pallet]: "pallet",
  [SPOT.spool]: "cable drum",
  [SPOT.tyres]: "stack of tyres",
  [SPOT.barrel]: "barrel",
  [SPOT.crate]: "crate",
};
/** Dollars for one of them, at the harbour. */
export const EACH = 80;
/** Metres from who takes it, and from there to the truck. */
export const [AT_HAND, TRUCK_NEAR] = [1.9, 14] as const;

/** How many of them fit on it. 0: they do not. */
export function bedOf({ name, family }: Pick<Vehicle, "name" | "family">): number {
  if (name === "flatbed") return 8;
  if (family === "truck") return 6;
  // A tow truck only has a hook.
  return family === "van" ? 4 : family === "pickup" && name !== "hookjaw" ? 3 : 0;
}
type Truck = Pick<Loose, "vehicle" | "load" | "damage" | "aboard" | "driven">;
/** Whether one more fits on it, and nobody who lives here sits in it. */
export const hasRoom = ({ vehicle, load = 0, damage, aboard, driven }: Truck): boolean =>
  load < bedOf(vehicle) && damage < 85 && !driven && aboard.length === 0;
/** What this thing in the city is called, by its key. Null: nobody pays for it. */
export function stockOf({ islands }: Pick<City, "islands">, key: string): string | null {
  const [, island, spot] = /^spot:(\d+):(\d+)$/.exec(key) ?? [];
  const kind = islands[Number(island)]?.spotKind[Number(spot)];
  return kind === undefined ? null : (THINGS[kind] ?? null);
}
