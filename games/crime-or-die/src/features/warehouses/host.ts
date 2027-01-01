/** They open the big door of a warehouse, or put something out of a yard on a truck. */
import type { Handlers } from "../../room/handler";

export const WAREHOUSES = {
  gate(host, v, r) {
    const { town } = host;
    const { hero } = v;
    const unit = town.stands.unitOf(r[1], hero.x, hero.y);
    if (unit) town.systems.warehouses.liftGate(v, unit);
  },
  stock(host, v, r) {
    const { town } = host;
    const { hero } = v;
    const k = v.near.kerbs.find((o) => o.key === r[1]);
    const car = host.find(v, r[2]);
    if (k && car && !hero.car) town.systems.warehouses.loadsUp(v, k, car);
  },
} satisfies Partial<Handlers>;
