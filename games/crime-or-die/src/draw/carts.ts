/** Food carts, with on the roof what they sell: from above that is all you see of them. */
import { FOLK, lookOf } from "../people/folk";
import type { Cart, Food } from "../shops/carts";
import { drawPerson } from "./folk";
import type { Layers } from "./layers";
import { type Colour, PATTERN, type Solids } from "./solids";

const BUN: Colour = [222, 160, 88];
const CRUST: Colour = [206, 142, 70];
const MEAT: Colour = [180, 70, 48];
const SAUCE: Colour = [214, 40, 34];
const MUSTARD: Colour = [250, 206, 50];
const WHITE: Colour = [248, 246, 240];
const GREEN: Colour = [96, 160, 70];
const DARK: Colour = [44, 42, 50];
const STEEL: Colour = [170, 174, 184];

/** Something to eat of two metres long, `z` metres up. */
const FOODS: Record<Food, (o: Solids, z: number) => void> = {
  hotdog(o, z) {
    for (const b of [-0.3, 0.3]) o.beam([-0.8, b, z], [0.8, b, z], 0.42, BUN);
    o.beam([-1.05, 0, z + 0.2], [1.05, 0, z + 0.2], 0.36, MEAT);
    for (let k = 0; k < 5; k++) {
      const s = k % 2 ? 0.12 : -0.12;
      o.beam([-0.8 + k * 0.32, s, z + 0.42], [-0.48 + k * 0.32, -s, z + 0.42], 0.1, MUSTARD);
    }
  },
  donut(o, z) {
    o.round(0, 0, 1, [z, z + 0.3], CRUST);
    o.round(0, 0, 0.86, [z + 0.3, z + 0.45], [246, 120, 180]);
    o.round(0, 0, 0.32, [z + 0.45, z + 0.5], DARK);
    for (let k = 0; k < 9; k++) {
      const [a, b] = [Math.cos(k * 0.7) * 0.6, Math.sin(k * 0.7) * 0.6];
      const c = [MUSTARD, WHITE, [110, 200, 240] as Colour][k % 3] as Colour;
      o.box([a - 0.08, a + 0.08], [b - 0.05, b + 0.05], [z + 0.45, z + 0.52], c);
    }
  },
  burger(o, z) {
    o.round(0, 0, 0.9, [z, z + 0.2], BUN);
    o.round(0, 0, 1.02, [z + 0.2, z + 0.28], GREEN);
    o.round(0, 0, 0.94, [z + 0.28, z + 0.42], [104, 60, 40]);
    o.box([-0.75, 0.75], [-0.75, 0.75], [z + 0.42, z + 0.48], MUSTARD);
    o.round(0, 0, 0.74, [z + 0.48, z + 0.8], CRUST);
    for (let k = 0; k < 6; k++) {
      const [a, b] = [Math.cos(k * 1.05) * 0.42, Math.sin(k * 1.05) * 0.42];
      o.box([a - 0.05, a + 0.05], [b - 0.04, b + 0.04], [z + 0.8, z + 0.84], WHITE);
    }
  },
  egg(o, z) {
    o.round(0, 0, 0.95, [z, z + 0.24], BUN);
    o.beam([-1, 0.3, z + 0.28], [1, 0.4, z + 0.28], 0.28, MEAT);
    o.round(-0.1, -0.1, 0.72, [z + 0.24, z + 0.36], WHITE);
    o.round(-0.05, -0.1, 0.32, [z + 0.36, z + 0.5], [255, 190, 40]);
  },
  snag(o, z) {
    // A slice of bread, folded cornerwise in real life. From above it is a white square.
    o.box([-0.8, 0.8], [-0.8, 0.8], [z, z + 0.14], WHITE);
    o.box([-0.88, 0.88], [-0.88, 0.88], [z - 0.04, z + 0.1], CRUST);
    o.beam([-0.95, -0.95, z + 0.28], [0.95, 0.95, z + 0.28], 0.34, MEAT);
    for (let k = 0; k < 4; k++) {
      o.box([-0.6 + k * 0.4, -0.3 + k * 0.4], [-0.7 + k * 0.3, -0.62 + k * 0.3], [z, z + 0.2], BUN);
    }
    o.beam([-0.7, -0.6, z + 0.46], [0.7, 0.6, z + 0.46], 0.1, SAUCE);
  },
  dagwood(o, z) {
    o.beam([-1.2, 0, z + 0.2], [0, 0, z + 0.2], 0.12, [226, 200, 150]);
    o.beam([-0.3, 0, z + 0.2], [1, 0, z + 0.2], 0.56, CRUST);
    o.beam([0.45, 0, z + 0.3], [1.08, 0, z + 0.3], 0.58, SAUCE);
  },
  pie(o, z) {
    o.round(0, 0, 1.05, [z, z + 0.12], [110, 160, 70]);
    o.round(0, 0, 0.74, [z + 0.12, z + 0.4], CRUST);
    o.round(0, 0, 0.56, [z + 0.4, z + 0.46], [232, 180, 104]);
    o.round(0, 0, 0.24, [z + 0.46, z + 0.52], SAUCE);
  },
  corn(o, z) {
    o.beam([-0.5, 0, z + 0.2], [1.1, 0, z + 0.2], 0.52, [252, 212, 60]);
    for (let k = 0; k < 5; k++) {
      o.box([-0.3 + k * 0.28, -0.22 + k * 0.28], [-0.24, 0.24], [z + 0.45, z + 0.5], CRUST);
    }
    for (const b of [-0.36, 0.36]) o.beam([-1.1, 0, z + 0.1], [0.1, b, z + 0.1], 0.26, GREEN);
  },
  pretzel(o, z) {
    const brown: Colour = [160, 88, 40];
    for (let k = 0; k < 10; k++) {
      const [p, q] = [0.6 + k * 0.5, 0.6 + (k + 1) * 0.5];
      const at = (t: number) => [Math.cos(t) * 0.85, Math.sin(t) * 0.85, z + 0.15] as const;
      if (k < 9) o.beam(at(p), at(q), 0.28, brown);
    }
    o.beam([0.7, 0.5, z + 0.2], [-0.6, -0.5, z + 0.2], 0.26, brown);
    o.beam([0.7, -0.5, z + 0.24], [-0.6, 0.5, z + 0.24], 0.26, brown);
  },
  churros(o, z) {
    for (let k = 0; k < 4; k++) {
      const b = -0.6 + k * 0.4;
      o.beam([-0.9, b * 0.6, z + 0.15], [1, b, z + 0.15 + k * 0.05], 0.24, CRUST);
    }
    o.round(-0.6, 0, 0.4, [z + 0.2, z + 0.5], [84, 48, 34]);
  },
  cone(o, z) {
    o.beam([-1.1, 0, z + 0.1], [0, 0, z + 0.1], 0.5, BUN);
    o.round(0.15, 0, 0.62, [z, z + 0.4], WHITE);
    o.round(0.5, 0, 0.42, [z + 0.4, z + 0.7], [250, 180, 210]);
    o.beam([0.4, 0.2, z + 0.75], [1, 0.5, z + 0.75], 0.16, [96, 56, 40]);
  },
  coconut(o, z) {
    o.round(0, 0, 0.85, [z, z + 0.5], [112, 74, 44]);
    o.round(0, 0, 0.62, [z + 0.5, z + 0.56], WHITE);
    o.beam([0.1, 0, z + 0.5], [0.7, 0.4, z + 1.1], 0.12, SAUCE);
  },
  floss(o, z) {
    o.beam([-1.2, 0, z], [0, 0, z + 0.2], 0.1, WHITE);
    o.round(0.2, 0.1, 0.8, [z, z + 0.5], [255, 170, 214]);
    o.round(0, -0.2, 0.5, [z + 0.5, z + 0.8], [255, 200, 230]);
  },
  nuts(o, z) {
    o.box([-0.7, 0.7], [-0.6, 0.6], [z, z + 0.3], WHITE, PATTERN.stripes);
    for (let k = 0; k < 9; k++) {
      const [a, b] = [((k % 3) - 1) * 0.4, (Math.floor(k / 3) - 1) * 0.36];
      o.round(a, b, 0.19, [z + 0.3, z + 0.45], k % 2 ? CRUST : [150, 96, 54]);
    }
  },
  lemon(o, z) {
    o.round(0, 0, 0.86, [z, z + 0.24], [250, 220, 50]);
    o.round(0, 0, 0.7, [z + 0.24, z + 0.28], [255, 248, 190]);
    for (let k = 0; k < 3; k++) {
      const [a, b] = [Math.cos(k * 1.05) * 0.66, Math.sin(k * 1.05) * 0.66];
      o.beam([-a, -b, z + 0.3], [a, b, z + 0.3], 0.07, [250, 214, 40]);
    }
  },
  oyster(o, z) {
    o.round(0, 0, 0.98, [z, z + 0.12], STEEL);
    for (let k = 0; k < 6; k++) {
      const [a, b] = [Math.cos(k * 1.05) * 0.6, Math.sin(k * 1.05) * 0.6];
      o.round(a, b, 0.28, [z + 0.12, z + 0.2], [96, 100, 112]);
      o.round(a, b, 0.17, [z + 0.2, z + 0.26], WHITE);
    }
    o.round(0, 0, 0.2, [z + 0.12, z + 0.24], [250, 220, 60]);
  },
};

