/** Weapons: what is shot, and what whoever plays does with their own. What flies by itself: `features/shells/sound.ts`. */
import { type ArmId, armOf, type ShootingArm } from "../../people/arms";
import { carOf } from "../../play/guest";
import type { SoundName } from "../bank";
import type { Ear } from "../part";
import { changes, from, LATE, off, REACH } from "./say";

/**
 * What bullets sound like that come out of it, for each that shoots them: the compiler says when one is missing. A flame goes on for as long
 * as they hold it: see `hums/fire.ts`. Everything else flies, and is heard when it leaves.
 */
const BULLETS: Readonly<Record<ShootingArm, SoundName>> = {
  ...{ pistol: "pistol", smg: "smg", shotgun: "shotgun", minigun: "minigun" },
  ...{ revolver: "revolver", rifle: "rifle", sniper: "sniper" },
};
const SHOTS: Readonly<Partial<Record<ArmId, SoundName>>> = BULLETS;

export const shots = (): Ear => {
  /** What was heard already. */
  const known = new WeakSet<object>();
  return {
    listen(at) {
      const { world, first, dice } = at;
      for (const t of world.fight.traces) {
        if (known.has(t)) continue;
        known.add(t);
        if (first || world.now - t.since > LATE) continue;
        const name = SHOTS[armOf(t.arm).id];
        // Their page only shows the shots of the room they are in.
        if (t.first && name) from(at, name, t, REACH.shot, 1, true);
        if (!t.hard || dice() > 0.5) continue;
        const end = { x: t.x + Math.cos(t.dir) * t.far, y: t.y + Math.sin(t.dir) * t.far };
        from(at, "ping", end, REACH.breaks, 0.8, true);
      }
    },
  };
};

/** Nothing left in it. */
export const clicks = changes(
  ({ fight }) => fight.clicks,
  ({ out }, now, was) => {
    if (now > was) out.play("empty");
  },
);
/** Another weapon in their hands. */
export const arms = changes(
  ({ fight }) => fight.armed,
  (at, now, was) => {
    if (now !== was && !carOf(at.world.hero)) at.out.play("arms", { rate: off(at) });
  },
);
export const swings = changes(
  ({ fight }) => fight.blows,
  (at, now, was) => {
    const swung = now !== was && !armOf(at.world.fight.armed).gun;
    if (swung) at.out.play("swing", { rate: off(at, 0.1) });
  },
);
