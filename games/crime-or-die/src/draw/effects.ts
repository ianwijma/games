/** What happens in a moment: bangs, glass, money, a splash, and who swims off after it. */
import { inBox } from "../drive/car";
import { STARS } from "../play/bang";
import { type Effect, SWIMS, SWIMS_FOR } from "../play/effects";
import { mateOf } from "../play/riders";
import { isShip, SHIP } from "../play/vessel";
import type { World } from "../play/world";
import { drawBlast } from "./blast";
import { drawPerson } from "./folk";
import type { Life } from "./life";
import { placeOf } from "./mess";
import { drawParty } from "./party";
import { PATTERN, type Solids } from "./solids";

/** Metres per second that somebody swims who fell off a boat, and seconds that they are below first, and at the end again. */
const [PADDLES, DIVES] = [0.9, 0.7] as const;
/** Whoever fell in the water comes up again and swims off (feedback 302). Which way and who that is follows from the splash. */
function swimmer(s: Solids, { x, y, h = 0, since, size }: Effect, now: number) {
  const old = now - since;
  if (old < DIVES) return;
  const dice = size - SWIMS;
  const way = dice * 97 + x;
  const [dx, dy] = [Math.cos(way), Math.sin(way)];
  // At the end they go under. Before that somebody could think they never moved.
  const sinks = Math.max(0, old - SWIMS_FOR + 1.6) * 0.7;
  const far = 0.6 + (old - DIVES) * PADDLES;
  const at = { x: x + dx * far, y: y + dy * far, dx, dy, z: h - sinks };
  drawPerson(s, mateOf(dice, 0), { ...at, steps: far, pace: PADDLES, clock: now, state: "swim" });
}

function small(s: Solids, e: Effect, now: number) {
  if (e.kind === "plunge" && e.size >= SWIMS) swimmer(s, e, now);
  const t = (now - e.since) / 1.6;
  const o = s.at(e.x, e.y, 1, 0, e.h ?? 0);
  if (e.kind === "money") {
    for (let k = 0; k < 6; k++) {
      const angle = k * 1.05 + e.y;
      const far = Math.min(1, t * 3) * (0.8 + (k % 3) * 0.4);
      const z = Math.max(0.05, 1.6 * Math.sin(Math.min(1, t * 2.4) * Math.PI));
      const [a, b] = [Math.cos(angle) * far, Math.sin(angle) * far];
      o.box([a - 0.22, a + 0.22], [b - 0.12, b + 0.12], [z, z + 0.05], [116, 206, 122]);
    }
  } else if (e.kind === "glass" && t < 0.5) {
    for (let k = 0; k < 8; k++) {
      const angle = k * 0.785 + e.x;
      const far = 1 + t * 5 * (0.5 + (k % 3) * 0.3);
      const [a, b] = [Math.cos(angle) * far, Math.sin(angle) * far];
      o.box(
        [a - 0.08, a + 0.08],
        [b - 0.08, b + 0.08],
        [0.1, 0.8 - t],
        [206, 230, 246],
        PATTERN.light,
      );
    }
  } else if (e.kind === "plunge" && t < 0.7) {
    for (let k = 0; k < 14; k++) {
      const angle = k * 0.449 + e.x;
      const [far, up] = [0.3 + t * (1.6 + (k % 3)), 1 + (k % 4) * 0.35];
      const high = Math.sin((t / 0.7) * Math.PI) * up;
      const [a, b, r] = [Math.cos(angle) * far, Math.sin(angle) * far, 0.12];
      o.box([a - r, a + r], [b - r, b + r], [high, high + 0.2], [206, 224, 238]);
    }
  } else if (e.kind === "shout" && t < 0.8) {
    o.box([-0.1, 0.1], [-0.9, -0.35], [2.4, 2.5], [255, 226, 90], PATTERN.light);
    o.box([-0.1, 0.1], [-0.22, -0.02], [2.4, 2.5], [255, 226, 90], PATTERN.light);
  }
}

/** Metres up that a blast is drawn, because it began on the deck of a ship: that covers what is below it. */
const LIFTED = new WeakMap<Effect, number>();
function liftOf(e: Effect, { loose }: World): number {
  let up = LIFTED.get(e);
  if (up === undefined) {
    const on = (e.h ?? 0) < 1 && loose.some((c) => isShip(c) && inBox(c, e.x, e.y));
    up = on ? SHIP.deck : 0;
    LIFTED.set(e, up);
  }
  return up;
}
/** Bangs and small things that happen, in the picture they belong to. */
export function drawEffects(life: Life, world: World) {
  const { effects, now, hero, flow } = world;
  const here = placeOf(life, world.mess);
  // A whole row of cars that explodes gets less of everything each, or a phone would not keep up.
  const young = effects.filter((e) => e.kind === "blast" && now - e.since < 4).length;
  const share = Math.min(1, 7 / Math.max(1, young));
  for (const e of effects) {
    if ((e.place ?? 0) !== here || (e.kind === "blast" && e.size < STARS)) continue;
    const wet = (e.h ?? 0) < 1 && world.mess.isSea(e.x, e.y);
    if (e.kind === "blast") {
      const up = liftOf(e, world);
      drawBlast(life, flow, up > 0 ? { ...e, h: up } : e, now, share, hero, wet);
    } else if (e.kind === "party") drawParty(life, flow, e, now, share);
    else small(life.below || life.shop?.covers(e.x, e.y) ? life.inner : life.solids, e, now);
  }
}
