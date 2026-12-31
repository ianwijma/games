/**
 * One of everything. A guest goes from till to till: clothes in a colour that they pick, food and drinks, something for the car that they
 * left outside, a gun with bullets, a free sample, a food cart and a stall in a station. The drinks come last, because after a few of
 * those they fall over.
 */
import type { City, Unit } from "../door";
import type { Door, Scene, Stage } from "../kit";
import { first, QUIET, shopsOf, stands } from "./ways";

type Goods = Unit["kind"]["goods"][number];

/** The first shop with a till that sells such a thing. */
const sells = (on: Stage, door: Door, what: string, fits: (g: Goods) => boolean): Unit =>
  first(`shop with ${what}`, shopsOf(on.city, door), (u) => {
    return !u.mall && door.roomOf(u).tills.length > 0 && u.kind.goods.some(fits);
  });
/** Before the door of a shop, until it is furnished. */
function comesTo(on: Stage, door: Door, n: number, shop: Unit) {
  on.put(n, ...door.onMapOf(shop, door.roomOf(shop).door, -1.5));
  on.until(`${shop.title.name} is ready`, 1, () => on.me(n).shops.has(shop.key));
}
/** In the middle of a floor before a kiosk of a station. */
function stallIn(city: City) {
  for (const [island, { transit }] of city.islands.entries()) {
    for (const s of transit.stations) {
      for (const { kind, a, b, z } of s.things) {
        if (kind !== "kiosk") continue;
        const at = { a: (a[0] + a[1]) / 2, b: b[1] + 0.8 };
        const floor = s.floors.find((f) => {
          const holds = f.a[0] <= at.a && f.a[1] >= at.a && f.b[0] <= at.b && f.b[1] >= at.b;
          return Math.abs(f.z - z) < 0.4 && holds;
        });
        if (floor?.kind === "platform" || floor?.kind === "hall") {
          return { island, station: s, at, kind: floor.kind };
        }
      }
    }
  }
  throw new Error("There is no kiosk");
}

