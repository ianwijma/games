/** Guns, what comes out of them, fire on the street, and what lies there to pick up. */
import { ARMS, type ArmId, armOf, comesDown, numberOfArm } from "../people/arms";
import { FLASH, MUZZLE } from "../play/fight";
import { carOf } from "../play/guest";
import type { Loose } from "../play/loose";
import type { Muzzle } from "../play/muzzle";
import { FUSE, fuseOf, highAt, POOL, spotOf, wideOf } from "../play/shells";
import { outOf } from "../play/shots";
import type { World } from "../play/world";
import type { Find } from "../shops/finds";
import type { Flow } from "../traffic/flow";
import { flames, puff } from "./blast";
import { drawOutside } from "./burning";
import type { Layers } from "./layers";
import { type Colour, PATTERN, type Solids } from "./solids";

const STEEL: Colour = [186, 190, 204];
const DARK: Colour = [44, 42, 54];
const WOOD: Colour = [150, 96, 56];
const BRASS: Colour = [255, 206, 90];
const OLIVE: Colour = [98, 110, 66];
const GLASS: Colour = [70, 150, 92];
const RED: Colour = [214, 58, 48];
/** How long a gun is, and how wide. */
const SIZE: Partial<Record<ArmId, readonly [long: number, wide: number]>> = {
  pistol: [0.36, 0.1],
  smg: [0.58, 0.13],
  shotgun: [0.95, 0.12],
  molotov: [0.34, 0.15],
  rocket: [1.35, 0.22],
  flamer: [0.8, 0.13],
  grenade: [0.24, 0.2],
  minigun: [0.5, 0.38],
  launcher: [0.86, 0.15],
  fireworks: [0.8, 0.22],
  revolver: [0.44, 0.09],
  rifle: [0.92, 0.13],
  sniper: [1.42, 0.09],
  teddy: [0.42, 0.36],
};
const FUR: Colour = [160, 104, 178];
const SNOUT: Colour = [236, 214, 244];
const BODY: Partial<Record<ArmId, Colour>> = {
  ...{ pistol: STEEL, molotov: GLASS, rocket: OLIVE, grenade: OLIVE, fireworks: RED },
  ...{ revolver: BRASS, teddy: FUR },
};

