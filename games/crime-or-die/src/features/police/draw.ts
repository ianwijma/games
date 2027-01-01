/** What the police put on the road: spikes, with a lamp at both ends. Their cars and who is in them are drawn as all others are. */
import { AMBER, RUBBER, STEEL } from "../../draw/lawcolours";
import type { Layers } from "../../draw/layers";
import type { Drawer } from "../../draw/part";
import { type Colour, PATTERN } from "../../draw/solids";
import type { Strip } from "../../play/blocks";

/** Spikes across the road, with a lamp at both ends. Before that they lie rolled up at the kerb. */
function drawStrip(life: Layers, { x, y, dir, long, out }: Strip, clock: number) {
  const s = life.solids.at(x, y, Math.cos(dir), Math.sin(dir));
  const half = long / 2;
  if (!out) {
    s.round(0, half + 0.5, 0.34, [0, 0.4], RUBBER);
    s.round(0, half + 0.5, 0.16, [0.4, 0.43], STEEL);
    return;
  }
  s.box([-0.34, 0.34], [-half, half], [0.01, 0.06], RUBBER);
  // Teeth in two rows, and between those in the other.
  const count = Math.floor(long / 0.42);
  for (let k = 0; k < count; k++) {
    const b = -half + 0.21 + (k * long) / count;
    const a = k % 2 ? 0.13 : -0.13;
    s.box([a - 0.1, a + 0.1], [b - 0.06, b + 0.06], [0.06, 0.16], STEEL);
  }
  const lit = Math.sin(clock * 9) > 0;
  for (const side of [-1, 1]) {
    const lamp: Colour = lit ? AMBER : [120, 78, 30];
    s.round(0, side * half, 0.2, [0, 0.3], lamp, PATTERN.light);
    if (!lit) continue;
    const [ox, oy] = [-Math.sin(dir) * side * half, Math.cos(dir) * side * half];
    life.glow(x + ox, y + oy, 5, [...AMBER, 130]);
  }
}
export const POLICE: Drawer = {
  street({ life, world, clock }) {
    for (const o of world.town.systems.desk.strips) drawStrip(life, o, clock);
  },
};
