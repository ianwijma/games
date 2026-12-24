/** Guns, the shots that come out of them, and what lies on the street to pick up. */
import { ARMS, type ArmId, numberOfArm } from "../play/arms";
import { FLASH, MUZZLE } from "../play/fight";
import type { Find } from "../play/supplies";
import type { World } from "../play/world";
import type { Flow } from "../traffic/flow";
import type { Life } from "./life";
import { type Colour, PATTERN, type Solids } from "./solids";

const STEEL: Colour = [186, 190, 204];
const DARK: Colour = [44, 42, 54];
const WOOD: Colour = [150, 96, 56];
const BRASS: Colour = [255, 206, 90];
/** How long a gun is, and how wide. */
const SIZE: Partial<Record<ArmId, readonly [long: number, wide: number]>> = {
  pistol: [0.36, 0.1],
  smg: [0.58, 0.13],
  shotgun: [0.95, 0.12],
};

/** A gun from `a` metres ahead on, `b` to the side and `z` high. */
export function drawGun(o: Solids, id: ArmId, a: number, b: number, z: number, k = 1) {
  const size = SIZE[id];
  if (!size) return;
  const [long, half] = [size[0] * k, (size[1] * k) / 2];
  o.box([a, a + long], [b - half, b + half], [z, z + 0.12 * k], id === "pistol" ? STEEL : DARK);
  if (id === "smg") {
    // Its magazine sticks out to the side, so you can tell it from above.
    o.box([a + 0.2 * k, a + 0.3 * k], [b, b + 0.26 * k], [z, z + 0.08 * k], STEEL);
    o.box([a + long, a + long + 0.1 * k], [b - half / 2, b + half / 2], [z, z + 0.08 * k], STEEL);
  }
  if (id === "shotgun") {
    o.box([a - 0.12 * k, a + 0.26 * k], [b - half, b + half], [z, z + 0.14 * k], WOOD);
    o.box([a + 0.45 * k, a + 0.7 * k], [b - half * 1.4, b + half * 1.4], [z, z + 0.13 * k], WOOD);
  }
}

/** A short light at the end of the gun, and a line to where the bullet went. */
export function drawShots(life: Life, flow: Flow, world: World) {
  for (const t of world.fight.traces) {
    const old = (world.now - t.since) / FLASH;
    if (old < 0 || old >= 1) continue;
    const [c, s] = [Math.cos(t.dir), Math.sin(t.dir)];
    const o = life.layer(flow, t.x, t.y, t.h).at(t.x, t.y, c, s, t.h);
    const from = Math.min(t.far, MUZZLE);
    // Not the whole way at once: it runs along the line.
    const [a, b] = [from + (t.far - from) * old * 0.7, from + (t.far - from) * (0.45 + old * 0.55)];
    if (b > a) o.box([a, b], [-0.035, 0.035], [1.12, 1.18], [255, 236, 170], PATTERN.light);
    // An SMG would flash eleven times a second.
    if (old > 0.6 || !t.first || life.calm) continue;
    const r = 0.26 * (1 - old);
    o.box([from, from + r * 2.4], [-r / 2, r / 2], [1.08, 1.24], [255, 214, 110], PATTERN.light);
    o.box([from, from + r], [-r, r], [1.1, 1.2], [255, 244, 200], PATTERN.light);
    life.glow(t.x + c * from, t.y + s * from, 6, [255, 206, 120, 170], t.h);
  }
}

/** Where they would hit now: dots over the ground, and a mark at the end. */
export function drawAim(life: Life, flow: Flow, world: World) {
  const { hero, fight } = world;
  if (fight.aims === null) return;
  const { far, walker, friend, car } = fight.sight(fight.aims);
  const [c, s] = [Math.cos(fight.aims), Math.sin(fight.aims)];
  const o = life.layer(flow, hero.x, hero.y, hero.h).at(hero.x, hero.y, c, s, hero.h);
  const hot = walker || friend || car;
  const colour: Colour = hot ? [255, 96, 84] : [255, 236, 170];
  for (let a = MUZZLE + 0.5; a < far - 0.4; a += 0.9) {
    o.box([a, a + 0.34], [-0.05, 0.05], [1, 1.04], colour, PATTERN.light);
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
const RING: Record<Find, Colour> = {
  cash: GREEN,
  crate: GREEN,
  health: [255, 92, 84],
  armour: [84, 160, 255],
  bullets: BRASS,
  pistol: BRASS,
  smg: BRASS,
  shotgun: BRASS,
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
      box(0.36, 0.26, 0, 0.3, [92, 104, 62]);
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
      box(0.4, 0.22, 0, 0.1, [84, 164, 94]);
      o.box([-0.3, 0.46], [-0.1, 0.32], [z + 0.1, z + 0.2], GREEN);
      o.box([-0.44, 0.28], [-0.32, 0.08], [z + 0.2, z + 0.28], [134, 222, 140]);
      box(0.1, 0.1, 0.28, 0.32, [226, 246, 214], true);
      return;
    default:
      drawGun(o, what, -0.7 * (SIZE[what]?.[0] ?? 0.5) * 0.9, 0, z + 0.1, 1.9);
  }
}

export function drawFinds(life: Life, flow: Flow, world: World, clock: number) {
  for (const { id, what, x, y, h } of world.town.supplies.all) {
    const turn = clock * 1.4 + id;
    const layer = life.layer(flow, x, y, h);
    const z = 0.3 + Math.sin(clock * 2.6 + id) * 0.09;
    drawFind(layer.at(x, y, Math.cos(turn), Math.sin(turn), h), what, z);
    const o = layer.at(x, y, 1, 0, h);
    for (let k = 0; k < 8; k++) {
      const way = (k / 8) * Math.PI * 2;
      const [a, b] = [Math.cos(way) * 0.86, Math.sin(way) * 0.86];
      o.box([a - 0.1, a + 0.1], [b - 0.1, b + 0.1], [0.04, 0.08], RING[what], PATTERN.light);
    }
    const [r, g, b] = RING[what];
    life.glow(x, y, 5, [r, g, b, 70 + 60 * life.dark], h);
  }
}

/** The number of every gun, for who draws what somebody holds. */
export const GUNS: ReadonlyMap<number, ArmId> = new Map(
  ARMS.filter((a) => a.gun).map((a) => [numberOfArm(a.id), a.id]),
);
