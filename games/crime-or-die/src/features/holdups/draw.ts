/** A hold-up in the picture: the bank notes that fly out of the till. */
import type { Drawer, Drawing } from "../../draw/part";
import { type Colour, PATTERN } from "../../draw/solids";

const NOTES: readonly Colour[] = [
  [112, 196, 122],
  [168, 226, 160],
];
/** Bank notes that fly from a till into the bag of who holds it up: see `play/holdups.ts`. */
function drawTill({ life, world, clock }: Drawing) {
  const { holdup, hero, flow } = world;
  if (!holdup) return;
  const { shop, clerk } = holdup;
  const [x0, y0] = shop.toMap(clerk.a, clerk.b);
  const [dx, dy] = [hero.x - x0, hero.y - y0];
  const far = Math.hypot(dx, dy) || 1;
  const layer = life.layer(flow, hero.x, hero.y, hero.h);
  for (let k = 0; k < 6; k++) {
    const t = (clock * 1.1 + k / 6) % 1;
    const aside = Math.sin(k * 2.4 + 1) * 0.3 * Math.sin(Math.PI * t);
    const along = 0.18 + t * 0.7;
    const [x, y] = [x0 + dx * along - (dy / far) * aside, y0 + dy * along + (dx / far) * aside];
    const turn = clock * 4 + k * 1.7;
    const z = 1.1 + Math.sin(Math.PI * t) * 0.7;
    const o = layer.at(x, y, Math.cos(turn), Math.sin(turn), hero.h + life.floor(x, y));
    o.box([-0.15, 0.15], [-0.08, 0.08], [z, z + 0.03], NOTES[k % 2] as Colour, PATTERN.light);
  }
}
export const HOLDUPS = { street: drawTill } satisfies Drawer;
