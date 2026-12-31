/** The jobs of the group, warehouses, hotels and the tills of shops. */
import { tillOf } from "../../play/holdups";
import { DOES } from "../../play/jobsight";
import { HASTES } from "../../shops/comings";
import type { Handlers, Hears } from "../handler";

const hotelRoom: Hears<"door" | "search"> = (host, v, r) => {
  const { town } = host;
  const { hero } = v;
  const floor = v.shop === r[1] ? town.stands.unitOf(r[1], hero.x, hero.y) : null;
  if (!floor) return;
  if (r[0] === "door") town.opensRoom(v, floor, r[2], r[3]);
  else town.searchesRoom(v, floor, r[2]);
};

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
  door: hotelRoom,
  search: hotelRoom,
  holdup(host, v, r) {
    const { town } = host;
    const { hero } = v;
    const [, shop, stall] = r;
    const floor = v.shop === shop ? town.stands.unitOf(shop, hero.x, hero.y) : null;
    if (!floor || !town.holdups.begins(v, floor, stall)) return;
    town.events.push({ k: "holdup", by: v.id, shop, stall });
  },
  till(host, v, r) {
    const { town } = host;
    const got = town.holdups.ends(v, r[1] / 100);
    if (!got) return;
    const { key } = got.shop;
    host.robbed.push({ by: v, key, most: got.much >= tillOf(host.city, got.shop) / 2 });
    const { name } = got.shop.title;
    town.events.push({ k: "till", by: v.id, name, much: got.much });
  },
  leaves(host, v, r) {
    const { town } = host;
    const { hero } = v;
    const [, shop, door, who, trip, how] = r;
    // Only of a shop that they are in or look into.
    const unit = host.shopBy(hero, shop);
    const haste = HASTES[how];
    if (unit && haste) town.callers.leaves(v, unit, { door, who, trip, haste });
  },
} satisfies Partial<Handlers>;
