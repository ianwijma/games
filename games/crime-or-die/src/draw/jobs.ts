/** What a job for the whole group puts in the city: sacks, on the ground and on somebody's back, and where to be. */
import { APART } from "../play/height";
import type { SPOTS } from "../play/jobs";
import type { World } from "../play/world";
import type { Life } from "./life";
import type { Mark } from "./minimap";
import { type Colour, PATTERN, type Solids } from "./solids";

/** Canvas, the rope round it, and the light that points things out. */
const CANVAS: Colour = [206, 178, 128];
const ROPE: Colour = [120, 84, 50];
const LIGHT: Colour = [255, 214, 92];

/** One sack that stands on `z`, so many metres before and beside whoever it belongs to. */
function sack(o: Solids, z: number, size = 1, a = 0, b = 0) {
  const r = 0.27 * size;
  o.round(a, b, r, [z, z + 0.42 * size], CANVAS);
  o.round(a, b, r * 0.62, [z + 0.42 * size, z + 0.5 * size], ROPE);
  o.round(a, b, r * 0.8, [z + 0.5 * size, z + 0.6 * size], CANVAS);
}
/** Over the shoulder of somebody who stands here with their face along `a`. */
export function sackOn(o: Solids, z: number) {
  sack(o, z + 1.18, 1.2, -0.34, 0.12);
}
/** A ring of light on the ground, that turns. */
function ring(o: Solids, r: number, clock: number) {
  const beat = r * (1 + Math.sin(clock * 3) * 0.05);
  const many = Math.round(9 + r * 4.5);
  const half = Math.min(0.2, 0.1 + r * 0.03);
  for (let k = 0; k < many; k++) {
    const way = (k / many) * Math.PI * 2 + (clock * 0.5) / r;
    const [a, b] = [Math.cos(way) * beat, Math.sin(way) * beat];
    o.box([a - half, a + half], [b - half, b + half], [0.04, 0.08], LIGHT, PATTERN.light);
  }
}

/** What both maps point out of it, only for whoever is in the crew. */
export const jobMarks = ({ job }: World): (Mark & { name: string })[] =>
  (job?.marks ?? []).map(([what, x, y]) => {
    const { kind, name } = KINDS[what];
    return { x, y, colour: LIGHT, kind, name };
  });
/** How they look there, and how wide the ring round them is. What lies there has one already. */
const KINDS = {
  goal: { kind: "haul", name: "What you are after", wide: 4.4 },
  door: { kind: "haul", name: "What you are after", wide: 1.1 },
  drop: { kind: "drop", name: "Bring it here", wide: 4 },
  loot: { kind: "bag", name: "Some of it", wide: 0 },
} as const satisfies Record<
  (typeof SPOTS)[number],
  { kind: Mark["kind"]; name: string; wide: number }
>;

/** Metres from which it is drawn. */
const SEEN = 80;
export function drawJob(life: Life, world: World, clock: number) {
  const { job, hero, flow } = world;
  if (!job || Math.abs(hero.h) > APART * 3) return;
  const close = (x: number, y: number) => Math.hypot(x - hero.x, y - hero.y) < SEEN;
  for (const [x, y] of job.lies) {
    if (!close(x, y)) continue;
    const o = life.layer(flow, x, y, 0).at(x, y, 1, 0);
    sack(o, 0.03);
    ring(o, 0.62, clock);
    life.glow(x, y, 4, [255, 214, 92, 60 + 70 * life.dark]);
  }
  for (const [what, x, y] of job.marks) {
    const { wide } = KINDS[what];
    if (wide === 0 || !close(x, y)) continue;
    ring(life.layer(flow, x, y, 0).at(x, y, 1, 0), wide, clock);
    life.glow(x, y, wide * 1.8, [255, 214, 92, 40 + 60 * life.dark]);
  }
}