const PLAIN = FOLK.filter((k) => k.item === "none" && !k.runs && k.group === 1 && !k.rain);

export function drawCart(life: Layers, c: Cart, smashed: boolean, clock: number, people: boolean) {
  const s = life.solids;
  const { vendor: v, x, y, dx, dy, seed } = c;
  const [body, cloth] = v.colours as unknown as [Colour, Colour];
  const o = s.at(x, y, dx, dy);
  if (smashed) {
    // Flat on the pavement, and the food beside it.
    o.box([-1.3, 0.4], [-0.9, 0.5], [0.02, 0.14], body);
    o.beam([-0.2, -1, 0.1], [1.6, 0.7, 0.2], 0.3, body);
    o.box([0.5, 1.6], [-0.9, -0.1], [0.02, 0.1], cloth, PATTERN.stripes);
    s.at(x - dy * 1.9, y + dx * 1.9, dy, dx);
    FOODS[v.food](o, 0.05);
    return;
  }
  if (v.tent) {
    // Four poles, a barbecue with a row of snags, and a table with bread.
    for (const a of [-1.45, 1.45]) {
      for (const b of [-1.45, 1.45])
        o.box([a - 0.06, a + 0.06], [b - 0.06, b + 0.06], [0, 2.3], STEEL);
    }
    o.box([-1.1, 1.1], [0.7, 1.5], [0.5, 0.95], DARK);
    for (let k = 0; k < 6; k++) {
      o.box([-0.9 + k * 0.32, -0.76 + k * 0.32], [0.8, 1.4], [0.95, 1.05], MEAT);
    }
    o.box([-1.6, 1.6], [-1.6, 0.35], [2.3, 2.42], cloth);
    o.box([-1.6, 1.6], [-1.6, -1.2], [2.42, 2.46], body);
    o.box([-1.6, 1.6], [-0.1, 0.35], [2.42, 2.46], body);
    s.at(x + dy * 0.62, y - dx * 0.62, dx, dy);
    FOODS[v.food](o, 2.5);
    // Smoke from the plate.
    for (let k = 0; k < 3; k++) {
      const t = (clock * 0.4 + k / 3) % 1;
      const grey = 150 + 50 * t;
      s.at(x - dy * 1.1, y + dx * 1.1, dx, dy);
      const [a, r] = [(k - 1) * 0.6 + t * 0.5, 0.16 + t * 0.24];
      o.box([a - r, a + r], [-r - t, r - t], [1.2 + t * 2, 1.24 + t * 2], [grey, grey, grey]);
    }
  } else {
    o.box([-1.2, 1.2], [-0.62, 0.62], [0.35, 1.05], body);
    o.box([-1.26, 1.26], [-0.68, 0.68], [1.05, 1.12], STEEL);
    for (const b of [-0.7, 0.7]) o.box([0.35, 0.95], [b - 0.05, b + 0.05], [0, 0.6], DARK);
    o.beam([-1.2, 0, 0.9], [-1.75, 0, 0.95], 0.1, STEEL);
    o.box([-0.04, 0.04], [-0.04, 0.04], [1.1, 2.2], STEEL);
    o.box([-1.3, 1.3], [-0.95, 0.95], [2.2, 2.3], cloth);
    for (const a of [-1.05, 0, 1.05]) {
      o.box([a - 0.2, a + 0.2], [-0.95, 0.95], [2.3, 2.33], body);
    }
    FOODS[v.food](o, 2.38);
  }
  life.glow(x, y, 7, [255, 206, 130, 30 + 90 * life.dark]);
  if (!people) return;
  const stand = (a: number, b: number, to: [number, number], n: number, top?: Colour) => {
    const kind = PLAIN[(seed + n * 7) % PLAIN.length] as (typeof PLAIN)[number];
    const look = lookOf(kind, seed + n * 31);
    if (top) Object.assign(look, { top: [...top], head: "cap" });
    const at = { x: x + a * dx - b * dy, y: y + a * dy + b * dx };
    const [ex, ey] = [to[0] * dx - to[1] * dy, to[0] * dy + to[1] * dx];
    const pose = { ...at, dx: ex, dy: ey, z: 0, steps: 0, pace: 0, clock, state: "stand" as const };
    drawPerson(s, look, pose);
  };
  // Who sells stands at the end, so the umbrella does not hide them. Often somebody waits.
  if (v.tent) stand(0.9, 0.45, [0, 1], 1, body);
  else stand(-1.75, 0, [1, 0], 1, body);
  if (seed % 3 > 0) stand(0.4, v.tent ? 2.3 : 1.5, [0, -1], 2);
  if (seed % 5 === 0) stand(1.4, v.tent ? 2.7 : 1.9, [-0.6, -0.8], 3);
}
