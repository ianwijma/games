/** Rockets, grenades and burning bottles on their way. Their fire on the street: `draw/arms.ts`. */
import { BRASS, DARK, OLIVE, RED, STEEL } from "../../draw/armlooks";
import { flames, puff } from "../../draw/blast";
import { drawGun } from "../../draw/gun";
import type { Layers } from "../../draw/layers";
import { type Colour, PATTERN, type Solids } from "../../draw/solids";
import { type Flying, FUSE, fuseOf } from "../../play/flying";
import type { World } from "../../play/world";
import type { Flow } from "../../traffic/flow";
import { spotOf } from "./rules";
import type { Shell } from "./types";

/** Something on its way, or that lies there and waits. */
interface InTheAir {
  life: Layers;
  flow: Flow;
  clock: number;
  shell: Shell;
  /** Where it is now. */
  x: number;
  y: number;
  z: number;
  /** What it is drawn in there, turned that way. */
  turned(way: number): Solids;
}
/**
 * It lies there before it goes off. `from`: metres from its middle to where it begins, so many `times` as big as it is. `spins`: how fast it
 * goes round on its way. `lamp`: where the light on it is, how big and how high, and `glows` how far that shines.
 */
function ticks(
  { life, clock, shell: { h, dir, what, lies }, x, y, z, turned }: InTheAir,
  id: "grenade" | "teddy",
  is: {
    from: number;
    times: number;
    spins: number;
    lamp: readonly [a: number, r: number, top: number];
    glows: number;
  },
) {
  const o = turned(dir + (lies > 0 ? 2 + Math.max(0, 0.7 - lies) * 6 : clock * is.spins));
  drawGun(o, id, is.from, 0, z + 0.03, is.times);
  // A red light that blinks faster and faster, so you know when to run. In the end always as fast.
  const part = (lies / fuseOf(what)) * FUSE;
  const on = lies > 0 && Math.sin(part * part * 26 + 1) > 0;
  if (!on) return;
  const [a, r, top] = is.lamp;
  const lit: [number, number] = [z + top, z + top + 0.08];
  o.box([a - r, a + r], [-r, r], lit, [255, 70, 56], PATTERN.light);
  if (!life.calm) life.glow(x, y, is.glows, [255, 70, 56, 170], h);
}
/** How everything looks that flies, by its own word for that. The compiler says when one is missing. */
const FLIES: { readonly [W in Flying]: (at: InTheAir) => void } = {
  grenade: (at) =>
    ticks(at, "grenade", { from: -0.2, times: 1.7, spins: 11, lamp: [0, 0.12, 0.26], glows: 3.4 }),
  // The lamp is on its belly.
  teddy: (at) =>
    ticks(at, "teddy", { from: -0.6, times: 1.9, spins: 8, lamp: [-0.22, 0.17, 0.4], glows: 4.6 }),
  molotov({ life, clock, shell: { h, dir }, x, y, z, turned }) {
    // Head over heels.
    const o = turned(dir + clock * 14);
    drawGun(o, "molotov", -0.24, 0, z, 1.5);
    flames(o, z + 0.1, 0.4, clock);
    life.glow(x, y, 4.5, [255, 160, 70, 160], h);
  },
  bomb({ shell: { dir, gone }, z, turned }) {
    const o = turned(dir);
    o.box([-0.2, 0.14], [-0.1, 0.1], [z, z + 0.2], BRASS);
    o.box([0.14, 0.28], [-0.07, 0.07], [z + 0.03, z + 0.17], OLIVE);
    for (let k = 1; k < 7 && k * 0.5 < gone; k++) {
      puff(o, -k * 0.5, 0, z, 0.1 + k * 0.035, 0, 0.6 - k * 0.08, 0.7);
    }
  },
  party({ life, shell: { h, dir, gone }, x, y, z, turned }) {
    // Sparks fall off it all the way.
    const o = turned(dir);
    o.box([-0.2, 0.2], [-0.08, 0.08], [z, z + 0.16], RED);
    for (let k = 0; k < 14 && k * 0.28 < gone; k++) {
      const side = Math.sin(k * 5.1 + gone * 9) * 0.035 * k;
      const r = 0.09 - k * 0.005;
      const low = Math.max(0.05, z - k * k * 0.008);
      const hue: Colour = k % 3 === 0 ? BRASS : k % 3 === 1 ? [255, 140, 70] : [255, 244, 210];
      const at = -0.3 - k * 0.28;
      o.box([at - r, at + r], [side - r, side + r], [low, low + r], hue, PATTERN.light);
    }
    life.glow(x, y, 5, [255, 200, 110, 170], h);
  },
  shell({ life, flow, shell, x, y, z, turned }) {
    // So fast that you see a line, and fire at the end of the barrel it came out of.
    const { h, dir, gone } = shell;
    const o = turned(dir);
    o.box([-0.9, 0.35], [-0.1, 0.1], [z, z + 0.18], [255, 240, 196], PATTERN.light);
    const tail = Math.min(gone, 5);
    const thin: [number, number] = [-0.05, 0.05];
    o.box([-0.9 - tail, -0.9], thin, [z + 0.04, z + 0.13], [255, 170, 84], PATTERN.light);
    life.glow(x, y, 8, [255, 206, 130, 190], h);
    const left = 1 - gone / 16;
    if (left <= 0) return;
    const [c, s] = [Math.cos(dir), Math.sin(dir)];
    const mouth = life.roomAt(flow, shell.x, shell.y, h).at(shell.x, shell.y, c, s, h);
    for (let k = 0; k < 6; k++) {
      const out = 0.3 + k * 0.34 * (2 - left);
      const side = ((k % 3) - 1) * 0.3 * k * 0.3;
      puff(mouth, out, side, z, 0.62 - k * 0.05, 1.3 * left, left, 0.4);
    }
    if (!life.calm) life.glow(shell.x, shell.y, 16, [255, 196, 110, 210 * left], h);
  },
  rocket({ life, shell: { h, dir, gone }, x, y, z, turned }) {
    const o = turned(dir);
    o.box([-0.5, 0.35], [-0.1, 0.1], [z, z + 0.2], STEEL);
    o.box([0.35, 0.6], [-0.07, 0.07], [z + 0.02, z + 0.18], RED);
    o.box([-0.55, -0.3], [-0.24, 0.24], [z + 0.07, z + 0.12], DARK);
    for (let k = 0; k < 12; k++) {
      const back = 0.7 + k * 0.62;
      if (back > gone) break;
      const side = Math.sin(k * 2.7 + gone * 1.3) * 0.05 * k;
      // Fire right behind it, and then a line of smoke that spreads.
      const heat = k < 2 ? 1.25 - k * 0.45 : 0;
      puff(o, -back, side, z + k * 0.03, 0.2 + k * 0.05, heat, 0.95 - k * 0.075, 0.5);
    }
    life.glow(x - Math.cos(dir) * 0.8, y - Math.sin(dir) * 0.8, 8, [255, 180, 90, 190], h);
  },
};
/** Rockets and burning bottles on their way. */
export function drawShells(life: Layers, flow: Flow, world: World, clock: number) {
  for (const shell of world.town.systems.shells.all) {
    if (shell.shop !== world.shop) continue;
    const { h, what } = shell;
    const { x, y, z } = spotOf(shell);
    const turned = (way: number) =>
      life.roomAt(flow, x, y, h).at(x, y, Math.cos(way), Math.sin(way), h);
    FLIES[what]({ life, flow, clock, shell, x, y, z, turned });
  }
}
