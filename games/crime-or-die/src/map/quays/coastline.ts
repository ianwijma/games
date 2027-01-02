/** Where there is room to build out into the sea. */
import type { Point } from "../extras";
import { holder, polyAt } from "../poly";
import { pieceOf } from "../shore";
import { Land, outline, roadsTaken, type Taken } from "../taken";
import { type City, type Island, isShorePath, SHORE, SPOT, SPOT_STRIDE } from "../types";

// --- Where there is room ---

/** The water it needs: metres to both sides of its middle, and out from its front. */
export interface Room {
  left: number;
  right: number;
  deep: number;
  /** Metres from the water to the road at most. Left out: `STRIP`. */
  strip?: number;
}
/** Only where the road is close to the water and hardly anything stands: a stone bank, and a sea wall. */
export const GOOD = [SHORE.rocks, SHORE.wall, SHORE.park] as readonly number[];
/** Metres from the water to the road at most, that the shore may lie back from the front, and how high the land may be. */
export const [STRIP, BENDS, HIGH] = [64, 24, 6] as const;
/** Metres round big hulls that lie at a quay for ever. */
const HULLS: Partial<Record<number, number>> = {
  ...{ [SPOT.ship]: 60, [SPOT.tanker]: 65, [SPOT.cruiser]: 95, [SPOT.ferry]: 62 },
  ...{ [SPOT.trawler]: 16, [SPOT.tug]: 14, [SPOT.barge]: 24, [SPOT.seastack]: 14 },
  ...{ [SPOT.boat]: 6, [SPOT.waterdoor]: 34, [SPOT.beacon]: 8 },
};

/** A frame on the coast: `s` metres along it, `d` metres out to sea from the front of the quay. */
export interface Frame {
  island: number;
  x: number;
  y: number;
  ax: number;
  ay: number;
  ox: number;
  oy: number;
}
export const spotIn = (f: Frame, s: number, d: number): Point => [
  f.x + f.ax * s + f.ox * d,
  f.y + f.ay * s + f.oy * d,
];

/** From one point to another, squared. */
export const gapSquared = (ax: number, ay: number, bx: number, by: number): number =>
  (bx - ax) * (bx - ax) + (by - ay) * (by - ay);
export const lengthOf = (ax: number, ay: number, bx: number, by: number): number =>
  Math.sqrt(gapSquared(ax, ay, bx, by));

/** What one island looks like for who wants to build there. */
export class Coastline {
  readonly island: Island;
  /** Whether a spot lies inside the coast road. */
  private readonly inTown: (x: number, y: number) => boolean;
  private readonly land: Land;
  private readonly taken: Taken;
  constructor(
    city: City,
    readonly n: number,
  ) {
    const island = city.islands[n] as Island;
    this.island = island;
    this.inTown = holder(outline(island.city));
    this.land = new Land(city.islands, n);
    this.taken = roadsTaken(city.bridges, island, island.waters);
    // What people built in the water already.
    for (let i = 0; i < island.paths.kind.length; i++) {
      if (!isShorePath(island, i)) continue;
      const { x, y } = polyAt(island.paths, i);
      for (let k = 0; k < x.length; k++) {
        const j = (k + 1) % x.length;
        const [px, py, qx, qy] = [x[k], y[k], x[j], y[j]] as [number, number, number, number];
        const steps = Math.max(1, Math.ceil(lengthOf(px, py, qx, qy) / 9));
        for (let t = 0; t < steps; t++) {
          this.taken.add(px + ((qx - px) * t) / steps, py + ((qy - py) * t) / steps, 5);
        }
      }
    }
    for (let s = 0; s < island.spotKind.length; s++) {
      const r = HULLS[island.spotKind[s] as number];
      if (!r) continue;
      const [x, y] = [island.spots[s * SPOT_STRIDE], island.spots[s * SPOT_STRIDE + 1]];
      // Bigger circles than `Taken` can look for: in pieces.
      for (let a = -r; a <= r; a += 12) {
        for (let b = -r; b <= r; b += 12) {
          if (a * a + b * b <= r * r) this.taken.add((x as number) + a, (y as number) + b, 8);
        }
      }
    }
    for (const { ax, ay, bx, by } of island.airfields) {
      const long = lengthOf(ax, ay, bx, by) || 1;
      // Planes come in low over the last few hundred metres.
      for (let d = -420; d <= long + 420; d += 20) {
        const [x, y] = [ax + ((bx - ax) * d) / long, ay + ((by - ay) * d) / long];
        for (const off of [-40, -20, 0, 20, 40]) {
          this.taken.add(x - ((by - ay) * off) / long, y + ((bx - ax) * off) / long, 16);
        }
      }
    }
  }
  isSea(x: number, y: number, r: number): boolean {
    return this.taken.free(x, y, r) && !this.land.at(x, y);
  }
  /** Metres that the road and the water lie behind the front, at `s` along it. Null: they are not where they should be. */
  behind(f: Frame, s: number, strip: number = STRIP): { water: number; road: number } | null {
    const isLand = (d: number) => this.land.at(...spotIn(f, s, d));
    const isTown = (d: number) => this.inTown(...spotIn(f, s, d));
    let water = 0;
    while (water < BENDS && !isLand(-water)) water += 1.5;
    if (water >= BENDS) return null;
    let road = water;
    while (road < strip + BENDS && !isTown(-road)) road += 1.5;
    return road >= strip + BENDS ? null : { water, road };
  }
}

/** A frame there when the coast is straight enough and the sea is free. */
export function frameAt(own: Coastline, i: number, plan: Room): Frame | null {
  const { island, n } = own;
  const p = pieceOf(island, i);
  if (p.deep > (plan.strip ?? STRIP) || p.drop > HIGH || p.sand > 3) return null;
  // Straight out: across the line through the shore a good way to both sides.
  const wide = (plan.left + plan.right) / 2;
  const count = island.shoreKind.length;
  const [x, y] = p.at(0);
  const far = (step: number): Point => {
    let k = i;
    for (let m = 0; m < 60; m++) {
      k = (k + step + count) % count;
      const at = pieceOf(island, k).at(0);
      if (gapSquared(x, y, ...at) > wide * wide * 0.5) return at;
    }
    return [x, y];
  };
  const [[lx, ly], [rx, ry]] = [far(-1), far(1)];
  const long = lengthOf(lx, ly, rx, ry);
  if (long < wide) return null;
  const [ax, ay] = [(rx - lx) / long, (ry - ly) / long];
  let [ox, oy] = [ay, -ax];
  if (ox * p.ox + oy * p.oy < 0) [ox, oy] = [-ox, -oy];
  const isFree = (f: Frame, d: number, step: number) => {
    for (let s = -plan.left; s <= plan.right; s += step) {
      if (!own.isSea(...spotIn(f, s, d), 7)) return false;
    }
    return true;
  };
  for (let out = 3; out <= 21; out += 3) {
    const f: Frame = { island: n, x: x + ox * out, y: y + oy * out, ax, ay, ox, oy };
    if (!isFree(f, 2, 12)) continue;
    for (let d = 14; d <= plan.deep; d += 12) if (!isFree(f, d, 12)) return null;
    for (let s = -plan.left; s <= plan.right; s += 14) {
      if (!own.behind(f, s, plan.strip)) return null;
    }
    return f;
  }
  return null;
}
