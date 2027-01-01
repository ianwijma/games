/** On a stool, in a casino, and at a till that changes while they stand there. See `indoors.test.ts`. */
import { describe, expect, test, vi } from "vitest";
import { placesOf } from "../casino/seats";
import { STEP } from "../drive/car";
import { ARMS } from "../people/arms";
import { across, BAYS, GO } from "../shops/den";
import { levelsOf, roomOf } from "../shops/floors";
import type { Effect } from "../shops/kind";
import { stuffKey } from "../shops/pieces";
import { inUnit } from "../shops/units";
import { isWeapon } from "./findable";
import { noGarage } from "./garage";
import { noShared } from "./upgrades";
import { mid, must, payAt, lies, indoorCity } from "./testindoors";


vi.setConfig({ testTimeout: 60_000 });

const { start, SHOPS, sells, HALL, sits, BUSY } = indoorCity();
type Me = ReturnType<typeof start>;

describe("a stool", () => {
  test("is only there for who stands before one, and nobody else plays", () => {
    const t = start();
    const { me, town, goes } = t;
    expect(me.play(), "on the street").toBe(false);
    goes(sells("snack"), { a: 1, b: 1 });
    expect(me.play(), "in a shop").toBe(false);
    const throws = vi.spyOn(town.systems.casinos, "throws");
    const bets = vi.spyOn(town.systems.casinos, "ask");
    me.score = 100;
    me.throwDice(1, [0]);
    expect(me.bet(1, 5)).toBe(false);
    expect(me.cough()).toBe(false);
    expect(throws).not.toHaveBeenCalled();
    expect(bets).not.toHaveBeenCalled();
    sits(t);
    expect(me.gameHere(), "they sit already").toBeNull();
    me.throwDice(1, [0]);
    expect(throws).toHaveBeenCalledTimes(1);
    expect(me.bet(1, 5)).toBe(true);
    expect(me.bet(1, 101), "more than they have").toBe(false);
    expect(bets).toHaveBeenCalledTimes(1);
    expect(me.getUpFromTable()).toBe(true);
    expect(me.getUpFromTable()).toBe(false);
  });

  test("a friend gets theirs for themselves, in this shop and only when they play", () => {
    const { me, goes } = start();
    const inside = goes(HALL, { a: 1, b: 1 });
    const clear = vi.spyOn(inside, "clear");
    const stool = must("stool", placesOf(inside.room)[0]?.stools[0]);
    const friend = (state: string, more: object = {}) => {
      me.friends = [{ ...lies(inside, stool, 1, state), ...more }];
      me.makesRoom();
      const { length } = clear.mock.calls;
      clear.mockClear();
      return length;
    };
    expect(friend("plays")).toBe(1);
    expect(friend("bets")).toBe(1);
    expect(friend("stand")).toBe(0);
    expect(friend("plays", { shop: inside.id + 1 })).toBe(0);
    const [x, y] = inside.toMap(-50, -50);
    expect(friend("plays", { x, y }), "at no stool").toBe(0);
  });
});

