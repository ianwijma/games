/**
 * What lies at the piers, from the map: where somebody can step into a boat, the closest ones and the marinas, the hatches of the safehouses by
 * the water, and where somebody buys boats. Many ask these. A boat that came loose is in `boats.ts`. No screen.
 */
import type { House } from "../../map/finder";
import { denDoor, densOf } from "../../shops/den";
import { ashore } from "../afloat";
import { type Dock, docksOf } from "../docks";
import type { Kerb } from "../kerb";
import { type Marina, marinasOf } from "../marinas";
import { boxOfKerb } from "../nearby";
import type { Town } from "../town";
import { type WaterDoor, waterDoorsOf } from "../waterdoor";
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

/** The hatches by the water that go to a safehouse. */
export function waterDoors(town: Town): readonly WaterDoor[] {
  if (town.byWater) return town.byWater;
  const { flow, ground, stands } = town;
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
  const shore = { moored, wet: ground.wet, blocked, berth: (k: Kerb) => town.berth(k) };
  town.byWater = waterDoorsOf(doors, shore);
  return town.byWater;
}

/** Where somebody buys boats: see `docks.ts`. */
export function docks(town: Town): Dock[] {
  const { ground, stands, flow } = town;
  // Not where a crane or a ship is at work.
  const blocked = (x: number, y: number) => !flow.works.isClear(x, y, 6);
  // A boat of the most usual size, along the pier.
  const boat = { long: 7, wide: 2.4, vx: 0, vy: 0, spin: 0, mass: 1 };
  return docksOf({
    ...{ moored: stands.moored, wet: ground.wet, blocked },
    berth: (k) => town.berth(k),
    foot: (x, y, dir) => {
      const at = ashore({ x, y, dir, ...boat }, ground, () => true);
      return at.dry ? { x: at.x, y: at.y } : null;
    },
  });
}
