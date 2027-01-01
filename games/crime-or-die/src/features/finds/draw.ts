/** What lies on the street to pick up, and the bags with cash. */
import { BRASS, LOOKS, OLIVE } from "../../draw/armlooks";
import { CANVAS, GREEN, STRAP } from "../../draw/duffel";
import { drawGun } from "../../draw/gun";
import type { Layers } from "../../draw/layers";
import { type Colour, PATTERN, type Solids } from "../../draw/solids";
import type { World } from "../../play/world";
import type { Find } from "../../shops/finds";
import type { Flow } from "../../traffic/flow";

const RING: Partial<Record<Find, Colour>> = {
  cash: GREEN,
  crate: GREEN,
  health: [255, 92, 84],
  armour: [84, 160, 255],
};
/** Bigger than it really is, turning round over a ring of light: you look at it from far above. */
function drawFind(o: Solids, what: Find, z: number) {
  const box = (a: number, b: number, from: number, to: number, c: Colour, light = false) =>
    o.box([-a, a], [-b, b], [z + from, z + to], c, light ? PATTERN.light : 0);
  switch (what) {
    case "health":
      box(0.42, 0.34, 0, 0.36, [240, 238, 232]);
      box(0.24, 0.08, 0.36, 0.4, [226, 44, 44], true);
      box(0.08, 0.24, 0.36, 0.4, [226, 44, 44], true);
      return;
    case "armour":
      // A vest, seen from above: two shoulders and a chest.
      box(0.34, 0.4, 0, 0.2, [52, 104, 196]);
      for (const b of [-1, 1]) {
        o.box([0.3, 0.52], [b * 0.27 - 0.1, b * 0.27 + 0.1], [z, z + 0.2], [52, 104, 196]);
      }
      box(0.2, 0.26, 0.2, 0.26, [124, 178, 255], true);
      return;
    case "bullets":
      box(0.36, 0.26, 0, 0.3, OLIVE);
      for (const a of [-0.2, 0, 0.2]) {
        o.box([a - 0.06, a + 0.06], [-0.17, 0.17], [z + 0.3, z + 0.36], BRASS, PATTERN.light);
      }
      return;
    case "crate":
      box(0.46, 0.46, 0, 0.46, [168, 118, 70]);
      box(0.46, 0.07, 0.46, 0.5, [116, 78, 44]);
      box(0.07, 0.46, 0.46, 0.5, [116, 78, 44]);
      box(0.2, 0.13, 0.5, 0.54, GREEN, true);
      return;
    case "cash":
      // A duffel bag that lies there half open, with the straps over it and money sticking out.
      box(0.68, 0.3, 0, 0.34, CANVAS);
      box(0.76, 0.2, 0.04, 0.28, CANVAS);
      box(0.6, 0.22, 0.34, 0.4, [92, 118, 182]);
      for (const a of [-0.34, 0.34]) {
        o.box([a - 0.05, a + 0.05], [-0.36, 0.36], [z, z + 0.43], STRAP);
      }
      box(0.24, 0.1, 0.4, 0.46, GREEN);
      o.box([-0.2, 0.06], [-0.05, 0.14], [z + 0.46, z + 0.5], [178, 240, 176], PATTERN.light);
      return;
    default: {
      const long = LOOKS[what]?.size[0] ?? 0.5;
      // The long ones are big enough already.
      const k = Math.min(1.9, 1.7 / long);
      drawGun(o, what, (-long * k) / 2, 0, z + 0.1, k);
    }
  }
}

export function drawFinds(life: Layers, flow: Flow, world: World, clock: number) {
  for (const { id, what, x, y, h, shop } of world.town.systems.finds.all) {
    if (shop !== world.shop) continue;
    // A bag lies where it fell. All the rest floats, because it is yours when you walk over it.
    const lies = what === "cash";
    const turn = lies ? id : clock * 1.4 + id;
    const layer = life.roomAt(flow, x, y, h);
    const z = lies ? life.floor(x, y) + 0.02 : 0.3 + Math.sin(clock * 2.6 + id) * 0.09;
    drawFind(layer.at(x, y, Math.cos(turn), Math.sin(turn), h), what, z);
    const o = layer.at(x, y, 1, 0, h + life.floor(x, y));
    const ring = RING[what] ?? BRASS;
    for (let k = 0; k < 8; k++) {
      const way = (k / 8) * Math.PI * 2;
      const [a, b] = [Math.cos(way) * 0.86, Math.sin(way) * 0.86];
      o.box([a - 0.1, a + 0.1], [b - 0.1, b + 0.1], [0.04, 0.08], ring, PATTERN.light);
    }
    const [r, g, b] = ring;
    life.glow(x, y, 5, [r, g, b, 70 + 60 * life.dark], h);
  }
}
