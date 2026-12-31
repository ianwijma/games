/** Blows, shots and fire: on people, on cars, on each other and on whoever is in a shop. */
import { ARMS_INSIDE, armOf, NONE } from "../../people/arms";
import { isTank } from "../../play/army";
import { carOf } from "../../play/guest";
import type { Line } from "../../play/seats";
import type { Handlers } from "../handler";

export const FIGHT = {
  punch(host, v, r) {
    const { town } = host;
    const { hero } = v;
    const w = host.walker(v, r[1]);
    if (!w || Math.hypot(w.x - hero.x, w.y - hero.y) > host.reachOf(v)) return;
    town.punch(w, r[2], r[3], r[4], v, r[5]);
  },
  dent(host, v, r) {
    const { town } = host;
    const car = host.find(v, r[1]);
    if (car) town.dent(car, r[2], r[3], r[4], v);
  },
  seat(host, v, r) {
    const { town } = host;
    const car = host.find(v, r[1]);
    // Only with something that shoots bullets in their hands.
    if (!car || armOf(v.pose?.arm ?? 0).gun?.shot !== "bullets") return;
    const [, , all] = r;
    const lines = Array.from({ length: all.length / 3 }, (_, k): Line => {
      const [a = 0, b = 0, way = 0] = all.slice(k * 3, k * 3 + 3);
      return { a, b, way };
    });
    town.shootsInto(car, lines, v);
  },
  air(host, v, r) {
    const { town } = host;
    const { hero } = v;
    const { flying } = town;
    if (!flying || Math.hypot(flying.x - hero.x, flying.y - hero.y) > host.reachOf(v)) return;
    town.hitAir(r[1], v);
  },
  strike(host, v, r) {
    const { town } = host;
    const [, to, much, vx, vy] = r;
    const o = host.guests.get(to);
    if (!o || o === v || !town.friendlyFire || !host.isInReach(v, o)) return;
    town.events.push({ k: "blow", to, by: v.id, much, vx, vy, how: "friend" });
    town.flash("shout", o.hero.x, o.hero.y);
  },
  scald(host, v, r) {
    const { town } = host;
    const [, to, much] = r;
    const o = host.guests.get(to);
    if (!o || o === v || !town.friendlyFire || !host.isInReach(v, o)) return;
    town.events.push({ k: "burn", to, by: v.id, much });
  },
  launch(host, v, r) {
    const { town } = host;
    const { hero } = v;
    const [, arm, x, y, h, dir, far] = r;
    const own = armOf(arm);
    // Only what they have, from where they are, and no further than it goes.
    if (own.mounted ? !isTank(hero.car) : (v.gear[arm] ?? NONE) < 0) return;
    // Out of a shop it begins at the window.
    const out = host.isOut(v, x, y);
    const begun = Math.hypot(x - hero.x, y - hero.y);
    if (begun > (out ? own.reach : host.armOf(v))) return;
    const from = { x, y, h, dir };
    const car = carOf(hero);
    const goes = Math.min(far, own.reach - (out ? begun : 0) + (car ? car.long / 2 : 0));
    town.launch(v, arm, from, goes, out);
    const what = { arm, far: goes, shop: out ? 0 : v.shop, car: car?.id ?? 0 };
    town.events.push({ k: "shell", by: v.id, ...what, ...from });
  },
  inside(host, v, r) {
    const { town } = host;
    const { hero } = v;
    const [, shop, n, much, vx, vy, hurts, burns, who] = r;
    // Who is there only the pages know, but it has to be the shop they are in.
    if (!ARMS_INSIDE || shop === 0) return;
    // Or one close by: whoever is outside, or in there in a car, reaches them too, through a window or a door.
    if (shop !== v.shop && (v.shop !== 0 || !host.shopBy(hero, shop))) return;
    const { down, again } = town.tally(shop, n, much, v, { who, hurts });
    const shove = { vx, vy, hurts: hurts || again, burns };
    town.events.push({ k: "inside", by: v.id, shop, n, down, ...shove });
  },
  torch(host, v, r) {
    const { town } = host;
    const { hero } = v;
    const w = host.walker(v, r[1]);
    if (!w || Math.hypot(w.x - hero.x, w.y - hero.y) > host.reachOf(v)) return;
    town.torch(w, r[2], r[3], v);
  },
  light(host, v, r) {
    const { town } = host;
    const k = v.near.kerbs.find((o) => o.key === r[1] && o.what === "tree");
    if (k) town.light(k);
  },
  kindle(host, v, r) {
    const { town } = host;
    const { hero } = v;
    const [, x, y] = r;
    if (armOf(v.pose?.arm ?? 0).gun?.shot !== "flame") return;
    if (Math.hypot(x - hero.x, y - hero.y) > host.reachOf(v)) return;
    town.kindles(x, y, hero.h, host.isOut(v, x, y) ? 0 : v.shop, v);
  },
} satisfies Partial<Handlers>;
