/** What flies: when it leaves, when it comes down and lies there, and when a bottle breaks. */
import { isBottle, POOL_BURNS, type Pool } from "../../play/flying";
import type { SoundName } from "../../sound/bank";
import { from, REACH } from "../../sound/ears/say";
import type { Ear } from "../../sound/part";
import type { Shell } from "./types";

/** What flies: when it leaves, and when it comes down and lies there. Here the compiler misses nobody either. */
const LAUNCH: Readonly<Record<Shell["what"], SoundName>> = {
  ...{ rocket: "rocket", molotov: "swing", grenade: "swing", bomb: "launcher" },
  ...{ party: "whistle", shell: "cannon", teddy: "swing" },
};
const LANDS: Readonly<Partial<Record<Shell["what"], SoundName>>> = { teddy: "thud" };
/** Seconds after a bottle broke in which they still hear it: the news takes a moment. */
const FRESH = 1;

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
        // What burns for a while already broke before they came close.
        const breaks = isBottle(p) && p.shop === shop && p.left > POOL_BURNS - FRESH;
        if (breaks && !first) from(at, "molotov", p, REACH.crash, 1, true);
      }
    },
  };
};