/** A gun from `a` metres ahead on, `b` to the side and `z` high. `turn`: of the barrels of a minigun, in radians. */
export function drawGun(o: Solids, id: ArmId, a: number, b: number, z: number, k = 1, turn = 0) {
  const size = SIZE[id];
  if (!size) return;
  const [long, half] = [size[0] * k, (size[1] * k) / 2];
  /** A piece of it: from where to where along it, how wide compared with all of it, and how high. */
  const part = (from: number, to: number, wide: number, high: number, c: Colour, light = false) =>
    o.box(
      [a + from * k, a + to * k],
      [b - half * wide, b + half * wide],
      [z, z + high * k],
      c,
      light ? PATTERN.light : 0,
    );
  o.box([a, a + long], [b - half, b + half], [z, z + 0.12 * k], BODY[id] ?? DARK);
  if (id === "smg") {
    // Its magazine sticks out to the side, so you can tell it from above.
    o.box([a + 0.2 * k, a + 0.3 * k], [b, b + 0.26 * k], [z, z + 0.08 * k], STEEL);
    part(0.58, 0.68, 0.5, 0.08, STEEL);
  } else if (id === "shotgun") {
    part(-0.12, 0.26, 1, 0.14, WOOD);
    part(0.45, 0.7, 1.4, 0.13, WOOD);
  } else if (id === "molotov") {
    // The neck, and a rag that burns.
    part(0.34, 0.46, 0.5, 0.1, GLASS);
    part(0.46, 0.56, 0.7, 0.13, [255, 176, 70], true);
  } else if (id === "grenade") {
    // A band round it, and the lever and the ring on top.
    part(0.09, 0.14, 1.12, 0.14, DARK);
    part(0.24, 0.33, 0.5, 0.13, STEEL);
    part(0.3, 0.38, 0.9, 0.08, BRASS);
  } else if (id === "rocket") {
    // A wide mouth behind, and the red nose of what is in it.
    part(-0.1, 0.12, 1.5, 0.16, DARK);
    part(0.6, 0.72, 1.2, 0.2, DARK);
    part(1.35, 1.56, 0.7, 0.14, RED);
  } else if (id === "flamer") {
    part(0.1, 0.4, 1.6, 0.15, RED);
    part(0.8, 0.9, 0.6, 0.13, [120, 190, 255], true);
  } else if (id === "minigun") {
    // Six barrels in a ring, a plate that holds them together, and a box with the belt beside it.
    for (let n = 0; n < 6; n++) {
      const way = turn + (n / 6) * Math.PI * 2;
      const [side, up] = [b + Math.cos(way) * 0.14 * k, z + (0.1 + Math.sin(way) * 0.1) * k];
      o.beam([a + 0.45 * k, side, up], [a + 1.4 * k, side, up], 0.11 * k, n % 2 ? STEEL : DARK);
    }
    part(1.12, 1.24, 1, 0.26, BRASS);
    part(0.04, 0.24, 1.2, 0.22, STEEL);
    const box = b + half;
    o.box([a + 0.04 * k, a + 0.46 * k], [box, box + 0.3 * k], [z, z + 0.2 * k], OLIVE);
    o.box([a + 0.2 * k, a + 0.32 * k], [b, box + 0.12 * k], [z + 0.2 * k, z + 0.27 * k], BRASS);
  } else if (id === "launcher") {
    // A drum with six in it.
    part(-0.14, 0.12, 1.1, 0.13, WOOD);
    part(0.24, 0.5, 2.1, 0.2, OLIVE);
    part(0.34, 0.4, 2.2, 0.21, BRASS);
    part(0.78, 0.88, 1.3, 0.14, STEEL);
  } else if (id === "fireworks") {
    // A tube with stripes, and one that looks out of it.
    part(0.14, 0.26, 1.06, 0.14, BRASS);
    part(0.4, 0.52, 1.06, 0.14, [96, 182, 255]);
    part(0.66, 0.76, 1.06, 0.14, BRASS);
    part(0.8, 0.96, 0.6, 0.13, [255, 246, 214], true);
  } else if (id === "revolver") {
    // A round drum in the middle, and a grip of wood.
    part(-0.1, 0.06, 1.1, 0.12, WOOD);
    part(0.1, 0.24, 2.1, 0.15, STEEL);
  } else if (id === "rifle") {
    // Green, with a bent magazine and a thin barrel.
    part(-0.14, 0.12, 1.15, 0.13, OLIVE);
    o.box([a + 0.3 * k, a + 0.42 * k], [b, b + 0.28 * k], [z, z + 0.09 * k], BRASS);
    part(0.48, 0.74, 1.35, 0.14, OLIVE);
    part(0.92, 1.12, 0.45, 0.09, STEEL);
  } else if (id === "sniper") {
    // Long and thin, with a scope on top that shines and two feet in front.
    part(-0.16, 0.34, 1.7, 0.13, WOOD);
    part(0.24, 0.62, 1.5, 0.22, DARK);
    part(0.62, 0.67, 1.5, 0.23, [120, 210, 255], true);
    part(1.42, 1.54, 1.7, 0.12, STEEL);
    for (const side of [1, -1]) {
      const foot: [number, number, number] = [a + 1.2 * k, b + side * 0.16 * k, z];
      o.beam([a + 1.02 * k, b, z + 0.05 * k], foot, 0.05 * k, STEEL);
    }
  } else if (id === "teddy") {
    // It lies on its back: a belly with a light in it, four paws, a head with ears, and one eye.
    const spot = (at: number, side: number, r: number, high: number, c: Colour, light = false) =>
      o.box(
        [a + (at - r) * k, a + (at + r) * k],
        [b + (side - r) * k, b + (side + r) * k],
        [z, z + high * k],
        c,
        light ? PATTERN.light : 0,
      );
    for (const side of [1, -1]) {
      spot(0, side * 0.14, 0.09, 0.14, FUR);
      spot(0.34, side * 0.24, 0.08, 0.13, FUR);
      spot(0.68, side * 0.16, 0.075, 0.2, FUR);
    }
    spot(0.2, 0, 0.12, 0.17, SNOUT);
    spot(0.2, 0, 0.05, 0.2, RED, true);
    spot(0.54, 0, 0.16, 0.24, FUR);
    spot(0.48, 0, 0.075, 0.28, SNOUT);
    spot(0.58, 0.08, 0.03, 0.29, DARK);
  }
}

