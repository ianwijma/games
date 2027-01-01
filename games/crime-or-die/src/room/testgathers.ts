/** For the tests of what the owner's device tells a player, `gathers*.test.ts`: things to put at sea, and what came along of them. */
import { vi } from "vitest";
import type { Rig } from "../features/docks/types";
import type { Flying } from "../features/helicopters/types";
import type { Pool } from "../play/shells";
import { SEA, type Sea } from "./testsea";


export function must<T>(v: T | null | undefined): T {
  if (v === null || v === undefined) throw new Error("missing");
  return v;
}
export interface Spot {
  x: number;
  y: number;
}
export const at = (dx: number, dy: number): Spot => ({ x: SEA.x + dx, y: SEA.y + dy });
export const idsOf = (all: readonly { id: number }[]) => all.map((o) => o.id);

export const pool = (more: Partial<Pool> = {}): Pool => ({
  ...{ ...SEA, h: 0.5, left: 3, by: null, shop: 0, wide: 2.6 },
  ...more,
});
export const flying: Flying = {
  ...{ ...SEA, h: 9, dir: 1, lx: SEA.x, ly: SEA.y, sees: false, whole: 1, falls: false },
  ...{ army: false, gun: "off", gx: SEA.x, gy: SEA.y },
};
export const rig = (crane: string, more: Partial<Rig> = {}): Rig => ({
  ...{ crane, turn: 1, out: 10, high: 20, ...SEA, load: null },
  ...more,
});
/** What the fire of a building looks like from the street: that follows from the building, and there is none out here. */
export const outside = ({ live }: Sea, what: "smoke" | "walls", all: unknown[]) =>
  vi.spyOn(live.town.systems.fire.spread, what, "get").mockReturnValue(all as never);
