/**
 * Where a job for the whole group begins and ends: a car that waits on the place of a parked one, and the closest shop of a
 * kind. No screen.
 */
import type { Rgb, Vehicle } from "../drive/vehicles";
import { doorOf } from "../shops/layout";
import type { Rect } from "../shops/spots";
import { onMapOf, unitsOf } from "../shops/units";
import { between, type Spot } from "./cargo";
import type { JobCrew } from "./jobdef";
import type { Kerb } from "./kerb";
import type { Loose } from "./loose";
import type { Town } from "./town";

/** Metres from somebody in the crew that such a car waits, at least and at most. */
const [CLOSE, FAR] = [63, 330] as const;
/** How far around it looks for a shop, step by step. */
const LOOKS = [600, 1200, 2400] as const;

/** Whether a straight way goes through a rectangle, on a plan of its own: that of a hall, or of a ship. */
export function crosses(
  r: Rect,
  p: { a: number; b: number },
  q: { a: number; b: number },
): boolean {
  let [from, to] = [0, 1];
  for (const [at, way, lo, hi] of [
    [p.a, q.a - p.a, r.a0, r.a1],
    [p.b, q.b - p.b, r.b0, r.b1],
  ] as const) {
    if (Math.abs(way) < 1e-6) {
      if (at < lo || at > hi) return false;
      continue;
    }
    const [one, two] = [(lo - at) / way, (hi - at) / way];
    from = Math.max(from, Math.min(one, two));
    to = Math.min(to, Math.max(one, two));
  }
  return from <= to;
}
/** How close the closest of the crew is to a spot. */
export function leastOf(jobs: JobCrew): (s: Spot) => number {
  const crew = jobs.members.map((g) => g.hero);
  return (s) => Math.min(...crew.map((h) => between(h, s)));
}
/** A car of a job on the place of a parked one, that nobody sits in. */
export function parks(
  town: Town,
  kerb: Pick<Kerb, "x" | "y" | "dx" | "dy">,
  [vehicle, colour]: readonly [Vehicle, Rgb],
  dice: number,
): Loose {
  const dir = Math.atan2(kerb.dy, kerb.dx);
  const car = town.free(vehicle, [...colour], dice, kerb.x, kerb.y, dir);
  return Object.assign(car, { driven: false, aboard: [] });
}
/** Somewhere close by, but not in sight. Null: nothing is parked there. */
export function parksNear(town: Town, jobs: JobCrew, what: readonly [Vehicle, Rgb]): Loose | null {
  const { stands } = town;
  const least = leastOf(jobs);
  const { x = 0, y = 0 } = jobs.members[0]?.hero ?? {};
  for (let k = 0; k < 40; k++) {
    const [way, far] = [jobs.dice() * Math.PI * 2, 90 + jobs.dice() * 180];
    const fits = (o: Kerb) => isParked(o, stands.taken) && least(o) > CLOSE && least(o) < FAR;
    const spot = stands.kerbsNear(x + Math.cos(way) * far, y + Math.sin(way) * far).find(fits);
    if (!spot) continue;
    stands.clearWay(spot, 4, 4);
    return parks(town, spot, what, jobs.dice());
  }
  return null;
}
/** A parked car on the street that is still there. */
export const isParked = (o: Kerb, taken: ReadonlySet<string>): boolean =>
  o.what === "car" && Math.abs(o.h) < 0.3 && !taken.has(o.key);

/** On the road before the closest shop of this kind, that is no closer than `least` metres. */
export function beforeShop(town: Town, from: Spot, kind: string, least: number): Spot | null {
  const { finder, city } = town.flow;
  const { x, y } = from;
  for (const reach of LOOKS) {
    let [best, nearest] = [null as Spot | null, Number.POSITIVE_INFINITY];
    for (const h of finder.housesIn(x - reach, y - reach, x + reach, y + reach)) {
      for (const u of unitsOf(city, h)) {
        if (u.kind.id !== kind || u.face !== "front") continue;
        const [px, py] = onMapOf(u, doorOf(u.kind, u.wide, u.seed).door, -4.5);
        const far = between({ x: px, y: py }, from);
        if (far > least && far < nearest) [best, nearest] = [{ x: px, y: py }, far];
      }
    }
    if (best) return best;
  }
  return null;
}
/** The closest one who buys that, no closer than `least` metres when there is one. */
export function beforeDealer(
  town: Town,
  from: Spot,
  what: "chop" | "press",
  least: number,
): Spot | null {
  const all = town.dealers.all
    .filter((p) => p.what === what)
    .sort((a, b) => between(a, from) - between(b, from));
  const pad = all.find((p) => between(p, from) > least) ?? all[0];
  return pad ? { x: pad.x, y: pad.y } : null;
}
