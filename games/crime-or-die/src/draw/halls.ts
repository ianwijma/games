/** The people in a station. */
import type { Concourse } from "../play/concourse";
import type { World } from "../play/world";
import { flames } from "./blast";
import { drawDoll } from "./doll";
import { drawPerson } from "./folk";
import type { Life } from "./life";
import { stateIn } from "./room";
import type { Solids } from "./solids";

/** Further away than this nobody in a station can be seen. */
const FAR_FOLK = 60;

/** Everybody who walks through a station. */
function drawHall(life: Life, s: Solids, hall: Concourse, world: World, clock: number) {
  const { mess, hero } = world;
  const { ragdolls } = world.town.systems;
  for (const p of hall.people) {
    if (p.job === "gone" || Math.hypot(p.a - hero.x, p.b - hero.y) > FAR_FOLK) continue;
    const h = hall.heightOf(p);
    // In the metro those on another floor belong to the light of that floor, or are over your head.
    const up = h - hero.h;
    if (hall.deep && up > 2.4) continue;
    const own = hall.deep && up < -2.4 ? life.low : s;
    const doll = ragdolls.of(p);
    const at = { x: p.a, y: p.b, dx: p.da, dy: p.db, z: h, steps: p.steps, pace: p.v };
    if (doll) drawDoll(own, p.look, doll, false, doll.asleep && !p.hurt ? clock : null);
    else {
      const state = stateIn(p);
      drawPerson(own, p.look, { ...at, state, clock, out: p.hurt, flinch: mess.flinching(p) });
    }
    if (p.burns > 0) flames(own.at(p.a, p.b, 1, 0, h), 0.3, 0.7, clock);
  }
}

/** Those of the elevated train can be seen from the street. The metro has a picture of its own: see `drawBelow`. */
export function drawHighHalls(life: Life, world: World, clock: number) {
  for (const hall of world.halls) if (!hall.deep) drawHall(life, life.solids, hall, world, clock);
}
/** Those of the metro, for who is down there. */
export function drawDeepHalls(life: Life, world: World, clock: number) {
  for (const h of world.halls) if (h.deep) drawHall(life, life.inner, h, world, clock);
}
/** Officers who came down after them. Those on a deeper floor are in the light of that one. */
export function drawRaiders(life: Life, world: World, clock: number) {
  const { flow, hall, hero } = world;
  for (const w of hall?.deep ? world.raiders : []) {
    const up = w.low - hero.h;
    if (up > 2.4 || Math.hypot(w.x - hero.x, w.y - hero.y) > FAR_FOLK) continue;
    life.walker(flow, w, clock, flow.part(clock), false, up < -2.4 ? life.low : life.inner);
  }
}
