/** The jobs of the group, and warehouses. */
import { DOES } from "../../play/jobsight";
import type { Handlers } from "../handler";

export const CRIME = {
  job(host, v, r) {
    const { town } = host;
    const what = DOES[r[1]];
    if (what) town.jobDoes(v, what, r[2]);
  },
  gate(host, v, r) {
    const { town } = host;
    const { hero } = v;
    const unit = town.stands.unitOf(r[1], hero.x, hero.y);
    if (unit) town.liftGate(v, unit);
  },
  stock(host, v, r) {
    const { town } = host;
    const { hero } = v;
    const k = v.near.kerbs.find((o) => o.key === r[1]);
    const car = host.find(v, r[2]);
    if (k && car && !hero.car) town.loadsUp(v, k, car);
  },
} satisfies Partial<Handlers>;
