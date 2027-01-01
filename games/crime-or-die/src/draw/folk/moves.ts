/** Who swims, climbs over a fence, or goes through the air. */
import type { Look } from "../../people/look";
import { type Colour, PATTERN, type Solids } from "../solids";
import { head } from "./head";
import { BLACK, dark } from "./parts";
import type { Pose } from "./pose";

const FOAM: Colour = [214, 230, 242];
/** Metres they get further with one round of both arms: slowly, and when they are in a hurry. From this speed on they are. */
const [STROKE, CRAWLS, HURRY] = [1.7, 2.1, 2.4] as const;
/**
 * In the water, that lies at 0 here (feedback 296): flat on their belly, slowly with both arms at once and their legs as a frog,
 * fast with one arm after the other and legs that kick. Whoever stays where they are keeps their head up.
 */
export function swims(s: Solids, l: Look, p: Pose) {
  const bob = Math.sin(p.clock * 1.8 + l.dice * 9) * 0.03;
  const o = s.at(p.x, p.y, p.dx, p.dy, p.z + bob);
  const [top, legs, skin] = [dark(l.top, 0.9), dark(l.legs, 0.8), l.skin as Colour];
  const w = 0.23 * l.size;
  /** From a shoulder to a hand. Below the water there is nothing to see of it. */
  const arm = (side: number, a: number, b: number, z: number) => {
    if (z < -0.08) return;
    const hand = Math.max(0.03, z);
    const y = side * b;
    o.beam([0.18, side * w, 0.1], [a, y, hand], 0.13, dark(l.top, 0.95));
    o.box([a - 0.07, a + 0.09], [y - 0.07, y + 0.07], [hand - 0.02, hand + 0.09], skin);
  };
  if (p.pace < 0.35) {
    // On the spot: shoulders above the water, and hands that go to and fro on top of it.
    const turn = Math.sin(p.clock * 3.4 + l.dice * 7);
    o.box([-0.14, 0.14], [-w - 0.03, w + 0.03], [0, 0.2], top);
    for (const side of [1, -1]) arm(side, 0.26 + turn * 0.16, 0.58, 0.05);
    for (let k = 0; k < 3; k++) {
      const [way, far] = [k * 2.1 + p.clock * 0.7, 0.72 + ((p.clock * 0.35 + k / 3) % 1) * 0.5];
      const [a, b] = [Math.cos(way) * far, Math.sin(way) * far];
      o.box([a - 0.09, a + 0.09], [b - 0.09, b + 0.09], [0.01, 0.04], FOAM);
    }
    head(s.at(p.x, p.y, p.dx, p.dy, p.z + bob - 1.2), l, 0.02, p);
    return;
  }
  const fast = p.pace > HURRY;
  const round = (p.steps / (fast ? CRAWLS : STROKE)) * Math.PI * 2;
  o.box([-0.52, 0.24], [-w, w], [0.01, 0.17], top);
  if (fast) {
    for (const side of [1, -1]) {
      // Over the water to the front, and below it back again.
      const way = round + (side > 0 ? 0 : Math.PI);
      const [a, z] = [0.24 + Math.cos(way) * 0.62, Math.sin(way) * 0.5];
      arm(side, a, 0.28 + Math.max(0, Math.sin(way)) * 0.14, z);
      if (Math.cos(way) > 0.75 && z < 0.2) {
        o.box([a - 0.12, a + 0.14], [side * 0.3 - 0.13, side * 0.3 + 0.13], [0.02, 0.1], FOAM);
      }
      const kick = Math.sin(round * 3 + side * 1.57);
      o.beam([-0.5, side * 0.1, 0.07], [-1.22, side * 0.12, 0.05 + kick * 0.1], 0.16, legs);
      const splash = Math.max(0, kick) * 0.24;
      o.box([-1.5, -1.24], [side * 0.14 - 0.1, side * 0.14 + 0.1], [0.02, 0.06 + splash], FOAM);
    }
  } else {
    // Hands together to the front, and then wide to the sides: that is when the legs close.
    const open = 0.5 - 0.5 * Math.cos(round);
    const reach = 0.86 - open * 0.62;
    for (const side of [1, -1]) {
      arm(side, reach, 0.12 + Math.sin(open * Math.PI) * 0.5 + open * 0.12, 0.05);
      const wide = Math.sin(open * Math.PI) * 0.3;
      const [knee, foot] = [side * (0.13 + wide), side * (0.1 + wide * 0.6)];
      o.beam([-0.5, side * 0.1, 0.05], [-0.82, knee, 0.04], 0.16, legs);
      o.beam([-0.82, knee, 0.04], [-1.2, foot, 0.03], 0.14, legs);
    }
  }
  // Two lines on the water that fan out behind the shoulders.
  for (const side of [1, -1]) {
    o.beam([0.42, side * 0.3, 0.02], [-0.7, side * (fast ? 0.86 : 0.66), 0.02], 0.06, FOAM);
  }
  head(s.at(p.x, p.y, p.dx, p.dy, p.z + bob - 1.34), l, 0.42, p);
}

