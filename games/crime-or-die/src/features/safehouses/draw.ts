/** The door of a safehouse at the water (row 135): a hatch in the ground, and the one it comes out of beside the front door inside. */
import { denIn } from "../../draw/indoors";
import type { Life } from "../../draw/life";
import type { Street } from "../../draw/part";
import { type Colour, PATTERN, type Solids } from "../../draw/solids";
import type { World } from "../../play/world";
import { HATCH, mirrored } from "../../shops/den";
import type { Unit } from "../../shops/unit";
import { onMapOf } from "../../shops/units";

/** The purple of a safehouse on the maps. */
const PURPLE: Colour = [206, 156, 255];
const [STEEL, DARK, RUNG]: [Colour, Colour, Colour] = [
  [122, 126, 140],
  [20, 16, 28],
  [214, 196, 236],
];
/** From how far it is drawn, in metres: also over the water, so somebody in a boat sees where it is. */
const SEEN = 95;
/** Half of the hole, and how wide the frame of light round it is. */
const [HOLE, FRAME] = [0.72, 0.2];

/** Seen from above: a frame of light, the dark below it, a ladder, and its lid beside it. The water is ahead. */
function hatch(o: Solids, z = 0.02) {
  const out = HOLE + FRAME;
  o.box([-out, out], [-out, out], [z, z + 0.03], STEEL);
  o.box([-HOLE, HOLE], [-HOLE, HOLE], [z + 0.03, z + 0.04], DARK);
  for (const s of [-1, 1]) {
    const [p, q] = [s * HOLE, s * out].sort((a, b) => a - b) as [number, number];
    o.box([-out, out], [p, q], [z + 0.03, z + 0.09], PURPLE, PATTERN.light);
    o.box([p, q], [-HOLE, HOLE], [z + 0.03, z + 0.09], PURPLE, PATTERN.light);
    o.box([-HOLE, HOLE], [s * 0.34 - 0.04, s * 0.34 + 0.04], [z + 0.04, z + 0.07], RUNG);
  }
  for (const a of [-0.48, -0.16, 0.16, 0.48]) {
    o.box([a - 0.05, a + 0.05], [-0.34, 0.34], [z + 0.04, z + 0.06], RUNG);
  }
}
/** Arrows of light that run from the water to the hatch. */
function arrows(o: Solids, clock: number) {
  const run = (clock * 0.7) % 1;
  for (let k = 0; k < 2; k++) {
    const a = 2.6 - ((k + run) / 2) * 1.5;
    for (const b of [-0.45, 0.45]) {
      o.beam([a + 0.32, b, 0.06], [a, 0, 0.06], 0.16, PURPLE, PATTERN.light, 0.05);
    }
  }
}

export function drawWaterDoors(life: Life, { hero, town }: World, clock: number) {
  for (const { x, y, dx, dy } of town.waterDoors) {
    if (Math.hypot(x - hero.x, y - hero.y) > SEEN) continue;
    const o = life.solids.at(x, y, dx, dy);
    hatch(o);
    arrows(o, clock);
    life.glow(x, y, 9, [...PURPLE, 70 + 80 * life.dark]);
  }
}
/** The same hatch in the safehouse, when it has one. */
function drawHatch(s: Solids, unit: Unit, { town }: World) {
  if (!town.waterDoors.some((d) => d.unit.key === unit.key)) return;
  const r = mirrored(unit, HATCH);
  const [x, y] = onMapOf(unit, (r.a0 + r.a1) / 2, (r.b0 + r.b1) / 2);
  hatch(s.at(x, y, unit.ux, unit.uy), 0.05);
}
/** The door to the water in there. */
export function drawWayOut({ life, world, indoors }: Street) {
  const den = denIn(indoors);
  if (den) drawHatch(life.inner, den, world);
}
