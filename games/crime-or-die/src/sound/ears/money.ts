/** What they get and pay, what they pick up, their combo, and what they win at a table. */
import type { Ear } from "../parts";
import { Tables } from "../tables";
import { changes, isUp } from "./say";

/** Dollars from which it is no coin any more. */
export const COINS = 250;

export const money = (): Ear => {
  let score = 0;
  let team: number | null = null;
  return {
    listen({ world, first, out }) {
      const { inside, holdup, law } = world;
      const more = world.score - score;
      const had = team;
      score = world.score;
      team = world.team;
      if (first) return;
      if (more > 0) {
        const small = more < COINS;
        // The more, the higher: a big one sounds like a big one.
        const rate = small ? 1 + Math.min(0.3, more / 900) : 1;
        out.play(small ? "coin" : "cash", { rate, loud: small ? 0.8 : 1 });
      }
      if (!isUp(world) || law.cuffs) return;
      const pays = team !== null && had !== null && team < had;
      if (pays || (more < 0 && inside && !holdup && !inside.unit.mall?.bank)) out.play("buy");
      else if (more < 0) out.play("cash");
    },
  };
};
export const found = changes(
  (world) => world.found?.times ?? 0,
  ({ out }, now, was) => {
    if (now > was) out.play("pickup");
  },
);
export const combo = changes(
  (world) => world.combo?.times ?? 1,
  ({ out }, now, was) => {
    if (now > was) out.play("combo", { rate: 0.9 + now * 0.08 });
  },
);
export const table = (): Ear => {
  let tables: Tables | null = null;
  return {
    listen({ world, now, out }) {
      tables ??= new Tables(out);
      tables.listen(world.seat ? world.table : null, now);
    },
  };
};
