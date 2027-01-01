/** The giant cheese on the roof of the school bus, and how it melts. */
import type { Vehicle } from "../../drive/vehicles";
import type { Colour, Solids } from "../solids";
import type { Dress } from "./dress";

/** Metres from the middle of the giant cheese to its edge, and half of how thick the wheel is. */
const [CHEESE, THICK] = [1.5, 0.45];
/** From this damage on a car is on fire: see `draw/loose.ts`. */
const ON_FIRE = 85;
/** Darker than the yellow of the bus, or in the sun you do not see where it ends. */
const [MOLTEN, SHINE]: [Colour, Colour] = [
  [222, 124, 20],
  [250, 190, 70],
];
/** Where it runs down: metres along the roof from the middle of the cheese, how wide, and how far down from 0 to 1. */
const DRIPS = [
  [-1.25, 0.16, 0.55],
  [-0.8, 0.24, 1],
  [-0.25, 0.14, 0.35],
  [0.2, 0.28, 0.8],
  [0.75, 0.16, 1],
  [1.2, 0.2, 0.45],
] as const;
/**
 * What ran out of it: a pool on the roof from `z` up, and down along both sides of the bus. `all`: nothing of the
 * wheel is left, and it lies on the street as well.
 */
function molten(s: Solids, a: number, z: number, v: Vehicle, d: Dress, all: boolean) {
  const size = all ? 1 : 0.8;
  for (const [i, [x, y, r]] of (
    [
      [0, 0, 1.3],
      [0.95, 0.25, 0.85],
      [-0.75, -0.2, 0.95],
      [1.75, -0.3, 0.5],
    ] as const
  ).entries()) {
    s.round(a + x * size, y, r * size, [z, z + 0.12 + i * 0.012], MOLTEN);
  }
  if (d.plain) return;
  if (all) {
    // Lumps that did not melt yet, and light on what did.
    s.round(a - 0.2, 0.1, 0.8, [z, z + 0.24], [238, 156, 40]);
    s.round(a - 0.35, 0.2, 0.42, [z, z + 0.34], SHINE);
    s.round(a + 0.95, 0.2, 0.4, [z, z + 0.22], [238, 156, 40]);
    s.round(a + 0.88, 0.28, 0.17, [z, z + 0.27], SHINE);
    s.round(a - 1, -0.45, 0.22, [z, z + 0.22], SHINE);
  }
  const side = v.wide / 2;
  const clock = d.clock ?? 0;
  for (const way of [1, -1]) {
    DRIPS.forEach(([x, wide, far], i) => {
      // On the other side they hang in another order.
      const at = a + x * way * size;
      const down = z * (1 - far * (all ? 1 : 0.5));
      const low = all ? down : down + 0.12 * Math.sin(clock * 2 + i * 1.7);
      const b = [way * (side - 0.25), way * (side + 0.09)].sort((p, q) => p - q);
      s.box([at - wide, at + wide], b as [number, number], [Math.max(0, low), z + 0.1], MOLTEN);
      if (all && far === 1) {
        s.round(at, way * (side + 0.3), wide * 2.6, [0.02, 0.07], MOLTEN);
        s.round(at + 0.1, way * (side + 0.34), wide, [0.02, 0.1], SHINE);
      }
      if (all) return;
      // Drops that let go, one after the other.
      const t = (clock * 0.8 + i * 0.37 + (way > 0 ? 0 : 0.5)) % 1;
      const high = low * (1 - t * t);
      const c = way * (side + 0.05);
      s.box([at - 0.09, at + 0.09], [c - 0.08, c + 0.08], [high, high + 0.22], SHINE);
    });
  }
}
/**
 * A giant wheel of cheese on the roof, `a` metres along it, from `z` up. It stands on its edge like the sign of a shop,
 * for who sees the bus drive by. Somebody ate a slice already. When the bus is on fire it sags and drips, and on a wreck
 * all of it melted.
 */
export function cheese(s: Solids, a: number, z: number, v: Vehicle, d: Dress) {
  const { damage = 0 } = d;
  if (damage >= ON_FIRE) molten(s, a, z, v, d, damage >= 100);
  if (damage >= 100) return;
  const melts = damage >= ON_FIRE;
  // It sinks into itself: less high, and wider.
  const tall = melts ? 0.62 + 0.03 * Math.sin((d.clock ?? 0) * 3) : 1;
  const [broad, fat] = melts ? [1.12, 1.35] : [1, 1];
  const mid = z + 0.12 + CHEESE * tall;
  /**
   * Upright planks side by side that make something round. `t`: half of how thick it is. `cut`: how far the slice that
   * is gone goes down, from the top an eighth of the way round to the back.
   */
  const disc = (r: number, t: number, colour: Colour, cut = 0) => {
    const planks = d.plain ? 6 : 16;
    for (let k = 0; k < planks; k++) {
      const [from, to] = [(k / planks) * 2 * r - r, ((k + 1) / planks) * 2 * r - r];
      const at = (from + to) / 2;
      const high = Math.sqrt(r * r - at * at);
      const top = at < 0 ? Math.min(high, -at - cut) : high;
      if (top <= -high) continue;
      const z = [mid - high * tall, mid + top * tall] as [number, number];
      s.box([a + from * broad, a + to * broad], [-t * fat, t * fat], z, colour);
    }
  };
  const [body, wax]: [Colour, Colour] = [melts ? [244, 172, 48] : [252, 204, 72], [206, 52, 40]];
  disc(CHEESE - 0.06, THICK, body);
  // A band of wax round it. Not over the cut: there you see the cheese. In a fire that is the first to go.
  if (!melts) disc(CHEESE, 0.15, wax, 0.12);
  if (d.plain || melts) return;
  // A round label on both sides, as on a real one.
  disc(0.5, THICK + 0.04, wax, -1);
  disc(0.36, THICK + 0.07, [250, 238, 206], -1);
  s.box([a - 0.9, a + 0.9], [-0.62, 0.62], [z, z + 0.34], [120, 78, 46]);
  for (const [x, up, size] of [
    [0.55, 0.85, 0.17],
    [1.02, 0.2, 0.13],
    [0.2, 1.05, 0.12],
    [-0.8, -0.2, 0.15],
    [0.1, -0.85, 0.15],
    [0.8, -0.55, 0.19],
    [-0.6, -0.8, 0.13],
    [-1.12, 0.35, 0.11],
  ] as const) {
    // Through and through, so there is one on both sides.
    const [b, high] = [THICK + 0.06, mid + up];
    s.box([a + x - size, a + x + size], [-b, b], [high - size, high + size], [204, 148, 38]);
  }
}