/** A short light at the end of the gun, and a line to where the bullet went. */
export function drawShots(life: Layers, flow: Flow, world: World) {
  for (const { car, first, since, ...shot } of world.fight.traces) {
    const old = (world.now - since) / FLASH;
    if (old < 0 || old >= 1) continue;
    const t = outOf(car, shot, shot.far, car && car === world.hero.rides ? 1 : 0);
    const [c, s] = [Math.cos(t.dir), Math.sin(t.dir)];
    const line = life.line(flow, t);
    const from = Math.min(t.far, MUZZLE);
    // Not the whole way at once: it runs along the line.
    const [a, b] = [from + (t.far - from) * old * 0.7, from + (t.far - from) * (0.45 + old * 0.55)];
    if (b > a) line.box([a, b], [-0.035, 0.035], [1.12, 1.18], [255, 236, 170], PATTERN.light);
    // An SMG would flash eleven times a second.
    if (old > 0.6 || !first || life.calm) continue;
    const o = line.at(0);
    const r = 0.26 * (1 - old);
    o.box([from, from + r * 2.4], [-r / 2, r / 2], [1.08, 1.24], [255, 214, 110], PATTERN.light);
    o.box([from, from + r], [-r, r], [1.1, 1.2], [255, 244, 200], PATTERN.light);
    life.glow(t.x + c * from, t.y + s * from, 6, [255, 206, 120, 170], t.h);
  }
}

/** The cone of fire of who has a flamethrower on. For any other weapon: nothing. `car`: the one they sit in. */
export function drawFlame(
  life: Layers,
  flow: Flow,
  world: World,
  from: Muzzle,
  arm: number,
  clock: number,
  car: Loose | null = null,
) {
  const { gun, reach } = armOf(arm);
  if (gun?.shot !== "flame") return;
  const { x, y, h, dir, far } = outOf(car, from, world.fight.flame(from, reach, car));
  const [c, s] = [Math.cos(dir), Math.sin(dir)];
  const line = life.line(flow, { x, y, h, dir });
  const goes = Math.max(0.6, far + 0.4 - 1.2);
  for (let k = 0; k < 18; k++) {
    const t = (clock * 2.7 + k / 18) % 1;
    // It widens on its way, and the end of it is only smoke.
    const side = Math.sin(k * 7.3 + clock * 11) * t * goes * 0.17;
    const r = 0.14 + t * 0.85;
    const a = 1.15 + t * goes;
    puff(line.at(a), a, side, 1 + t * 0.5, r, 1.25 - t * 0.85, 1 - t ** 3 * 0.75, 0.12);
  }
  const on = 1.2 + goes * 0.55;
  life.glow(x + c * on, y + s * on, 7 + goes * 0.8, [255, 150, 60, 150], h);
}

