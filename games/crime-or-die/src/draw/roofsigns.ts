/**
 * Neon on the big buildings: words on roofs and canopies, blades that stick out over the street, and
 * screens. Which design has which is in `SIGNS`. Every building gets its own colour and its own dice.
 */
import { DESIGNS } from "../map/designs";
import type { House } from "../map/finder";
import type { Packer } from "./gl";
import { putSign, type Word } from "./signs";
import { type Colour, PATTERN, type Solids } from "./solids";

/** Neon has few colours. How often each comes, in a hundred. */
const NEON: [Colour, number][] = [
  [[255, 61, 154], 24],
  [[255, 166, 61], 24],
  [[53, 214, 240], 20],
  [[255, 67, 56], 12],
  [[160, 92, 255], 11],
  [[79, 224, 138], 9],
];

interface Neon {
  /** A word on legs on top of part so many, with its foot to the street. */
  roof?: { part: number; words: Word[]; chance: number };
  /** A word flat on a canopy or a low roof, over all of part so many. */
  flat?: { part: number; words: Word[] };
  /** Narrow boxes along the front, from part so many. */
  blades?: { part: number; most: number };
  /** A screen that leans out over the street. */
  screen?: { part: number };
}
const BARS: Word[] = ["BAR", "CLUB", "JAZZ", "BEER", "EATS", "MUSIC"];
const SIGNS: Record<string, Neon> = {
  tower: { blades: { part: 0, most: 3 } },
  "slab-tower": { blades: { part: 0, most: 3 } },
  "twin-towers": { blades: { part: 0, most: 2 } },
  "stepped-tower": { blades: { part: 0, most: 3 } },
  hotel: { roof: { part: 0, words: ["HOTEL"], chance: 0.8 }, blades: { part: 0, most: 1 } },
  motel: { roof: { part: 0, words: ["MOTEL"], chance: 0.9 } },
  arcade: { roof: { part: 0, words: ["GAMES"], chance: 0.8 }, blades: { part: 0, most: 3 } },
  cinema: { roof: { part: 0, words: ["CINEMA"], chance: 1 }, blades: { part: 0, most: 1 } },
  "department-store": { screen: { part: 0 }, blades: { part: 0, most: 2 } },
  boutiques: { blades: { part: 1, most: 1 } },
  "brick-block": { blades: { part: 0, most: 2 } },
  terrace: { blades: { part: 1, most: 1 } },
  tenement: { blades: { part: 0, most: 2 } },
  "crown-tower": { blades: { part: 0, most: 2 } },
  "blade-tower": { blades: { part: 0, most: 1 } },
  "stack-tower": { blades: { part: 0, most: 3 } },
  "pencil-row": { blades: { part: 1, most: 4 }, roof: { part: 2, words: BARS, chance: 0.7 } },
  "karaoke-tower": {
    roof: { part: 0, words: ["KARAOKE"], chance: 1 },
    blades: { part: 0, most: 0 },
  },
  "screen-corner": { screen: { part: 0 }, blades: { part: 0, most: 2 } },
  theatre: { flat: { part: 2, words: ["THEATRE"] } },
  casino: { flat: { part: 1, words: ["CASINO"] } },
  "grand-hotel": { roof: { part: 1, words: ["HOTEL"], chance: 1 } },
  "shop-row": { blades: { part: 1, most: 4 } },
  "night-club": { roof: { part: 0, words: ["CLUB", "MUSIC", "JAZZ"], chance: 1 } },
  "garage-shops": { roof: { part: 1, words: ["PARKING"], chance: 1 } },
  "news-tower": { screen: { part: 0 } },
  "food-hall": { roof: { part: 0, words: ["FOOD", "EATS"], chance: 1 } },
  "capsule-hotel": {
    roof: { part: 0, words: ["SLEEP"], chance: 0.8 },
    blades: { part: 0, most: 1 },
  },
  "bowling-hall": { flat: { part: 0, words: ["BOWLING"] } },
  brewery: { flat: { part: 1, words: ["BEER"] } },
  gallery: { flat: { part: 0, words: ["ART"] } },
  "garden-centre": { flat: { part: 0, words: ["FLOWERS"] } },
  roadhouse: { flat: { part: 0, words: ["BEER", "EATS", "BAR"] } },
  "tyre-shop": { flat: { part: 0, words: ["TYRES"] } },
  mall: { flat: { part: 0, words: ["MALL"] } },
  bank: { roof: { part: 0, words: ["BANK"], chance: 1 } },
};

