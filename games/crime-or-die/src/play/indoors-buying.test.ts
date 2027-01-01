/** What is for sale in a building and when, who pays for it and how much, and what they get. See `indoors.test.ts`. */
import { describe, expect, test, vi } from "vitest";
import { FLEET } from "../drive/vehicles";
import { ARMS } from "../people/arms";
import { mealOf } from "../people/health";
import { cartSize } from "../shops/carts";
import { across, BAYS } from "../shops/den";
import { levelsOf, roomOf } from "../shops/floors";
import type { Effect } from "../shops/kind";
import type { Rect } from "../shops/spots";
import type { Unit } from "../shops/unit";
import { OWN } from "../shops/wear";
import { LASTS, MOST } from "./drink";
import { noGarage, PLACES } from "./garage";
import { noOwn, noShared } from "./upgrades";
import { type Way, mid, must, payAt, ward, lies, indoorCity } from "./testindoors";


vi.setConfig({ testTimeout: 60_000 });

const { HERE, start, SHOPS, sells, sits, BUSY } = indoorCity();
type Me = ReturnType<typeof start>;

describe("what is for sale", () => {
  test("nothing, for who is not on their feet", () => {
    const t = start();
    const shop = sells("snack");
    t.goes(shop, payAt(shop));
    expect(t.me.offer()?.shop).toBe(shop.title.name);
    for (const [how, busy] of Object.entries(BUSY)) {
      const ends = busy(t);
      expect(t.me.offer(), how).toBeNull();
      ends();
    }
    const other = start();
    sits(other);
    other.goes(shop, payAt(shop));
    expect(other.me.offer(), "on a stool").toBeNull();
  });

  test("at every side of a food cart, and a bit further away nothing", () => {
    const { me, hero, town } = start();
    const at = must("cart", me.cartSpot("cart-hotdog"));
    Object.assign(hero, { x: at.x, y: at.y });
    me.near.look(hero.x, hero.y);
    const cart = must("cart", me.cart());
    const [long, wide] = cartSize(cart.vendor);
    const along = (a: number, b: number) => {
      Object.assign(hero, {
        x: cart.x + cart.dx * a - cart.dy * b,
        y: cart.y + cart.dy * a + cart.dx * b,
      });
      return me.cart() === cart;
    };
    for (const side of [-1, 1]) {
      expect(along(side * (long / 2 + 1.4), 0)).toBe(true);
      expect(along(side * (long / 2 + 1.6), 0)).toBe(false);
      expect(along(0, side * (wide / 2 + 1.4))).toBe(true);
      expect(along(0, side * (wide / 2 + 1.6))).toBe(false);
    }
    along(0, wide / 2 + 1);
    expect(me.place()?.name).toBe(cart.vendor.name);
    hero.swims = true;
    expect(me.cart()).toBeNull();
    hero.swims = false;
    hero.down = 1;
    expect(me.cart()).toBeNull();
    hero.down = 0;
    expect(me.cart()).toBe(cart);
    const { x, y } = hero;
    hero.car = town.free(must("car", FLEET[0]), [1, 2, 3], 0.4, x, y, 0);
    expect(me.cart(), "from a car").toBeNull();
    hero.car = null;
    me.goesInto(sells("snack"));
    Object.assign(hero, { x, y });
    expect(me.cart(), "from a shop").toBeNull();
    me.inside = null;
    must("ways to travel", me.travels).now = { kind: "ride" } as Way;
    expect(me.cart(), "from a tram").toBeNull();
  });

  test("at each place of the garage, by its number, and nobody gives back what they just bought", () => {
    const { me, town, goes } = start();
    const den = must("safehouse", me.dens[0]);
    /** `bought`: tonight, so they can still give it back. */
    const owned = (bought: boolean) => {
      const places = [...noGarage()];
      if (bought) places[1] = { name: "mulligan", colour: [1, 2, 3], stands: "in", paid: 2500 };
      town.garage = { places, day: false };
    };
    owned(false);
    for (const [k, bay] of BAYS.entries()) {
      goes(den, { a: across(den, 10), b: mid(bay).b });
      expect(me.offer()).toMatchObject({ shop: "Garage", slogan: `Place ${k + 1} of ${PLACES}` });
    }
    const back = () => {
      goes(den, { a: across(den, 10), b: mid(BAYS[1] as Rect).b });
      return me.offer()?.goods.find((g) => g.gives);
    };
    expect(back()).toBeUndefined();
    town.now += 10;
    owned(true);
    expect(back()?.soon, "right after it came").toBe(true);
    town.now += 1.1;
    expect(back()?.soon, "a moment later").toBeUndefined();
    // Sold, and another one comes: then it waits again.
    owned(false);
    expect(back()).toBeUndefined();
    town.now += 5;
    owned(true);
    expect(back()?.soon).toBe(true);
  });

  test("a till knows what they have on them", () => {
    const { me, town } = start();
    me.vitals.health = 61;
    const { gear } = me;
    const plain = { health: 61, armour: 0, gear, carry: town.carry, car: null, shoes: false };
    expect(me.buyer).toEqual(plain);
    const car = town.free(must("car", FLEET[0]), [1, 2, 3], 0.4, HERE.x + 5, HERE.y, 0);
    me.last = car;
    me.style.shoes = 1.12;
    expect(me.buyer).toEqual({ ...plain, car: car.vehicle.label, shoes: true });
    town.remove(car);
    expect(me.buyer.car, "it is gone").toBeNull();
  });
});

