/**
 * What you see where a pier broke (row 469): ragged ends, the posts that still stand, boards that float, and the parts that floated away
 * whole. The water that was below it is painted on the ground: see `draw/pierholes.ts`. Which pieces are gone is in `traffic/planks.ts`.
 */
import type { Bounds } from "../../draw/gl";
import type { Life } from "../../draw/life";
import type { Drawer, Street } from "../../draw/part";
import { holesIn, ROUND } from "../../draw/pierholes";
import { type Colour, PATTERN } from "../../draw/solids";
import { hash, hashText, unit } from "../../map/num";
import { isOn, type Plank, type Planks } from "../../traffic/planks";
import type { Rafts } from "./rules";

const [WET, FRESH, OLD]: [Colour, Colour, Colour] = [
  [58, 42, 34],
  [214, 168, 112],
  [122, 88, 62],
];
/** As the planks of a pier that still stands: see `SURFACE.planks` in `draw/surfaces.ts`. */
const DECK: Colour = [124, 92, 68];
/** The parts of piers that float around, with their boards across and a beam along every side: see `rules-raft.ts`. */
export function drawRafts(life: Life, rafts: Rafts, view: Bounds) {
  for (const raft of rafts.all) {
    const far = raft.far + ROUND;
    if (raft.x < view.x0 - far || raft.x > view.x1 + far) continue;
    if (raft.y < view.y0 - far || raft.y > view.y1 + far) continue;
    const [c, s] = [Math.cos(raft.dir), Math.sin(raft.dir)];
    for (const p of raft.planks.values()) {
      const [x, y] = raft.toMap(p.x, p.y);
      const [dx, dy] = [p.dx * c - p.dy * s, p.dx * s + p.dy * c];
      // Its side is the front here, because boards are drawn along that.
      const o = life.solids.at(x, y, -dy, dx);
      const [a, b] = [p.wide / 2, p.long / 2];
      o.box([-a, a], [-b, b], [-0.25, 0], DECK, PATTERN.planks);
      const open = (px: number, py: number) =>
        !p.joins.some((q) => raft.planks.has(q.key) && isOn(q, px, py, 0.3));
      for (const side of [-1, 1]) {
        if (open(p.x - p.dy * side * (a + 0.4), p.y + p.dx * side * (a + 0.4))) {
          o.box(side > 0 ? [a - 0.16, a] : [-a, 0.16 - a], [-b, b], [-0.3, 0.05], WET);
        }
        if (open(p.x + p.dx * side * (b + 0.4), p.y + p.dy * side * (b + 0.4))) {
          // Forwards is to the left of its side.
          o.box([-a, a], side < 0 ? [b - 0.16, b] : [-b, 0.16 - b], [-0.3, 0.05], WET);
        }
      }
    }
  }
}

/** What stands and floats there. `floated`: the names of what floated away whole, so there are only posts. */
export function drawStumps(
  life: Life,
  planks: Planks,
  holes: readonly Plank[],
  clock: number,
  floated: ReadonlySet<string>,
) {
  for (const p of holes) {
    const seed = hashText(p.key);
    const roll = (n: number) => unit(hash(seed, n, 3, 469));
    const s = life.solids.at(p.x, p.y, p.dx, p.dy);
    const [a, b] = [p.long / 2, p.wide / 2];
    // Posts, some of them broken off right above the water.
    for (const [k, side] of [-1, 1].entries()) {
      const high = 0.15 + roll(k) * 0.75;
      const at = (roll(k + 2) - 0.5) * p.long * 0.7;
      s.round(at, side * (b - 0.12), 0.17, [-0.6, high], WET);
      s.round(at, side * (b - 0.12), 0.11, [high, high + 0.02], FRESH);
    }
    if (floated.has(p.key)) continue;
    // Ragged ends of the boards of what is whole beside it.
    for (const o of p.joins) {
      if (planks.holes.has(o.key)) continue;
      const [ex, ey] = [o.x - p.x, o.y - p.y];
      const [along, aside] = [ex * p.dx + ey * p.dy, ey * p.dx - ex * p.dy];
      const across = Math.abs(along) / a > Math.abs(aside) / b;
      const [edge, wide] = across ? [Math.sign(along) * a, b] : [Math.sign(aside) * b, a];
      const many = Math.max(3, Math.round(wide * 2.6));
      for (let k = 0; k < many; k++) {
        const w = wide / many;
        const mid = -wide + (2 * k + 1) * w;
        const out = roll(20 + k + (across ? 0 : 40)) * 0.62;
        const reach: [number, number] = edge < 0 ? [edge, edge + out] : [edge - out, edge];
        const strip: [number, number] = [mid - w * 0.86, mid + w * 0.86];
        const colour = k % 3 === 0 ? FRESH : OLD;
        if (across) s.box(reach, strip, [0.02, 0.06], colour);
        else s.box(strip, reach, [0.02, 0.06], colour);
      }
    }
    // Boards that float: they turn slowly, and never go far.
    for (let k = 0; k < 3; k++) {
      const slow = clock * (0.12 + roll(60 + k) * 0.1) + roll(63 + k) * 6;
      const [ox, oy] = [Math.cos(slow) * (0.6 + roll(66 + k) * 2), Math.sin(slow * 0.8) * 1.6];
      const turn = slow * 0.6 + k * 2;
      const z = 0.02 + 0.04 * Math.sin(clock * 1.7 + k * 2 + seed);
      const o = life.solids.at(p.x + ox, p.y + oy, Math.cos(turn), Math.sin(turn), z);
      const long = 0.6 + roll(69 + k) * 0.7;
      o.box([-long, long], [-0.13, 0.13], [0, 0.07], k === 0 ? FRESH : OLD);
    }
  }
}

export const STUMPS = {
  street({ life, world, view, clock }: Street) {
    const { ground, systems } = world.town;
    const { torn } = ground;
    if (torn) drawStumps(life, torn, holesIn(torn, view), clock, systems.rafts.floated);
  },
} satisfies Drawer;
export const RAFTS = {
  street: ({ life, world, view }: Street) => drawRafts(life, world.town.systems.rafts, view),
} satisfies Drawer;
