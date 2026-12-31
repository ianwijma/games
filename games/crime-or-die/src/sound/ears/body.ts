/** What happens to whoever plays: where they go, how they fall, and what hurts. */
import type { Ear } from "../parts";
import { changes, isUp, off } from "./say";

/** Seconds between two times that it hurts, and between two beats of a heart. */
const [ACHES, BEATS] = [0.7, 1.05];
/** Which part of their health is left when they hear their heart. */
const FAINT = 28;

export const door = changes(
  ({ company }) => company,
  (at, company, was) => {
    if (company === was) return;
    const { world, out } = at;
    const { inside } = world;
    // From one floor to the next there is no door.
    if (company && was) return;
    const mall = inside?.unit.mall;
    if (company) out.play(inside && !mall ? "bell" : "slide", { rate: off(at, 0.02) });
    else out.play("slide", { loud: 0.7 });
  },
);
/** They get on a tram or a train. */
export const ride = changes(
  ({ travels }) => (travels?.now?.kind === "ride" ? travels.now.title : null),
  ({ out }, now, was) => {
    if (now !== was && now) out.play("gong");
  },
);
export const climbs = changes(
  ({ climbPart }) => climbPart !== null,
  (at, now, was) => {
    if (now && !was) at.out.play("climb", { rate: off(at) });
  },
);
export const swims = changes(
  ({ hero }) => hero.swims,
  ({ out }, now, was) => {
    if (now && !was) out.play("splash");
  },
);
export const falls = changes(
  ({ hero }) => hero.down > 0,
  ({ world, out }, now, was) => {
    if (now && !was && isUp(world)) out.play("body");
  },
);

export const pain = (): Ear => {
  let [health, up, aches, beats] = [0, true, 0, 0];
  return {
    listen(at) {
      const { world, first, now, out, dice } = at;
      const { vitals, law } = world;
      const much = health - (vitals.health + vitals.armour);
      const was = up;
      health = vitals.health + vitals.armour;
      up = isUp(world);
      if (first) return;
      if (!up && was && !law.cuffs) out.play("down");
      if (up && much >= 3 && now >= aches) {
        aches = now + ACHES;
        out.play(dice() < 0.5 ? "ow" : "uh", {
          loud: Math.min(1, 0.5 + much / 40),
          rate: off(at, 0.08),
        });
      }
      if (!up || vitals.health >= FAINT || now < beats) return;
      const faint = 1 - vitals.health / FAINT;
      beats = now + BEATS - faint * 0.4;
      out.play("heart", { loud: 0.4 + 0.6 * faint });
    },
  };
};
