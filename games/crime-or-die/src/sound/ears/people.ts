/** People who run for their life, and everybody's steps. */
import { carOf } from "../../play/guest";
import type { Company } from "../../shops/company";
import type { Person } from "../../shops/person";
import type { Walker } from "../../traffic/people";
import { hearFrom } from "../around";
import type { SoundName } from "../bank";
import type { Ear, Hearing } from "../parts";
import { from, isUp, off } from "./say";

const SCREAMS: readonly SoundName[] = [
  ...(["scream", "yell", "shriek", "screamLow", "help", "helpLow"] as const),
];
/**
 * Seconds between two people who scream, and how likely one does. Whoever still runs does so `again` after so many seconds, at
 * least and at most.
 */
const SCREAM = { gap: 0.13, odds: 0.8, again: [1.3, 3.4], reach: 60 } as const;
/** Metres of one step, for who walks and who runs, of a stroke, and metres per second from which they run. */
const STRIDE = { walk: 0.82, run: 1.25, swim: 1.5, runs: 5.5 } as const;
/** Metres from where they hear the steps of a friend. */
const STEPS = 16;

export const screams = (): Ear => {
  /** Who runs for their life, and when they scream again. */
  const fled = new WeakMap<Walker | Person, number>();
  let quiet = 0;
  /** Whether it is time for this one to scream: at once, and as long as they run every few seconds. One after the other. */
  const dares = (who: Walker | Person, { now, dice, first }: Hearing): boolean => {
    if (now < Math.max(quiet, fled.get(who) ?? 0)) return false;
    const [least, most] = SCREAM.again;
    fled.set(who, now + least + dice() * (most - least));
    return !first && dice() < SCREAM.odds;
  };
  const scream = (at: Hearing, spot: { x: number; y: number }, dice: number, inside = false) => {
    // Whoever is too far away to be heard does not keep the others waiting.
    if (hearFrom(at.here, spot, SCREAM.reach, 1, inside)) quiet = at.now + SCREAM.gap;
    // Everybody has a voice of their own.
    const name = SCREAMS[Math.floor(dice * SCREAMS.length)] ?? "scream";
    from(at, name, spot, SCREAM.reach, 0.9, inside);
  };
  return {
    listen(at) {
      const { flow, company, shop } = at.world;
      for (const w of flow.people.walkers) {
        if (w.state !== "flee" && w.state !== "fly") fled.delete(w);
        else if (dares(w, at) && shop === 0) scream(at, w, w.look.dice);
      }
      for (const p of company?.people ?? []) {
        if (p.rush <= 0) fled.delete(p);
        else if (dares(p, at)) {
          const [x, y] = (company as Company).toMap(p.a, p.b);
          scream(at, { x, y }, p.look.dice, true);
        }
      }
    },
  };
};

/** The steps of friends close by, in the same shop or both on the street. */
export const friends = (): Ear => {
  /** Which part of the next step every friend has done. */
  const strides = new Map<string, number>();
  return {
    listen(at) {
      const { world, dt, dice } = at;
      for (const f of world.friends) {
        const { v = 0, state } = f;
        const walks = (state === "walk" || state === "run") && f.shop === world.shop && v > 0.6;
        if (!walks) {
          strides.delete(f.id);
          continue;
        }
        const runs = v > STRIDE.runs;
        const part = (strides.get(f.id) ?? 0) + (v * dt) / (runs ? STRIDE.run : STRIDE.walk);
        strides.set(f.id, part % 1);
        if (part < 1) continue;
        const foot = dice() < 0.5 ? "stepA" : "stepB";
        from(at, foot, f, STEPS, runs ? 0.8 : 0.5, true);
      }
    },
  };
};
/** Their own, and their strokes in the water. */
export const feet = (): Ear => {
  let was = 0;
  /** Which part of the next step they have done. */
  let stride = 0;
  return {
    listen(at) {
      const { world, first, out, dice } = at;
      const { hero, inside } = world;
      const gone = Math.abs(hero.steps - was);
      was = hero.steps;
      if (first) return;
      const walks =
        !carOf(hero) && isUp(world) && hero.down <= 0 && hero.z <= 0 && hero.v > 0.4;
      if (!walks) return;
      const runs = hero.v > STRIDE.runs;
      const long = hero.swims ? STRIDE.swim : runs ? STRIDE.run : STRIDE.walk;
      stride += Math.min(1, gone / long);
      if (stride < 1) return;
      stride -= 1;
      if (hero.swims) {
        out.play("stroke", { rate: off(at, 0.12) });
        return;
      }
      const foot = dice() < 0.5 ? "stepA" : "stepB";
      const loud = (runs ? 1 : 0.6) * (inside ? 0.8 : 1);
      out.play(foot, { loud, rate: off(at, 0.12) });
    },
  };
};
