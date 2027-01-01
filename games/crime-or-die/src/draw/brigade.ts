/** A tree on fire, and the water that puts a fire out. */
import type { Fire } from "../play/effects";
import type { World } from "../play/world";
import type { Jet } from "../traffic/brigade";
import { flames } from "./blast";
import type { Life } from "./life";
import type { Colour } from "./solids";

/** A tree on fire: flames all over its crown, black smoke, and light on the street around it. */
function burningTree(life: Life, f: Fire, clock: number) {
  const s = life.solids;
  const less = Math.min(1, f.water / 3, f.left / 4);
  for (let k = 0; k < 7; k++) {
    const [a, r] = [k * 2.4 + f.x, k === 0 ? 0 : 0.9 + (k % 3) * 0.35];
    const o = s.at(f.x + Math.cos(a) * r, f.y + Math.sin(a) * r, 1, 0, f.h);
    flames(o, f.high + (k % 2) * 0.8, (1.1 + (k % 3) * 0.3) * less, clock + k * 1.7);
  }
  for (let k = 0; k < 4; k++) {
    const t = (clock * 0.5 + k / 4) % 1;
    // It drifts off to the side, or you would not see the flames below it.
    const o = s.at(f.x + 1.6 + t * 4, f.y - 0.8 - t * 1.6, 1, 0, f.h);
    o.round(0, 0, 0.25 + t * 0.6, [6 + t * 5, 6.3 + t * 5.4], [58, 56, 62]);
  }
  life.glow(f.x, f.y, 15 + Math.sin(clock * 8 + f.y), [255, 140, 50, 200 * less]);
}

/** Water in an arc: many drops, close behind each other, and a splash where it lands. */
function water(life: Life, j: Jet, clock: number) {
  const [ex, ey] = [j.tx - j.x, j.ty - j.y];
  const far = Math.hypot(ex, ey) || 1;
  const [dx, dy] = [ex / far, ey / far];
  const o = life.solids.at(j.x, j.y, dx, dy);
  const pale: Colour = [206, 230, 246];
  // Far away it would fall apart in dashes.
  const drops = Math.max(30, Math.min(80, Math.ceil(far * 1.3)));
  for (let k = 0; k < drops; k++) {
    const t = (clock * 1.7 + k / drops) % 1;
    const wide = 0.09 + t * 0.2;
    const side = Math.sin(k * 7.3 + clock * 5) * t * 0.7;
    const z = 3.1 + Math.sin(t * Math.PI) * 1.6 - t * 2.9;
    const a = t * far;
    o.box([a - 0.4, a + 0.4], [side - wide, side + wide], [z, z + wide * 1.6], pale);
  }
  for (let k = 0; k < 8; k++) {
    const t = (clock * 2.6 + k / 8) % 1;
    const [a, b] = [far + Math.cos(k * 2.4) * t * 1.7, Math.sin(k * 2.4) * t * 1.7];
    o.box([a - 0.12, a + 0.12], [b - 0.12, b + 0.12], [0.1 + t * 0.9, 0.3 + t * 0.9], pale);
  }
}

/** Of all fires only those of a tree: a car on fire is drawn with the car. */
export function drawTreeFires(life: Life, world: World, clock: number) {
  for (const f of world.town.systems.fire.all) if (f.tree) burningTree(life, f, clock);
}
/** The water of the fire brigade, and that of whoever plays, out of the cannon of their own car. */
export function drawJets(life: Life, world: World, clock: number) {
  const { flow } = world;
  for (const j of [...flow.brigade.jets, ...(world.jet ? [world.jet] : [])]) water(life, j, clock);
}