/** A throw for this building, always the same. */
const roll = (dice: number, k: number): number => {
  const v = Math.sin(dice * 733.1 + k * 37.719) * 43758.5453;
  return v - Math.floor(v);
};
function colourOf(dice: number, k: number): Colour {
  let left = roll(dice, k) * 100;
  for (const [c, n] of NEON) {
    left -= n;
    if (left < 0) return c;
  }
  return NEON[0]?.[0] as Colour;
}

export function buildingSigns(
  h: House,
  design: number,
  dice: number,
  solids: Solids,
  glows: Packer,
  signs: Packer,
) {
  const d = DESIGNS[design];
  const neon = d && SIGNS[d.name];
  if (!d || !neon) return;
  /** From the middle of the building: along the front, and inwards. */
  const at = (u: number, v: number): [number, number] => [
    h.x + u * h.ux - v * h.uy,
    h.y + u * h.uy + v * h.ux,
  ];
  const partAt = (k: number) => {
    const p = d.parts[k];
    if (!p || (p.from && h.height < p.from)) return null;
    return {
      u0: (p.x0 - 0.5) * h.width,
      u1: (p.x1 - 0.5) * h.width,
      v0: (p.y0 - 0.5) * h.depth,
      v1: (p.y1 - 0.5) * h.depth,
      top: Math.min(p.z1 * h.height, p.cap ?? Infinity) + (p.up ?? 0),
    };
  };
  const o = solids.at(h.x, h.y, h.ux, h.uy);
  const way = [h.ux, h.uy] as const;
  const { roof, flat, blades, screen } = neon;

  if (roof && roll(dice, 1) < roof.chance) {
    const p = partAt(roof.part);
    if (p) {
      const word = roof.words[Math.floor(roll(dice, 2) * roof.words.length)] as Word;
      const colour = colourOf(dice, 3);
      const wide = Math.min(p.u1 - p.u0 - 1, 24);
      const deep = 4.6;
      const [u, v] = [(p.u0 + p.u1) / 2, p.v0 + deep / 2 + 0.3];
      const z = p.top + 1.6;
      const got = putSign(
        signs,
        word,
        ...at(u, v),
        way,
        z + 0.25,
        0.6,
        [wide, deep],
        colour,
        roll(dice, 4),
      );
      const w = got / 2 + 0.4;
      o.box([u - w, u + w], [v - 2.3, v + 2.3], [z, z + 0.18], [30, 24, 40]);
      for (const a of [u - w + 0.4, u + w - 0.4]) {
        for (const b of [v - 1.6, v + 1.6])
          o.box([a - 0.12, a + 0.12], [b - 0.12, b + 0.12], [p.top, z], [70, 62, 78]);
      }
      halo(glows, at(u, v), way, got + 9, 13, z, colour, 95);
    }
  }
  if (flat) {
    const p = partAt(flat.part);
    if (p) {
      const word = flat.words[Math.floor(roll(dice, 5) * flat.words.length)] as Word;
      const colour = colourOf(dice, 6);
      const [u, v] = [(p.u0 + p.u1) / 2, (p.v0 + p.v1) / 2];
      const [w, b] = [p.u1 - p.u0, p.v1 - p.v0];
      putSign(
        signs,
        word,
        ...at(u, v),
        way,
        p.top + 0.12,
        0.55,
        [w - 1, b - 0.6],
        colour,
        roll(dice, 7) * 0.9,
      );
      halo(glows, at(u, v), way, w + 6, b + 6, p.top, colour, 90);
      // Light bulbs round the edge.
      for (let a = p.u0 + 0.4; a < p.u1; a += 1.5) {
        for (const e of [p.v0 + 0.2, p.v1 - 0.2]) {
          o.box(
            [a - 0.12, a + 0.12],
            [e - 0.12, e + 0.12],
            [p.top, p.top + 0.15],
            [255, 226, 150],
            PATTERN.light,
          );
        }
      }
    }
  }
  if (blades && roll(dice, 90) < 0.5) {
    // A line of light along the edge of the roof: the thing you see best from straight above.
    const p = partAt(blades.part);
    if (p) {
      const colour = colourOf(dice, 91);
      const z: [number, number] = [p.top, p.top + 0.25];
      o.box([p.u0, p.u1], [p.v0, p.v0 + 0.35], z, colour, PATTERN.light);
      if (roll(dice, 92) < 0.6) {
        for (const u of [p.u0, p.u1 - 0.35]) {
          o.box([u, u + 0.35], [p.v0, p.v1], z, colour, PATTERN.light);
        }
      }
      halo(glows, at((p.u0 + p.u1) / 2, p.v0), way, (p.u1 - p.u0) * 1.15, 12, p.top, colour, 75);
    }
  }
  if (blades) {
    const p = partAt(blades.part);
    const count = Math.floor(roll(dice, 8) * (blades.most + 1));
    for (let k = 0; p && k < count; k++) {
      const u = p.u0 + ((p.u1 - p.u0) * (k + 0.3 + 0.4 * roll(dice, 9 + k))) / count;
      const high = Math.min(p.top - 0.5, 9 + 10 * roll(dice, 14 + k));
      if (high < 7) continue;
      const colour = colourOf(dice, 20 + k);
      // Seen from above it is a bright bar over the pavement, with a darker frame.
      o.box([u - 0.34, u + 0.34], [p.v0 - 2.3, p.v0], [5.2, high], [40, 32, 52]);
      o.box(
        [u - 0.2, u + 0.2],
        [p.v0 - 2.2, p.v0 - 0.15],
        [high, high + 0.1],
        colour,
        PATTERN.light,
      );
      for (const s of [-0.36, 0.34]) {
        o.box(
          [u + s, u + s + 0.02],
          [p.v0 - 2.1, p.v0 - 0.3],
          [5.6, high - 0.4],
          colour,
          PATTERN.light,
        );
      }
      halo(glows, at(u, p.v0 - 1.4), way, 6.5, 7.5, high, colour, 105);
      halo(glows, at(u, p.v0 - 3), way, 8, 9, 0, colour, 60);
    }
  }
  if (screen) {
    const p = partAt(screen.part);
    if (p && p.top > 11) {
      const u = p.u0 + (p.u1 - p.u0) * (0.3 + 0.4 * roll(dice, 30));
      const w = Math.min(7, (p.u1 - p.u0) * 0.3);
      const colour = colourOf(dice, 31);
      // It leans forward: high at the wall, lower over the street.
      const [low, high] = [Math.min(9, p.top - 6), Math.min(15, p.top - 1)];
      const rows = 5;
      for (let k = 0; k < rows; k++) {
        const [t0, t1] = [k / rows, (k + 1) / rows];
        const [v0, v1] = [p.v0 - 3.6 + 3.4 * t0, p.v0 - 3.6 + 3.4 * t1];
        const z = low + (high - low) * t0;
        const cols = 6;
        for (let i = 0; i < cols; i++) {
          const a = u - w + (2 * w * i) / cols;
          const c = roll(dice, 40 + i * 7 + k) < 0.45 ? colour : colourOf(dice, 60 + i + k * 9);
          const dim = 0.55 + 0.45 * roll(dice, 80 + i * 3 + k);
          o.box(
            [a + 0.04, a + (2 * w) / cols - 0.04],
            [v0, v1],
            [z, z + 0.3],
            [c[0] * dim, c[1] * dim, c[2] * dim],
            PATTERN.light,
          );
        }
      }
      halo(glows, at(u, p.v0 - 3), way, w * 2 + 9, 14, low, colour, 120);
      halo(glows, at(u, p.v0 - 8), way, w * 2 + 12, 20, 0, colour, 80);
    }
  }
}

function halo(
  glows: Packer,
  [x, y]: [number, number],
  [dx, dy]: readonly [number, number],
  wide: number,
  deep: number,
  z: number,
  c: Colour,
  much: number,
) {
  glows.f(x, y, dx, dy, wide, deep, z);
  glows.b(c[0], c[1], c[2], much);
}
