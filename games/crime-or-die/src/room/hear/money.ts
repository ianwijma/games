/** What they earn, pay, lose and leave behind, and what they have done to a car for it. */
import { BESIDE } from "../../people/health";
import { DEALS } from "../../play/garage";
import { UPS } from "../../play/upgrades";
import type { Handlers, Hears } from "../handler";

/** Metres from the middle of a bank to somebody at one of its tellers. */
const BANKS = 60;

const pays: Hears<"pay" | "lose"> = (_host, v, r) => {
  const much = Math.min(v.money, r[1]);
  v.money -= much;
  if (r[0] === "lose") v.tally.lost += Math.round(much);
};

export const MONEY = {
  sell(host, v) {
    const { town } = host;
    const { hero } = v;
    const { car } = hero;
    const pad = car && town.dealers.at(car);
    if (!car || !pad) return;
    const load = town.unloads(car, pad);
    if (load !== null) {
      v.earned(load);
      return;
    }
    const { name } = car.vehicle;
    const wish = pad.what !== "press" && town.dealers.wish(car) !== null;
    const price = town.sell(car, pad);
    if (price === null) return;
    hero.car = null;
    v.earned(price);
    if (wish) town.events.push({ k: "wish", by: v.id, name, much: price });
  },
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
  bank(host, v) {
    const { hero } = v;
    // Where its tellers are only the pages know. Inside of something, and close to a bank, it has to be.
    const near = host.city.islands.some(({ places }) =>
      places.some((p) => p.kind === "bank" && Math.hypot(p.x - hero.x, p.y - hero.y) < BANKS),
    );
    if ((v.shop !== 0 && near) || host.denOf(v)) host.tellers.push(v.id);
  },
  bag(host, v, r) {
    const { hero } = v;
    const [, x, y, lost] = r;
    // From where they are, and no further than they can throw it out of a car.
    const near = Math.hypot(x - hero.x, y - hero.y) < host.armOf(v);
    host.empty(v, near ? { x, y } : hero, lost);
  },
  grab(host, v, r) {
    const { town } = host;
    town.supplies.grab(v, r[1]);
  },
  rob(host, v, r) {
    const { hero } = v;
    const o = host.guests.get(r[1]);
    // Only of who cannot do a thing about it, and it is not theirs yet: it falls between the two of them.
    if (!o || o === v || o.pose?.state !== "down" || o.shop !== v.shop) return;
    if (Math.hypot(o.hero.x - hero.x, o.hero.y - hero.y) > BESIDE * 2) return;
    host.empty(o, { x: (o.hero.x + hero.x) / 2, y: (o.hero.y + hero.y) / 2 }, true);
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