export const SHOPPING: Scene = {
  name: "indoors/shopping",
  players: 2,
  world: QUIET,
  play(on, door) {
    const me = on.me(1);
    const { x, y } = on.spot;
    on.guest(1).earned(5000);
    on.until("the guest has the cash", 1, () => me.score > 5000);
    me.vitals.health = 35;

    /** To a till that sells such a thing. Gives its place in the list. */
    const finds = (what: string, fits: (g: Goods) => boolean) => {
      const shop = sells(on, door, what, fits);
      comesTo(on, door, 1, shop);
      const [till] = door.roomOf(shop).tills;
      if (till) stands(on, door, 1, shop, till.pay);
      on.run(0.05);
      return me.offer()?.goods.findIndex((g) => fits(g)) ?? -1;
    };
    const buys = (what: string, fits: (g: Goods) => boolean) => {
      const n = finds(what, fits);
      on.sure(`they buy ${what}`, me.buy(n));
      on.run(0.05);
      return n;
    };
    const does = (what: string) => (g: Goods) => g.does === what;

    // First they pick a colour, and only when they took one they paid.
    const { score } = me;
    buys("clothes", does("clothes"));
    on.sure("a colour to pick, and nothing paid", me.fitting !== null && me.score === score);
    me.putsBack();
    on.sure("they put it back", me.fitting === null && !me.wears(3));
    const shirt = buys("clothes", does("clothes"));
    on.sure("in the third colour", me.wears(3) && me.score < score);
    on.run(0.05);
    // And again, but now they walk away with it.
    on.sure("another one", me.buy(shirt));
    me.send({ x, y });
    on.sure("not from the street", me.fitting === null);
    buys("trousers", does("trousers"));
    on.sure("in another colour", me.wears(5));

    for (const what of ["shoes", "hair", "coffee", "snack", "cure", "vest", "bag"]) {
      buys(what, does(what));
    }
    on.sure("they feel better", me.vitals.health > 35 && me.vitals.armour > 0);
    on.sure("and carry something", me.bag.length > 0);

    // For a car that is not there nobody pays.
    on.sure("no paint without a car", !me.buy(finds("paint", does("paint"))));
    /** They come in a car, leave it before the shop that sells this, and buy it. Gives how the car is a moment later. */
    const drivesTo = (what: string, fits: (g: Goods) => boolean) => {
      // It stands along the front, and they are between the two. On the other side a parked car could be closer.
      const shop = sells(on, door, what, fits);
      const at = door.outside(shop, 2.4);
      const own = on.car("merrow", at.x, at.y, at.dir + Math.PI / 2);
      own.damage = 30;
      const side = door.outside(shop, 0.8);
      on.put(1, side.x, side.y);
      on.until("their page knows it", 1, () => me.town.loose.some((c) => c.id === own.id));
      on.does(1, `Steal ${own.vehicle.label}`);
      on.run(0.1);
      on.sure("out of the car", me.use());
      on.run(0.1);
      const was = own.colour.join();
      buys(what, fits);
      on.run(0.2);
      const is = { damage: own.damage, isOther: own.colour.join() !== was };
      // Out of the way of the next one, that gets its number. So every page has to know first that it is gone.
      on.town.remove(own);
      on.until("no car there any more", 1, () => !me.town.loose.some((c) => c.id === own.id));
      return is;
    };
    on.sure("as good as new", drivesTo("repair", does("repair")).damage === 0);
    on.sure("another colour", drivesTo("paint", does("paint")).isOther);
    const isPlate = (g: Goods) => g.name.startsWith("Number plates");
    on.sure("only other plates", !drivesTo("number plates", isPlate).isOther);

    // Bullets only for who has something to put them in. And nobody buys a gun twice, only what goes in it.
    on.sure("no bullets without a gun", !me.buy(finds("bullets", does("bullets"))));
    const pistol = buys("a pistol", does("pistol"));
    on.sure("one is enough", me.offer()?.goods[pistol]?.theirs === true && !me.buy(pistol));
    buys("bullets", does("bullets"));
    const crackers = buys("fireworks", does("fireworks"));
    on.sure("now only what goes in it", me.offer()?.goods[crackers]?.name === "10 fireworks");
    on.sure("more of those", me.buy(crackers));

    // For nothing, from somebody who hands them out. A second one they do not get.
    const club = first("warehouse club", shopsOf(on.city, door), (u) => {
      return u.kind.samples !== undefined;
    });
    comesTo(on, door, 1, club);
    const table = first("stand", door.roomOf(club).things, (t) => t.thing === "samples");
    const [a, b] = [(table.a0 + table.a1) / 2, (table.b0 + table.b1) / 2];
    const spots = [
      ...[
        { a, b: table.b0 - 0.6 },
        { a: table.a1 + 0.6, b },
      ],
      ...[
        { a, b: table.b1 + 0.6 },
        { a: table.a0 - 0.6, b },
      ],
    ];
    const isBite = () => me.offer()?.shop === "Free samples";
    const spot = spots.find((s) => {
      stands(on, door, 1, club, s);
      return isBite();
    });
    on.sure("a free sample", spot !== undefined && me.buy(0));
    on.run(0.05);
    on.sure("and not another one", me.offer()?.goods[0]?.soon === true && !me.buy(0));

    // Outside: a food cart, and a stall in a station.
    on.sure("a food cart", door.SENDS.cart(me));
    on.run(0.05);
    on.sure("something from the cart", me.buy(0));
    on.run(0.05);
    const { island, station, at, kind } = stallIn(on.city);
    door.onPlatform(me, island, station, at.a, at.b, kind);
    on.run(0.05);
    on.sure("something from a stall", me.buy(0));
    on.run(0.05);

    // A bit of drink heals a bit as well. One too many, and they lie on the floor.
    if (me.travels) me.travels.now = null;
    const beer = buys("beer", (g) => /^(Beer|Longneck|Wine|House red)/.test(g.name));
    for (let k = 0; k < 5 && me.hero.down <= 0; k++) {
      me.buy(beer);
      on.run(0.2);
    }
    on.sure("they fell over", me.hero.down > 0);
    on.run(0.5);
  },
};
