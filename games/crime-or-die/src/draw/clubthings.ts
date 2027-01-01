/** What stands in a club, with who dances there. */
import { by, DARK, GOLD, NEON, pick, PINK, STEEL, WHITE } from "./gameparts";
import { type Colour, PATTERN, type Solids } from "./solids";
import type { Things } from "./thing";

/** Somebody in a sequin suit, a jacket or a hat, who walks and turns round a pole. */
function dancer(
  o: Solids,
  a: number,
  b: number,
  look: number,
  z: number,
  dice: number,
  clock: number,
) {
  const suit = pick(
    [PINK, GOLD, [120, 220, 255], [190, 60, 220], [240, 240, 250]] as Colour[],
    dice * 17,
  );
  const skin = pick(
    [
      [236, 196, 162],
      [198, 144, 102],
      [120, 78, 54],
    ] as Colour[],
    dice * 29,
  );
  const [c, s] = [Math.cos(look), Math.sin(look)];
  const p = (u: number, v: number) => [a + u * c - v * s, b + u * s + v * c] as const;
  const swing = Math.sin(clock * 3.4) * 0.12;
  // Broad, as everybody in the city, or you would not see them from above.
  const put = (u: number, v: number, half: number, h: [number, number], col: Colour) => {
    const [x, y] = p(u * 1.5, v * 1.5);
    const r = half * 1.6;
    o.box([x - r, x + r], [y - r, y + r], [z + h[0], z + h[1]], col);
  };
  put(swing, 0.09, 0.08, [0, 0.8], DARK);
  put(-swing, -0.09, 0.08, [0, 0.8], DARK);
  put(0, 0, 0.17, [0.8, 1.35], suit);
  put(0.12, 0.24, 0.06, [1.2 + swing, 1.5 + swing], skin);
  put(0.12, -0.24, 0.06, [1, 1.3], skin);
  put(0, 0, 0.13, [1.35, 1.65], skin);
  put(-0.03, 0, 0.17, [1.62, 1.74], dice > 0.5 ? DARK : suit);
}

export const CLUB = {
  stage(k) {
    const { o, l, d, clock, dice } = k;
    o.box([-l + 0.1, l - 0.1], [-d + 0.1, d - 0.1], [0, 0.6], [48, 30, 56]);
    o.box([-l + 0.25, l - 0.25], [-d + 0.25, d - 0.25], [0.6, 0.63], [104, 52, 96]);
    // The edge runs round in light.
    for (let n = 0; n < 24; n++) {
      const t = n / 24;
      const side = Math.floor(t * 4);
      const p = (t * 4 - side) * 2 - 1;
      const [a, b] = pick(
        [
          [p * (l - 0.16), -d + 0.16],
          [l - 0.16, p * (d - 0.16)],
          [-p * (l - 0.16), d - 0.16],
          [-l + 0.16, -p * (d - 0.16)],
        ] as const,
        side,
      );
      const on = Math.floor(clock * 5 + dice * 9) % 4 === n % 4;
      const c = on ? PINK : ([110, 40, 90] as Colour);
      o.box([a - 0.07, a + 0.07], [b - 0.07, b + 0.07], [0.6, 0.66], c, on ? PATTERN.light : 0);
    }
    const poles = d > 2 ? [-d * 0.45, d * 0.35] : [0];
    poles.forEach((b, n) => {
      // A round spot of light on the floor under each of them.
      o.round(0, b, 0.95, [0.63, 0.65], [176, 92, 150], PATTERN.light);
      o.round(0, b, 0.045, [0.63, 2.9], STEEL);
      const own = (dice * 7 + n * 0.41) % 1;
      const t = clock * 1.1 + own * 9;
      // Round the pole, and now and then down the runway and back.
      const walk = Math.max(0, Math.sin(clock * 0.17 + own * 9)) * Math.min(1, l * 0.45);
      const r = 0.42 + walk;
      dancer(
        o,
        Math.cos(t) * r,
        b + Math.sin(t) * Math.min(r, 0.8),
        t + Math.PI / 2,
        0.63,
        own,
        clock + own * 5,
      );
    });
  },
  dancefloor({ o, l, d, clock, dice }) {
    const n = Math.round(l * 2);
    const m = Math.round(d * 2);
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < m; j++) {
        const [a, b] = [-l + (i + 0.5) * ((2 * l) / n), -d + (j + 0.5) * ((2 * d) / m)];
        const beat = Math.floor(clock * 1.9 + dice * 9);
        const v = (i * 7 + j * 13 + beat * 5) % 11;
        const c = pick(NEON, i + j + beat);
        o.box(
          [a - 0.46, a + 0.46],
          [b - 0.46, b + 0.46],
          [0.01, 0.05],
          v < 4 ? c : by(c, 0.35),
          v < 4 ? PATTERN.light : 0,
        );
      }
    }
    for (let k = 0; k < n; k++) {
      const own = (dice * 13 + k * 0.618) % 1;
      const b = (((own * 7) % 1) - 0.5) * 2 * (d - 0.4);
      const a = -l + 0.5 + k * ((2 * l - 1) / Math.max(1, n - 1));
      dancer(o, a, b, own * 6 + Math.sin(clock * 2 + k) * 0.5, 0.05, own, clock + own * 3);
    }
  },
  djbooth({ o, clock, dice }) {
    o.box([-0.9, 0.9], [-0.4, 0.2], [0, 1], DARK);
    o.box([-0.8, 0.8], [-0.44, -0.4], [0.3, 0.8], pick(NEON, clock * 2 + dice * 5), PATTERN.light);
    for (const s of [-1, 1]) {
      o.round(s * 0.45, -0.1, 0.22, [1, 1.05], [20, 20, 24]);
      const t = clock * 3;
      o.box(
        [s * 0.45 + Math.cos(t) * 0.12 - 0.03, s * 0.45 + Math.cos(t) * 0.12 + 0.03],
        [-0.1 + Math.sin(t) * 0.12 - 0.03, -0.1 + Math.sin(t) * 0.12 + 0.03],
        [1.05, 1.07],
        WHITE,
      );
    }
    o.box([-0.1, 0.1], [-0.3, 0.1], [1, 1.06], STEEL);
    dancer(o, 0, 0.45, -Math.PI / 2, 0, dice, clock * 1.4);
  },
  velvet({ o, tone, dice }) {
    // A round booth, open to the room.
    const c = tone(dice * 3);
    for (let k = 0; k < 5; k++) {
      const t = Math.PI * (0.02 + k * 0.24);
      const [a, b] = [Math.cos(t) * 0.72, Math.sin(t) * 0.72];
      o.box([a - 0.26, a + 0.26], [b - 0.26, b + 0.26], [0, 0.5], c);
      o.box(
        [a * 1.22 - 0.2, a * 1.22 + 0.2],
        [b * 1.22 - 0.2, b * 1.22 + 0.2],
        [0.5, 0.95],
        by(c, 0.8),
      );
    }
    o.round(0, 0, 0.34, [0, 0.55], DARK);
    o.round(0, 0, 0.05, [0.55, 0.78], [255, 190, 110], PATTERN.light);
  },
} satisfies Things;
/** These only stand there. All others move, so their room is drawn again in every picture: see `MOVES` in `shopthings.ts`. */
export const CLUB_STILL = ["velvet"] as const satisfies readonly (keyof typeof CLUB)[];
