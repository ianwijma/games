/**
 * What the police bring into the picture: their lights on the street, a phone over the head of who calls them, spikes on the
 * road, and what those do to a car.
 */
import { isSoldier, ofArmy, shooterFor } from "../play/army";
import type { Strip } from "../play/blocks";
import { type Flying, LIGHT } from "../play/chopper";
import type { Loose } from "../play/loose";
import { outOf, trace } from "../play/shots";
import type { World } from "../play/world";
import type { Layers } from "./layers";
import type { Mark } from "./minimap";
import { type Colour, PATTERN, type Solids } from "./solids";

const [RED, BLUE]: [Colour, Colour] = [
  [255, 60, 56],
  [70, 120, 255],
];
/** The blue of the police on the minimap: their circle, and where they are. And the green of the army. */
export const LAW: Colour = [96, 156, 255];
const ARMED: Colour = [166, 224, 74];

/** Their lights on a loose car, as `Life.car` does it for what drives in the traffic. */
export function drawSiren(life: Layers, { x, y, dir, h }: Loose, clock: number) {
  const red = Math.sin(clock * 11) > 0;
  const [dx, dy] = [Math.cos(dir), Math.sin(dir)];
  const [r, g, b] = red ? RED : BLUE;
  life.glow(x + dx * 1.5, y + dy * 1.5, 15, [r, g, b, red ? 150 : 170], h);
}

/** A phone in the air over somebody who calls. It lies flat: you look at it from above. `z`: metres above the ground. */
export function drawCall(s: Solids, x: number, y: number, z: number, clock: number) {
  const up = z + Math.sin(clock * 5) * 0.1;
  const o = s.at(x, y, 1, 0);
  const flat = (a: number, b: number, a1: number, b1: number, k: number, c: Colour) =>
    o.box([a, a1], [b, b1], [up + k * 0.05, up + k * 0.05 + 0.05], c, PATTERN.light);
  flat(-0.78, -0.78, 0.78, 0.78, 0, [23, 16, 31]);
  // It rings: from red to dark and back, slower than three times in a second.
  const dim = 0.72 + 0.28 * Math.sin(clock * 9);
  flat(-0.64, -0.64, 0.64, 0.64, 1, [235 * dim, 52 * dim, 50 * dim]);
  const white: Colour = [255, 246, 240];
  flat(-0.48, -0.24, 0.48, 0, 2, white);
  flat(-0.48, -0.24, -0.2, 0.3, 2, white);
  flat(0.2, -0.24, 0.48, 0.3, 2, white);
}

const [RUBBER, STEEL, AMBER]: [Colour, Colour, Colour] = [
  [30, 26, 38],
  [214, 220, 232],
  [255, 176, 40],
];
/** Spikes across the road, with a lamp at both ends. Before that they lie rolled up at the kerb. */
export function drawStrip(life: Layers, { x, y, dir, long, out }: Strip, clock: number) {
  const s = life.solids.at(x, y, Math.cos(dir), Math.sin(dir));
  const half = long / 2;
  if (!out) {
    s.round(0, half + 0.5, 0.34, [0, 0.4], RUBBER);
    s.round(0, half + 0.5, 0.16, [0.4, 0.43], STEEL);
    return;
  }
  s.box([-0.34, 0.34], [-half, half], [0.01, 0.06], RUBBER);
  // Teeth in two rows, and between those in the other.
  const count = Math.floor(long / 0.42);
  for (let k = 0; k < count; k++) {
    const b = -half + 0.21 + (k * long) / count;
    const a = k % 2 ? 0.13 : -0.13;
    s.box([a - 0.1, a + 0.1], [b - 0.06, b + 0.06], [0.06, 0.16], STEEL);
  }
  const lit = Math.sin(clock * 9) > 0;
  for (const side of [-1, 1]) {
    const lamp: Colour = lit ? AMBER : [120, 78, 30];
    s.round(0, side * half, 0.2, [0, 0.3], lamp, PATTERN.light);
    if (!lit) continue;
    const [ox, oy] = [-Math.sin(dir) * side * half, Math.cos(dir) * side * half];
    life.glow(x + ox, y + oy, 5, [...AMBER, 130]);
  }
}
/** Sparks off the rims of a car with flat tyres, all four of them. Never the same twice, and always on every page. */
export function drawRims(s: Solids, { x, y, dir, h, vx, vy, long, wide }: Loose, clock: number) {
  const v = Math.hypot(vx, vy);
  if (v < 3) return;
  const [c, d] = [Math.cos(dir), Math.sin(dir)];
  const [ux, uy] = [vx / v, vy / v];
  for (let k = 0; k < 12; k++) {
    const t = (clock * 5 + k * 0.37) % 1;
    const [a, b] = [(k % 2 ? 0.33 : -0.33) * long, (k % 4 < 2 ? 0.46 : -0.46) * wide];
    const off = Math.sin(k * 12.9 + Math.floor(clock * 5 + k * 0.37) * 7.1) * 0.7 * t;
    const back = t * Math.min(3, v * 0.18);
    const px = x + c * a - d * b - ux * back - uy * off;
    const py = y + d * a + c * b - uy * back + ux * off;
    const size = 0.1 * (1 - t) + 0.03;
    const high = h + 0.1 + t * (1 - t) * 1.2;
    s.at(px, py, 1, 0).box(
      [-size, size],
      [-size, size],
      [high, high + size],
      t < 0.4 ? [255, 236, 150] : [255, 150, 50],
      PATTERN.light,
    );
  }
}

