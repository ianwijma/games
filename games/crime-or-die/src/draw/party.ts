/** Fireworks that go off: a ball of coloured stars that slows down and falls, and a second one a moment later. */
import type { Effect } from "../play/effects";
import type { Flow } from "../traffic/flow";
import { puff } from "./blast";
import type { Life } from "./life";
import { type Colour, PATTERN, type Solids } from "./solids";

const HUES: readonly Colour[] = [
  [255, 92, 84],
  [255, 206, 90],
  [112, 226, 132],
  [96, 182, 255],
  [226, 120, 255],
  [255, 146, 64],
];
/** Two colours that belong to this one. Its spot is the dice, so everybody sees the same. */
function huesOf(e: Effect): [Colour, Colour] {
  const n = Math.abs(Math.round(e.x * 5) + Math.round(e.y * 3));
  const first = n % HUES.length;
  const second = (first + 1 + (n % (HUES.length - 1))) % HUES.length;
  return [HUES[first] as Colour, HUES[second] as Colour];
}
/** Seconds that one ball of stars can be seen. */
const LASTS = 1.7;
/** Evenly over a ball, so it looks round from above and from the side. */
const GOLDEN = Math.PI * (3 - Math.sqrt(5));

function ball(o: Solids, t: number, wide: number, many: number, hue: Colour, twist: number) {
  if (t < 0 || t > LASTS) return;
  const left = 1 - t / LASTS;
  for (let k = 0; k < many; k++) {
    const up = 1 - ((k + 0.5) / many) * 1.7;
    const flat = Math.sqrt(Math.max(0, 1 - up * up));
    const way = k * GOLDEN + twist;
    // The head of the star, and what it leaves behind it.
    for (let tail = 0; tail < 3; tail++) {
      const s = Math.max(0, t - tail * 0.07);
      const far = wide * (1 - Math.exp(-s * 3.4));
      const z = 1.3 + up * far * 0.7 - 1.5 * s * s;
      if (z < 0.05) continue;
      const [a, b] = [Math.cos(way) * flat * far, Math.sin(way) * flat * far];
      // Near the end they twinkle.
      const blinks = left < 0.45 && Math.sin(t * 40 + k * 2.3) < 0 ? 0.4 : 1;
      const r = (0.21 - tail * 0.055) * (0.4 + left * 0.6) * blinks;
      const c: Colour = tail === 0 && t < 0.35 ? [255, 250, 226] : hue;
      o.box([a - r, a + r], [b - r, b + r], [z, z + r * 1.6], c, PATTERN.light);
    }
  }
}

/** Seconds between the first ball and the second. */
const AGAIN = 0.35;
/** `share`: less than 1 when a lot goes off at once. */
export function drawParty(life: Life, flow: Flow, e: Effect, now: number, share: number) {
  const t = now - e.since;
  if (t < 0) return;
  const { x, y, h = 0, size } = e;
  const o = life.roomAt(flow, x, y, h).at(x, y, 1, 0, h);
  const [first, second] = huesOf(e);
  ball(o, t, size * 1.45, Math.round(40 * share), first, x);
  ball(o, t - AGAIN, size * 0.95, Math.round(24 * share), second, y);
  // A white heart, and some smoke that stays for a moment.
  if (t < 0.16) puff(o, 0, 0, 1.4, 0.5 + t * 4, 1.3, 1 - t * 4, 0.8);
  puff(o, 0, 0, 1, 0.5 + t * 0.9, 0, 0.45 - t * 0.25, 0.75);
  // Whoever does not want flashes gets only the stars.
  if (life.calm) return;
  const [r, g, b] = t > AGAIN ? second : first;
  const strong = 210 * Math.exp(-(t > AGAIN ? t - AGAIN : t) * 2.6);
  if (strong > 4) life.glow(x, y, 13, [r, g, b, strong], h);
}
