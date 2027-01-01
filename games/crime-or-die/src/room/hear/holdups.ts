/** Somebody points a gun at whoever stands behind a till, and lets go of it again. */
import { tillOf } from "../../play/holdups";
import type { Handlers } from "../handler";

export const HOLDUPS = {
  holdup(host, v, r) {
    const { town } = host;
    const { hero } = v;
    const [, shop, stall] = r;
    const floor = v.shop === shop ? town.stands.unitOf(shop, hero.x, hero.y) : null;
    if (!floor || !town.systems.holdups.begins(v, floor, stall)) return;
    town.events.push({ k: "holdup", by: v.id, shop, stall });
  },
  till(host, v, r) {
    const { town } = host;
    const got = town.systems.holdups.ends(v, r[1] / 100);
    if (!got) return;
    const { key } = got.shop;
    host.robbed.push({ by: v, key, most: got.much >= tillOf(host.city, got.shop) / 2 });
    const { name } = got.shop.title;
    town.events.push({ k: "till", by: v.id, name, much: got.much });
  },
} satisfies Partial<Handlers>;