/**
 * The red line of a sharpshooter who aims (feedback 232): it says that a shot comes, and where from. It stops at the first wall,
 * and at whoever stands in it.
 */
export function drawLasers(life: Layers, world: World, clock: number) {
  const { flow, hero, shop } = world;
  const { far } = shooterFor("sharpshooter");
  for (const w of flow.people.walkers) {
    const aims = w.state === "fight" && w.kind.name === "sharpshooter";
    if (!aims || (w.indoors?.id ?? 0) !== shop) continue;
    const dir = Math.atan2(w.dy, w.dx);
    const [c, s] = [w.dx, w.dy];
    const from = { x: w.x + c * 1.7, y: w.y + s * 1.7, h: w.low, dir };
    const stop = w.indoors ? far * 0.3 : trace(world, from, far, [hero]).far;
    // It trembles a bit, and the end of it is a spot.
    const thick = 0.06 + Math.sin(clock * 23) * 0.012;
    const o = life.roomAt(flow, from.x, from.y, from.h).at(from.x, from.y, c, s, from.h);
    o.box([0, stop], [-thick, thick], [1.18, 1.21], [255, 44, 40], PATTERN.light);
    o.box([stop - 0.2, stop + 0.1], [-0.16, 0.16], [1.95, 2.02], [255, 90, 80], PATTERN.light);
  }
  // The same for a tank (feedback 230): wider, and only while its turret holds still, because then a shell comes.
  if (shop !== 0) return;
  for (const c of world.loose) {
    if (!c.locks) continue;
    const dir = c.dir + (c.arm ?? 0);
    const from = outOf(c, { x: c.x, y: c.y, h: c.h, dir }, 40);
    const stop = trace(world, from, from.far, [hero], c).far;
    const o = life.roomAt(flow, from.x, from.y, c.h);
    o.at(from.x, from.y, Math.cos(dir), Math.sin(dir), c.h);
    const wide = 0.13 + Math.sin(clock * 30) * 0.05;
    o.box([0, stop], [-wide, wide], [1.86, 1.9], [255, 52, 40], PATTERN.light);
  }
}