/** Rockets and burning bottles on their way. */
export function drawShells(life: Layers, flow: Flow, world: World, clock: number) {
  for (const shell of world.town.shells.all) {
    const { h, dir, what, gone } = shell;
    if (shell.shop !== world.shop) continue;
    const { x, y, z } = spotOf(shell);
    const [c, s] = [Math.cos(dir), Math.sin(dir)];
    if (what === "grenade" || what === "teddy") {
      const { lies } = shell;
      const bear = what === "teddy";
      const turn = dir + (lies > 0 ? 2 + Math.max(0, 0.7 - lies) * 6 : clock * (bear ? 8 : 11));
      const o = life.roomAt(flow, x, y, h).at(x, y, Math.cos(turn), Math.sin(turn), h);
      if (bear) drawGun(o, "teddy", -0.6, 0, z + 0.03, 1.9);
      else drawGun(o, "grenade", -0.2, 0, z + 0.03, 1.7);
      // A red light that blinks faster and faster, so you know when to run. In the end always as fast.
      const part = (lies / fuseOf(what)) * FUSE;
      const on = lies > 0 && Math.sin(part * part * 26 + 1) > 0;
      if (!on) continue;
      // On the belly of a bear.
      const [a, r, top] = bear ? [-0.22, 0.17, 0.4] : [0, 0.12, 0.26];
      const lit: [number, number] = [z + top, z + top + 0.08];
      o.box([a - r, a + r], [-r, r], lit, [255, 70, 56], PATTERN.light);
      if (!life.calm) life.glow(x, y, bear ? 4.6 : 3.4, [255, 70, 56, 170], h);
      continue;
    }
    if (what === "molotov") {
      // Head over heels.
      const turn = dir + clock * 14;
      const o = life.roomAt(flow, x, y, h).at(x, y, Math.cos(turn), Math.sin(turn), h);
      drawGun(o, "molotov", -0.24, 0, z, 1.5);
      flames(o, z + 0.1, 0.4, clock);
      life.glow(x, y, 4.5, [255, 160, 70, 160], h);
      continue;
    }
    const o = life.roomAt(flow, x, y, h).at(x, y, c, s, h);
    if (what === "bomb") {
      o.box([-0.2, 0.14], [-0.1, 0.1], [z, z + 0.2], BRASS);
      o.box([0.14, 0.28], [-0.07, 0.07], [z + 0.03, z + 0.17], OLIVE);
      for (let k = 1; k < 7 && k * 0.5 < gone; k++) {
        puff(o, -k * 0.5, 0, z, 0.1 + k * 0.035, 0, 0.6 - k * 0.08, 0.7);
      }
      continue;
    }
    if (what === "party") {
      // Sparks fall off it all the way.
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
      continue;
    }
    if (what === "shell") {
      // So fast that you see a line, and fire at the end of the barrel it came out of.
      o.box([-0.9, 0.35], [-0.1, 0.1], [z, z + 0.18], [255, 240, 196], PATTERN.light);
      const tail = Math.min(gone, 5);
      const thin: [number, number] = [-0.05, 0.05];
      o.box([-0.9 - tail, -0.9], thin, [z + 0.04, z + 0.13], [255, 170, 84], PATTERN.light);
      life.glow(x, y, 8, [255, 206, 130, 190], h);
      const left = 1 - gone / 16;
      if (left <= 0) continue;
      const mouth = life.roomAt(flow, shell.x, shell.y, h).at(shell.x, shell.y, c, s, h);
      for (let k = 0; k < 6; k++) {
        const out = 0.3 + k * 0.34 * (2 - left);
        const side = ((k % 3) - 1) * 0.3 * k * 0.3;
        puff(mouth, out, side, z, 0.62 - k * 0.05, 1.3 * left, left, 0.4);
      }
      if (!life.calm) life.glow(shell.x, shell.y, 16, [255, 196, 110, 210 * left], h);
      continue;
    }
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
    life.glow(x - c * 0.8, y - s * 0.8, 8, [255, 180, 90, 190], h);
  }
}

