/**
 * What you see where a pier broke (row 469): the water that was below it, ragged ends, the posts that still stand, and boards that
 * float. Which pieces are gone is in `traffic/planks.ts`.
 */
import { hash, hashText, unit } from "../map/index";
import { cornersOf, type Plank, type Planks, RIM } from "../traffic/planks";
import { SURFACE } from "./art";
import type { Bounds, Packer } from "./gl";
import type { Life } from "./life";
import type { Colour } from "./solids";

const NO_ZONE = 255;
/** Metres outside of the screen that one still counts. */
const ROUND = 6;
/** The holes that somebody can see. */
export function holesIn({ holes }: Planks, view: Bounds): Plank[] {
  const out: Plank[] = [];
  for (const p of holes.values()) {
    if (p.x < view.x0 - ROUND || p.x > view.x1 + ROUND) continue;
    if (p.y < view.y0 - ROUND || p.y > view.y1 + ROUND) continue;
    out.push(p);
  }
  return out;
}

/**
 * The flat pieces of the picture, in this order: water where the holes are, and planks again for what is whole beside them, or their
 * rim would eat into that. Gives back how many points the holes are, the rest is planks.
 */
export function holeMesh(
  out: Packer,
  holes: readonly Plank[],
  { holes: gone }: Planks,
  isRiver: (x: number, y: number) => boolean,
): { data: Uint8Array<ArrayBuffer>; water: number } {
  out.clear();
  let points = 0;
  const quad = (p: Plank, more: number, surface: number) => {
    const corners = cornersOf(p, more);
    for (const k of [0, 1, 2, 0, 2, 3]) {
      const [x, y] = corners[k] as [number, number];
      out.f(x, y);
      out.b(surface, NO_ZONE, 255, 0);
      points++;
    }
  };
  for (const p of holes) quad(p, RIM, isRiver(p.x, p.y) ? SURFACE.river : SURFACE.sea);
  const water = points;
  const whole = new Set(holes.flatMap((p) => p.joins.filter((o) => !gone.has(o.key))));
  for (const p of whole) quad(p, 0, SURFACE.planks);
  return { data: out.done(), water };
}

const [WET, FRESH, OLD]: [Colour, Colour, Colour] = [
  [58, 42, 34],
  [214, 168, 112],
  [122, 88, 62],
];
/** What stands and floats there. */
export function drawStumps(life: Life, planks: Planks, holes: readonly Plank[], clock: number) {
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
