/** What the owner's device does when somebody sells the car they sit in, or what is on it. */
import type { Handlers } from "../../room/handler";

export const DEALERS = {
  sell(host, v) {
    const { town } = host;
    const { dealers } = town.systems;
    const { hero } = v;
    const { car } = hero;
    const pad = car && dealers.at(car);
    if (!car || !pad) return;
    const load = dealers.unloads(car, pad);
    if (load !== null) {
      v.earned(load);
      return;
    }
    const { name } = car.vehicle;
    const wish = pad.what !== "press" && dealers.wish(car) !== null;
    const price = dealers.sell(car, pad);
    if (price === null) return;
    hero.car = null;
    v.earned(price);
    if (wish) town.events.push({ k: "wish", by: v.id, name, much: price });
  },
} satisfies Partial<Handlers>;
