/**
 * A building on fire, for who is on the street (feedback 266). What burns in there is up to `features/fire/rules-spread.ts`, and the hoses of
 * who puts it out are in `features/fire/draw.ts`.
 */
import type { Pool } from "../play/flying";
import { type Flare, puff } from "./blast";
import { smokeGoes } from "./breeze";
import type { Layers } from "./layers";

/** Tongues of fire on one piece of wall, and metres they reach up. */
const [TONGUES, UP] = [5, 3.4];
/** Two of these that burn at least so many metres apart throw their light on the street. */
const [LIGHTS, APART] = [2, 9];

/** A number of its own for every spot, so that no two of them dance alike. */
const ownOf = ({ x, y }: { x: number; y: number }) => Math.abs(x * 0.37 + y * 0.61);

/** What is seen of a fire in there, from the street. */
export function drawOutside(life: Layers, p: Pool, clock: number) {
  if (p.behind === "smoke") smoke(life, p, clock);
  else licks(life, p, clock);
}

/** A column of smoke that glows at its foot, `h` metres up when it comes out of a window or the roof. */
function smoke(life: Layers, p: Pool, clock: number) {
  const { x, y, h } = p;
  const from = h > 1 ? h : 4;
  const [wx, wy] = smokeGoes();
  for (let k = 0; k < 4; k++) {
    const t = (clock * 0.28 + k / 4 + ownOf(p)) % 1;
    const o = life.above.at(x + t * 2.9 * wx, y + t * 2.9 * wy, 1, 0);
    const heat = Math.max(0, 0.75 - t * 2.6);
    puff(o, 0, 0, from + t * 5, 0.7 + t * 1.5, heat, 0.6 * (1 - t) + heat * 0.4, 0.25);
  }
}

/** Flames that climb along the outside of a wall, or that come over the edge of the roof. */
function licks(life: Layers, p: Pool, clock: number) {
  const { x, y, h, out = 0, behind } = p;
  const roof = behind === "roof";
  const [c, s] = [Math.cos(out), Math.sin(out)];
  // No roof may hide what burns on top of it.
  const layer = roof ? life.above : life.solids;
  const own = ownOf(p);
  for (let k = 0; k < TONGUES; k++) {
    const turn = clock * (0.75 + (k % 3) * 0.18) + k / TONGUES + own;
    const t = turn % 1;
    const side = Math.sin(k * 2.4 + own * 9 + Math.floor(turn) * 1.7) * 1.05;
    const off = roof ? -0.7 + t * 0.5 : 0.1 + t * 0.4;
    const o = layer.at(x + c * off - s * side, y + s * off + c * side, 1, 0, h);
    puff(o, 0, 0, 0.35 + t * UP, 0.95 - t * 0.5, 1.15 - t * 0.55, 1 - t * 0.4, 0.12);
  }
  const t = (clock * 0.4 + own) % 1;
  const o = layer.at(x + c + t * 1.6, y + s + t * 0.7, 1, 0, h);
  puff(o, 0, 0, UP + t * 3, 0.5 + t, 0, 0.45 * (1 - t), 0.2);
  if (roof) return;
  const beat = Math.sin(clock * 9 + own * 7) * 0.7;
  // In the sun a fire does not light up much.
  life.glow(x + c * 2.4, y + s * 2.4, 11 + beat, [255, 132, 44, 95 + 120 * life.dark]);
}

/** The light of burning walls on the street and on the houses across. `calm`: nobody wants it to flicker then. */
export function firelight(
  pools: readonly Pool[],
  now: number,
  calm: boolean,
  dark: number,
  eye: { x: number; y: number },
): Flare[] {
  const far = (p: Pool) => Math.hypot(p.x - eye.x, p.y - eye.y);
  const lit: Pool[] = [];
  for (const p of pools.filter((o) => o.behind === "wall").sort((a, b) => far(a) - far(b))) {
    if (lit.length >= LIGHTS) break;
    if (lit.every((o) => Math.hypot(o.x - p.x, o.y - p.y) > APART)) lit.push(p);
  }
  return lit.map((p) => {
    const { x, y, h, out = 0 } = p;
    const flicker = calm ? 1 : 0.86 + 0.14 * Math.sin(now * 11 + ownOf(p) * 5) * Math.sin(now * 7);
    const fire = (0.25 + 1.15 * dark) * flicker;
    const at = { x: x + Math.cos(out) * 2.5, y: y + Math.sin(out) * 2.5, z: h + 2.4 };
    return { ...at, reach: 19, hue: [fire, fire * 0.5, fire * 0.16] };
  });
}
