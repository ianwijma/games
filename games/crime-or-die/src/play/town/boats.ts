/**
 * What lies at the piers, from the map: where somebody can step into a boat, the closest ones and the marinas. Many ask these. A boat that
 * came loose is in `features/boats/`, who buys one in `features/dealers/`, and the hatch of a safehouse in `features/safehouses/`. No screen.
 */
import { ashore } from "../afloat";
import type { Kerb } from "../kerb";
import { type Marina, marinasOf } from "../marinas";
import { boxOfKerb } from "../nearby";
import type { Town } from "../town";
import type { Spot } from "./piers";

/** Where somebody stands dry who wants to get in a boat at a pier. Null: only from the water. */
export function berth(town: Town, k: Kerb): Spot | null {
  let at = town.berths.get(k.key);
  if (at === undefined) {
    const box = boxOfKerb(k, town.stands.vehicleAt(k));
    const { x, y, dry } = ashore(box, town.ground, () => true);
    at = dry ? { x, y } : null;
    town.berths.set(k.key, at);
  }
  return at;
}
/** The closest place at a pier with water under it, where somebody can step into a boat. */
export function mooringNear(town: Town, x: number, y: number): Kerb | undefined {
  const { moored, taken } = town.stands;
  const far = (k: Kerb) => Math.hypot(k.x - x, k.y - y);
  return moored
    .filter((k) => !taken.has(k.key))
    .sort((p, q) => far(p) - far(q))
    .find((k) => town.ground.wet(k.x, k.y) && town.berth(k) !== null);
}
/** The closest boats at a pier that somebody can step into, and from where. What is easy to miss comes later. */
export function boatsNear(
  town: Town,
  x: number,
  y: number,
  most: number,
): (Spot & { label: string; key: string })[] {
  const { stands } = town;
  const far = (k: Kerb) => Math.hypot(k.x - x, k.y - y);
  const all = stands.moored.filter((k) => !stands.taken.has(k.key));
  const out: ReturnType<Town["boatsNear"]> = [];
  for (const k of all.sort((p, q) => far(p) - far(q))) {
    const at = town.berth(k);
    if (at) out.push({ key: k.key, label: stands.vehicleAt(k).label, ...at });
    if (out.length >= most) break;
  }
  return out;
}
/** Where many boats lie together, the biggest ones first. */
export function marinas(town: Town): readonly Marina[] {
  town.havens ??= marinasOf(town.stands.moored);
  return town.havens;
}
/** The boat of such a place that somebody can step into from the closest to a spot, and from where. */
export function berthAt(
  town: Town,
  { boats }: Marina,
  x: number,
  y: number,
): (Spot & { key: string }) | null {
  const { taken } = town.stands;
  const far = (k: Kerb) => Math.hypot(k.x - x, k.y - y);
  for (const k of boats.filter((o) => !taken.has(o.key)).sort((p, q) => far(p) - far(q))) {
    const at = town.berth(k);
    if (at) return { ...at, key: k.key };
  }
  return null;
}
