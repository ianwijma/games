/** What you hear of the police: an officer who shouts, the heat that goes up or is gone, somebody who calls them, and the handcuffs. */
import { changes, from, isUp, REACH } from "../../sound/ears/say";
import type { Ear } from "../../sound/part";

/** Seconds between two times that an officer shouts, and metres from which one does. */
const [HALT_GAP, HALTS] = [9, 13];

/** Officers who see them. */
export const halts = (): Ear => {
  let quiet = 0;
  return {
    listen(at) {
      const { flow, law, hero, shop } = at.world;
      if (law.heat < 1 || law.cuffs || at.now < quiet || shop !== 0) return;
      const near = flow.people.walkers.find(
        (w) => w.duty && !w.hired && Math.hypot(w.x - hero.x, w.y - hero.y) < HALTS,
      );
      if (!near) return;
      quiet = at.now + HALT_GAP;
      from(at, "halt", near, REACH.voice);
    },
  };
};
export const heat = changes(
  ({ law }) => law.heat,
  ({ world, out }, now, was) => {
    if (now > was) out.play("heat", { rate: 0.94 + now * 0.03 });
    if (now === 0 && was > 0 && isUp(world) && !world.law.cuffs) out.play("lost");
  },
);
export const caller = changes(
  ({ law }) => law.caller !== null,
  (at, now, was) => {
    const { law } = at.world;
    if (now && !was && law.caller) from(at, "dials", law.caller, REACH.voice);
  },
);
export const cuffs = changes(
  ({ law }) => law.cuffs,
  ({ out }, now, was) => {
    if (now && !was) out.play("static");
  },
);
