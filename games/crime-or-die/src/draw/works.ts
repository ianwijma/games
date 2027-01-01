/**
 * What moves on a crane, a digger and a belt. The rest of them never does, and lies with the other big
 * things in `props.ts`, `props-harbour.ts` and `props-landmarks.ts`.
 */
import { colourOf, vehicleOf } from "../drive/vehicles";
import { hash, unit } from "../map/num";
import type { CrewMember, Hauler, Hook, Machine } from "../traffic/atwork";
import { digging, SWEEP } from "../traffic/hooks";
import type { Works } from "../traffic/works";
import type { Bounds } from "./gl";
import type { Layers } from "./layers";
import {
  BEACON,
  BLUE,
  BOXES,
  CONCRETE,
  DARK,
  GLASS,
  one,
  PAPER,
  RED,
  STEEL,
  WOOD,
  YELLOW,
} from "./palette";
import { type Colour, PATTERN, type Solids } from "./solids";
import { drawVehicle } from "./vehicles";

/** From higher than this only what is big is drawn. */
const SMALL = 700;
/** The colours of a harbour crane. The part that stands has the same. */
export const GANTRY: Colour[] = [[62, 118, 170], RED, YELLOW, [86, 142, 122]];

/** A box as they come from a ship, `long` metres along b. */
function boxOf(s: Solids, a: number, b: number, z: number, dice: number, across = true) {
  const c = one(BOXES, dice);
  const [p, q]: [[number, number], [number, number]] = across
    ? [
        [a - 1.2, a + 1.2],
        [b - 6, b + 6],
      ]
    : [
        [a - 6, a + 6],
        [b - 1.2, b + 1.2],
      ];
  s.box(p, q, [z, z + 2.6], c, PATTERN.ribs);
}

/** The trolley with its cab, the ropes, and what hangs on them. */
function gantry(s: Solids, m: Machine, h: Hook, open: boolean) {
  const { out } = h;
  if (open) {
    // Right over what somebody watches: only a frame, or you would not see what it lifts.
    for (const b of [-4, 4]) s.beam([out - 1.4, b, 24.4], [out + 1.4, b, 24.4], 0.4, DARK);
    for (const a of [-1.4, 1.4]) s.beam([out + a, -4, 24.4], [out + a, 4, 24.4], 0.3, DARK);
    for (const b of [-4, 4]) s.beam([out, b, h.high], [out, b, 24], 0.2, DARK);
    for (const b of [-3.4, 3.4]) {
      s.box([out - 1.1, out + 1.1], [b - 0.25, b + 0.25], [h.high - 0.4, h.high], YELLOW);
    }
    s.box([out - 0.15, out + 0.15], [-3.4, 3.4], [h.high - 0.3, h.high], YELLOW);
    return;
  }
  s.box([out - 2, out + 2], [-1.6, 1.6], [24, 25.2], DARK);
  s.box([out - 1.1, out + 0.9], [2, 3.8], [22, 24.4], GLASS);
  s.box([out - 1.1, out + 0.9], [2, 3.8], [24.4, 24.6], PAPER);
  if (m.grab) {
    const full = h.load !== null;
    for (const b of [-0.5, 0.5]) s.beam([out, b, h.high], [out, b, 24], 0.18, DARK);
    s.box([out - 1.5, out - 0.1], [-1.5, 1.5], [h.high - 2, h.high], RED);
    s.box([out + 0.1, out + 1.5], [-1.5, 1.5], [h.high - 2, h.high], RED);
    if (full) s.box([out - 1.2, out + 1.2], [-1.2, 1.2], [h.high, h.high + 0.5], [44, 40, 50]);
    return;
  }
  for (const b of [-4, 4]) s.beam([out, b, h.high], [out, b, 24], 0.2, DARK);
  // The frame that holds the box at its corners.
  s.box([out - 1.1, out + 1.1], [-6, 6], [h.high - 0.4, h.high], YELLOW, PATTERN.lattice);
  if (h.load !== null) boxOf(s, out, 0, h.high - 3, h.load);
}