describe("buying", () => {
  test("in the colour they have on in a room, for on top and not for their legs", () => {
    const { me, goes } = start();
    me.colour = [9, 8, 7];
    for (const does of ["clothes", "trousers"] as const) {
      const shop = sells(does);
      goes(shop, payAt(shop));
      const n = must("offer", me.offer()).goods.findIndex((g) => g.does === does);
      expect(me.wears(3), "nothing picked").toBe(false);
      me.score = 5000;
      expect(me.buy(n)).toBe(true);
      expect(me.fitting?.own).toEqual(does === "clothes" ? [9, 8, 7] : OWN.legs);
      me.putsBack();
    }
  });

  test("another colour for a car, also when it is only sold in one", () => {
    const { me, town, goes } = start();
    const shop = sells("paint");
    const paints = (name: string) => {
      const vehicle = must(
        name,
        FLEET.find((v) => v.name === name),
      );
      const [first] = must("colour", vehicle.colours[0]);
      const car = town.free(vehicle, [...first], 0.4, HERE.x + 5, HERE.y, 0);
      me.last = car;
      me.score = 5000;
      goes(shop, payAt(shop));
      const n = must("offer", me.offer()).goods.findIndex((g) => g.does === "paint");
      expect(me.buy(n)).toBe(true);
      const { colour } = car;
      town.remove(car);
      return { colour, first, sold: vehicle.colours.map(([c]) => c.join()) };
    };
    const many = must(
      "car",
      FLEET.find((v) => v.colours.length > 2),
    ).name;
    const { colour, first, sold } = paints(many);
    expect(sold).toContain(colour.join());
    expect(colour).not.toEqual(first);
    // Which one: by the clock, and each of the others can come out.
    const others = sold.filter((c) => c !== first.join());
    const came = Array.from({ length: 24 }, (_, k) => {
      town.now = k * 1.3;
      const roll = Math.sin(town.now * 53.3) * 0.5 + 0.5;
      const own = paints(many).colour.join();
      expect(own).toBe(others[Math.floor(roll * others.length * 0.999)]);
      return own;
    });
    expect(new Set(came).size).toBeGreaterThan(1);
    const one = must(
      "car",
      FLEET.find((v) => v.colours.length === 1),
    ).name;
    for (const now of [3, 40, 77]) {
      town.now = now;
      const [r, g, b] = paints(one).colour;
      const roll = Math.sin(now * 53.3) * 0.5 + 0.5;
      expect([r, g, b]).toEqual([120, 60 + roll * 120, 200]);
    }
  });

  test("a bed costs nothing when all of them are taken", () => {
    const { me, goes } = start();
    const { floor, beds } = ward(me);
    const at = must(
      "bed",
      beds.find((b) => b.mends),
    );
    const inside = goes(floor, at.outs[0]);
    me.vitals.health = 20;
    me.score = 500;
    me.friends = beds.map((b, k) => lies(inside, b, k));
    expect(me.offer()?.goods[0]?.does).toBe("patch");
    expect(me.buy(0)).toBe(false);
    expect(me.score).toBe(500);
    expect(me.inBed).toBeNull();
    // A friend in another building does not take a bed.
    me.friends = me.friends.map((f) => ({ ...f, shop: inside.id + 1 }));
    expect(me.buy(0)).toBe(true);
    expect(me.score).toBeLessThan(500);
  });
});

