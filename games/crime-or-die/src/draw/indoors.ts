/** What moves in the shop somebody is in or looks into, and what they keep in a safehouse. The room itself is made in `viewrooms.ts`. */
import { drawGarage } from "./den";
import type { Looking, Street } from "./part";
import { drawInside } from "./room";
import { drawHatch } from "./waterdoor";

/** Metres outside of the screen that somebody in a shop still counts. */
const ROUND = 5;

/** Who and what moves in there. It also says how high the floor is, for all that comes in there after it. */
export function drawRooms({ life, clock, view, indoors, level }: Looking) {
  const { shop, beside, gone } = indoors;
  if (!shop) return;
  const seen = (x: number, y: number) =>
    x > view.x0 - ROUND && x < view.x1 + ROUND && y > view.y0 - ROUND && y < view.y1 + ROUND;
  // Their own one last, because the floor there is the one that all the rest stands on.
  for (const s of [...beside, shop]) {
    life.level = level(s);
    if (gone <= 0) continue;
    drawInside(life.inner, s, clock, seen, life.mess, life.dolls);
  }
}

/** The safehouse that is in the picture now. */
const denIn = ({ shop, gone }: Looking["indoors"]) =>
  shop && gone > 0 && shop.unit.mall?.den ? shop.unit : null;

/** The cars in a safehouse. */
export function drawKept({ life, world, indoors }: Street) {
  const den = denIn(indoors);
  const { garage } = world.town;
  if (den && garage) drawGarage(life.inner, den, garage.places);
}
/** The door to the water in there. */
export function drawWayOut({ life, world, indoors }: Street) {
  const den = denIn(indoors);
  if (den) drawHatch(life.inner, den, world);
}
