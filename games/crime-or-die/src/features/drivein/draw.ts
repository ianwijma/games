/** What is broken in the front of a building, for who is on the street: of a shop, and of a house without one. */
import type { Street } from "../../draw/part";
import { MOST_BITES } from "../../draw/shaders/building";
import { cutOf, drawBite } from "./draw-bites";
import { drawHoles } from "./draw-holes";

/** Metres from which those are seen. */
const FAR = 70;

/** Windows that are out, and walls that somebody drove through. Not of the shop they are in: there you see the room. */
export function drawFronts({ life, world, indoors: { shop } }: Street) {
  for (const s of world.shops.values()) {
    if (s !== shop && !s.open) drawHoles(life.solids, s.unit, s.broken);
  }
  const { x, y } = world.hero;
  for (const { unit, broken } of world.town.stands.openNear(x, y, FAR)) {
    if (unit.key !== shop?.unit.key) drawHoles(life.solids, unit, broken);
  }
}

/** Holes in houses, and what is in there. They are cut out of the house as well: `houses` in `draw/viewstreet.ts` does that. */
export function drawBites({ life, world: { taken, town }, camera }: Street) {
  const near = town.stands.bitesNear(camera.x, camera.y, FAR).slice(0, MOST_BITES);
  for (const b of near) drawBite(life.solids, b, taken);
  life.bites = near.map((b) => cutOf(b, taken));
}
