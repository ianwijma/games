/** A train that drives by, and its horn. The one that somebody is in: `features/transit/sound.ts`. */
import { hearFrom } from "../around";
import type { Hum } from "../part";

/** Metres from where it can be heard. */
const REACH = 130;
/** Seconds before a train is there that it warns who stands on its track, for how long, and until it does so again. */
const WARNS = { ahead: 4, long: 1.3, rests: 2.6 } as const;
/** A train that drives by. It does not brake for who stands before it, so it leans on its horn. */
export const train = (): Hum => {
  let warns = Number.NEGATIVE_INFINITY;
  return {
    listen({ world, here, now, all }) {
      const { hero, travels, time } = world;
      const it = travels?.drivesBy(here, REACH, time);
      if (!it || !travels || it.v < 0.5) return;
      // In a station there is no wall between them.
      const inside = travels.now !== null;
      const how = hearFrom(here, it, REACH, 1, inside);
      if (!how) return;
      const part = Math.min(1, it.v / 34);
      const loud = (how.loud ?? 0) * (0.35 + 0.65 * part);
      all.set("train", { ...how, name: "rails", loud, rate: 0.45 + part * 0.8 });
      const comes = travels.comesAt(it.id, hero, time, REACH);
      if (comes !== null && comes < it.v * WARNS.ahead && now > warns + WARNS.rests) {
        warns = now;
      }
      if (now - warns > WARNS.long) return;
      const horn = hearFrom(here, it, REACH * 1.4, 1, inside);
      if (horn) all.set("train:horn", { ...horn, name: "hornBig", rate: 1.45 });
    },
  };
};