/** With more squares on fire than this, each is drawn with less: together they still are a sea of flames. */
const SEA = 14;
/** Fire on the ground: where a bottle broke, and the floor of a building that burns, square by square. */
export function drawPools(life: Layers, flow: Flow, world: World, clock: number) {
  const { town } = world;
  const all = town.flames;
  const sea = all.length > SEA;
  for (const p of all) {
    const { x, y, h, left, shop, wide } = p;
    if (p.behind) {
      drawOutside(life, p, clock);
      continue;
    }
    if (!town.together(shop, world.shop, x, y)) continue;
    const o = life.roomAt(flow, x, y, h).at(x, y, 1, 0, h + life.floor(x, y));
    // The last second it goes out.
    const size = Math.min(1, 0.3 + left * 0.7);
    if (wide < POOL) {
      burns(life, flow, { x, y, h, wide, size }, clock, sea);
      continue;
    }
    puff(o, 0, 0, 0.05, POOL * 1.1, 0.5, 0.9 * size, 0.05);
    for (let k = 0; k < 9; k++) {
      const out = Math.sqrt((k + 0.4) / 9) * POOL * 0.86;
      const way = k * 2.4 + x;
      const own = life.roomAt(flow, x, y, h);
      const [fx, fy] = [x + Math.cos(way) * out, y + Math.sin(way) * out];
      flames(own.at(fx, fy, 1, 0, h), 0.05, (0.75 + (k % 3) * 0.22) * size, clock + k * 1.3);
    }
    const beat = Math.sin(clock * 9 + x) * 0.5;
    life.glow(x, y, 9 + beat, [255, 140, 50, 190 * size], h);
  }
}

/** One square of floor that burns: flames all over it, and smoke that drifts off. `sea`: one of many. */
function burns(
  life: Layers,
  flow: Flow,
  { x, y, h, wide, size }: { x: number; y: number; h: number; wide: number; size: number },
  clock: number,
  sea: boolean,
) {
  const layer = life.roomAt(flow, x, y, h);
  const own = Math.abs(x * 0.37 + y * 0.61);
  // The floor glows, and tongues come up out of it that get cooler on their way.
  const beat = Math.sin(clock * 7 + own * 5) * 0.06;
  puff(layer.at(x, y, 1, 0, h), 0, 0, 0.1, wide * 1.15 * size, 0.62 + beat, 0.95 * size, 0.1);
  const tongues = sea ? 2 : 4;
  for (let k = 0; k < tongues; k++) {
    const t = (clock * (0.9 + (k % 2) * 0.25) + k / tongues + own) % 1;
    const way = k * 2.4 + own * 9 + Math.floor(clock * 0.9 + k / tongues + own) * 1.7;
    const out = wide * 0.55 * (1 - t * 0.4);
    const o = layer.at(x + Math.cos(way) * out, y + Math.sin(way) * out, 1, 0, h);
    const r = wide * (0.72 - t * 0.42) * size;
    puff(o, 0, 0, 0.3 + t * 1.7, r, 1.15 - t * 0.6, 1 - t * 0.45, 0.12);
  }
  const t = (clock * 0.45 + own) % 1;
  const smoke = layer.at(x + t * 1.1, y + t * 0.5, 1, 0, h);
  puff(smoke, 0, 0, 1.8 + t * 2.4, 0.4 + t * 0.8, 0, 0.5 * (1 - t) * size, 0.22);
  life.glow(x, y, 6 + Math.sin(clock * 9 + x) * 0.4, [255, 140, 50, 150 * size], h);
}

