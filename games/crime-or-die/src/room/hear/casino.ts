/** At a table or a machine in a casino. */
import type { Handlers } from "../handler";

export const CASINO = {
  sit(host, v, r) {
    const { town } = host;
    const { hero } = v;
    const [, shop, place, stool] = r;
    const unit = town.stands.unitOf(shop, hero.x, hero.y);
    if (unit && town.casinos.sit(v, unit, place, stool)) v.idle = 0;
  },
  rise(host, v) {
    const { town } = host;
    town.casinos.stand(v);
  },
  bet(host, v, r) {
    const { town } = host;
    town.casinos.ask(v, r[1], r[2]);
  },
  dice(host, v, r) {
    const { town } = host;
    town.casinos.throws(v, r[1], r[2]);
  },
  cough(host, v) {
    const { town } = host;
    town.cough(v);
  },
} satisfies Partial<Handlers>;
