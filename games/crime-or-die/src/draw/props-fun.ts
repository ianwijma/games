/** The rides on a funfair pier, what stands round a sports field, and rocks out at sea. */
import {
  BLUE,
  CLOTH,
  CONCRETE,
  DARK,
  flat,
  one,
  PAPER,
  PINK,
  type Prop,
  RED,
  SKY,
  STEEL,
  WARM,
  WOOD,
  YELLOW,
} from "./palette";
import { type Colour, PATTERN } from "./solids";

/** The track of the roller coaster: a loop of points with their height. */
const TRACK: [a: number, b: number, z: number][] = (() => {
  const hills = [3, 5, 14, 24, 25, 12, 4, 12, 17, 9, 4, 10, 13, 7, 4, 8, 11, 6, 4, 3];
  // Out along one side, round the end, back along the other, in a figure of its own.
  const n = hills.length;
  return hills.map((z, i) => {
    const t = (i / n) * Math.PI * 2;
    return [Math.cos(t) * 36 + Math.cos(t * 3) * 3, Math.sin(t) * 11 + Math.sin(t * 2) * 3.4, z];
  });
})();

export const FUNFAIR = {
  coaster: {
    big: true,
    solids: (s) => {
      const n = TRACK.length;
      const at = (i: number) => TRACK[((i % n) + n) % n] as [number, number, number];
      // Rounded between the points, so it swings instead of zigzags.
      const smooth = (i: number, t: number) => {
        const [p, q, r, u] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
        return [0, 1, 2].map((k) => {
          const [a, b, c, d] = [p, q, r, u].map((v) => v[k] as number) as [
            number,
            number,
            number,
            number,
          ];
          return (
            0.5 *
            (2 * b +
              (c - a) * t +
              (2 * a - 5 * b + 4 * c - d) * t * t +
              (3 * b - a - 3 * c + d) * t * t * t)
          );
        }) as [number, number, number];
      };
      for (let i = 0; i < n; i++) {
        for (let k = 0; k < 3; k++) {
          const [p, q] = [smooth(i, k / 3), smooth(i, (k + 1) / 3)];
          s.beam(p, q, 1.8, (i + k) % 2 ? RED : [226, 92, 70], PATTERN.lattice, 0.5);
          if (k !== 1 && p[2] > 2)
            s.box([p[0] - 0.2, p[0] + 0.2], [p[1] - 0.2, p[1] + 0.2], [0, p[2]], PAPER);
        }
      }
      // A train on its way up.
      for (let k = 0; k < 4; k++) {
        const [a, b, z] = smooth(1, 0.2 + k * 0.16);
        s.box([a - 1, a + 1], [b - 0.8, b + 0.8], [z + 0.3, z + 1.4], k === 0 ? YELLOW : BLUE);
      }
      s.box([24, 40], [-13, -7.6], [0, 3.6], PAPER, PATTERN.planks);
      s.box([23.4, 40.6], [-13.6, -7], [3.6, 4], RED, PATTERN.stripes);
      for (let a = -34; a <= 34; a += 6.8)
        s.box([a - 0.2, a + 0.2], [14.6, 15], [0, 3], WARM, PATTERN.light);
    },
    glow: [255, 170, 120, 130, 70, 0],
  },
  carousel: {
    big: true,
    solids: (s, dice) => {
      const c = one(CLOTH, dice);
      s.round(0, 0, 6.2, [0, 0.5], WOOD);
      for (let k = 0; k < 10; k++) {
        const a = (k / 10) * Math.PI * 2;
        const [x, y] = [Math.cos(a) * 4.6, Math.sin(a) * 4.6];
        s.box(
          [x - 0.6, x + 0.6],
          [y - 0.25, y + 0.25],
          [1, 2],
          one([PAPER, WOOD, DARK], k / 10, 3),
        );
      }
      s.round(0, 0, 1.4, [0.5, 4.4], YELLOW, PATTERN.light);
      s.round(0, 0, 6.6, [4.2, 5], PINK, PATTERN.light);
      s.round(0, 0, 5.2, [5, 6], c, PATTERN.stripes);
      s.round(0, 0, 3, [6, 7.2], PAPER);
      s.round(0, 0, 1, [7.2, 8.6], c);
    },
    glow: [255, 190, 150, 160, 24, 0],
  },
  /** A tower that drops a ring of seats. */
  droptower: {
    big: true,
    solids: (s, dice) => {
      s.box([-3, 3], [-3, 3], [0, 1], CONCRETE);
      s.box([-1, 1], [-1, 1], [1, 46], PAPER, PATTERN.lattice);
      const z = 12 + dice * 26;
      s.round(0, 0, 3, [z, z + 1.6], RED);
      s.round(0, 0, 2.2, [z + 1.6, z + 2.6], SKY, PATTERN.light);
      s.box([-0.7, 0.7], [-0.7, 0.7], [46, 47.6], [255, 70, 60], PATTERN.light);
    },
    glow: [150, 200, 255, 120, 20, 0],
  },
  swings: {
    big: true,
    solids: (s, dice) => {
      s.round(0, 0, 1.6, [0, 10], one(CLOTH, dice), PATTERN.stripes);
      s.round(0, 0, 5, [10, 11.2], YELLOW, PATTERN.light);
      s.round(0, 0, 3.4, [11.2, 12.4], RED, PATTERN.stripes);
      for (let k = 0; k < 14; k++) {
        const a = (k / 14) * Math.PI * 2;
        const [c, n] = [Math.cos(a), Math.sin(a)];
        s.beam([c * 5, n * 5, 10.4], [c * 9, n * 9, 5], 0.14, STEEL);
        s.box(
          [c * 9 - 0.4, c * 9 + 0.4],
          [n * 9 - 0.4, n * 9 + 0.4],
          [4.4, 5.2],
          one(CLOTH, k / 14, 3),
        );
      }
    },
    glow: [255, 210, 130, 130, 26, 0],
  },
  /** A hall with games, neon along the edge of its roof. */
  arcade: {
    big: true,
    solids: (s, dice) => {
      const [wall, neon] = one(
        [
          [[92, 52, 112], PINK],
          [[48, 68, 116], SKY],
          [[116, 62, 58], WARM],
        ] as [Colour, Colour][],
        dice,
      );
      s.box([-15, 15], [-8, 8], [0, 6], wall, PATTERN.windows);
      s.box([-15.3, 15.3], [-8.3, 8.3], [6, 6.6], neon, PATTERN.light);
      s.box([-14.8, 14.8], [-7.8, 7.8], [6.6, 6.8], [wall[0] * 1.2, wall[1] * 1.2, wall[2] * 1.2]);
      s.box([-7, 7], [7, 7.6], [6.6, 9.4], neon, PATTERN.light);
      for (const a of [-9, 0, 9]) s.box([a - 1.2, a + 1.2], [-3, -0.6], [6.8, 8], CONCRETE);
      s.box([-5, 5], [8, 8.2], [0.2, 3.6], WARM, PATTERN.light);
    },
    glow: [255, 150, 210, 170, 42, 0],
  },
  tickets: {
    solids: (s, dice) => {
      s.round(0, 0, 1.5, [0, 2.6], PAPER);
      s.box([-0.8, 0.8], [1.3, 1.6], [1.1, 2.1], WARM, PATTERN.light);
      s.round(0, 0, 2, [2.6, 3], one(CLOTH, dice), PATTERN.stripes);
      s.round(0, 0, 1, [3, 4], one(CLOTH, dice, 3));
    },
    glow: [255, 210, 140, 110, 10, 0],
  },
  /** A pillar of rock in the sea, left over from a cliff. */
  seastack: {
    big: true,
    solids: (s, dice) => {
      const c: Colour = [104, 90, 88];
      const r = 4 + dice * 5;
      const high = 6 + dice * 12;
      s.round(0, 0, r * 1.25, [0, 1.4], [70, 66, 78]);
      s.round(dice, -dice, r, [1.4, high * 0.6], c);
      s.round(-dice, dice * 1.4, r * 0.76, [high * 0.6, high], [116, 100, 96]);
      s.round(-dice, dice * 1.4, r * 0.6, [high, high + 0.4], [66, 92, 60]);
    },
  },

  /** Rows of seats that go up to the back. The people look across, to the side. */
  stand: {
    big: true,
    solids: (s, dice) => {
      const c = one([RED, BLUE, YELLOW, [70, 128, 96]] as Colour[], dice);
      for (let k = 0; k < 5; k++) {
        s.box(
          [-12, 12],
          [-k * 1.1 - 1.1, -k * 1.1],
          [0, 0.7 + k * 0.6],
          k % 2 ? c : PAPER,
          PATTERN.planks,
        );
      }
      s.box([-12.4, 12.4], [-7, -5.4], [0, 6], CONCRETE);
      s.box([-12.6, 12.6], [-7.2, -2.6], [6, 6.4], STEEL, PATTERN.ribs);
    },
  },
  dugout: {
    solids: (s) => {
      s.box([-5, 5], [-1.2, 1.2], [0, 0.5], CONCRETE);
      s.box([-5, 5], [-1.6, -1.2], [0, 2.4], [70, 108, 88]);
      s.box([-5.2, 5.2], [-1.8, 0.9], [2.4, 2.7], [86, 128, 104], PATTERN.ribs);
    },
  },
  /** A football goal, open towards the field. */
  goal: {
    solids: (s) => {
      for (const b of [-3.6, 3.6]) {
        s.box([-0.1, 0.1], [b - 0.1, b + 0.1], [0, 2.5], PAPER);
        s.beam([0, b, 2.4], [2, b, 0.1], 0.1, PAPER);
      }
      s.box([-0.1, 0.1], [-3.7, 3.7], [2.4, 2.6], PAPER);
      s.beam([0.1, 0, 2.4], [2, 0, 0.1], 7, [206, 204, 214], PATTERN.lattice, 0.06);
    },
  },
  scoreboard: {
    solids: (s) => {
      for (const a of [-4, 4]) s.box([a - 0.3, a + 0.3], [-0.3, 0.3], [0, 7], STEEL);
      s.box([-6, 6], [-0.5, 0.5], [4, 8], [38, 52, 46]);
      s.box([-5, 5], [0.5, 0.6], [5, 7], [255, 190, 90], PATTERN.light);
    },
    glow: [255, 200, 120, 70, 14, 0],
  },
  skatepark: { sprites: [flat("skatepark", 30, 18, { height: 0.1 })] },
  /** Changing rooms and a bar, with a covered terrace at the front (the low side). */
  clubhouse: {
    big: true,
    solids: (s, dice) => {
      const c = one([RED, BLUE, [70, 128, 96]] as Colour[], dice);
      s.box([-10, 10], [-2, 5], [0, 3.6], PAPER, PATTERN.planks);
      s.box([-10.5, 10.5], [-2.5, 5.5], [3.6, 4.1], c, PATTERN.ribs);
      s.box([-4, 4], [0.5, 3.5], [4.1, 5.4], STEEL);
      s.box([-7, 7], [-5, -2.5], [2.9, 3.1], one(CLOTH, dice, 2), PATTERN.stripes);
      for (const a of [-6.8, 6.8]) s.box([a - 0.1, a + 0.1], [-4.9, -4.7], [0, 2.9], STEEL);
      s.box([-8, 8], [-2.1, -2], [1, 2.5], WARM, PATTERN.light);
    },
    glow: [255, 205, 140, 110, 12, 0],
  },
} satisfies Record<string, Prop>;
