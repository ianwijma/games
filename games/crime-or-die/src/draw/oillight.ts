/** The light that burning oil throws on everything round it. `frame.ts` mixes it with that of explosions and of houses on fire. */
import { flameOf, type Patch } from "../play/slick";
import type { Flare } from "./blast";

const { hypot, sin } = Math;

/** Two of these that burn at least so many metres apart throw their light on everything round them. */
const [LIGHTS, APART] = [3, 22] as const;

/** The light of the biggest fires on the sea. */
export function oilLight(
  all: readonly Patch[],
  now: number,
  calm: boolean,
  dark: number,
  eye: { x: number; y: number },
): Flare[] {
  const far = (p: Patch) => hypot(p.x - eye.x, p.y - eye.y);
  const lit: Patch[] = [];
  for (const p of all.filter((o) => o.lit > 0.5).sort((a, b) => far(a) - far(b))) {
    if (lit.length >= LIGHTS || far(p) > 120) break;
    if (lit.every((o) => hypot(o.x - p.x, o.y - p.y) > APART)) lit.push(p);
  }
  return lit.map((p) => {
    const flicker = calm ? 1 : 0.88 + 0.12 * sin(now * 10 + p.id) * sin(now * 6.3);
    const fire = (0.2 + 1.1 * dark) * flicker * flameOf(p);
    return { x: p.x, y: p.y, z: 3.5, reach: 34, hue: [fire, fire * 0.48, fire * 0.14] };
  });
}
