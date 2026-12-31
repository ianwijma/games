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
export const FAR_FOLK = 60;

/** Everybody who walks through a station. */
export function drawHall(life: Life, s: Solids, hall: Concourse, world: World, clock: number) {
  const { mess, hero } = world;
  const { dolls } = world.town;
  for (const p of hall.people) {
    if (p.job === "gone" || Math.hypot(p.a - hero.x, p.b - hero.y) > FAR_FOLK) continue;
    const h = hall.heightOf(p);
    // In the metro those on another floor belong to the light of that floor, or are over your head.
    const up = h - hero.h;
    if (hall.deep && up > 2.4) continue;
    const own = hall.deep && up < -2.4 ? life.low : s;
    const doll = dolls.of(p);
    const at = { x: p.a, y: p.b, dx: p.da, dy: p.db, z: h, steps: p.steps, pace: p.v };
    if (doll) drawDoll(own, p.look, doll, false, doll.asleep && !p.hurt ? clock : null);
    else {
      const state = stateIn(p);
      drawPerson(own, p.look, { ...at, state, clock, out: p.hurt, flinch: mess.flinching(p) });
    }
    if (p.burns > 0) flames(own.at(p.a, p.b, 1, 0, h), 0.3, 0.7, clock);
  }
}
