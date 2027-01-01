/** A ring round a car that a buyer wants. */
import { whichOf } from "../play/wanted";
import type { World } from "../play/world";
import type { Life } from "./life";
import { PRICE } from "./minimap";
import { ring } from "./ring";

/** From how far you see that somebody wants this car, in metres. Further away you have to know what it looks like. */
const TELLS = 34;
/** A ring round a car that somebody wants, as long as nobody sits in it. */
export function drawWanted(life: Life, world: World, clock: number) {
  const { hero, town, wanted } = world;
  if (wanted.length === 0) return;
  for (const c of world.loose) {
    if (whichOf(c.from) < 0 || c.damage >= 60 || town.driverOf(c)) continue;
    if (!wanted.some((w) => w.name === c.vehicle.name)) continue;
    if (Math.hypot(c.x - hero.x, c.y - hero.y) > TELLS) continue;
    ring(life.solids.at(c.x, c.y, 1, 0), c.vehicle.long * 0.62, clock, PRICE);
    life.glow(c.x, c.y, 11, [...PRICE, 50 + 60 * life.dark]);
  }
}
