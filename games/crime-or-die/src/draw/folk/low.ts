/** Who sits, on a chair or a bike, and who is on their knees. */
import type { Look } from "../../people/look";
import type { Colour, Solids } from "../solids";
import { head } from "./head";
import { BLACK, dark, WHITE } from "./parts";
import type { Pose } from "./pose";

/** On a chair, a bench or the edge of a bed. At a desk both hands lie on it, and they type. */
export function seated(s: Solids, l: Look, p: Pose) {
  const [top, legs, skin] = [l.top as Colour, l.legs as Colour, l.skin as Colour];
  const o = s.at(p.x, p.y, p.dx, p.dy, p.z);
  const w = 0.47 * l.size;
  for (const side of [0.15, -0.15]) {
    o.box([-0.1, 0.42], [side - 0.09, side + 0.09], [0.44, 0.6], legs);
    o.box([0.3, 0.46], [side - 0.09, side + 0.09], [0, 0.44], legs);
    o.box([0.32, 0.54], [side - 0.09, side + 0.09], [0, 0.12], BLACK);
  }
  // Breathing, and at a desk a bit forward.
  const lean = p.state === "desk" ? 0.07 : Math.sin(p.clock * 1.4 + l.dice * 9) * 0.012;
  o.box([-0.2 + lean, 0.16 + lean], [-w, w], [0.5, 1.08], top);
  for (const side of [1, -1]) {
    const tap = p.state === "desk" ? Math.sin(p.clock * 9 + side * 1.4 + l.dice * 7) * 0.04 : 0;
    const hand: [number, number, number] =
      p.state === "desk" ? [0.5 + tap, side * 0.16, 0.84] : [0.32, side * 0.24, 0.66];
    o.beam([lean, side * w * 0.95, 0.96], hand, 0.15, dark(l.top, 0.9));
    const [a, b, z] = hand;
    o.box([a - 0.07, a + 0.09], [b - 0.07, b + 0.07], [z - 0.04, z + 0.08], skin);
  }
  head(s.at(p.x, p.y, p.dx, p.dy, p.z - 0.34), l, 0.04 + lean, p);
}

/**
 * On a bike, measured from the middle of it: they sit `a` metres ahead, and hold something `far` metres before them. That is
 * null for who has a gun in their hands: see `gunner` in `armed.ts`.
 */
export function astride(o: Solids, l: Look, a: number, far: number | null) {
  const [top, legs, skin] = [l.top as Colour, l.legs as Colour, l.skin as Colour];
  const w = 0.42 * l.size;
  for (const side of [1, -1]) {
    // Around the tank, with their feet on the pegs.
    o.beam([a - 0.05, side * 0.16, 0.86], [a + 0.36, side * 0.3, 0.76], 0.2, legs);
    o.beam([a + 0.36, side * 0.3, 0.76], [a + 0.16, side * 0.3, 0.3], 0.16, legs);
    o.box([a + 0.06, a + 0.34], [side * 0.3 - 0.08, side * 0.3 + 0.08], [0.2, 0.32], BLACK);
  }
  o.box([a - 0.2, a + 0.16], [-w, w], [0.84, 1.42], top);
  if (far !== null) {
    for (const side of [1, -1]) {
      const [x, y] = [a + far, side * 0.32];
      o.beam([a, side * w * 0.95, 1.24], [x, y, 1.1], 0.15, dark(l.top, 0.9));
      o.box([x - 0.08, x + 0.08], [y - 0.08, y + 0.08], [1.04, 1.18], skin);
    }
  }
  head(o, l, a + 0.04, {});
}

/** On their knees beside somebody, both hands at work, with a first-aid bag next to them. */
export function kneel(s: Solids, l: Look, p: Pose) {
  const [top, legs, skin] = [l.top as Colour, l.legs as Colour, l.skin as Colour];
  const o = s.at(p.x, p.y, p.dx, p.dy, p.z);
  const w = 0.5 * l.size;
  // Two pushes a second.
  const push = Math.sin(p.clock * 12 + l.dice * 6) * 0.07;
  o.box([-0.62, 0.12], [0.05, 0.27], [0, 0.24], legs);
  o.box([-0.62, 0.12], [-0.27, -0.05], [0, 0.24], legs);
  o.box([-0.74, -0.6], [-0.27, 0.27], [0, 0.2], BLACK);
  o.box([-0.2, 0.2], [-w, w], [0.24, 0.92], top);
  for (const side of [1, -1]) {
    o.beam([0.1, side * w, 0.8], [0.62 + push, side * 0.12, 0.44 - push], 0.16, dark(l.top, 0.9));
  }
  o.box([0.56 + push, 0.76 + push], [-0.15, 0.15], [0.36 - push, 0.5 - push], skin);
  if (!p.plain) {
    o.box([-0.1, 0.4], [w + 0.3, w + 0.66], [0, 0.34], [206, 44, 44]);
    o.box([0.06, 0.24], [w + 0.33, w + 0.63], [0.34, 0.37], WHITE);
    o.box([-0.04, 0.34], [w + 0.42, w + 0.54], [0.34, 0.37], WHITE);
  }
  head(s.at(p.x, p.y, p.dx, p.dy, p.z - 0.5), l, 0.14, p);
}

/** On their knees with their head down and both arms over it. They shake a bit. */
export function cower(s: Solids, l: Look, p: Pose) {
  const [top, legs, skin] = [l.top as Colour, l.legs as Colour, l.skin as Colour];
  const shake = Math.sin(p.clock * 31 + l.dice * 40) * 0.012;
  const o = s.at(p.x, p.y, p.dx, p.dy, p.z);
  const w = 0.46 * l.size;
  o.box([-0.5, 0.14], [0.03, 0.27], [0, 0.26], legs);
  o.box([-0.5, 0.14], [-0.27, -0.03], [0, 0.26], legs);
  if (!p.plain) o.box([-0.62, -0.48], [-0.25, 0.25], [0, 0.18], BLACK);
  // The back slopes down to the front.
  o.box([-0.42, -0.06], [-w + shake, w + shake], [0.26, 0.78], top);
  o.box([-0.06, 0.22], [-w + shake, w + shake], [0.2, 0.66], dark(l.top, 0.94));
  head(s.at(p.x, p.y, p.dx, p.dy, p.z - 1.06), l, 0.34 + shake, p);
  for (const side of [1, -1]) {
    const elbow = [0.44, side * (w + 0.02), 0.62 + shake] as [number, number, number];
    o.beam([0.06, side * w, 0.62], elbow, 0.15, dark(l.top, 0.86));
    o.beam(elbow, [0.3, side * 0.09, 0.84 + shake], 0.13, dark(l.top, 0.86));
    const hand = [side * 0.1 - 0.08, side * 0.1 + 0.08] as [number, number];
    o.box([0.2, 0.36], hand, [0.78 + shake, 0.9 + shake], skin);
  }
}
