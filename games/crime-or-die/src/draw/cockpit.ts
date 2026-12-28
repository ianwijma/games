/**
 * What whoever drives sees of their own car: see `eyes.ts`. One simple inside for every vehicle, as big as the
 * vehicle is. From outside a car is a few closed boxes, and from their seat those would be all there is.
 */
import type { Loose } from "../play/town";
import { seatOf } from "./eyes";
import { type Colour, PATTERN, type Solids } from "./solids";

const [LEATHER, TRIM, RIM]: [Colour, Colour, Colour] = [
  [38, 34, 44],
  [58, 52, 64],
  [26, 23, 32],
];
const SKIN: Colour = [208, 158, 118];

/** A ring in the hands of who drives, turned as far as the wheels are. */
function wheel(o: Solids, a: number, b: number, z: number, r: number, turn: number) {
  const at = (way: number): [number, number, number] => {
    const [across, up] = [Math.cos(way) * r, Math.sin(way) * r];
    // It leans away from them.
    return [a + up * 0.45, b + across, z + up * 0.85];
  };
  const parts = 10;
  for (let k = 0; k < parts; k++) {
    o.beam(at((k / parts) * Math.PI * 2), at(((k + 1) / parts) * Math.PI * 2), 0.035, RIM);
  }
  o.beam(at(-turn), at(Math.PI - turn), 0.05, RIM);
  for (const way of [0.45, Math.PI - 0.45]) {
    const [x, y, up] = at(way - turn);
    o.box([x - 0.03, x + 0.03], [y - 0.03, y + 0.03], [up - 0.035, up + 0.035], SKIN);
  }
}

/** `o` stands in the middle of the car, on the street, and looks along it. */
export function cockpit(o: Solids, car: Loose, drives: boolean) {
  const { vehicle: v } = car;
  const [a, b, eye] = seatOf(v, drives);
  const colour: Colour = car.damage >= 100 ? [44, 38, 40] : car.colour;
  const nose = v.long / 2;
  const turn = car.steer * 1.6;
  if (v.family === "bike") {
    // The tank, and the handlebars with a hand on each side.
    o.box([a + 0.3, a + 0.85], [-0.14, 0.14], [0.6, 0.86], colour);
    const [c, s] = [Math.cos(car.steer), Math.sin(car.steer)];
    const end = (side: number): [number, number, number] => [
      a + 0.92 - s * side * 0.38,
      c * side * 0.38,
      1.02,
    ];
    o.beam(end(-1), end(1), 0.05, RIM);
    for (const side of [1, -1]) {
      const [x, y, z] = end(side);
      o.box([x - 0.06, x + 0.06], [y - 0.06, y + 0.06], [z - 0.05, z + 0.07], SKIN);
    }
    o.box([a + 0.95, a + 1.1], [-0.1, 0.1], [0.86, 1.04], TRIM);
    return;
  }
  const w = v.wide / 2;
  const top = eye + 0.3;
  const dash = eye - 0.22;
  // The dashboard, with a line of light on it, and the doors on both sides.
  o.box([a + 0.82, a + 1.05], [-w + 0.04, w - 0.04], [dash - 0.3, dash], LEATHER);
  o.box([a + 0.8, a + 0.82], [b - 0.12, b + 0.12], [dash - 0.07, dash - 0.03], [255, 176, 84], 3);
  for (const side of [1, -1]) {
    const [p, q] = side > 0 ? [w - 0.09, w] : [-w, -w + 0.09];
    o.box([a - 0.9, a + 0.9], [p, q], [0.3, eye - 0.34], TRIM);
    // The post beside the windscreen, and the one behind the door.
    o.beam([a + 0.92, side * (w - 0.06), dash], [a + 0.34, side * (w - 0.12), top], 0.06, LEATHER);
    o.box([a - 0.62, a - 0.5], [p, q], [eye - 0.34, top], LEATHER);
  }
  o.box([a - 0.7, a + 0.3], [-w + 0.05, w - 0.05], [top, top + 0.05], LEATHER);
  // The mirror, and the bonnet of what has one.
  o.box([a + 0.3, a + 0.33], [-0.13, 0.13], [top - 0.1, top - 0.02], RIM);
  if (nose - (a + 1.05) > 0.35) {
    const from = dash - 0.05;
    const far = from - Math.min(0.16, (nose - a) * 0.06);
    o.box([a + 1.05, nose], [-w + 0.03, w - 0.03], [0.4, from], colour, PATTERN.plain, far);
  }
  if (drives) wheel(o, a + 0.6, b, dash - 0.1, 0.18, turn);
}
