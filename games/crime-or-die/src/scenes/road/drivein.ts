/**
 * Driving into buildings: a guest drives through the front of a shop and over somebody in there, gets out between the pieces and
 * back in. A friend looks in from the street, and then comes through what is left of the front with a lorry, into the guest.
 */
import { EMPTY, PLAIN, type Scene } from "../kit";
import { goes, must, takes } from "./moves";

export const DRIVEIN: Scene = {
  name: "road/drivein",
  players: 2,
  world: { ...PLAIN, ...EMPTY },
  from: (city, { freeShops, outside }) => {
    const [shop] = freeShops(city, 1);
    if (!shop) throw new Error("No shop with room before it");
    return outside(shop, 7);
  },
  play(on, { freeShops, inUnit, outside, speedOf }) {
    const shop = must("shop with room before it", freeShops(on.city, 1)[0]);
    const { town } = on;
    const [me, friend] = [on.me(1), on.me(0)];
    const { x, y, dir } = outside(shop, 7);
    const car = on.car("merrow", x, y, dir);
    const aside = outside(shop, 3, shop.wide + 2);
    on.put(0, aside.x, aside.y);
    const own = takes(on, 1, car);
    // Slowly it only bumps against the front.
    const close = outside(shop, 4.5);
    goes(own, close.x, close.y, dir, 5);
    on.run(0.7);
    on.sure("the front stops the car", inUnit(shop, own.x, own.y).b < 0);
    on.sure("and the shop is still shut", !town.stands.isOpen(shop));
    // Somebody who works there stands right behind the front, on both pages.
    const inThere = (n: number) => on.me(n).shops.get(shop.key)?.people[0];
    for (const n of [0, 1]) {
      const place = { a: shop.wide / 2, b: 2.2, wait: 99, path: [], post: null };
      Object.assign(inThere(n) ?? {}, place);
    }
    const money = on.guest(1).money;
    goes(own, x, y, dir, 15);
    on.wish(1, { gas: 0.4 });
    on.until("the car is in the shop", 2, () => inUnit(shop, own.x, own.y).b > 1.5);
    on.wish(1, { hand: true });
    on.run(0.8);
    on.sure("the shop is open for everybody", town.stands.isOpen(shop));
    on.sure(
      "somebody in there is down on both pages",
      [0, 1].every((n) => (inThere(n)?.down ?? 0) > 0),
    );
    on.sure("the friend looks into it from the street", friend.hole?.unit.key === shop.key);
    on.sure("it costs the car something", car.damage > 0 && car.damage < 100);

    // Out of the car, between what is left of it, and back in.
    on.until("the car stands still", 2, () => speedOf(own) < 0.5);
    on.wish(1);
    on.does(1, "Get out");
    on.run(0.4);
    on.sure("they stand in the shop", me.inside?.unit.key === shop.key);
    on.sure("the town knows that", on.guest(1).shop === me.shop && me.shop !== 0);
    on.does(1, "Steal Merrow");
    on.run(0.2);

    // The friend with a lorry: heavy, so half the speed is enough. And the guest pushes on, against what stands in there.
    const lorry = on.car("goliard", aside.x, aside.y, dir);
    const theirs = takes(on, 0, lorry);
    const left = outside(shop, 7, shop.wide - 2);
    goes(theirs, left.x, left.y, dir, 7);
    on.wish(0, { gas: 1 });
    on.wish(1, { gas: 1 });
    const before = town.stands.taken.size;
    on.until("the lorry is in too", 3, () => inUnit(shop, theirs.x, theirs.y).b > -1);
    on.run(0.6);
    on.sure("more of it is broken", town.stands.taken.size > before);
    on.wish(0, { hand: true });
    on.wish(1, { brake: 1 });
    on.run(0.8);
    on.sure("that pays", on.guest(1).money > money);
  },
};
