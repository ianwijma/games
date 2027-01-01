/** What they do with what fell off a container ship. */
import type { Handlers } from "../../room/handler";

export const SHIPS = {
  unbox(host, v, r) {
    const { town } = host;
    const { hero } = v;
    const box = host.find(v, r[1]);
    const boat = hero.car ?? hero.rides;
    const near = box && boat && Math.hypot(box.x - boat.x, box.y - boat.y) < boat.long + 20;
    if (near) town.systems.ships.opens(v, box);
  },
} satisfies Partial<Handlers>;
