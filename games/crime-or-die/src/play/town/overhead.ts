/** What hides somebody from above. Who looks for them from there is in the folder of the helicopters. No screen. */
import type { Guest } from "../guest";
import type { Kerb } from "../kerb";
import type { Town } from "../town";

/** Metres from the trunk of a tree that its leaves hide somebody from the air. */
const CROWN = 2.4;

/** Whether something hangs over somebody, so nobody sees them from the air: a roof, a bridge or a tree. */
export function covered(town: Town, { near }: Guest, x: number, y: number, h: number): boolean {
  if (town.floors.covered(x, y, h)) return true;
  const under = (k: Kerb) => Math.hypot(k.x - x, k.y - y) < CROWN && Math.abs(k.h - h) < 2;
  return near.kerbs.some((k) => k.what === "tree" && under(k));
}