describe("in a casino", () => {
  /** Right on the first stool, but on their feet. */
  function beside(t: Me) {
    const place = must("place", placesOf(roomOf(HALL))[0]);
    const stool = must("stool", place.stools[0]);
    return { place, stool, inside: t.goes(HALL, stool) };
  }

  test("they get the stool they stand at, unless a friend sits there or the machine broke", () => {
    const t = start();
    const { me, town } = t;
    const { place, stool, inside } = beside(t);
    const isTheirs = () => {
      const game = me.gameHere();
      return game?.place.n === place.n && game.stool === 0;
    };
    expect(isTheirs()).toBe(true);
    me.friends = [lies(inside, stool, 1, "plays")];
    expect(isTheirs(), "a friend sits there").toBe(false);
    me.friends = me.friends.map((f) => ({ ...f, shop: inside.id + 1 }));
    expect(isTheirs(), "that friend is in another shop").toBe(true);
    me.friends = [lies(inside, { a: stool.a + 0.6, b: stool.b }, 1, "plays")];
    expect(isTheirs(), "that friend sits beside it").toBe(true);
    me.friends = [];
    town.stands.taken.add(stuffKey(HALL, HALL, place.thing));
    expect(me.gameHere()?.place.n, "it is broken").not.toBe(place.n);
    town.stands.taken.delete(stuffKey(HALL, HALL, place.thing));
    for (const [how, busy] of Object.entries(BUSY)) {
      const ends = busy(t);
      expect(me.gameHere(), how).toBeNull();
      ends();
    }
    const lift = { a: 0, b: 0, da: 1, db: 0, to: 1, out: { a: 5, b: 0, da: 1, db: 0 } };
    me.lifting = { from: inside, next: inside, lift, d: 1, back: 0, off: 0 };
    expect(me.gameHere(), "on an escalator").toBeNull();
    me.lifting = null;
    expect(isTheirs()).toBe(true);
  });

  test("on the stool they stay where they are, until the machine says nothing for three seconds", () => {
    const t = start();
    const { me, hero, town } = t;
    const view = vi.spyOn(town.systems.casinos, "view").mockReturnValue({} as never);
    const stands = vi.spyOn(town.systems.casinos, "stand");
    const { stool, inside } = beside(t);
    expect(me.table, "nobody sits yet").toBeNull();
    expect(me.play()).toBe(true);
    expect(me.table).not.toBeNull();
    const there = inside.toMap(stool.a, stool.b);
    const steps = (seconds: number) => {
      for (let k = 0; k < Math.round(seconds / STEP); k++) me.playing();
    };
    Object.assign(hero, { x: 0, y: 0, v: 3, dx: 0, dy: 0 });
    me.inside = null;
    steps(STEP);
    expect([hero.x, hero.y]).toEqual(there);
    expect([hero.dx, hero.dy]).toEqual(inside.wayOnMap(stool.da, stool.db));
    expect(hero.v).toBe(0);
    expect(me.inside).toBe(inside);
    steps(10);
    expect(me.seat?.t).toBeGreaterThan(10);
    expect(me.seat?.idle).toBe(0);
    view.mockReturnValue(null);
    steps(2.9);
    expect(me.seat).not.toBeNull();
    // It said something again, so it counts from the beginning.
    view.mockReturnValue({} as never);
    steps(STEP);
    view.mockReturnValue(null);
    steps(2.9);
    expect(me.seat).not.toBeNull();
    expect(stands).not.toHaveBeenCalled();
    steps(0.2);
    expect(me.seat).toBeNull();
    expect(stands).toHaveBeenCalledTimes(1);
    expect([hero.x, hero.y], "beside it").not.toEqual(there);
    expect(Math.hypot(hero.x - there[0], hero.y - there[1])).toBeLessThan(2);
  });

  test("whoever plays at a machine that breaks gets up at once", () => {
    const t = start();
    const { me, town } = t;
    vi.spyOn(town.systems.casinos, "view").mockReturnValue({} as never);
    const { place } = beside(t);
    expect(me.play()).toBe(true);
    me.playing();
    expect(me.seat).not.toBeNull();
    town.stands.taken.add(stuffKey(HALL, HALL, place.thing));
    me.playing();
    expect(me.seat).toBeNull();
  });

  test("they bet all they have, and not a dollar more", () => {
    const t = start();
    const { me, town } = t;
    const bets = vi.spyOn(town.systems.casinos, "ask").mockImplementation(() => {});
    beside(t);
    expect(me.play()).toBe(true);
    me.score = 40;
    expect(me.bet(3, 40)).toBe(true);
    expect(me.bet(3, 41)).toBe(false);
    expect(bets.mock.calls).toEqual([[me.self, 3, 40]]);
    // What a bet costs the town says, and not this.
    expect(me.score).toBe(40);
    expect(me.cash).toBe(40);
    me.spends(15);
    expect(me.cash).toBe(25);
  });

  test("a cough tells of a hidden card, once, and only when there is one", () => {
    const t = start();
    const { me, town } = t;
    const sees = vi.spyOn(town.systems.casinos, "watched");
    const coughs = vi.spyOn(town.systems.casinos, "cough").mockImplementation(() => {});
    const loud = vi.spyOn(town, "flash");
    beside(t);
    const none = { nerves: 0, blind: false, told: false } as const;
    for (const [card, told, is] of [
      [null, false, false],
      [-1, false, false],
      [0, false, true],
      [51, false, true],
      [51, true, false],
    ] as const) {
      sees.mockReturnValue({ ...none, card, told });
      coughs.mockClear();
      loud.mockClear();
      expect(me.cough(), `card ${card}, ${told ? "told" : "not told"}`).toBe(is);
      expect(coughs).toHaveBeenCalledTimes(is ? 1 : 0);
      expect(loud.mock.calls.map(([kind]) => kind)).toEqual(is ? ["shout"] : []);
    }
    sees.mockReturnValue({ ...none, card: 51 });
    me.inside = null;
    expect(me.watched, "nobody looks at them on the street").toBeNull();
    expect(me.cough()).toBe(false);
  });

  test("whoever the house does not want is stared at first, and then lands before its door", () => {
    const t = start();
    const { me, hero, town } = t;
    const flies = vi.spyOn(me, "flies").mockImplementation(() => {});
    const barred = vi.spyOn(town.systems.casinos, "barred").mockReturnValue([]);
    const sees = vi.spyOn(town.systems.casinos, "watched");
    const { stool, inside } = beside(t);
    const stares = vi.spyOn(inside, "stares").mockImplementation(() => {});
    const stared = (nerves: 0 | 1 | 2, blind = false) => {
      sees.mockReturnValue({ nerves, blind, card: null, told: false });
      stares.mockClear();
      me.keepsOut();
      const [much, at] = must("look", stares.mock.calls[0]);
      expect(at.a).toBeCloseTo(stool.a);
      expect(at.b).toBeCloseTo(stool.b);
      return much;
    };
    expect(stared(0)).toBe(0);
    expect(stared(2)).toBe(2);
    expect(stared(2, true), "nobody sees anything for a while").toBe(0);
    sees.mockReturnValue(null);
    stares.mockClear();
    me.keepsOut();
    expect(stares.mock.calls[0]?.[0]).toBe(0);

    vi.spyOn(town.systems.casinos, "view").mockReturnValue({} as never);
    expect(me.play()).toBe(true);
    barred.mockReturnValue([inside.id + 1]);
    me.keepsOut();
    expect(me.seat, "that is another house").not.toBeNull();
    expect(me.evicted).toBe(false);
    barred.mockReturnValue([inside.id]);
    town.now = 500;
    me.keepsOut();
    expect(me.seat).toBeNull();
    expect(me.inside).toBeNull();
    const out = inUnit(HALL, hero.x, hero.y);
    expect(out.a).toBeCloseTo(inside.room.door);
    expect(out.b).toBeCloseTo(-1.2);
    expect([hero.dx, hero.dy]).toEqual([HALL.uy, -HALL.ux]);
    expect(flies.mock.calls).toEqual([[HALL.uy * 7.5, -HALL.ux * 7.5]]);
    expect(me.evicted).toBe(true);
    town.now += 5.9;
    expect(me.evicted).toBe(true);
    town.now += 0.2;
    expect(me.evicted).toBe(false);
    // On the street nobody throws them out again.
    me.keepsOut();
    expect(flies).toHaveBeenCalledTimes(1);
  });
});