function crane(s: Solids, h: Hook, now: number) {
  const [c, n] = [Math.cos(h.turn), Math.sin(h.turn)];
  const arm = (d: number, b: number, z: number) => [d * c - b * n, d * n + b * c, z] as const;
  s.beam(arm(0, 0, 48), arm(40, 0, 48), 1.6, YELLOW, PATTERN.lattice, 1.8);
  s.beam(arm(-13, 0, 47.6), arm(0, 0, 47.6), 1.8, YELLOW, PATTERN.lattice, 1);
  s.beam(arm(-13, 0, 46), arm(-9.5, 0, 46), 2.4, CONCRETE, PATTERN.plain, 3.4);
  s.beam(arm(0, 0, 54), arm(27, 0, 49), 0.25, DARK);
  s.beam(arm(-11, 0, 48), arm(0, 0, 54), 0.25, DARK);
  s.beam(arm(1, 1.7, 45.6), arm(3, 1.7, 45.6), 1.6, GLASS, PATTERN.plain, 2.2);
  if (now % 1.6 < 0.8) {
    s.beam(arm(39.4, 0, 49.2), arm(40, 0, 49.2), 0.6, BEACON, PATTERN.light, 0.6);
  }
  s.beam(arm(h.out - 0.9, 0, 46.8), arm(h.out + 0.9, 0, 46.8), 1.5, DARK, PATTERN.plain, 0.5);
  const [x, y] = arm(h.out, 0, 0);
  s.beam([x, y, h.high], [x, y, 47], 0.2, DARK);
  s.box([x - 0.3, x + 0.3], [y - 0.3, y + 0.3], [h.high - 0.5, h.high + 0.2], YELLOW);
  if (h.load !== null) cargo(s, x, y, h.high - 0.8, h.load);
}

/** What a building site lifts: planks, bars, a skip of concrete, or a pack of blocks. */
export function cargo(s: Solids, x: number, y: number, top: number, dice: number) {
  const kind = Math.floor(dice * 4);
  if (kind === 0)
    s.box([x - 2.6, x + 2.6], [y - 0.7, y + 0.7], [top - 0.8, top], WOOD, PATTERN.planks);
  else if (kind === 1) {
    for (const b of [-0.5, 0, 0.5]) {
      s.box([x - 4, x + 4], [y + b - 0.12, y + b + 0.12], [top - 0.4, top - 0.1], STEEL);
    }
  } else if (kind === 2) {
    s.round(x, y, 0.95, [top - 1.8, top - 0.2], [150, 150, 158]);
    s.round(x, y, 0.75, [top - 0.2, top - 0.15], [112, 108, 112]);
  } else s.box([x - 1.1, x + 1.1], [y - 1.1, y + 1.1], [top - 1.4, top], [176, 92, 70], 1);
}

function digger(s: Solids, m: Machine, now: number, idle: boolean) {
  const at = idle ? { turn: 0, out: 4.8, high: 0.2, full: false, falls: false } : digging(m, now);
  for (const b of [-1.2, 1.2]) {
    s.box([-2, 1.9], [b - 0.35, b + 0.35], [0, 0.9], DARK, PATTERN.ribs);
  }
  const [c, n] = [Math.cos(at.turn), Math.sin(at.turn)];
  const p = (a: number, b: number, z: number) => [a * c - b * n, a * n + b * c, z] as const;
  // Its house turns on the tracks, with the arm.
  s.beam(p(-2.1, 0, 1.55), p(1.4, 0, 1.55), 2.6, YELLOW, PATTERN.plain, 1.3);
  s.beam(p(-0.2, 0.65, 2.65), p(1.3, 0.65, 2.65), 1.15, GLASS, PATTERN.plain, 0.9);
  s.beam(p(-2, 0, 2.3), p(-1, 0, 2.3), 2.2, DARK, PATTERN.ribs, 0.3);
  const knee = p(at.out - 2, -0.5, 4);
  s.beam(p(1.2, -0.5, 2), knee, 0.5, YELLOW);
  s.beam(knee, p(at.out - 0.2, -0.5, at.high + 0.8), 0.4, YELLOW);
  s.beam(p(at.out - 0.6, -0.5, at.high + 0.5), p(at.out + 0.4, -0.5, at.high + 0.5), 1.2, STEEL);
  const earth: Colour = [112, 84, 62];
  if (at.full)
    s.beam(
      p(at.out - 0.4, -0.5, at.high + 1.1),
      p(at.out + 0.3, -0.5, at.high + 1.1),
      1,
      earth,
      0,
      0.3,
    );
  if (!idle) {
    // The hole it digs, and the heap beside it.
    s.box([4, 6.4], [-1.9, 0.9], [0.02, 0.06], [58, 44, 40]);
    const side = m.dice < 0.5 ? -1 : 1;
    s.heap(-0.8, side * 5.2, 1.5, 1.3, earth);
  }
  if (at.falls) {
    for (let k = 0; k < 7; k++) {
      const t = (now * 1.8 + k / 7) % 1;
      const [a, b] = [at.out + unit(hash(k, 1, 2, 3)) - 0.5, unit(hash(k, 4, 2, 3)) - 1];
      const [x, y] = p(a, b, 0);
      const z = 2.2 - 2 * t * t;
      s.box([x - 0.14, x + 0.14], [y - 0.14, y + 0.14], [z, z + 0.24], earth);
    }
  }
}