const [HULL, PANE, WHITE, PALE]: [Colour, Colour, Colour, Colour] = [
  [36, 46, 92],
  [128, 186, 222],
  [236, 240, 250],
  [255, 250, 214],
];
/** The light of their helicopter on the street: a ring that turns, and yellow with marks to the middle when it has somebody. */
function drawLight(life: Layers, { lx, ly, sees }: Flying, clock: number) {
  const parts = 30;
  const s = life.solids;
  for (let k = 0; k < parts; k++) {
    // Every third one is left out, so you see it turn.
    if (k % 3 === 2) continue;
    const angle = (k / parts) * Math.PI * 2 + clock * (sees ? 0.9 : 0.35);
    const [c, d] = [Math.cos(angle), Math.sin(angle)];
    const o = s.at(lx + c * LIGHT, ly + d * LIGHT, -d, c);
    o.box([-0.62, 0.62], [-0.09, 0.09], [0.02, 0.05], sees ? AMBER : WHITE, PATTERN.light);
    if (sees && k % 6 === 0) {
      o.box([-0.07, 0.07], [0.1, 1.2], [0.02, 0.05], AMBER, PATTERN.light);
    }
  }
  // Not brighter than this, or whoever stands in the middle does not see themselves any more.
  life.glow(lx, ly, LIGHT * 3, [...PALE, sees ? 105 : 80]);
}
/** The one of the police: blue and white, with their lights on top. */
function patrols(o: Solids, clock: number) {
  for (const b of [-0.85, 0.85]) o.box([-1.2, 1.5], [b - 0.07, b + 0.07], [0, 0.12], STEEL);
  o.box([-1.3, 1.1], [-0.75, 0.75], [0.35, 1.75], HULL);
  o.box([1.1, 1.9], [-0.62, 0.62], [0.4, 1.4], PANE);
  o.box([0.5, 1.15], [-0.66, 0.66], [1.4, 1.8], PANE);
  o.box([-0.7, 0.2], [-0.76, 0.76], [1.0, 1.77], WHITE);
  o.box([-4.7, -1.3], [-0.2, 0.2], [1.0, 1.4], HULL);
  o.box([-4.9, -4.3], [-0.08, 0.08], [1.0, 2.2], WHITE);
  o.box([-4.7, -4.3], [-0.75, 0.75], [1.35, 1.45], WHITE);
  // Red and blue below it, in turn.
  const red = Math.sin(clock * 11) > 0;
  o.box([-0.4, 0.1], [-0.76, -0.2], [1.78, 1.86], red ? RED : [70, 26, 34], PATTERN.light);
  o.box([-0.4, 0.1], [0.2, 0.76], [1.78, 1.86], red ? [28, 40, 84] : BLUE, PATTERN.light);
}
const [OLIVE, MOSS, KHAKI, SMOKED]: [Colour, Colour, Colour, Colour] = [
  [94, 104, 62],
  [66, 76, 46],
  [126, 128, 84],
  [38, 54, 58],
];
/** The one of the army: narrow and green, with two short wings full of rockets, and a gun below its nose. */
function gunship(o: Solids) {
  o.box([-1.5, 1.5], [-0.52, 0.52], [0.4, 1.75], OLIVE);
  o.box([1.5, 2.2], [-0.42, 0.42], [0.45, 1.25], MOSS);
  o.box([0.9, 1.75], [-0.36, 0.36], [1.25, 1.72], SMOKED);
  o.box([0.05, 0.8], [-0.38, 0.38], [1.5, 1.86], SMOKED);
  // The wings, with two tubes on each.
  o.box([-0.75, 0.05], [-1.95, 1.95], [0.85, 1], MOSS);
  for (const b of [-1.75, -1.2, 1.2, 1.75]) {
    o.box([-0.95, 0.5], [b - 0.2, b + 0.2], [0.5, 0.92], KHAKI);
    o.box([0.5, 0.58], [b - 0.14, b + 0.14], [0.56, 0.86], RUBBER);
  }
  // Engines on both sides, the tail, and the gun.
  for (const b of [-0.66, 0.66]) o.box([-1.5, 0.1], [b - 0.2, b + 0.2], [1.25, 1.72], MOSS);
  o.box([-5.1, -1.5], [-0.17, 0.17], [1.05, 1.45], OLIVE);
  o.box([-5.3, -4.6], [-0.08, 0.08], [1.05, 2.3], MOSS);
  o.box([-5, -4.5], [-0.85, 0.85], [1.3, 1.4], MOSS);
  o.beam([1.9, 0, 0.35], [3, 0, 0.3], 0.16, RUBBER);
  // A white star, as on their carriers and tanks.
  o.box([-1.25, -0.75], [-0.06, 0.06], [1.75, 1.78], [226, 224, 208]);
  o.box([-1.06, -0.94], [-0.25, 0.25], [1.75, 1.78], [226, 224, 208]);
}
/** Where its bullets come down: a red ring that says so, and then the bullets themselves. */
function drawGun(life: Layers, { x, y, dir, gun, gx, gy }: Flying, clock: number) {
  if (gun === "off") return;
  const s = life.solids;
  const fires = gun === "fires";
  const parts = 12;
  for (let k = 0; k < parts; k++) {
    if (k % 3 === 2) continue;
    const angle = (k / parts) * Math.PI * 2 - clock * 2.4;
    const [c, d] = [Math.cos(angle), Math.sin(angle)];
    const o = s.at(gx + c * 1.15, gy + d * 1.15, -d, c);
    o.box([-0.28, 0.28], [-0.07, 0.07], [0.05, 0.09], [255, 52, 40], PATTERN.light);
  }
  s.at(gx, gy, 1, 0).box([-0.12, 0.12], [-0.12, 0.12], [0.05, 0.09], [255, 90, 70], PATTERN.light);
  if (!fires) return;
  // Three lines at a time out of its nose, and dust where they land. All of it follows from the clock.
  const nose = { x: x + Math.cos(dir) * 2.9, y: y + Math.sin(dir) * 2.9 };
  for (let k = 0; k < 3; k++) {
    const beat = clock * 9 + k / 3;
    const [n, t] = [Math.floor(beat), beat % 1];
    const [way, far] = [(n * 2.399 + k) % (Math.PI * 2), ((n * 7 + k * 3) % 10) * 0.08];
    const [ex, ey] = [gx + Math.cos(way) * far, gy + Math.sin(way) * far];
    const long = Math.hypot(ex - nose.x, ey - nose.y) || 1;
    const [c, d] = [(ex - nose.x) / long, (ey - nose.y) / long];
    const [a, b] = [long * t * 0.75, long * (0.25 + t * 0.75)];
    const o = life.above.at(nose.x, nose.y, c, d);
    const high = (at: number) => 9.3 * (1 - at / long);
    o.beam([a, 0, high(a)], [b, 0, high(b)], 0.09, [255, 232, 150], PATTERN.light);
    const dust = s.at(ex, ey, 1, 0);
    const size = 0.12 + t * 0.4;
    const grey = 150 - t * 60;
    dust.box([-size, size], [-size, size], [0.05, 0.12 + t * 0.5], [grey, grey * 0.92, grey * 0.8]);
  }
  if (!life.calm) life.glow(nose.x, nose.y, 6, [255, 206, 120, 150]);
}
/** Their helicopter. It hangs over everything, so it is drawn over everything. */
export function drawChopper(life: Layers, air: Flying, clock: number) {
  const { x, y, h, dir, whole, falls } = air;
  if (!falls) drawLight(life, air, clock);
  const [c, d] = [Math.cos(dir), Math.sin(dir)];
  // Its shadow on the street, a bit beside it.
  const g = life.solids.at(x + h * 0.4, y + h * 0.4, c, d);
  g.box([-1.2, 1.7], [-0.7, 0.7], [0.03, 0.05], RUBBER);
  g.box([-4.6, -1.2], [-0.16, 0.16], [0.03, 0.05], RUBBER);
  if (air.army && !falls) drawGun(life, air, clock);
  const o = life.above.at(x, y, c, d, h);
  if (air.army) gunship(o);
  else patrols(o, clock);
  o.round(-0.2, 0, 0.2, [1.78, 2.15], RUBBER);
  // Two blades over the cabin, and a small one at the tail.
  const turn = clock * (falls ? 9 : 26);
  for (const more of [0, Math.PI / 2]) {
    const [a, b] = [Math.cos(turn + more) * 3.9, Math.sin(turn + more) * 3.9];
    o.beam([-0.2 - a, -b, 2.2], [-0.2 + a, b, 2.2], 0.16, RUBBER);
  }
  const [a, z] = [Math.cos(turn * 1.7) * 0.7, Math.sin(turn * 1.7) * 0.7];
  o.beam([-4.6 - a, 0.24, 1.6 - z], [-4.6 + a, 0.24, 1.6 + z], 0.08, STEEL);
  if (whole > 0.65 && !falls) return;
  // It smokes, more and more, and burns on its way down.
  for (let k = 0; k < (falls ? 9 : 5); k++) {
    const t = (clock * 1.1 + k / 5) % 1;
    const wide = 0.25 + t * 0.7;
    const back = 1 + t * 3.4;
    const grey = falls ? 46 : 96;
    const paint: Colour = falls && t < 0.3 ? [255, 160, 50] : [grey, grey, grey + 6];
    const off = Math.sin(k * 7.3) * 0.5;
    const spot = life.above.at(x - c * back - d * off, y - d * back + c * off, c, d, h);
    spot.box(
      [-wide, wide],
      [-wide, wide],
      [1.6 + t * 1.4, 1.6 + t * 1.4 + wide],
      paint,
      falls && t < 0.3 ? PATTERN.light : PATTERN.plain,
    );
  }
}

