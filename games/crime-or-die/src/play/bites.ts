/**
 * Holes in buildings that nobody can walk into, such as houses and offices (feedback 187): a car or an explosion takes a bite out
 * of the front, and behind that it is as solid as before. Each has a name, `bite:<building>:<part>:<side>:<number>`, and where it
 * is follows from that name alone. See docs/crime-or-die/driving-in.md. No screen.
 */
import type { Box } from "../drive/car";
import { DESIGNS } from "../map/designs";
import type { House } from "../map/finder";
import type { City } from "../map/types";
import type { Rect } from "../shops/layout";

/** Metres of one bite along the front, and into the building. */
const [WIDE, DEEP] = [3.8, 4.2];
/** From this high on a building stands on that front, so only the front itself goes: metres high, how deep, and how high. */
const [TALL, SHALLOW, STOREY] = [10, 1.5, 3.2];
/** Never more than this part of a building at once. */
const MOST = 0.42;

/** The part of a building that touches the ground, from the middle of that building: `a` along its front, `b` away from the street. */
interface Block extends Rect {
  /** Its number in the design, how high its walls are, and how high the top of its roof is. */
  part: number;
  walls: number;
  high: number;
}
/** One side of it: where on it, and the way in. */
interface Side {
  long: number;
  deep: number;
  /** The first corner, along the side, and in. */
  from: readonly [number, number];
  along: readonly [number, number];
  into: readonly [number, number];
}
export interface Bite extends Pick<Box, "x" | "y" | "dir" | "long" | "wide"> {
  key: string;
  /** Metres high that it goes, and that the walls round it are. */
  high: number;
  walls: number;
  /** All of it is gone up to the roof. Otherwise the building goes on above it. */
  through: boolean;
}

/** All parts of a building that touch the ground. */
export function blocksOf(city: City, h: House): Block[] {
  const { buildingKind } = city.islands[h.island] as City["islands"][0];
  const parts = DESIGNS[buildingKind[h.index] as number]?.parts ?? [];
  return parts.flatMap((p, part): Block[] => {
    if (p.z0 > 0.01 || p.low || (p.from && h.height < p.from)) return [];
    const top = Math.min(p.z1 * h.height, p.cap ?? Number.POSITIVE_INFINITY) + (p.up ?? 0);
    return [
      {
        ...{ a0: (p.x0 - 0.5) * h.width, a1: (p.x1 - 0.5) * h.width },
        ...{ b0: (p.y0 - 0.5) * h.depth, b1: (p.y1 - 0.5) * h.depth },
        ...{ part, walls: top, high: top + (p.ridge ?? 0) },
      },
    ];
  });
}
const sidesOf = ({ a0, a1, b0, b1 }: Rect): Side[] => {
  const [w, d] = [a1 - a0, b1 - b0];
  return [
    { long: w, deep: d, from: [a0, b0], along: [1, 0], into: [0, 1] },
    { long: d, deep: w, from: [a1, b0], along: [0, 1], into: [-1, 0] },
    { long: w, deep: d, from: [a1, b1], along: [-1, 0], into: [0, -1] },
    { long: d, deep: w, from: [a0, b1], along: [0, -1], into: [1, 0] },
  ];
};
const countOn = (s: Side) => Math.max(1, Math.round(s.long / WIDE));
const nameOf = (h: House, part: number, side: number, n: number) =>
  `bite:${h.island}:${h.index}:${part}:${side}:${n}`;
const local = (h: House, x: number, y: number): [number, number] => {
  const [dx, dy] = [x - h.x, y - h.y];
  return [dx * h.ux + dy * h.uy, dy * h.ux - dx * h.uy];
};

