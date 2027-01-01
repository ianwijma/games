/** What they pay and lose, and what they have done to a car for it. */
import { DEALS } from "../../play/garage";
import { UPS } from "../../play/upgrades";
import type { Handlers, Hears } from "../handler";

const pays: Hears<"pay" | "lose"> = (_host, v, r) => {
  const much = Math.min(v.money, r[1]);
  v.money -= much;
  if (r[0] === "lose") v.tally.lost += Math.round(much);
};

export const MONEY = {
  pay: pays,
  lose: pays,
  spend(host, v, r) {
    if (host.denOf(v)) host.bought.push(r[1]);
  },
  better(host, v, r) {
    const id = UPS[r[1]];
    if (id && host.denOf(v)) host.wishes.push({ by: v.id, id, step: r[2] });
  },
  garage(host, v, r) {
    const what = DEALS[r[2]];
    if (what && host.denOf(v)) {
      host.deals.push({ by: v.id, place: r[1], deal: { what, stock: r[3] } });
    }
  },
  mend(host, v, r) {
    const { town } = host;
    const car = host.find(v, r[1]);
    if (car) town.mend(car);
  },
  paint(host, v, r) {
    const { town } = host;
    const car = host.find(v, r[1]);
    if (car) town.respray(car, r[2]);
  },
} satisfies Partial<Handlers>;