describe("who pays, and how much", () => {
  /** Every way that money goes: out of their own pocket, and what the town hears. */
  function purse(t: Me) {
    const pays = vi.spyOn(t.town, "pay");
    const spends = vi.spyOn(t.town, "spends").mockImplementation(() => {});
    return { pays, spends };
  }
  const indexOf = ({ me }: Me, does: Effect) =>
    must("offer", me.offer()).goods.findIndex((g) => g.does === does);

  test("their own pocket on the street, once and exactly the price", () => {
    const t = start();
    const { me, goes } = t;
    const { pays, spends } = purse(t);
    const shop = sells("snack");
    goes(shop, payAt(shop));
    const n = indexOf(t, "snack");
    const { price } = must("goods", me.offer()?.goods[n]);
    me.score = price;
    expect(me.buy(99), "there is no such thing").toBe(false);
    expect(me.score).toBe(price);
    expect(me.buy(n)).toBe(true);
    expect(me.score).toBe(0);
    expect(pays.mock.calls).toEqual([[price]]);
    expect(me.buy(n), "nothing left").toBe(false);
    expect(me.score).toBe(0);
    expect(spends).not.toHaveBeenCalled();
  });

  test("the wallet of the team in a safehouse, and never their own", () => {
    const t = start();
    const { me, town, goes } = t;
    const { pays, spends } = purse(t);
    const den = must("safehouse", me.dens[0]);
    const guns = must("guns", roomOf(den).tills[1]);
    goes(den, guns.pay);
    town.wallet = 600;
    me.score = 7;
    const n = indexOf(t, "fireworks");
    expect(me.offer()?.goods[n]?.price).toBe(600);
    expect(me.buy(n)).toBe(true);
    expect(spends.mock.calls).toEqual([[600]]);
    expect(pays).not.toHaveBeenCalled();
    expect(me.score).toBe(7);
    // More than the team has, however much is in their own pocket.
    me.score = 100_000;
    expect(me.buy(indexOf(t, "minigun"))).toBe(false);
    expect(spends).toHaveBeenCalledTimes(1);
    expect(me.score).toBe(100_000);
    // On the street the team pays nothing.
    const shop = sells("snack");
    goes(shop, payAt(shop));
    expect(me.funds).toBe(100_000);
    expect(me.buy(indexOf(t, "snack"))).toBe(true);
    expect(spends).toHaveBeenCalledTimes(1);
    expect(me.score).toBeLessThan(100_000);
  });

  test("a better vest is theirs, a better garage is of the team, and in a room the owner's device says so", () => {
    const t = start();
    const { me, town, goes } = t;
    const den = must("safehouse", me.dens[0]);
    goes(den, payAt(den));
    town.shared = noShared();
    const nth = (id: string) => must("offer", me.offer()).goods.findIndex((g) => g.up?.id === id);
    me.score = 1_000_000;
    expect(me.buy(nth("vest"))).toBe(true);
    expect(me.ups).toEqual({ ...noOwn(), vest: 1 });
    const { score } = me;
    expect(score).toBeLessThan(1_000_000);
    town.now += 10;
    // Of the team: they pay, and what is theirs stays as it was.
    expect(me.buy(nth("cars"))).toBe(true);
    expect(me.score).toBeLessThan(score);
    expect(me.ups).toEqual({ ...noOwn(), vest: 1 });
    // The device of the owner has the last word: here nothing changes yet, and nobody pays.
    town.now += 10;
    const asks = vi.spyOn(town, "betters").mockReturnValue(true);
    const before = me.score;
    expect(me.buy(nth("body"))).toBe(true);
    expect(asks).toHaveBeenLastCalledWith("body", 1);
    expect(me.score).toBe(before);
    expect(me.ups).toEqual({ ...noOwn(), vest: 1 });
  });

  test("nothing for what they take out of a rack, and the police in there see that", () => {
    const t = start();
    const { me, goes } = t;
    const offends = vi.spyOn(me, "offends").mockImplementation(() => {});
    const station = must("police station", me.stations[0]);
    const floors = levelsOf(must("floors", station.mall));
    const isGun = ({ goods }: Unit["kind"]) => goods.some((g) => g.does === "pistol");
    const [floor, rack] = must(
      "rack with guns",
      floors
        .flatMap((u) => (roomOf(u).halls?.racks ?? []).map((r) => [u, r] as const))
        .find(([, r]) => isGun(r.unit.kind)),
    );
    const inside = goes(floor, { a: (rack.rect.a0 + rack.rect.a1) / 2, b: rack.rect.b0 - 0.5 });
    me.score = 50;
    const n = indexOf(t, "pistol");
    expect(me.offer()?.goods[n]?.price).toBe(0);
    expect(me.buy(n)).toBe(true);
    expect(me.has("pistol")).toBe(true);
    expect(me.score).toBe(50);
    expect(offends.mock.calls).toEqual([[inside, null]]);
    // At a till nobody minds.
    const shop = sells("snack");
    goes(shop, payAt(shop));
    expect(me.buy(indexOf(t, "snack"))).toBe(true);
    expect(offends).toHaveBeenCalledTimes(1);
  });

  test("nothing for a colour that is not there, and what they picked is only at that till", () => {
    const t = start();
    const { me, goes } = t;
    const shop = sells("clothes");
    goes(shop, payAt(shop));
    const n = indexOf(t, "clothes");
    me.score = 5000;
    expect(me.buy(n)).toBe(true);
    expect(me.fitting).not.toBeNull();
    expect(me.wears(99), "no such colour").toBe(false);
    expect(me.fitting?.name, "still picking").toBe(me.offer()?.goods[n]?.name);
    // Another shop has something else to wear at the same place of its list.
    const other = must(
      "other shop with clothes",
      SHOPS.find((u) => {
        const g = u.kind.goods[n];
        const isWorn = g?.does === "clothes" || g?.does === "trousers";
        return isWorn && g.name !== shop.kind.goods[n]?.name && roomOf(u).tills.length > 0;
      }),
    );
    goes(other, payAt(other));
    expect(me.fitting).toBeNull();
    goes(shop, payAt(shop));
    expect(me.fitting, "and it is forgotten").toBeNull();
    expect(me.score).toBe(5000);
  });

  test("a first aid kit does more than a meal of the same price", () => {
    const t = start();
    const { me, goes } = t;
    const kits = SHOPS.filter((u) => roomOf(u).tills.length > 0).flatMap((u) =>
      u.kind.goods.filter((g) => g.does === "cure").map((g) => ({ u, name: g.name })),
    );
    const seen = new Set<number>();
    for (const { u, name } of kits) {
      goes(u, payAt(u));
      const { goods } = must("offer", me.offer());
      const n = goods.findIndex((g) => g.name === name);
      const { price } = must(name, goods[n]);
      if (seen.has(price)) continue;
      seen.add(price);
      me.score = 1000;
      me.vitals.health = 5;
      expect(me.buy(n), name).toBe(true);
      expect(me.score, name).toBe(1000 - price);
      expect(me.vitals.health, `${name} of $${price}`).toBeCloseTo(
        Math.min(100, 5 + 30 + price * 1.5),
      );
    }
    // From $50 on somebody who nearly died is whole again. A meal stops at 60.
    expect(Math.max(...seen)).toBeGreaterThan(50);
  });

  test("who has a big gun pays for what goes in it, and not for the gun again", () => {
    const { me, goes } = start();
    const den = must("safehouse", me.dens[0]);
    goes(den, must("guns", roomOf(den).tills[1]).pay);
    const at = (n: number) => must("goods", me.offer()?.goods[n]);
    const seen: string[] = [];
    for (const [n, gun] of must("offer", me.offer()).goods.entries()) {
      const again = ARMS.find((a) => a.id === gun.does)?.gun?.again;
      if (!again) continue;
      me.score = 100_000;
      expect(me.buy(n), gun.name).toBe(true);
      expect(me.score, gun.name).toBe(100_000 - gun.price);
      expect(at(n), gun.name).toMatchObject({ ...again, does: gun.does });
      expect(again.price, gun.name).toBeLessThan(gun.price);
      me.score = 100_000;
      const isTheirs = me.buy(n);
      expect(me.score, `more for the ${gun.name}`).toBe(100_000 - (isTheirs ? again.price : 0));
      seen.push(`${gun.name} ${gun.price}, then ${at(n).price}`);
    }
    expect(seen).toContain("Flamethrower 1800, then 80");
    expect(seen.length).toBeGreaterThan(3);
  });

  test("the bank takes whole dollars, and the cents stay in their pocket", () => {
    const { me, town, hero, goes } = start();
    const { banks } = town.systems;
    banks.open = true;
    const hands = vi.spyOn(banks, "deposit").mockImplementation(() => {});
    const flash = vi.spyOn(town, "flash").mockImplementation(() => {});
    const bank = must("bank", me.banks[0]);
    goes(bank, payAt(bank));
    me.score = 300.4;
    expect(me.deposit()).toBe(true);
    expect(me.score).toBeCloseTo(0.4);
    expect(hands).toHaveBeenCalledTimes(1);
    expect(flash.mock.calls).toEqual([["money", hero.x, hero.y, 300]]);
    // Less than a dollar is nothing to hand over.
    expect(me.deposit()).toBe(false);
    expect(me.score).toBeCloseTo(0.4);
    expect(hands).toHaveBeenCalledTimes(1);
  });

  test("a repair kit without a car mends nothing", () => {
    const t = start();
    const { me, town, goes } = t;
    const mends = vi.spyOn(town, "mend");
    const shop = sells("repair");
    goes(shop, payAt(shop));
    me.score = 1000;
    expect(me.buy(indexOf(t, "repair"))).toBe(true);
    expect(mends).not.toHaveBeenCalled();
    const car = town.free(must("car", FLEET[0]), [1, 2, 3], 0.4, HERE.x + 5, HERE.y, 0);
    me.last = car;
    expect(me.buy(indexOf(t, "repair"))).toBe(true);
    expect(mends.mock.calls).toEqual([[car]]);
  });
});