/** The bridges they closed, wherever those are: whoever flees wants to know before they get there. */
export const shutMarks = ({ town }: World): Mark[] =>
  town.closed.map(({ x, y }) => ({ x, y, colour: [232, 62, 58], kind: "shut" }));

/** Everybody of the police that whoever plays can see close by, for the minimap, and the spikes on the road. */
export function lawMarks({ town, flow, loose }: World): Mark[] {
  const at = (o: { x: number; y: number }, colour = LAW): Mark => {
    return { x: o.x, y: o.y, colour, kind: "law" };
  };
  const busy = (w: { state: string }) => w.state === "work" || w.state === "fight";
  const carriers = [
    // One that a player drives, or that stands there empty, is no danger.
    ...loose.filter((c) => ofArmy(c.vehicle.name) && c.damage < 100 && town.crewed(c)),
    ...flow.bodies.filter((b) => ofArmy(b.vehicle?.name)),
  ];
  return [
    ...loose.filter((c) => town.hasSiren(c)).map((c) => at(c)),
    ...carriers.map((c) => at(c, ARMED)),
    ...flow.people.walkers
      .filter((w) => isSoldier(w.kind.name) && busy(w))
      .map((w) => at(w, ARMED)),
    ...flow.bodies
      .filter((b) => b.vehicle?.name.startsWith("patrol") && b.stop !== null)
      .map((b) => at(b)),
    ...(town.flying ? [at(town.flying, town.flying.army ? ARMED : LAW)] : []),
    ...flow.people.walkers
      .filter((w) => ["officer", "agent"].includes(w.kind.name) && busy(w))
      .map((w) => at(w)),
    ...town.strips
      .filter((o) => o.out)
      .map(({ x, y }): Mark => ({ x, y, colour: AMBER, kind: "spikes" })),
  ];
}
