/**
 * A container ship that is lost, for who looks at it (feedback 316 to 318): the fire on its deck, its two halves that go down, the
 * oil on the sea with the fire on that, and its containers that float. What happens is up to `play/spills.ts`.
 */
import type { Rgb } from "../drive/vehicles";
import type { Loose } from "../play/loose";
import { BREAKS, FIRES, FLOATS, halfDown, timeOf } from "../play/shipwreck";
import { flameOf, type Patch, reachOf } from "../play/slick";
import type { Spills } from "../play/spills";
import { HOUSE, leftOf, SHIP, stacksOf } from "../play/vessel";
import { type Flare, puff } from "./blast";
import { smokeGoes } from "./breeze";
import type { Life } from "./life";
import { drawHalf, HALVES } from "./ship";
import { type Colour, PATTERN, PUFF_ROOM, type Solids } from "./solids";
import { lay, seatOn } from "./water";

const { cos, hypot, max, min, round, sin, sqrt } = Math;

/** Puffs of fire in all patches together that a phone can still draw. */
const MOST_PUFFS = 420;
/** Two of these that burn at least so many metres apart throw their light on everything round them. */
const [LIGHTS, APART] = [3, 22] as const;
type Seen = { x0: number; y0: number; x1: number; y1: number };

const isSeen = ({ x, y }: Patch, far: number, { x0, y0, x1, y1 }: Seen) =>
  x + far > x0 && x - far < x1 && y + far > y0 && y - far < y1;

/** The oil itself, flat on the water. Before anything that lies in it. */
export function drawOil(life: Life, { oil }: Spills, view: Seen) {
  for (const p of oil.all) {
    const r = reachOf(p);
    if (!isSeen(p, r, view)) continue;
    const w = r * PUFF_ROOM * 1.12;
    // Each a bit higher than the next one, or they would flicker where they lie over each other.
    const z = 0.01 + (p.id % 13) * 0.01;
    const own: Colour = [0, 0, (p.id * 47) % 251];
    life.solids.at(p.x, p.y, 1, 0).box([-w, w], [-w, w], [z, z + 0.01], own, PATTERN.oil);
  }
}
/** Its flames, and the smoke over them. */
export function drawOilFire(life: Life, { oil }: Spills, view: Seen, clock: number) {
  const lit = oil.all.filter((p) => p.lit >= 0 && isSeen(p, reachOf(p) + 6, view));
  const want = (p: Patch) => min(22, max(5, reachOf(p) ** 2 * 0.24));
  const all = lit.reduce((n, p) => n + want(p), 1);
  const share = min(1, MOST_PUFFS / all);
  const [wx, wy] = smokeGoes();
  for (const p of lit) {
    const [r, high] = [reachOf(p), flameOf(p)];
    const many = max(4, round(want(p) * share));
    const own = p.id * 0.37;
    const o = life.solids.at(p.x, p.y, 1, 0);
    for (let k = 0; k < many; k++) {
      const turn = clock * (0.8 + (k % 4) * 0.13) + k * 0.618 + own;
      const [t, n] = [turn % 1, Math.floor(turn)];
      // Somewhere else every time it comes up.
      const way = (k + n * 3) * 2.39996 + own;
      const off = sqrt((k + 0.5) / many) * r * 0.82;
      const big = (1 + r * 0.13) * (1.05 - t * 0.55) * (0.5 + 0.5 * high);
      const a = cos(way) * off + wx * t * 0.8;
      const b = sin(way) * off + wy * t * 0.8;
      puff(o, a, b, 0.25 + t * (1.6 + r * 0.22), big, 1.2 - t * 0.72, high * (1 - t * 0.35), 0.05);
    }
    // Black smoke, but not so much that nobody sees what goes on below it.
    for (let k = 0; k < 2; k++) {
      const t = (clock * 0.22 + k / 2 + own) % 1;
      const [a, b] = [wx * t * 9 + sin(own * 9 + k) * r * 0.4, wy * t * 9 + cos(own * 7) * r * 0.4];
      puff(o, a, b, 3 + t * 9, 1.4 + r * 0.22 + t * 1.6, 0, 0.5 * high * (1 - t), 0.09);
    }
    const beat = sin(clock * 8 + own * 5) * 0.8;
    life.glow(p.x, p.y, r * 2.6 + 4 + beat, [255, 128, 40, high * (70 + 110 * life.dark)]);
  }
}
/** The light of the biggest fires on the sea. */
export function oilLight(
  { oil }: Spills,
  now: number,
  calm: boolean,
  dark: number,
  eye: { x: number; y: number },
): Flare[] {
  const far = (p: Patch) => hypot(p.x - eye.x, p.y - eye.y);
  const lit: Patch[] = [];
  for (const p of oil.all.filter((o) => o.lit > 0.5).sort((a, b) => far(a) - far(b))) {
    if (lit.length >= LIGHTS || far(p) > 120) break;
    if (lit.every((o) => hypot(o.x - p.x, o.y - p.y) > APART)) lit.push(p);
  }
  return lit.map((p) => {
    const flicker = calm ? 1 : 0.88 + 0.12 * sin(now * 10 + p.id) * sin(now * 6.3);
    const fire = (0.2 + 1.1 * dark) * flicker * flameOf(p);
    return { x: p.x, y: p.y, z: 3.5, reach: 34, hue: [fire, fire * 0.48, fire * 0.14] };
  });
}