describe("what they bought", () => {
  /** Somebody who buys that at the first till that has it, and what the town hears of it. */
  function buyer() {
    const t = start();
    const { me, town, goes } = t;
    const dress = vi.spyOn(town, "dress").mockImplementation(() => {});
    const respray = vi.spyOn(town, "respray").mockImplementation(() => {});
    const flash = vi.spyOn(town, "flash").mockImplementation(() => {});
    const topples = vi.spyOn(me, "topples").mockImplementation(() => {});
    const buys = (does: Effect, shade?: number) => {
      const shop = sells(does);
      goes(shop, payAt(shop));
      const { goods } = must("offer", me.offer());
      const n = goods.findIndex((g) => g.does === does);
      const { name, price } = must(does, goods[n]);
      expect(price, name).toBeGreaterThan(0);
      me.score = 5000;
      for (const spy of [dress, respray, flash, topples]) spy.mockClear();
      const isTheirs = me.buy(n, shade);
      return { isTheirs, name, price, paid: 5000 - me.score };
    };
    return { ...t, buys, dress, respray, flash, topples };
  }

  test("other hair, by the clock, and everybody sees it", () => {
    const { me, town, hero, buys, dress, flash } = buyer();
    town.now = 7;
    const { isTheirs, paid, price } = buys("hair");
    expect([isTheirs, paid]).toEqual([true, price]);
    const roll = (k: number) => Math.floor((Math.sin(7 * 91.7 + k * 12.9) * 0.5 + 0.5) * 215) + 30;
    const hair = [roll(4), roll(5), roll(6)];
    expect(me.style.hair).toEqual(hair);
    expect(dress.mock.calls).toEqual([[me.style.top, hair, me.style.legs]]);
    expect(flash.mock.calls).toEqual([["money", hero.x, hero.y]]);
    expect(me.bag).toEqual([]);
  });

  test("shoes, a coffee of a minute, a vest and something for in their bag", () => {
    const { me, town, buys, dress } = buyer();
    town.now = 20;
    expect(buys("shoes").isTheirs).toBe(true);
    expect(me.style.shoes).toBe(1.12);
    expect(buys("coffee").isTheirs).toBe(true);
    expect(me.style.awake).toBe(80);
    expect(me.vitals.armour).toBe(0);
    expect(buys("vest").isTheirs).toBe(true);
    expect(me.vitals.armour).toBe(100);
    expect(me.bag).toEqual([]);
    const { name, paid, price } = buys("bag");
    expect(me.bag).toEqual([name]);
    expect(paid).toBe(price);
    expect(dress, "they look the same").not.toHaveBeenCalled();
  });

  test("a drink helps a bit, and with one too many they fall over", () => {
    const { me, town, buys, topples } = buyer();
    town.now = 20;
    me.vitals.health = 10;
    const { price } = buys("booze");
    expect(me.vitals.health).toBe(10 + mealOf(price));
    expect(me.style.sober).toBe(20 + LASTS);
    const fell = [topples.mock.calls.length];
    for (let k = 0; k < 3; k++) {
      buys("booze");
      fell.push(topples.mock.calls.length);
    }
    expect(fell).toEqual([0, 0, 0, 1]);
    expect(me.style.sober).toBe(20 + MOST * LASTS);
  });

  test("clothes in the colour they pick, and another colour after that", () => {
    const { me, goes, buys, dress } = buyer();
    const grey = [142, 142, 154];
    expect(buys("clothes", 2)).toMatchObject({ isTheirs: true });
    expect(me.style.top).toEqual(grey);
    expect(dress.mock.calls).toEqual([[grey, me.style.hair, me.style.legs]]);
    // First they pick, and that costs nothing yet.
    expect(buys("clothes")).toMatchObject({ isTheirs: true, paid: 0 });
    expect(dress).not.toHaveBeenCalled();
    expect(me.fitting?.now).toBe(2);
    expect(me.wears(2), "they have that on").toBe(false);
    expect(me.wears(3)).toBe(true);
    expect(me.style.top).toEqual([44, 40, 46]);
    expect(me.score).toBeLessThan(5000);
    expect(me.fitting, "they are done").toBeNull();
    // Their own again.
    buys("clothes");
    expect(me.wears(0)).toBe(true);
    expect(me.style.top).toBeNull();
    // Whoever walks away from the till takes nothing.
    buys("clothes");
    goes(sells("clothes"), { a: 1, b: 1 });
    expect(me.wears(3)).toBe(false);
    expect(me.fitting).toBeNull();
    expect(me.score).toBe(5000);
  });

  test("nothing, and they keep their money, without a car to paint or a gun for the bullets", () => {
    const { buys, respray } = buyer();
    for (const does of ["paint", "plates", "bullets"] as const) {
      expect(buys(does), does).toMatchObject({ isTheirs: false, paid: 0 });
    }
    expect(respray).not.toHaveBeenCalled();
  });

  test("other plates for their car, that keeps its colour, and only for that", () => {
    const { me, town, buys, respray } = buyer();
    const car = town.free(must("car", FLEET[0]), [1, 2, 3], 0.4, HERE.x + 5, HERE.y, 0);
    me.last = car;
    const { isTheirs, paid, price } = buys("plates");
    expect([isTheirs, paid]).toEqual([true, price]);
    expect(respray.mock.calls).toEqual([[car, [1, 2, 3]]]);
    buys("snack");
    expect(respray).not.toHaveBeenCalled();
  });

  test("a car for the garage, that the town pays for", () => {
    const { me, town, goes } = buyer();
    const deals = vi.spyOn(town, "deals").mockImplementation(() => {});
    town.garage = { places: noGarage(), day: false };
    const den = must("safehouse", me.dens[0]);
    goes(den, { a: across(den, 10), b: mid(must("place", BAYS[2])).b });
    me.score = 1_000_000;
    expect(me.buy(1)).toBe(true);
    expect(deals.mock.calls).toEqual([[2, { what: "buy", stock: 1 }]]);
    expect(me.score).toBe(1_000_000);
  });
});
