/** The suit of a walking steam boiler, on who is invincible: a dome, a tank with two chimneys, and a fire behind bars. */
import { type Colour, PATTERN, type Solids } from "../solids";
import { BLACK, dark } from "./parts";

const COPPER: Colour = [206, 124, 72];
const BRASS: Colour = [226, 184, 98];
const FIRE: Colour = [255, 150, 54];

/** A round dome with a slit to look through, and a valve to let the steam out on top. */
export function dome(o: Solids, a: number, steel: Colour) {
  o.round(a, 0, 0.33, [1.42, 1.52], COPPER);
  o.round(a, 0, 0.29, [1.52, 1.82], steel);
  o.round(a, 0, 0.21, [1.82, 1.93], dark(steel, 1.15));
  o.box([a + 0.2, a + 0.31], [-0.17, 0.17], [1.62, 1.7], BLACK);
  // The wheel of the valve: a cross in a small ring.
  o.round(a, 0, 0.05, [1.93, 2], COPPER);
  o.box([a - 0.13, a + 0.13], [-0.03, 0.03], [2, 2.04], BRASS);
  o.box([a - 0.03, a + 0.03], [-0.13, 0.13], [2, 2.04], BRASS);
}

/** What is on the body: `w` is half as wide as their shoulders, `back` how far a blow throws those back. */
export function tank(o: Solids, w: number, back: number, steel: Colour) {
  const at = (from: number, to: number): [number, number] => [from - back, to - back];
  // Bands round the trunk, and plates over the shoulders.
  for (const z of [0.86, 1.3]) o.box(at(-0.21, 0.21), [-w - 0.02, w + 0.02], [z, z + 0.06], COPPER);
  for (const s of [1, -1]) o.round(-back, s * (w - 0.02), 0.19, [1.36, 1.5], dark(steel, 1.15));
  // The door of the fire, low on the belly.
  o.box(at(0.19, 0.25), [-0.2, 0.2], [0.96, 1.2], BLACK);
  for (const b of [-0.13, 0, 0.13]) {
    o.box(at(0.25, 0.27), [b - 0.035, b + 0.035], [0.99, 1.17], FIRE, PATTERN.light);
  }
  // The tank on their back, and its chimneys.
  o.box(at(-0.44, -0.19), [-0.27, 0.27], [0.84, 1.44], dark(steel, 0.8));
  for (const b of [-0.18, 0.18]) {
    o.round(-0.34 - back, b, 0.085, [1.44, 1.84], COPPER);
    o.round(-0.34 - back, b, 0.11, [1.84, 1.92], BRASS);
    o.round(-0.34 - back, b, 0.065, [1.92, 1.93], BLACK);
  }
}
