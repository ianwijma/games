/**
 * People in shops, and a hold-up. A guest walks in, buys something, and points a gun at whoever stands behind the till. A friend in
 * there makes it faster. Then a shot, and everybody runs.
 */
import type { City } from "../door";
import type { Door, Scene } from "../kit";
import { first, QUIET, stands } from "./ways";

const shopIn = (city: City, { freeShops, hasTill, roomOf }: Door) =>
  first("shop with a till", freeShops(city, 12), (u) => {
    const { tills } = roomOf(u);
    return hasTill(u, u) && tills.length > 0 && u.kind.goods.some((g) => g.does === "snack");
  });

export const HOLDUP: Scene = {
  name: "indoors/holdup",
  players: 2,
  world: QUIET,
  from: (city, door) => door.outside(shopIn(city, door), 2.5),
  play(on, door) {
    const shop = shopIn(on.city, door);
    const { dir } = door.outside(shop, 1);
    on.room.live.police = "normal";
    // Through the door, on their own feet.
    on.put(1, ...door.onMapOf(shop, door.roomOf(shop).door, -1.2));
    on.wish(1, { toward: dir, push: 1 });
    on.until("the guest in the shop", 2, () => on.guest(1).shop !== 0);
    on.wish(1);
    const [till] = door.roomOf(shop).tills;
    if (!till) return on.sure("a till", false);
    const inside = stands(on, door, 1, shop, till.pay);
    const buys =
      on
        .me(1)
        .offer()
        ?.goods.findIndex((g) => g.does === "snack") ?? -1;
    on.sure("the guest buys something to eat", on.me(1).buy(buys));
    stands(on, door, 0, shop, { a: till.pay.a, b: till.pay.b + 1.2 });
    on.me(1).fight.give("pistol");
    on.run(0.4);
    on.sure("they paid", on.guest(1).money < 250);
    const { money } = on.guest(1);
    on.wish(1, { help: true });
    on.until("a till that is empty", 6, () => on.guest(1).money > money);
    on.wish(1);
    on.sure("a shop that is closed", door.isShut(on.town.stands.taken, shop, shop));
    // Somebody who came to buy something.
    const n = inside.people.findIndex((p) => !p.staff && !p.gone && p.down === 0);
    const who = inside.people[n];
    on.sure("a customer", who !== undefined);
    if (!who) return;
    const [x, y] = inside.toMap(who.a, who.b);
    const { hero } = on.me(1);
    on.wish(1, { fire: true, aim: Math.atan2(y - hero.y, x - hero.x) });
    on.run(0.3);
    on.wish(1);
    on.run(1.2);
    on.sure(
      "somebody runs",
      inside.people.some((p) => p.rush > 0 || p.gone || p.down > 0),
    );
    on.sure("somebody called the police", door.isSought(on.town, on.guest(1)));
  },
};