/** Fire on a deck, `z` metres up. */
function burns(life: Life, x: number, y: number, z: number, size: number, clock: number) {
  if (size < 0.15) return;
  const [wx, wy] = smokeGoes();
  const o = life.solids.at(x, y, 1, 0);
  const own = x * 0.31 + y * 0.17;
  for (let k = 0; k < 11; k++) {
    const t = (clock * (0.9 + (k % 3) * 0.16) + k * 0.41 + own) % 1;
    const way = k * 2.4 + own;
    const off = size * 0.44 * sqrt(k / 11);
    const [a, b] = [cos(way) * off + wx * t, sin(way) * off + wy * t];
    const [up, r] = [z + 0.2 + t * size * 1.1, size * (0.46 - t * 0.2)];
    puff(o, a, b, up, r, 1.12 - t * 0.78, 1 - t * 0.3, 0.05);
  }
  for (let k = 0; k < 2; k++) {
    const t = (clock * 0.3 + k / 2 + own) % 1;
    const at = [wx * (1 + t * 9), wy * (1 + t * 9)] as const;
    puff(o, ...at, z + size + t * 8, size * (0.35 + t * 0.7), 0.1 * (1 - t), 0.45 * (1 - t), 0.13);
  }
  const beat = sin(clock * 9 + own * 7) * 0.7;
  life.glow(x, y, size * 3.2 + beat, [255, 134, 46, 90 + 110 * life.dark], z);
}
/** Everything that burns on the deck of a ship that is still whole. */
export function drawDeckFires(life: Life, spills: Spills, ship: Loose, clock: number) {
  const [c, s] = [cos(ship.dir), sin(ship.dir)];
  FIRES.forEach(([a, b, size], k) => {
    const much = spills.fireOf(ship, k);
    const [x, y] = [ship.x + c * a - s * b, ship.y + s * a + c * b];
    // As high as one container, or you would not see it between them.
    burns(life, x, y, SHIP.deck + 1.6 * much, size * much, clock);
  });
}
/** A ship with holes in it: smoke out of its funnel that gets blacker. */
export function drawHoles(life: Life, ship: Loose, clock: number) {
  const [c, s] = [cos(ship.dir), sin(ship.dir)];
  const a = HOUSE.a0 + 2;
  const o = life.solids.at(ship.x + c * a, ship.y + s * a, 1, 0);
  const [wx, wy] = smokeGoes();
  const much = min(1, ship.damage / 84);
  for (let k = 0; k < 5; k++) {
    const t = (clock * 0.34 + k / 5) % 1;
    const z = SHIP.deck + HOUSE.high + 2.6 + t * 5;
    puff(o, wx * t * 9, wy * t * 9, z, 0.8 + t * 1.9, 0, much * 0.8 * (1 - t), 0.16 - much * 0.1);
  }
}

/** Its two halves, and what still burns on them. `foam`: draws the white water round something that long. */
export function drawHalves(
  life: Life,
  layer: Solids,
  ship: Loose,
  { colour, gone, clock }: { colour: Rgb; gone: number; clock: number },
  foam: (half: Loose) => void,
) {
  const left = leftOf(stacksOf(ship.dice), gone + FLOATS);
  const [c, s] = [cos(ship.dir), sin(ship.dir)];
  for (const n of [0, 1] as const) {
    const { from, to, middle } = HALVES[n];
    const down = halfDown(ship, n);
    const a = middle + down.off;
    const at = { x: ship.x + c * a, y: ship.y + s * a, dir: ship.dir + down.turn };
    if (down.gone < 1) {
      [layer.drowns, layer.soot] = [true, 0.5];
      drawHalf(lay(layer, at.x, at.y, at.dir, down), n, { colour, dice: ship.dice, left });
      layer.straight();
      [layer.drowns, layer.soot] = [false, 0];
    }
    FIRES.forEach(([fa, fb, size]) => {
      if (fa < from || fa > to) return;
      const { x, y, z } = seatOn(at, down, [fa - middle, fb, SHIP.deck]);
      if (z > 0.6) burns(life, x, y, z, size * min(1, z / 2.5), clock);
    });
    foam({ ...ship, ...at, long: to - from, sunk: down.gone });
  }
}
/** How black it is by now: before it breaks it only just began. */
export const sootOf = (c: Loose): number =>
  timeOf(c) > 0 ? 0.25 + 0.25 * (timeOf(c) / BREAKS) : 0;

/** How a container lies in the water: a bit of it comes out, and it rocks. */
export const bobbing = ({ dice }: Pick<Loose, "dice">, clock: number) => ({
  z: -1.55 + 0.12 * sin(clock * 0.9 + dice * 20),
  pitch: 0.05 * sin(clock * 0.7 + dice * 31) + (dice - 0.5) * 0.12,
  roll: 0.07 * sin(clock * 1.1 + dice * 17),
});
