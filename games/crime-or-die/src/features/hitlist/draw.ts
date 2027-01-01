/** What is on somebody's own list, in the city. Nobody else sees it. */
import type { Life } from "../../draw/life";
import { AIM } from "../../draw/minimap";
import { ring, SEEN } from "../../draw/ring";
import type { Colour } from "../../draw/solids";
import { APART } from "../../play/height";
import type { World } from "../../play/world";
import { DOCKS, goalOf } from "./rules";

/** Cardboard, and the tape on it. */
const [CARD, TAPE]: readonly [Colour, Colour] = [
  [196, 148, 96],
  [236, 214, 170],
];
/** The jobs on their own list, that nobody else sees: a ring round a car, before a shop, and where something goes. */
export function drawHits(life: Life, world: World, clock: number) {
  const { hero, flow } = world;
  if (Math.abs(hero.h) > APART * 3) return;
  const close = (o: { x: number; y: number }) => Math.hypot(o.x - hero.x, o.y - hero.y) < SEEN;
  for (const hit of world.hits) {
    const { kind, state, key } = hit;
    if (kind === "wreck") {
      for (const c of world.loose) {
        if (c.from !== key || c.damage >= 100 || !close(c)) continue;
        ring(life.layer(flow, c.x, c.y, c.h).at(c.x, c.y, 1, 0), c.vehicle.long * 0.62, clock, AIM);
        life.glow(c.x, c.y, 11, [...AIM, 50 + 60 * life.dark]);
      }
      continue;
    }
    const goal = goalOf(hit);
    if (!goal) continue;
    const { x, y } = goal;
    const wide = kind === "store" ? 1.1 : state === "open" ? 1.2 : kind === "boat" ? DOCKS : 3.4;
    if (Math.hypot(x - hero.x, y - hero.y) > SEEN + wide * 4) continue;
    const o = life.layer(flow, x, y, 0).at(x, y, 1, 0);
    ring(o, wide, clock, AIM);
    life.glow(x, y, Math.min(12, wide * 2.2), [...AIM, 40 + 60 * life.dark]);
    if (kind === "store" || state !== "open") continue;
    const box = life.layer(flow, x, y, 0).at(x, y, Math.cos(0.4), Math.sin(0.4));
    box.box([-0.42, 0.42], [-0.32, 0.32], [0.03, 0.55], CARD);
    box.box([-0.43, 0.43], [-0.06, 0.06], [0.5, 0.57], TAPE);
  }
}