/** Where the bite with this name is, from the middle of its building. Null: there is no such thing. */
function rectOf(blocks: readonly Block[], name: string): (Rect & { block: Block }) | null {
  const [part, side, n] = name.split(":").slice(3).map(Number) as [number, number, number];
  const block = blocks.find((b) => b.part === part);
  const s = block && sidesOf(block)[side];
  if (!block || !s || !(n >= 0) || n >= countOn(s)) return null;
  const step = s.long / countOn(s);
  const deep = Math.min(block.high < TALL ? DEEP : SHALLOW, s.deep * MOST);
  const at = (along: number, into: number) =>
    [
      s.from[0] + s.along[0] * along + s.into[0] * into,
      s.from[1] + s.along[1] * along + s.into[1] * into,
    ] as const;
  const [p, q] = [at(n * step, -0.02), at((n + 1) * step, deep)];
  return {
    ...{ a0: Math.min(p[0], q[0]), a1: Math.max(p[0], q[0]) },
    ...{ b0: Math.min(p[1], q[1]), b1: Math.max(p[1], q[1]), block },
  };
}
export const holeOf = (blocks: readonly Block[], name: string): Rect | null => rectOf(blocks, name);
/** The same on the map, for who shows it. `dir`: the way in. */
export function biteOf(h: House, blocks: readonly Block[], key: string): Bite | null {
  const r = rectOf(blocks, key);
  const side = sidesOf(r?.block ?? { a0: 0, a1: 0, b0: 0, b1: 0 })[Number(key.split(":")[4])];
  if (!r || !side) return null;
  const [a, b] = [(r.a0 + r.a1) / 2, (r.b0 + r.b1) / 2];
  const [ia, ib] = side.into;
  const flat = ia !== 0;
  const [w, d] = [r.a1 - r.a0, r.b1 - r.b0];
  const through = r.block.high < TALL;
  return {
    ...{ key, x: h.x + a * h.ux - b * h.uy, y: h.y + a * h.uy + b * h.ux },
    dir: Math.atan2(ia * h.uy + ib * h.ux, ia * h.ux - ib * h.uy),
    ...{ long: flat ? w : d, wide: flat ? d : w },
    ...{ high: through ? r.block.high : STOREY, walls: through ? r.block.walls : STOREY, through },
  };
}

/**
 * What of a building goes when something hits it here, moving `vx, vy` metres per second: the names, the hardest first. `reach`:
 * how far from the wall that can be. `least`: slower than that nothing breaks. An explosion has no speed, and hits every side.
 */
export function bitesAt(
  h: House,
  blocks: readonly Block[],
  spots: readonly (readonly [number, number])[],
  reach: number,
  hit: { vx: number; vy: number; least: number } | null,
): string[] {
  const out = new Set<string>();
  const [va, vb] = hit ? [hit.vx * h.ux + hit.vy * h.uy, hit.vy * h.ux - hit.vx * h.uy] : [0, 0];
  for (const [x, y] of spots) {
    const [a, b] = local(h, x, y);
    for (const block of blocks) {
      sidesOf(block).forEach((s, side) => {
        const [ea, eb] = [a - s.from[0], b - s.from[1]];
        const [on, into] = [ea * s.along[0] + eb * s.along[1], ea * s.into[0] + eb * s.into[1]];
        if (into < -reach || into > reach || on < 0 || on > s.long) return;
        if (hit && va * s.into[0] + vb * s.into[1] < hit.least) return;
        const count = countOn(s);
        const n = Math.min(count - 1, Math.floor((on / s.long) * count));
        // Not where another part of the same building stands against it.
        const step = s.long / count;
        const mid = [
          s.from[0] + s.along[0] * (n + 0.5) * step - s.into[0] * 0.4,
          s.from[1] + s.along[1] * (n + 0.5) * step - s.into[1] * 0.4,
        ] as const;
        const covered = blocks.some(
          (o) => o !== block && mid[0] > o.a0 && mid[0] < o.a1 && mid[1] > o.b0 && mid[1] < o.b1,
        );
        if (!covered) out.add(nameOf(h, block.part, side, n));
      });
    }
  }
  return [...out];
}
