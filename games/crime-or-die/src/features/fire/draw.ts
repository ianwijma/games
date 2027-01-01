/**
 * A tree on fire, the water that puts a fire out, and the hoses of who goes into a building for that. What is seen of such a building from
 * the street is in `draw/burning.ts`.
 */
import { flames, puff } from "../../draw/blast";
import type { Layers } from "../../draw/layers";
import type { Life } from "../../draw/life";
import type { Drawer, Drawing } from "../../draw/part";
import type { Colour } from "../../draw/solids";
import type { Spot } from "../../play/between";
import type { Jet } from "../../traffic/brigade";
import type { Flow } from "../../traffic/flow";
import type { Walker } from "../../traffic/walker";
import type { Fire, HoseLine } from "./types";

/** A tree on fire: flames all over its crown, black smoke, and light on the street around it. */
function burningTree(life: Life, f: Fire, clock: number) {
  const s = life.solids;
  const less = Math.min(1, f.water / 3, f.left / 4);
  for (let k = 0; k < 7; k++) {
    const [a, r] = [k * 2.4 + f.x, k === 0 ? 0 : 0.9 + (k % 3) * 0.35];
    const o = s.at(f.x + Math.cos(a) * r, f.y + Math.sin(a) * r, 1, 0, f.h);
    flames(o, f.high + (k % 2) * 0.8, (1.1 + (k % 3) * 0.3) * less, clock + k * 1.7);
  }
  for (let k = 0; k < 4; k++) {
    const t = (clock * 0.5 + k / 4) % 1;
    // It drifts off to the side, or you would not see the flames below it.
    const o = s.at(f.x + 1.6 + t * 4, f.y - 0.8 - t * 1.6, 1, 0, f.h);
    o.round(0, 0, 0.25 + t * 0.6, [6 + t * 5, 6.3 + t * 5.4], [58, 56, 62]);
  }
  life.glow(f.x, f.y, 15 + Math.sin(clock * 8 + f.y), [255, 140, 50, 200 * less]);
}

/** Water in an arc: many drops, close behind each other, and a splash where it lands. */
function water(life: Life, j: Jet, clock: number) {
  const [ex, ey] = [j.tx - j.x, j.ty - j.y];
  const far = Math.hypot(ex, ey) || 1;
  const [dx, dy] = [ex / far, ey / far];
  const o = life.solids.at(j.x, j.y, dx, dy);
  const pale: Colour = [206, 230, 246];
  // Far away it would fall apart in dashes.
  const drops = Math.max(30, Math.min(80, Math.ceil(far * 1.3)));
  for (let k = 0; k < drops; k++) {
    const t = (clock * 1.7 + k / drops) % 1;
    const wide = 0.09 + t * 0.2;
    const side = Math.sin(k * 7.3 + clock * 5) * t * 0.7;
    const z = 3.1 + Math.sin(t * Math.PI) * 1.6 - t * 2.9;
    const a = t * far;
    o.box([a - 0.4, a + 0.4], [side - wide, side + wide], [z, z + wide * 1.6], pale);
  }
  for (let k = 0; k < 8; k++) {
    const t = (clock * 2.6 + k / 8) % 1;
    const [a, b] = [far + Math.cos(k * 2.4) * t * 1.7, Math.sin(k * 2.4) * t * 1.7];
    o.box([a - 0.12, a + 0.12], [b - 0.12, b + 0.12], [0.1 + t * 0.9, 0.3 + t * 0.9], pale);
  }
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
function drawHoses(life: Layers, flow: Flow, hoses: readonly HoseLine[], clock: number) {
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

/** Of all fires only those of a tree: a car on fire is drawn with the car. */
export const TREES = {
  street({ life, world, clock }: Drawing) {
    for (const f of world.town.systems.fire.all) if (f.tree) burningTree(life, f, clock);
  },
} satisfies Drawer;
/** The water of the fire brigade, and that of whoever plays, out of the cannon of their own car. */
export const JETS = {
  street({ life, world, clock }: Drawing) {
    const { flow, jet } = world;
    for (const j of [...flow.brigade.jets, ...(jet ? [jet] : [])]) water(life, j, clock);
  },
} satisfies Drawer;
export const HOSES = {
  street({ life, world, clock }: Drawing) {
    drawHoses(life, world.flow, world.town.systems.fire.hosesFor(world), clock);
  },
} satisfies Drawer;