/** Where they would hit now: dots over the ground, and a mark at the end. */
export function drawAim(life: Layers, flow: Flow, world: World) {
  const { hero, fight } = world;
  if (fight.aims === null) return;
  const sight = fight.sight(fight.aims);
  const own = { x: hero.x, y: hero.y, h: hero.h, dir: fight.aims };
  const { x, y, h, dir, far } = outOf(carOf(hero), own, sight.far, hero.rides ? 1 : 0);
  const line = life.line(flow, { x, y, h, dir });
  const hot =
    sight.walker || sight.friend || sight.car || (sight.person !== undefined && !world.safe);
  const colour: Colour = hot ? [255, 96, 84] : [255, 236, 170];
  const { gun } = fight.arm;
  const drops = gun && comesDown(gun) ? gun.shot : null;
  for (let a = MUZZLE + 0.5; a < far - 0.4; a += 0.9) {
    // What comes down goes up first, as in `spotOf`.
    const z = drops ? highAt(drops, a / Math.max(1, far), far) : 1;
    line.at(a).box([a, a + 0.34], [-0.05, 0.05], [z, z + 0.04], colour, PATTERN.light);
  }
  // The mark at its end lies in there too.
  const o = line.at(far);
  if (drops) {
    // As big as the fire will be, or where a grenade wrecks everything.
    const wide = wideOf(drops);
    // While they hold it back the ring turns, and its middle is where it comes down.
    const turn = fight.winds ? world.now * 0.9 : 0;
    for (let k = 0; k < 20; k++) {
      const way = (k / 20) * Math.PI * 2 + turn;
      const [a, b] = [far + Math.cos(way) * wide, Math.sin(way) * wide];
      o.box([a - 0.12, a + 0.12], [b - 0.12, b + 0.12], [0.06, 0.1], colour, PATTERN.light);
    }
    if (!fight.winds) return;
    for (const [wa, wb] of [
      [0.5, 0.09],
      [0.09, 0.5],
    ] as const) {
      o.box([far - wa, far + wa], [-wb, wb], [0.06, 0.1], colour, PATTERN.light);
    }
    return;
  }
  for (const [da, db] of [
    [0.3, 0],
    [-0.3, 0],
    [0, 0.3],
    [0, -0.3],
  ] as const) {
    const [wa, wb] = da === 0 ? [0.05, 0.12] : [0.12, 0.05];
    o.box([far + da - wa, far + da + wa], [db - wb, db + wb], [1, 1.05], colour, PATTERN.light);
  }
}

const GREEN: Colour = [112, 206, 120];
/** The cloth of a duffel bag, and the straps round it. */
const [CANVAS, STRAP]: [Colour, Colour] = [
  [72, 94, 152],
  [226, 176, 104],
];
const RING: Partial<Record<Find, Colour>> = {
  cash: GREEN,
  crate: GREEN,
  health: [255, 92, 84],
  armour: [84, 160, 255],
};
/** Bigger than it really is, turning round over a ring of light: you look at it from far above. */
function drawFind(o: Solids, what: Find, z: number) {
  const box = (a: number, b: number, from: number, to: number, c: Colour, light = false) =>
    o.box([-a, a], [-b, b], [z + from, z + to], c, light ? PATTERN.light : 0);
  switch (what) {
    case "health":
      box(0.42, 0.34, 0, 0.36, [240, 238, 232]);
      box(0.24, 0.08, 0.36, 0.4, [226, 44, 44], true);
      box(0.08, 0.24, 0.36, 0.4, [226, 44, 44], true);
      return;
    case "armour":
      // A vest, seen from above: two shoulders and a chest.
      box(0.34, 0.4, 0, 0.2, [52, 104, 196]);
      for (const b of [-1, 1]) {
        o.box([0.3, 0.52], [b * 0.27 - 0.1, b * 0.27 + 0.1], [z, z + 0.2], [52, 104, 196]);
      }
      box(0.2, 0.26, 0.2, 0.26, [124, 178, 255], true);
      return;
    case "bullets":
      box(0.36, 0.26, 0, 0.3, OLIVE);
      for (const a of [-0.2, 0, 0.2]) {
        o.box([a - 0.06, a + 0.06], [-0.17, 0.17], [z + 0.3, z + 0.36], BRASS, PATTERN.light);
      }
      return;
    case "crate":
      box(0.46, 0.46, 0, 0.46, [168, 118, 70]);
      box(0.46, 0.07, 0.46, 0.5, [116, 78, 44]);
      box(0.07, 0.46, 0.46, 0.5, [116, 78, 44]);
      box(0.2, 0.13, 0.5, 0.54, GREEN, true);
      return;
    case "cash":
      // A duffel bag that lies there half open, with the straps over it and money sticking out.
      box(0.68, 0.3, 0, 0.34, CANVAS);
      box(0.76, 0.2, 0.04, 0.28, CANVAS);
      box(0.6, 0.22, 0.34, 0.4, [92, 118, 182]);
      for (const a of [-0.34, 0.34]) {
        o.box([a - 0.05, a + 0.05], [-0.36, 0.36], [z, z + 0.43], STRAP);
      }
      box(0.24, 0.1, 0.4, 0.46, GREEN);
      o.box([-0.2, 0.06], [-0.05, 0.14], [z + 0.46, z + 0.5], [178, 240, 176], PATTERN.light);
      return;
    default: {
      const long = SIZE[what]?.[0] ?? 0.5;
      // The long ones are big enough already.
      const k = Math.min(1.9, 1.7 / long);
      drawGun(o, what, (-long * k) / 2, 0, z + 0.1, k);
    }
  }
}

