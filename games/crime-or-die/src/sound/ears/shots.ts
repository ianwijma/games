/** Weapons: what is shot and thrown, and what whoever plays does with their own. */
import { type ArmId, armOf, type ShootingArm } from "../../people/arms";
import { carOf } from "../../play/guest";
import type { Pool, Shell } from "../../play/shells";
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
/** What flies: when it leaves, and when it comes down and lies there. Here the compiler misses nobody either. */
const LAUNCH: Readonly<Record<Shell["what"], SoundName>> = {
  ...{ rocket: "rocket", molotov: "swing", grenade: "swing", bomb: "launcher" },
  ...{ party: "whistle", shell: "cannon", teddy: "swing" },
};
const LANDS: Readonly<Partial<Record<Shell["what"], SoundName>>> = { teddy: "thud" };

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

export const shells = (): Ear => {
  const known = new WeakSet<object>();
  /** Grenades and bears that came down. */
  const landed = new WeakSet<Shell>();
  return {
    listen(at) {
      const { world, first } = at;
      const { town, shop } = world;
      for (const s of town.systems.shells.all) {
        if (s.shop !== shop) continue;
        if (!known.has(s)) {
          known.add(s);
          const loud = LAUNCH[s.what] === "swing" ? 0.8 : 1;
          if (!first) from(at, LAUNCH[s.what], s, REACH.shot, loud, true);
        }
        if (s.lies <= 0 || landed.has(s)) continue;
        landed.add(s);
        if (!first) from(at, LANDS[s.what] ?? "clink", s, REACH.breaks, 1, true);
      }
      for (const p of town.systems.shells.pools as readonly Pool[]) {
        if (known.has(p)) continue;
        known.add(p);
        const bottle = p.wide > 2 && p.shop === shop;
        if (bottle && !first) from(at, "molotov", p, REACH.crash, 1, true);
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
