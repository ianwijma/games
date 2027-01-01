/**
 * Oil on the sea, with the fire on that (feedback 317 and 318). What happens is up to `rules.ts`. The light that it throws on everything
 * round it is in `draw/oillight.ts`, and the ship that it comes out of in `features/ships/draw-wreck.ts`.
 */
import { puff } from "../../draw/blast";
import { smokeGoes } from "../../draw/breeze";
import type { Life } from "../../draw/life";
import type { Drawer, Street } from "../../draw/part";
import { type Colour, PATTERN, PUFF_ROOM } from "../../draw/solids";
import { flameOf, type Patch, reachOf } from "../../play/slick";

const { cos, max, min, round, sin, sqrt } = Math;

/** Puffs of fire in all patches together that a phone can still draw. */
const MOST_PUFFS = 420;
type Seen = Street["view"];

const isSeen = ({ x, y }: Patch, far: number, { x0, y0, x1, y1 }: Seen) =>
  x + far > x0 && x - far < x1 && y + far > y0 && y - far < y1;

/** The oil itself, flat on the water. Before anything that lies in it. */
function drawOil(life: Life, all: readonly Patch[], view: Seen) {
  for (const p of all) {
    const r = reachOf(p);
    if (!isSeen(p, r, view)) continue;
    const w = r * PUFF_ROOM * 1.12;
    // Each a bit higher than the next one, or they would flicker where they lie over each other.
    const z = 0.01 + (p.id % 13) * 0.01;
    const own: Colour = [0, 0, (p.id * 47) % 251];
    life.solids.at(p.x, p.y, 1, 0).box([-w, w], [-w, w], [z, z + 0.01], own, PATTERN.oil);
  }
}
/** Its flames, and the smoke over them. */
function drawOilFire(life: Life, patches: readonly Patch[], view: Seen, clock: number) {
  const lit = patches.filter((p) => p.lit >= 0 && isSeen(p, reachOf(p) + 6, view));
  const want = (p: Patch) => min(22, max(5, reachOf(p) ** 2 * 0.24));
  const all = lit.reduce((n, p) => n + want(p), 1);
  const share = min(1, MOST_PUFFS / all);
  const [wx, wy] = smokeGoes();
  for (const p of lit) {
    const [r, high] = [reachOf(p), flameOf(p)];
    const many = max(4, round(want(p) * share));
    const own = p.id * 0.37;
    const o = life.solids.at(p.x, p.y, 1, 0);
    for (let k = 0; k < many; k++) {
      const turn = clock * (0.8 + (k % 4) * 0.13) + k * 0.618 + own;
      const [t, n] = [turn % 1, Math.floor(turn)];
      // Somewhere else every time it comes up.
      const way = (k + n * 3) * 2.39996 + own;
      const off = sqrt((k + 0.5) / many) * r * 0.82;
      const big = (1 + r * 0.13) * (1.05 - t * 0.55) * (0.5 + 0.5 * high);
      const a = cos(way) * off + wx * t * 0.8;
      const b = sin(way) * off + wy * t * 0.8;
      puff(o, a, b, 0.25 + t * (1.6 + r * 0.22), big, 1.2 - t * 0.72, high * (1 - t * 0.35), 0.05);
    }
    // Black smoke, but not so much that nobody sees what goes on below it.
    for (let k = 0; k < 2; k++) {
      const t = (clock * 0.22 + k / 2 + own) % 1;
      const [a, b] = [wx * t * 9 + sin(own * 9 + k) * r * 0.4, wy * t * 9 + cos(own * 7) * r * 0.4];
      puff(o, a, b, 3 + t * 9, 1.4 + r * 0.22 + t * 1.6, 0, 0.5 * high * (1 - t), 0.09);
    }
    const beat = sin(clock * 8 + own * 5) * 0.8;
    life.glow(p.x, p.y, r * 2.6 + 4 + beat, [255, 128, 40, high * (70 + 110 * life.dark)]);
  }
}

export const OIL = {
  street({ life, world, view, clock }: Street) {
    const { all } = world.town.systems.oil;
    drawOil(life, all, view);
    drawOilFire(life, all, view, clock);
  },
} satisfies Drawer;