/** Over a fence: hand over hand up, flat on the belly across the top, and down on the other side. */
export function climb(s: Solids, l: Look, p: Pose) {
  const [top, legs, skin] = [l.top as Colour, l.legs as Colour, l.skin as Colour];
  const sleeve = dark(l.top, 0.9);
  const o = s.at(p.x, p.y, p.dx, p.dy, p.z);
  const w = 0.5 * l.size;
  const t = p.part ?? 0;
  const limb = (
    side: number,
    from: readonly [number, number, number],
    to: readonly [number, number, number],
    thick: number,
    c: Colour,
    end: Colour,
  ) => {
    o.beam([from[0], side * from[1], from[2]], [to[0], side * to[1], to[2]], thick, c);
    const [a, b, z] = [to[0], side * to[1], to[2]];
    o.box([a - 0.09, a + 0.09], [b - 0.09, b + 0.09], [z - 0.05, z + 0.12], end);
  };
  if (t > 0.5 && t < 0.78) {
    // Across the top, one leg after the other swings over.
    const swing = (t - 0.5) / 0.28;
    o.box([-0.35, 0.35], [-0.25, 0.25], [0.1, 0.4], top);
    for (const side of [1, -1]) {
      limb(side, [0.25, 0.24, 0.3], [0.62, 0.42, 0.08], 0.16, sleeve, skin);
      const over = side > 0 ? swing : swing * 0.4;
      limb(
        side,
        [-0.3, 0.14, 0.26],
        [-0.95 + over * 0.9, 0.3 + over * 0.45, 0.2],
        0.2,
        legs,
        BLACK,
      );
    }
    head(s.at(p.x + p.dx * 0.42, p.y + p.dy * 0.42, p.dx, p.dy, p.z - 1.2), l, 0.1, p);
    return;
  }
  const down = t >= 0.78;
  // Up: hands and knees take turns. Down: they hang on to the top behind them.
  const beat = Math.sin(t * 34);
  o.box([-0.2, 0.14], [-w, w], [0.72, 1.34], top);
  for (const side of [1, -1]) {
    const turn = beat * side;
    if (down) limb(side, [-0.05, w, 1.25], [-0.5, w - 0.05, 1.55], 0.16, sleeve, skin);
    else limb(side, [0.05, w, 1.25], [0.46, w - 0.06, 1.45 + turn * 0.28], 0.16, sleeve, skin);
    const knee = down ? 0.05 : 0.12 + Math.max(0, turn) * 0.3;
    const out = down ? 0.2 : 0.26 + Math.max(0, turn) * 0.24;
    limb(side, [-0.06, 0.13, 0.76], [knee, out, 0.16 + Math.max(0, turn) * 0.3], 0.2, legs, BLACK);
  }
  head(s.at(p.x, p.y, p.dx, p.dy, p.z - 0.06), l, down ? -0.1 : 0.04, p);
}

/** Head first through the air: the arms go round like windmills, and the legs kick. */
export function flail(o: Solids, l: Look, clock: number) {
  const [top, legs, skin] = [l.top as Colour, l.legs as Colour, l.skin as Colour];
  o.box([-0.35, 0.35], [-0.27, 0.27], [0.1, 0.38], top);
  o.box([0.35, 0.74], [-0.19, 0.19], [0.12, 0.48], skin);
  o.box([0.44, 0.78], [-0.21, 0.21], [0.2, 0.5], l.head === "bald" ? skin : (l.hair as Colour));
  for (const side of [1, -1]) {
    // Not the same at both sides, or it looks like swimming.
    const turn = clock * 15 + (side > 0 ? 0 : 2.2);
    const [on, out, up] = [Math.cos(turn), 0.62 + 0.16 * Math.sin(turn), Math.sin(turn)];
    const hand: [number, number, number] = [0.2 + on * 0.55, side * out, 0.3 + up * 0.28];
    o.beam([0.2, side * 0.24, 0.24], hand, 0.15, top);
    const [a, b, z] = hand;
    o.box([a - 0.09, a + 0.09], [b - 0.09, b + 0.09], [z, z + 0.14], skin);
    const kick = Math.sin(clock * 13 + (side > 0 ? 0 : Math.PI));
    o.beam(
      [-0.3, side * 0.13, 0.24],
      [-0.98 + Math.abs(kick) * 0.14, side * (0.26 + kick * 0.16), 0.22 + kick * 0.2],
      0.19,
      legs,
    );
  }
}

/** Turning over through the air, or flat on the ground with stars round the head. */
export function tumble(s: Solids, l: Look, p: Pose) {
  const flat = p.state === "lie";
  const turn = flat ? 0 : p.clock * 9 + l.dice * 6;
  const [c, d] = [Math.cos(turn), Math.sin(turn)];
  const o = s.at(p.x, p.y, p.dx * c - p.dy * d, p.dy * c + p.dx * d, p.z);
  const [top, legs, skin] = [l.top as Colour, l.legs as Colour, l.skin as Colour];
  o.box([-0.35, 0.35], [-0.27, 0.27], [0.06, 0.34], top);
  o.box([0.35, 0.74], [-0.19, 0.19], [0.06, 0.42], skin);
  o.box([0.5, 0.78], [-0.21, 0.21], [0.1, 0.44], l.head === "bald" ? skin : (l.hair as Colour));
  for (const side of [1, -1]) {
    o.beam([0.25, side * 0.2, 0.18], [0.55, side * 0.75, 0.14], 0.15, top);
    o.beam([-0.3, side * 0.12, 0.18], [-1.05, side * 0.42, 0.14], 0.19, legs);
  }
  // No stars for who does not get up again by themselves.
  if (!flat || p.plain || p.out) return;
  for (let k = 0; k < 4; k++) {
    const angle = p.clock * 3 + (k * Math.PI) / 2;
    const [a, b] = [0.6 + Math.cos(angle) * 0.55, Math.sin(angle) * 0.55];
    o.box([a - 0.08, a + 0.08], [b - 0.08, b + 0.08], [1, 1.12], [255, 224, 90], PATTERN.light);
  }
}
