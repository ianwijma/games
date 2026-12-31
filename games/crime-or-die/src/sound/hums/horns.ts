/** Everybody who leans on their horn: players, a ship that burns, and who drives behind them. */
import { speedOf } from "../../drive/car";
import { carOf } from "../../play/guest";
import type { Loose } from "../../play/loose";
import { isDoomed } from "../../play/shipwreck";
import type { Body } from "../../traffic/flow";
import { hearFrom } from "../around";
import type { SoundName } from "../bank";
import type { Hum } from "../parts";
import { onHull } from "./hull";

/** Metres from where it can be heard. */
const REACH = 80;
/** Seconds somebody stands behind them before they lean on their horn, for how long, and until anybody does so again. */
const HONKS = { waits: 2.6, long: 0.5, rests: 2.2, near: 13 } as const;

/** Every car has a horn of its own, a bit higher or lower. */
function hornOf({ vehicle: { family, drive }, mass, dice }: Loose): {
  name: SoundName;
  rate: number;
} {
  const rate = 0.9 + dice * 0.2;
  if (family === "boat") return { name: drive === "dinghy" ? "hornSmall" : "hornShip", rate };
  if (family === "bike") return { name: "hornSmall", rate };
  return { name: mass > 4000 ? "hornBig" : "horn", rate };
}
/**
 * The alarm on a ship that everybody has to leave, as it is at sea: seven short blasts and a long one, again and again. `t`: seconds
 * since it began.
 */
export function abandons(t: number): boolean {
  if (t < 0) return false;
  const now = t % (SHORTS + LONG + 1);
  return now < SHORTS ? now % 0.9 < 0.5 : now < SHORTS + LONG;
}
const [SHORTS, LONG] = [7 * 0.9, 2.6] as const;

/** Whoever plays leans on their horn, and so do their friends. */
export const horns = (): Hum => ({
  listen({ world, here, mates, all, idOf }) {
    const { hero, horn, loose } = world;
    if (horn && hero.car) all.set("horn", hornOf(hero.car));
    for (const m of mates) {
      if (!m.horn) continue;
      const how = hearFrom(here, m, REACH);
      const car = loose.find((c) => c.id === m.car);
      const own = car ? hornOf(car) : { name: "horn" as const };
      if (how) all.set(`horn:${m.id}`, { ...how, ...own });
    }
    // A ship that burns tells everybody to leave it.
    for (const c of loose) {
      if (!isDoomed(c) || !abandons(world.town.spills.burnsFor(c))) continue;
      const how = hearFrom(here, onHull(c, here), REACH * 2.5, 1, true);
      if (how) all.set(`horn:${idOf(c)}`, { ...how, ...hornOf(c) });
    }
  },
});
/** Somebody drives behind them who has seen enough of them. */
export const honks = (): Hum => {
  /** Who has been standing behind them, and for how long. Who leans on their horn, and until when. */
  const behind = new Map<object, number>();
  const honking = new Map<Body, { until: number; name: SoundName }>();
  let quiet = 0;
  return {
    listen({ world, here, dt, now, dice, all, idOf }) {
      const { hero, flow, shop } = world;
      const own = carOf(hero);
      const blocks =
        shop === 0 && !world.away && hero.h > -1 && (own ? speedOf(own) < 1.5 : true);
      for (const b of flow.bodies) {
        const [dx, dy] = [hero.x - b.x, hero.y - b.y];
        const far = dx * b.dx + dy * b.dy - b.long / 2;
        const aside = Math.abs(dy * b.dx - dx * b.dy);
        const waits =
          blocks && b.v < 0.4 && b.stop === null && far > -1 && far < HONKS.near && aside < 1.7;
        if (!waits) {
          behind.delete(b);
          continue;
        }
        const t = (behind.get(b) ?? 0) + dt;
        behind.set(b, t);
        if (t < HONKS.waits + b.dice * 2 || now < quiet) continue;
        behind.set(b, HONKS.waits * (0.2 - b.dice * 0.8));
        quiet = now + HONKS.rests * (0.6 + dice());
        const heavy = b.kind !== "car" || b.long > 6.5;
        const name = heavy ? "hornBig" : b.dice < 0.3 ? "hornSmall" : "horn";
        honking.set(b, { until: now + HONKS.long * (0.5 + dice() * 1.5), name });
      }
      for (const [b, { until, name }] of honking) {
        const how = until > now ? hearFrom(here, b, REACH) : null;
        if (!how) honking.delete(b);
        else all.set(`${idOf(b)}:horn`, { ...how, name, rate: 0.92 + b.dice * 0.16 });
      }
      if (behind.size > 40) behind.clear();
    },
  };
};