/** Dark lumps that ride up a belt and fall off its end. */
function conveyor(s: Solids, m: Machine, now: number) {
  const c: Colour = m.dice < 0.5 ? [44, 40, 50] : [142, 92, 66];
  for (let k = 0; k < 18; k++) {
    const t = (now * 0.032 + k / 18) % 1;
    const a = -29 + t * 56;
    const z = 2.3 + (a + 30) * 0.1357;
    s.box([a - 0.6, a + 0.6], [-0.5, 0.5], [z, z + 0.4], c);
  }
  for (let k = 0; k < 4; k++) {
    const t = (now * 1.1 + k / 4) % 1;
    const z = 9 - 8.6 * t * t;
    s.box([28 + t - 0.25, 28 + t + 0.25], [-0.3, 0.3], [z, z + 0.4], c);
  }
}

function bucketwheel(s: Solids, m: Machine, now: number) {
  // From one side to the other and back.
  const half = SWEEP / 2;
  const t = (((now + m.phase) % SWEEP) + SWEEP) % SWEEP;
  const turn = (Math.abs(t - half) / half - 0.5) * 2;
  const [c, n] = [Math.cos(turn), Math.sin(turn)];
  const p = (a: number, b: number, z: number) => [a * c - b * n, a * n + b * c, z] as const;
  s.beam(p(-5, 0, 8), p(1, 0, 8), 7.2, [206, 150, 60], PATTERN.windows, 4);
  s.beam(p(0, 0, 9), p(30, 0, 7), 2.4, YELLOW, PATTERN.lattice, 2.6);
  s.beam(p(0, 0, 10), p(-24, 0, 14), 2.4, YELLOW, PATTERN.lattice, 2.4);
  s.beam(p(-27, 0, 13), p(-22, 0, 13), 6, CONCRETE, PATTERN.plain, 4);
  s.beam(p(0, 0, 24), p(28, 0, 8.4), 0.3, DARK);
  s.beam(p(0, 0, 24), p(-23, 0, 15), 0.3, DARK);
  for (let k = 0; k < 8; k++) {
    const round = (k / 8 - now / 10) * Math.PI * 2;
    const [a, z] = [32 + Math.cos(round) * 5, 6.4 + Math.sin(round) * 5];
    s.beam(p(32, 0, 6.4), p(a, 0, z), 0.5, STEEL, PATTERN.plain, 0.6);
    s.beam(p(a - 0.9, 0, z), p(a + 0.9, 0, z), 2.8, RED, PATTERN.plain, 1.8);
  }
  // Stone on the belt of its arm, on the way back.
  for (let k = 0; k < 9; k++) {
    const a = 28 - ((now * 2.2 + k * 3) % 27);
    s.beam(p(a - 0.6, 0, 10.6 - a * 0.066), p(a + 0.6, 0, 10.6 - a * 0.066), 0.9, [150, 134, 116]);
  }
}

