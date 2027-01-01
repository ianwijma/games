/**
 * A building on fire, for who is on the street (feedback 266), and the hoses of who puts it out (feedback 267). What burns in
 * there is up to `play/spread.ts`, and where they go to `play/hoses.ts`.
 */
import type { Spot } from "../play/between";
import type { HoseLine } from "../play/hoses";
import type { Pool } from "../play/shells";
import type { Flow } from "../traffic/flow";
import type { Walker } from "../traffic/walker";
import { type Flare, puff } from "./blast";
import { smokeGoes } from "./breeze";
import type { Layers } from "./layers";
import type { Colour } from "./solids";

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

const [HOSE, BRASS, WATER]: [Colour, Colour, Colour] = [
  [232, 196, 74],
  [240, 214, 130],
  [206, 230, 246],
];
/** Metres of hose that are drawn as one piece, and how far it lies out of a straight line. */
const [PIECE, WAVES] = [1.1, 0.16];
/** Metres round the end of a hose in which whoever holds it stands. */
const HOLDS = 2.2;
/** The hoses of the fire brigade, from the engine to whoever holds them, and the water that comes out (feedback 267). */
export function drawHoses(life: Layers, flow: Flow, hoses: readonly HoseLine[], clock: number) {
  for (const { line, spray } of hoses) {
    const last = line.at(-1);
    if (!last) continue;
    // The page moves them softly, so the hose follows what it shows.
    const near = (w: Walker) => Math.hypot(w.x - last.x, w.y - last.y);
    const [who] = flow.people.walkers
      .filter((w) => w.kind.name === "firefighter" && near(w) < HOLDS)
      .sort((a, b) => near(a) - near(b));
    const end = who ? { x: who.x - who.dx * 0.1, y: who.y - who.dy * 0.1 } : last;
    const all = [...line.slice(0, -1), end];
    for (let k = 0; k + 1 < all.length; k++) lies(life, flow, all[k] as Spot, all[k + 1] as Spot);
    if (!who) continue;
    const o = life.roomAt(flow, who.x, who.y, 0).at(who.x, who.y, who.dx, who.dy, 0);
    // Up from the floor into both hands.
    o.beam([-0.5, 0.1, 0.08], [0.1, 0.12, 0.96], 0.13, HOSE);
    o.beam([0.1, 0.12, 0.96], [0.62, 0, 1.04], 0.13, HOSE);
    o.box([0.58, 0.92], [-0.07, 0.07], [0.97, 1.11], BRASS);
    if (spray) sprays(life, flow, who, spray, clock);
  }
}
/** One straight part of it. It never lies quite straight. */
function lies(life: Layers, flow: Flow, from: Spot, to: Spot) {
  const far = Math.hypot(to.x - from.x, to.y - from.y);
  if (far < 0.05) return;
  const [dx, dy] = [(to.x - from.x) / far, (to.y - from.y) / far];
  const pieces = Math.max(1, Math.round(far / PIECE));
  const side = (k: number) =>
    k === 0 || k === pieces ? 0 : Math.sin(k * 1.9 + from.x + from.y) * WAVES;
  for (let k = 0; k < pieces; k++) {
    const [a, b] = [(k / pieces) * far, ((k + 1) / pieces) * far];
    // Half of it can lie on the street, and half of it in the room.
    const [x, y] = [from.x + dx * ((a + b) / 2), from.y + dy * ((a + b) / 2)];
    const z = life.floor(x, y) + 0.07;
    const o = life.roomAt(flow, x, y, 0).at(from.x, from.y, dx, dy, 0);
    o.beam([a - 0.04, side(k), z], [b + 0.04, side(k + 1), z], 0.13, HOSE);
  }
}
/** Water out of their hands in an arc, and steam where it comes down. */
function sprays(life: Layers, flow: Flow, who: Walker, to: Spot, clock: number) {
  const [ex, ey] = [to.x - who.x, to.y - who.y];
  const far = Math.max(1, Math.hypot(ex, ey));
  const [dx, dy] = [ex / far, ey / far];
  const o = life.roomAt(flow, who.x, who.y, 0).at(who.x, who.y, dx, dy, 0);
  const drops = 16 + Math.round(far * 3);
  for (let k = 0; k < drops; k++) {
    const t = (clock * 2.1 + k / drops) % 1;
    const wide = 0.05 + t * 0.09;
    const side = Math.sin(k * 7.3 + clock * 5) * t * 0.55;
    const z = 1.04 + Math.sin(t * Math.PI) * 0.55 - t * 0.8;
    const a = 0.9 + t * (far - 0.9);
    o.box([a - 0.26, a + 0.26], [side - wide, side + wide], [z, z + wide * 1.8], WATER);
  }
  const room = life.roomAt(flow, to.x, to.y, 0);
  for (let k = 0; k < 4; k++) {
    const t = (clock * 0.9 + k / 4) % 1;
    const at = room.at(to.x + Math.sin(k * 2.4) * 0.5, to.y + Math.cos(k * 2.4) * 0.5, 1, 0, 0);
    puff(at, 0, 0, 0.4 + t * 2.6, 0.35 + t * 0.7, 0, 0.65 * (1 - t), 0.85);
  }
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
