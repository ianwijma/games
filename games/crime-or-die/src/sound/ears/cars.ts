/** Cars and boats: blows, water, and the door of the one that they get into. */
import { carOf } from "../../play/guest";
import type { Loose } from "../../play/loose";
import { fellIn } from "../../play/sinking";
import type { Ear } from "../parts";
import { changes, from, isUp, off, REACH } from "./say";

/** Damage of one blow from which a car rings, crunches, and is as good as gone. */
const [DENTS, CRUNCHES, WRECKS] = [7, 14, 38];

/** Every other car that gets a blow. */
export const dents = (): Ear => {
  const damage = new WeakMap<Loose, number>();
  return {
    listen(at) {
      const { loose, hero } = at.world;
      const own = carOf(hero);
      for (const c of loose) {
        const before = damage.get(c);
        if (before === c.damage) continue;
        damage.set(c, c.damage);
        const much = c.damage - (before ?? c.damage);
        if (much >= DENTS && fellIn(c)) {
          // Their own too: that is no crash.
          from(at, "splash", c, REACH.crash, 1.4);
          continue;
        }
        if (much < DENTS || c === own) continue;
        const name = much < CRUNCHES ? "bump" : much < WRECKS ? "crash" : "wreck";
        from(at, name, c, REACH.crash, 0.9);
      }
    },
  };
};
/** Boats that come down on the water after a jump. A soft one nobody hears: there are a lot of those on a rough sea. */
export const slams = (): Ear => {
  const hits = new WeakMap<Loose, number>();
  return {
    listen(at) {
      for (const c of at.world.loose) {
        if (!c.float || c.float.hits === (hits.get(c) ?? 0)) continue;
        hits.set(c, c.float.hits);
        const { hard } = c.float;
        if (hard > 1.4) from(at, "splash", c, REACH.body, Math.min(1, hard / 5));
      }
    },
  };
};
const doors = (c: Loose) => c.vehicle.family !== "bike" && c.vehicle.family !== "boat";
export const seat = changes(
  ({ hero }) => carOf(hero),
  (at, now, was) => {
    if (now === was) return;
    const { out } = at;
    if (now) {
      if (doors(now)) out.play("door", { rate: off(at) });
      // Somebody drove it a moment ago, so it runs already.
      if (Math.hypot(now.vx, now.vy) < 0.5) out.play("start", { rate: off(at, 0.08) });
    } else if (was && isUp(at.world) && doors(was)) out.play("door", { rate: off(at) });
  },
);