/** The hoist of a shipyard crane rides to and fro with a piece of a ship. */
function goliath(s: Solids, m: Machine, now: number) {
  const t = (((now + m.phase) % 80) + 80) % 80;
  const ride = (from: number, to: number) => {
    const p = Math.min(1, Math.max(0, (t - from) / (to - from)));
    return p * p * (3 - 2 * p);
  };
  const b = -18 + 36 * (ride(14, 34) - ride(52, 72));
  const low = 1 - ride(4, 14) + ride(34, 44) - ride(46, 52) + ride(72, 80);
  const z = 30 - 24 * Math.min(1, low);
  s.box([-2.6, 2.6], [b - 2.4, b + 2.4], [42, 43.6], PAPER);
  s.box([-2.5, 2.5], [b - 0.6, b + 0.6], [37, 38], DARK);
  for (const a of [-1.8, 1.8]) s.beam([a, b, z], [a, b, 38], 0.25, DARK);
  s.box([-2.4, 2.4], [b - 0.4, b + 0.4], [z - 0.4, z], YELLOW);
  if (t > 4 && t < 45) {
    s.box([-4, 4], [b - 3, b + 3], [z - 4.4, z - 0.6], [126, 60, 52], PATTERN.ribs);
    s.box([-4, 4], [b - 0.2, b + 0.2], [z - 0.6, z], BLUE);
  }
}

/** A yard crane on wheels: it stands over the lane of the tractors and reaches over the stack. */
function strider(s: Solids, m: Machine, h: Hook) {
  const c = one(GANTRY, m.dice, 5);
  for (const b of [-7.6, 7.6]) {
    for (const a of [-2.5, 4.2]) {
      s.box([a - 0.45, a + 0.45], [b - 0.45, b + 0.45], [0.8, 14.6], c);
      s.box([a - 0.9, a + 0.9], [b - 0.35, b + 0.35], [0, 1.1], DARK);
    }
    s.beam([-3.4, b, 15], [14, b, 15], 0.9, c, PATTERN.lattice, 1);
    s.beam([4.2, b, 17.6], [13.4, b, 15.4], 0.2, DARK);
  }
  s.box([-3.8, -2.8], [-8, 8], [14.6, 15.6], c);
  s.box([13.4, 14.2], [-8, 8], [14.6, 15.6], c);
  s.box([h.out - 1.4, h.out + 1.4], [-7.9, 7.9], [15.6, 16.4], DARK);
  s.box([h.out - 1, h.out + 1], [-1.4, 1.4], [16.4, 17.6], PAPER);
  for (const b of [-4, 4]) s.beam([h.out, b, h.high], [h.out, b, 15.6], 0.18, DARK);
  s.box([h.out - 1.1, h.out + 1.1], [-6, 6], [h.high - 0.4, h.high], YELLOW, PATTERN.lattice);
  if (h.load !== null) boxOf(s, h.out, 0, h.high - 3, h.load);
}

/** The two bars of a gate. They turn up on their posts. */
function bars(s: Solids, m: Machine, works: Works) {
  for (const side of [0, 1]) {
    const up = (works.bars.get(`${m.key}:${side}`) ?? 0) * 1.4;
    const b = side === 0 ? -5.5 : 1.1;
    const [far, high] = [Math.cos(up) * 4.1, Math.sin(up) * 4.1];
    for (let k = 0; k < 5; k++) {
      const [p, q] = [k / 5, (k + 1) / 5];
      s.beam(
        [3.5, b + far * p, 1.1 + high * p],
        [3.5, b + far * q, 1.1 + high * q],
        0.22,
        k % 2 === 0 ? RED : PAPER,
      );
    }
  }
}

/** From 0 to 1 how much nobody works on a building site at this hour. */
export function restAt(hour: number): number {
  const step = (from: number, to: number) => Math.min(1, Math.max(0, (hour - from) / (to - from)));
  return 1 - step(6.8, 7.1) + step(18.8, 19.1);
}

/** Everything that moves by itself in the picture. Also from high up, or a crane would lose its arm. */
export function drawWorks(
  s: Solids,
  works: Works,
  now: number,
  hour: number,
  view: Bounds,
  height: number,
  gone: ReadonlySet<string> | null,
) {
  const more = 60;
  const { machines } = works.near(view.x0 - more, view.y0 - more, view.x1 + more, view.y1 + more);
  const rest = restAt(hour);
  for (const m of machines) {
    if (gone?.has(m.key)) continue;
    const small = m.what === "digger" || m.what === "conveyor" || m.what === "gate";
    if (small && height > SMALL) continue;
    s.at(m.x, m.y, m.dx, m.dy, m.floor);
    if (m.what === "gate") bars(s, m, works);
    else if (m.what === "gantry") {
      gantry(s, m, works.hookOf(m, now), works.mine.get(m.key)?.left === null);
    } else if (m.what === "crane") crane(s, works.hookOf(m, now, rest), now);
    else if (m.what === "strider") strider(s, m, works.hookOf(m, now));
    else if (m.what === "digger") digger(s, m, now, rest > 0.5);
    else if (m.what === "conveyor") conveyor(s, m, now);
    else if (m.what === "bucketwheel") bucketwheel(s, m, now);
    else goliath(s, m, now);
  }
}