describe("a till that changes", () => {
  test("sells nothing once it was robbed, and says why", () => {
    const { me, town, goes } = start();
    const shop = sells("snack");
    goes(shop, payAt(shop));
    expect(me.offer()).not.toBeNull();
    expect(me.unwanted).toBeNull();
    town.stands.taken.add(`shut:${shop.key}`);
    expect(me.offer()).toBeNull();
    expect(me.buy(0)).toBe(false);
    expect(me.unwanted).toBe("shut");
    const other = sells("clothes");
    goes(other, payAt(other));
    expect(me.offer(), "the others go on").not.toBeNull();
  });

  test("waits a moment with the next step that a friend made of it, and takes no money for that", () => {
    const { me, town, goes } = start();
    const den = must("safehouse", me.dens[0]);
    goes(den, payAt(den));
    me.score = 1_000_000;
    town.shared = noShared();
    const soon = () =>
      must("offer", me.offer())
        .goods.filter((g) => g.soon)
        .map((g) => g.up?.id);
    expect(soon(), "nothing is new the first time").toEqual([]);
    town.now += 5;
    expect(soon()).toEqual([]);
    // A friend bought the first step for everybody.
    town.shared = { ...noShared(), cars: 1 };
    expect(soon()).toEqual(["cars"]);
    const n = must("offer", me.offer()).goods.findIndex((g) => g.up?.id === "cars");
    expect(me.buy(n), "they reached for the step before").toBe(false);
    expect(me.score).toBe(1_000_000);
    town.now += 0.9;
    expect(soon()).toEqual(["cars"]);
    town.now += 0.2;
    expect(soon()).toEqual([]);
    expect(me.buy(n)).toBe(true);
    expect(me.score).toBeLessThan(1_000_000);
  });

  test("what costs nothing goes on costing nothing for who has it already", () => {
    const { me, goes } = start();
    const station = must("police station", me.stations[0]);
    const racks = levelsOf(must("floors", station.mall)).flatMap((u) =>
      (roomOf(u).halls?.racks ?? []).map((rack) => ({ u, rack })),
    );
    expect(racks.length).toBeGreaterThan(0);
    vi.spyOn(me, "has").mockReturnValue(true);
    for (const { u, rack } of racks) {
      goes(u, { a: (rack.rect.a0 + rack.rect.a1) / 2, b: rack.rect.b0 - 0.5 });
      for (const g of me.offer()?.goods ?? []) expect(g.price, g.name).toBe(0);
    }
  });

  test("the grenades of the police cost nothing the second time either", () => {
    const { me, town, goes } = start();
    vi.spyOn(me, "offends").mockImplementation(() => {});
    const pays = vi.spyOn(town, "pay");
    const [floor, rack] = must(
      "rack with grenades",
      me.stations
        .flatMap((s) => levelsOf(must("floors", s.mall)))
        .flatMap((u) => (roomOf(u).halls?.racks ?? []).map((r) => [u, r] as const))
        .find(([, r]) => r.unit.kind.goods.some((g) => g.does === "grenade")),
    );
    goes(floor, { a: (rack.rect.a0 + rack.rect.a1) / 2, b: rack.rect.b0 - 0.5 });
    me.score = 1000;
    const grenades = () => {
      const { goods } = must("offer", me.offer());
      const n = goods.findIndex((g) => g.does === "grenade");
      return { n, good: must("grenades", goods[n]) };
    };
    expect(me.has("grenade")).toBe(false);
    expect(me.buy(grenades().n)).toBe(true);
    expect(me.has("grenade")).toBe(true);
    // In a shop these are $150 for who has some already.
    expect(grenades().good).toMatchObject({ name: "3 grenades", price: 0 });
    me.buy(grenades().n);
    expect(me.score).toBe(1000);
    expect(pays.mock.calls.every(([much]) => much === 0)).toBe(true);
  });

  test("a gun that takes any bullets is theirs, and they never pay for it again", () => {
    const { me, goes } = start();
    const isPlain = (does: Effect) =>
      isWeapon(does) && !ARMS.find((a) => a.id === does)?.gun?.again;
    const shop = must(
      "shop with guns",
      SHOPS.find((u) => u.kind.goods.some((g) => isPlain(g.does)) && roomOf(u).tills.length > 0),
    );
    goes(shop, payAt(shop));
    const n = must("offer", me.offer()).goods.findIndex((g) => isPlain(g.does));
    const good = () => must("weapon", me.offer()?.goods[n]);
    const { price } = good();
    expect(good().theirs).toBeUndefined();
    me.score = 5000;
    expect(me.buy(n)).toBe(true);
    expect(me.score).toBe(5000 - price);
    expect(good()).toMatchObject({ price, theirs: true });
    expect(me.buy(n)).toBe(false);
    expect(me.score).toBe(5000 - price);
  });

  test("the next step for a car waits too, when a friend just bought the one before", () => {
    const { me, town, goes } = start();
    const deals = vi.spyOn(town, "deals").mockImplementation(() => {});
    const den = must("safehouse", me.dens[0]);
    const nitro = (step: number) => {
      const places = [...noGarage()];
      places[0] = {
        name: "mulligan",
        colour: [1, 2, 3],
        stands: "in",
        tune: { nitro: step, tyres: 0 },
      };
      town.garage = { places, day: false };
    };
    const part = (name: string) => {
      const { goods } = must("offer", me.offer());
      const n = goods.findIndex((g) => g.name === name);
      return { n, good: must(name, goods[n]) };
    };
    nitro(0);
    goes(den, { a: across(den, 10), b: mid(must("place", BAYS[0])).b });
    me.score = 1_000_000;
    const first = part("Nitro");
    expect(first.good.soon, "nothing is new the first time").toBeUndefined();
    part("Tyres");
    town.now += 5;
    // It changes under their thumb.
    nitro(1);
    const next = part("Nitro");
    expect(next.good.price).toBeGreaterThan(first.good.price);
    expect(next.good.soon).toBe(true);
    expect(me.buy(next.n)).toBe(false);
    expect(deals).not.toHaveBeenCalled();
    expect(me.score).toBe(1_000_000);
    expect(part("Tyres").good.soon, "the others are as they were").toBeUndefined();
    town.now += 1.1;
    expect(me.buy(part("Nitro").n)).toBe(true);
    expect(deals.mock.calls).toEqual([[0, { what: "nitro", stock: 2 }]]);
  });

  test("the garage is only in a safehouse, and only at a place for a car", () => {
    const { me, town, goes } = start();
    town.garage = { places: noGarage(), day: false };
    const shop = sells("snack");
    goes(shop, { a: 1, b: 1 });
    expect(me.offer()?.shop).not.toBe("Garage");
    const den = must("safehouse", me.dens[0]);
    goes(den, { a: across(den, 10), b: mid(must("place", BAYS[0])).b });
    expect(me.offer()?.shop).toBe("Garage");
    goes(den, { a: across(den, mid(GO).a), b: mid(GO).b });
    expect(me.offer()).toBeNull();
    town.garage = null;
    goes(den, { a: across(den, 10), b: mid(must("place", BAYS[0])).b });
    expect(me.offer(), "a game without a garage").toBeNull();
  });
});