/**
 * The same bag on the back of somebody who stands here with their face along `a`. It is so full that it does not close, and now
 * and then a note flies out (row 84).
 */
export function bagOn(o: Solids, z: number, clock: number) {
  const up = z + 1.02;
  o.box([-0.62, -0.2], [-0.5, 0.5], [up, up + 0.36], CANVAS);
  o.box([-0.56, -0.26], [-0.44, 0.44], [up + 0.36, up + 0.42], [92, 118, 182]);
  for (const b of [-0.3, 0.3]) {
    o.box([-0.64, 0.2], [b - 0.05, b + 0.05], [up, up + 0.45], STRAP);
  }
  o.box([-0.53, -0.29], [-0.2, 0.2], [up + 0.42, up + 0.52], GREEN);
  o.box([-0.5, -0.36], [-0.14, 0.02], [up + 0.52, up + 0.56], [178, 240, 176], PATTERN.light);
  for (let k = 0; k < 3; k++) {
    const t = (clock * 0.6 + k / 3) % 1;
    const [a, b] = [-0.55 - t * 1.3, Math.sin(k * 2.1 + clock * 2.6) * (0.12 + t * 0.4)];
    const at = up + 0.5 + Math.sin(t * Math.PI) * 0.25 - t * 1.4;
    o.box([a - 0.12, a + 0.12], [b - 0.07, b + 0.07], [at, at + 0.03], GREEN, PATTERN.light);
  }
}

export function drawFinds(life: Layers, flow: Flow, world: World, clock: number) {
  for (const { id, what, x, y, h, shop } of world.town.supplies.all) {
    if (shop !== world.shop) continue;
    // A bag lies where it fell. All the rest floats, because it is yours when you walk over it.
    const lies = what === "cash";
    const turn = lies ? id : clock * 1.4 + id;
    const layer = life.roomAt(flow, x, y, h);
    const z = lies ? life.floor(x, y) + 0.02 : 0.3 + Math.sin(clock * 2.6 + id) * 0.09;
    drawFind(layer.at(x, y, Math.cos(turn), Math.sin(turn), h), what, z);
    const o = layer.at(x, y, 1, 0, h + life.floor(x, y));
    const ring = RING[what] ?? BRASS;
    for (let k = 0; k < 8; k++) {
      const way = (k / 8) * Math.PI * 2;
      const [a, b] = [Math.cos(way) * 0.86, Math.sin(way) * 0.86];
      o.box([a - 0.1, a + 0.1], [b - 0.1, b + 0.1], [0.04, 0.08], ring, PATTERN.light);
    }
    const [r, g, b] = ring;
    life.glow(x, y, 5, [r, g, b, 70 + 60 * life.dark], h);
  }
}

/** The number of every gun, for who draws what somebody holds. */
export const GUNS: ReadonlyMap<number, ArmId> = new Map(
  ARMS.filter((a) => a.gun).map((a) => [numberOfArm(a.id), a.id]),
);