/** A tractor with its trailer, or a forklift with a pallet. */
export function drawHauler(life: Layers, h: Hauler, now: number, plain: boolean) {
  const vehicle = vehicleOf(h.vehicle);
  const s = life.layer(null, h.x, h.y, h.h);
  const at = (x: number, y: number, dx: number, dy: number) => s.at(x, y, dx, dy, h.h);
  const colour = colourOf(vehicle, h.dice);
  const dress = { colour, dice: h.dice, braking: h.v < 0.2, clock: now, plain };
  if (h.trailer) {
    const t = h.trailer;
    at(t.x, t.y, t.dx, t.dy);
    for (const b of [-0.9, 0.9]) s.box([-6, 6], [b - 0.15, b + 0.15], [0.9, 1.15], DARK);
    for (const a of [-5.6, -3.4, 0, 5.6])
      s.box([a - 0.2, a + 0.2], [-1.2, 1.2], [0.95, 1.2], YELLOW);
    if (!plain) {
      for (const a of [-4.6, -3.4]) {
        for (const b of [-1.05, 1.05]) {
          s.box([a - 0.48, a + 0.48], [b - 0.2, b + 0.2], [0, 0.96], [24, 22, 28]);
        }
      }
    }
    if (t.load !== null) boxOf(s, 0, 0, 1.2, t.load, false);
  }
  at(h.x, h.y, h.dx, h.dy);
  drawVehicle(s, vehicle, dress);
  if (h.vehicle === "earthmaw") {
    if (h.load) for (const a of [-2.7, -1.2, 0.2]) s.heap(a, 0, 1.05, 1.1, [168, 150, 126]);
  } else if (h.load) {
    s.box([0.95, 2.05], [-0.55, 0.55], [0.2, 0.34], WOOD);
    const c = one(BOXES, h.dice, 11);
    s.box([1, 2], [-0.5, 0.5], [0.34, 1.3], c);
  }
  if (plain) return;
  life.beams(h.x, h.y, h.dx, h.dy, vehicle.long, h.v < 0.2, h.h);
  // An orange light that turns, on everything that works in a yard.
  if ((now * 1.6 + h.dice) % 1 < 0.5) {
    s.at(h.x, h.y, h.dx, h.dy, h.h);
    s.box(
      [-0.14, 0.14],
      [-0.14, 0.14],
      [vehicle.high, vehicle.high + 0.2],
      [255, 170, 40],
      PATTERN.light,
    );
    life.glow(h.x, h.y, 5, [255, 160, 40, 90], h.h);
  }
}

/** The blue light of whoever welds, with sparks. */
export function drawWelding(life: Layers, c: CrewMember, now: number) {
  const beat = Math.floor(now * 14);
  const roll = unit(hash(beat, Math.round(c.x), Math.round(c.y), 887));
  // They work a few seconds, and look at it a few.
  const busy = (now * 0.21 + (Math.abs(c.id) % 97) / 97) % 1 < 0.62;
  if (!busy || roll < 0.25) return;
  const [x, y] = [c.x + c.dx * 0.75, c.y + c.dy * 0.75];
  const s = life.layer(null, x, y, c.floor).at(x, y, c.dx, c.dy, c.floor);
  s.box([-0.1, 0.1], [-0.1, 0.1], [0.5, 0.7], [210, 235, 255], PATTERN.light);
  for (let k = 0; k < 6; k++) {
    const t = (now * 2.4 + k / 6) % 1;
    const way = unit(hash(k, beat >> 2, 5, 888)) * Math.PI * 2;
    const [a, b] = [Math.cos(way) * t * 0.9, Math.sin(way) * t * 0.9];
    s.box(
      [a - 0.05, a + 0.05],
      [b - 0.05, b + 0.05],
      [0.6 - 0.5 * t * t, 0.7 - 0.5 * t * t],
      [255, 200, 90],
      PATTERN.light,
    );
  }
  life.glow(x, y, 5 + roll * 5, [120, 180, 255, 120 + roll * 110], c.floor);
}
