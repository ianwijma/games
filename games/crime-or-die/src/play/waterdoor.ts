/**
 * The water door of a safehouse (row 135): a hatch at the closest pier, with a passage to the safehouse under it. Whoever comes by
 * boat goes straight in, also with the police behind them. On every island at least one safehouse has one. Where they are follows
 * from the map alone, so every device knows the same ones. No screen: see `draw/waterdoor.ts`.
 */
import type { Unit } from "../shops/units";
import type { Kerb } from "./nearby";

export interface WaterDoor {
  unit: Unit;
  x: number;
  y: number;
  /** Which way the water is, where a boat lies. */
  dx: number;
  dy: number;
}
/** Metres from the door of a safehouse to the water that a passage can be long. The best one of an island always has one. */
const PASSAGE = 260;
/** Metres round the middle of the hatch that are dry, and how far it can be from the spot where somebody steps off a boat. */
const [HALF, FURTHEST] = [0.95, 7];
/** Metres on foot from its middle, and from the side of a boat, from where somebody can use it. */
export const [STEPS_ON, FROM_BOAT] = [1.6, 7.5] as const;

export interface Shore {
  moored: readonly Kerb[];
  /** Whether there is water at a spot, to swim in or under a pier. */
  wet(x: number, y: number): boolean;
  /** Whether something stands there: a house, a tree, a bench. */
  blocked(x: number, y: number): boolean;
  /** Where somebody steps off a boat that lies here. Null: only into the water. */
  berth(k: Kerb): { x: number; y: number } | null;
}
type Spot = { x: number; y: number };

/**
 * The closest dry spot to where they step off that has room for a hatch. Not right there: who stands beside their boat wants to
 * get in, and not into the safehouse.
 */
function hatchBy(k: Kerb, at: Spot, { wet, blocked }: Shore): Spot | null {
  const dry = (x: number, y: number) => !wet(x, y) && !blocked(x, y);
  for (let far = STEPS_ON + 0.6; far <= FURTHEST; far += 0.5) {
    for (let n = 0; n < 16; n++) {
      // Away from the boat first, so it does not lie between the two.
      const turn = (n % 2 ? 1 : -1) * Math.ceil(n / 2) * (Math.PI / 8);
      const way = Math.atan2(at.y - k.y, at.x - k.x) + turn;
      const [x, y] = [at.x + Math.cos(way) * far, at.y + Math.sin(way) * far];
      const corners = [-HALF, 0, HALF].flatMap((a) => [-HALF, 0, HALF].map((b) => [a, b] as const));
      if (corners.every(([a, b]) => dry(x + a, y + b))) return { x, y };
    }
  }
  return null;
}

/** `doors`: every safehouse with its front door. */
export function waterDoorsOf(doors: readonly (readonly [Unit, Spot])[], shore: Shore): WaterDoor[] {
  const found = doors.flatMap(([unit, door]) => {
    const far = (k: Spot) => Math.hypot(k.x - door.x, k.y - door.y);
    for (const k of [...shore.moored].sort((p, q) => far(p) - far(q))) {
      if (!shore.wet(k.x, k.y)) continue;
      const at = shore.berth(k);
      const hatch = at && hatchBy(k, at, shore);
      if (!hatch) continue;
      const [ex, ey] = [k.x - hatch.x, k.y - hatch.y];
      const len = Math.hypot(ex, ey) || 1;
      return [{ unit, ...hatch, dx: ex / len, dy: ey / len, far: far(k) }];
    }
    return [];
  });
  const island = ({ unit }: { unit: Unit }) => unit.house.island;
  return found
    .filter((d) => {
      const best = found.filter((o) => island(o) === island(d)).every((o) => o.far >= d.far);
      return best || d.far < PASSAGE;
    })
    .map(({ far: _far, ...door }) => door);
}
