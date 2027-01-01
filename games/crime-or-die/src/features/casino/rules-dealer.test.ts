/** Behind the dealer of a casino, whoever is thrown out, and a machine that breaks. See `rules.test.ts`. */
import { describe, expect, test, vi } from "vitest";
import { BET, Blackjack, DEAL, SEEN, STAND } from "../../casino/blackjack";
import { FIELD, GO, LATE } from "../../casino/board";
import { NUMBERS } from "../../casino/boards";
import type { GameName } from "../../casino/games";
import { FREE } from "../../casino/house";
import { PRIZES } from "../../casino/prizes";
import type { Place } from "../../casino/seats";
import type { ThingName } from "../../shops/kind";
import { DOOR, HOUSES, type HouseName, type How, PaperGuest, PaperHouse } from "./testcasino";


const names = Object.keys(HOUSES) as HouseName[];
const numberOf = (id: (typeof PRIZES)[number]["id"]) => PRIZES.findIndex((p) => p.id === id);
/** Somebody who sits at the first table for this game. */
function at<G extends GameName>(house: HouseName, thing: ThingName, game: G, cash?: number) {
  const hall = new PaperHouse(house, [thing]);
  const ann = hall.comes("ann", cash);
  expect(hall.sits(ann, hall.placeOf(game))).toBe(true);
  return { hall, ann, view: () => hall.view<G>(ann) };
}

/** Ann has two cards, and nobody turned the one of the dealer yet. */
function dealt(more: readonly ThingName[] = [], how: How = {}) {
  const hall = new PaperHouse("slothall", ["blackjack", ...more], how);
  const [ann, bob] = [hall.comes("ann"), hall.comes("bob")];
  const place = hall.placeOf("blackjack");
  hall.sits(ann, place);
  const cards = () => hall.view<"blackjack">(ann).cards;
  const deals = () => {
    for (let k = 0; k < 40; k++) {
      hall.asks(ann, BET, 10);
      hall.asks(ann, DEAL);
      hall.step();
      if (cards().phase === "turn") return;
      hall.asks(ann, SEEN);
      hall.run(1);
    }
    throw new Error("Never two cards to choose with");
  };
  deals();
  const watched = (who: PaperGuest) => hall.casinos.watched(who.self);
  return { hall, ann, bob, place, cards, deals, watched };
}

describe("behind the dealer", () => {
  test("they see the hidden card of blackjack, and of no other table that there is one", () => {
    const { hall, ann, bob, place, cards, watched } = dealt(["roulette", "poker"]);
    expect(watched(ann)).toEqual({ nerves: 0, blind: false, card: null, told: false });
    expect(watched(bob)).toEqual({ nerves: 0, blind: false, card: null, told: false });
    hall.peeks(bob, place);
    hall.step();
    const card = watched(bob)?.card ?? -1;
    expect(card).toBeGreaterThanOrEqual(0);
    expect(cards().dealer[1]).toBe(-1);
    hall.asks(ann, STAND);
    hall.step();
    expect(cards().dealer[1]).toBe(card);
    // It lies open now, and there is none that is hidden.
    expect(watched(bob)?.card).toBe(-1);
    for (const game of ["roulette", "poker"] as const) {
      hall.peeks(bob, hall.placeOf(game));
      hall.step();
      expect(watched(bob)?.card, game).toBeNull();
    }
  });
  test("also at a table where nobody plays, but then there is no card", () => {
    const { hall, ann, bob, place, watched } = dealt(["blackjack"]);
    hall.peeks(bob, hall.placeOf("blackjack", 1));
    hall.step();
    expect(watched(bob)?.card).toBe(-1);
    // And as soon as the last one gets up, what lies there is nobody's any more.
    hall.peeks(bob, place);
    hall.step();
    expect(watched(bob)?.card).toBeGreaterThanOrEqual(0);
    hall.casinos.stand(ann.self);
    hall.step();
    expect(watched(bob)?.card).toBe(-1);
  });
  test("from so close, on their feet, and as long as the table is there", () => {
    const { hall, bob, place, watched } = dealt(["roulette"]);
    const sees = (aside: number) => {
      hall.peeks(bob, place, aside);
      hall.step();
      return watched(bob)?.card !== null;
    };
    expect([sees(1.14), sees(1.16), sees(-1.14), sees(0)]).toEqual([true, false, true, true]);
    bob.hero.down = 1;
    expect(sees(0)).toBe(false);
    bob.hero.down = 0;
    hall.taken.add(hall.keyOf(place));
    expect(sees(0)).toBe(false);
    hall.taken.clear();
    expect(sees(0)).toBe(true);
    // Somebody who sits somewhere else is not there, wherever their feet are.
    hall.sits(bob, hall.placeOf("roulette"));
    expect(sees(0)).toBe(false);
  });
  test("between two dealers it is the closest one", () => {
    const { hall, bob, place, watched } = dealt(["roulette"], { apart: 1 });
    hall.peeks(bob, place, 0.4);
    hall.step();
    expect(watched(bob)?.card).toBeGreaterThanOrEqual(0);
    hall.peeks(bob, place, 0.6);
    hall.step();
    expect(watched(bob)?.card).toBeNull();
  });
  test("they are only seen in a casino, and not on the street, on a platform or in a shop", () => {
    const { hall, bob, watched } = dealt();
    bob.shop = 0;
    hall.step();
    expect(watched(bob)).toBeNull();
    // A station has a small number, and nobody asks which floor that is.
    bob.shop = 7;
    hall.step();
    expect(watched(bob)).toBeNull();
    bob.shop = DOOR + 1;
    hall.step();
    expect(watched(bob)).toBeNull();
    bob.shop = DOOR;
    hall.step();
    expect(watched(bob)).not.toBeNull();
    const arcade = new PaperHouse("arcade", ["derby"]);
    const cat = arcade.comes("cat");
    arcade.step();
    expect(arcade.casinos.watched(cat.self)).toBeNull();
  });
  test("nobody looks up a shop for who is on the street or in a station", () => {
    const { hall, bob } = dealt();
    const asks = vi.spyOn(hall.town.stands, "unitOf");
    for (const shop of [0, 7]) {
      bob.shop = shop;
      hall.casinos.scene(bob.self);
      expect(hall.casinos.broken("stuff", bob.self)).toBe(0);
    }
    expect(asks).not.toHaveBeenCalled();
    bob.shop = DOOR;
    hall.casinos.scene(bob.self);
    expect(asks).toHaveBeenCalledTimes(1);
  });
  test("a card that still lies there is nobody's when the last one is gone, whatever the table says", () => {
    const { hall, ann, bob, place, watched } = dealt();
    hall.peeks(bob, place);
    const hides = vi.spyOn(Blackjack.prototype, "secret", "get").mockReturnValue(7);
    try {
      hall.step();
      expect(watched(bob)?.card).toBe(7);
      hall.casinos.stand(ann.self);
      hall.step();
      expect(watched(bob)?.card).toBe(-1);
      hall.casinos.cough(bob.self);
      expect(watched(bob)?.told).toBe(false);
    } finally {
      hides.mockRestore();
    }
  });

  test("a cough tells the whole table, once, until the card lies open", () => {
    const { hall, ann, bob, place, cards, deals, watched } = dealt(["blackjack"]);
    const cat = hall.comes("cat");
    hall.sits(cat, hall.placeOf("blackjack", 1));
    // Who does not stand there has nothing to tell, and somebody on the street neither.
    hall.casinos.cough(bob.self);
    hall.casinos.cough(new PaperGuest("dan", 0).self);
    expect(hall.view(ann).hint).toBeUndefined();
    hall.peeks(bob, place);
    hall.step();
    const card = watched(bob)?.card;
    expect(watched(bob)?.told).toBe(false);
    hall.casinos.cough(bob.self);
    expect(hall.view(ann).hint).toEqual(["bob", card]);
    expect(hall.view(cat).hint).toBeUndefined();
    // They remember it, and to cough again tells nothing new: nobody minds that.
    hall.walks(bob, { a: 5, b: 3 });
    hall.run(0.5);
    hall.peeks(bob, place);
    hall.step();
    expect(hall.view(ann).hint).toEqual(["bob", card]);
    for (let k = 0; k < 20; k++) hall.casinos.cough(bob.self);
    expect(watched(bob)?.nerves).toBe(0);
    expect(hall.view(ann).hint).toEqual(["bob", card]);
    expect(watched(bob)?.told).toBe(true);
    hall.asks(ann, STAND);
    hall.step();
    expect(cards().phase).toBe("paid");
    expect(hall.view(ann).hint).toBeUndefined();
    deals();
    hall.step();
    expect(watched(bob)?.told).toBe(false);
    expect(hall.view(ann).hint).toBeUndefined();
  });
  test("a cough counts for who does it, and a bit for who hears it", () => {
    const { hall, ann, bob, place, deals, watched } = dealt(["roulette"]);
    const cat = hall.comes("cat");
    hall.sits(cat, hall.placeOf("roulette"));
    const [heard, coughed] = [[] as number[], [] as number[]];
    for (let k = 0; k < 14 && hall.casinos.plays(ann.self); k++) {
      hall.peeks(bob, place);
      hall.step();
      hall.casinos.cough(bob.self);
      // They walk away, or it would be about standing there.
      hall.walks(bob, { a: 5, b: 3 });
      hall.casinos.forgets(k < 3 ? cat.self : bob.self);
      coughed.push(watched(bob)?.nerves ?? -1);
      heard.push(watched(ann)?.nerves ?? -1);
      hall.asks(ann, STAND);
      hall.step();
      hall.asks(ann, SEEN);
      deals();
    }
    expect(coughed.slice(0, 3)).toEqual([0, 0, 1]);
    // Ann only sits there, and they begin to look at them too.
    expect(heard[0]).toBe(0);
    expect(heard.at(-1)).toBeGreaterThan(0);
    expect(watched(cat)?.nerves).toBe(0);
  });
  test("whoever coughs in every hand is put outside, and in the end so is who only listens", () => {
    /** So many hands with a cough in each until this one is out. `but`: nobody knows them, as if they had other clothes every time. */
    const hands = (name: "ann" | "bob") => {
      const { hall, ann, bob, place, deals } = dealt();
      const [out, but] = name === "bob" ? [bob, ann] : [ann, bob];
      let many = 0;
      for (; many < 60 && hall.casinos.barred(out.self).length === 0; many++) {
        if (many > 0) deals();
        hall.peeks(bob, place);
        hall.step();
        // Not for standing there: it happens at the cough itself.
        expect(hall.casinos.barred(out.self)).toEqual([]);
        hall.casinos.cough(bob.self);
        hall.walks(bob, { a: 5, b: 3 });
        hall.casinos.forgets(but.self);
        if (!hall.casinos.plays(ann.self)) continue;
        hall.asks(ann, STAND);
        hall.step();
        hall.asks(ann, SEEN);
      }
      expect(hall.casinos.plays(ann.self)).toBe(name === "bob");
      expect(hall.casinos.barred(but.self)).toEqual([]);
      return many;
    };
    // At 12 for each cough, 5 for each time that somebody hears one, and 100 is enough. A bit of it goes away in between.
    const [coughs, hears] = [hands("bob"), hands("ann")];
    expect(coughs).toBeGreaterThanOrEqual(9);
    expect(coughs).toBeLessThan(16);
    expect(hears).toBeGreaterThanOrEqual(20);
    expect(hears).toBeLessThan(60);
  });
  test("standing there takes a while before anybody minds, and with a card to see it goes quicker", () => {
    const seconds = (hall: PaperHouse, who: PaperGuest) => {
      let t = 0;
      for (; t < 400 && hall.casinos.barred(who.self).length === 0; t += 0.1) hall.run(0.1);
      return Math.round(t);
    };
    const { hall, bob, place } = dealt();
    hall.peeks(bob, place);
    // Of what they add a second, 1.2 goes away again.
    expect(seconds(hall, bob)).toBe(Math.round(100 / (1.5 + 3 - 1.2)));
    const other = new PaperHouse("slothall", ["roulette"]);
    const cat = other.comes("cat");
    // Somebody plays there, but roulette has no card to hide.
    other.sits(other.comes("dan"), other.placeOf("roulette"));
    other.peeks(cat, other.placeOf("roulette"));
    expect(seconds(other, cat)).toBe(Math.round(100 / (1.5 - 1.2)));
  });
});

describe("whoever is thrown out", () => {
  /** Bob stands behind the dealer until they have had enough of that. */
  const thrown = (how: How = {}, days = true) => {
    const all = dealt(["roulette"], how);
    const { hall, bob, place } = all;
    if (days) hall.casinos.stakes = { ...FREE, free: false };
    hall.peeks(bob, place);
    hall.until("bob is out", () => hall.casinos.barred(bob.self).length > 0 || isOut(all), 60);
    return all;
  };
  const isOut = ({ hall, bob, watched }: ReturnType<typeof dealt>) => {
    // In a mall no door is shut. They are only not let near a table.
    if (!hall.unit.mall) return false;
    const { x, y } = bob.hero;
    const sits = hall.sits(bob, hall.placeOf("roulette"));
    if (sits) hall.casinos.stand(bob.self);
    Object.assign(bob.hero, { x, y });
    return !sits && watched(bob) !== null;
  };

  test("finds the door shut and gets no stool, and a friend does", () => {
    const { hall, ann, bob } = thrown();
    expect(hall.casinos.barred(bob.self)).toEqual([DOOR]);
    expect(hall.casinos.barred(ann.self)).toEqual([]);
    const place = hall.placeOf("roulette");
    expect(hall.sits(bob, place)).toBe(false);
    // In another casino nobody knows them.
    const elsewhere = { ...hall.unit, key: "0:2:0" };
    expect(hall.casinos.sit(bob.self, elsewhere, place.n, 0)).toBe(true);
    hall.casinos.stand(bob.self);
    expect(hall.sits(ann, place)).toBe(true);
    // Nobody is angry with them twice: what they did is forgotten, but the door stays shut.
    hall.step();
    expect(hall.casinos.watched(bob.self)?.nerves).toBe(0);
    expect(hall.casinos.barred(bob.self)).toEqual([DOOR]);
  });
  test("in other clothes nobody knows them any more, and that says nothing of a friend", () => {
    const { hall, ann, bob, place } = thrown();
    hall.casinos.forgets(ann.self);
    expect(hall.casinos.barred(bob.self)).toEqual([DOOR]);
    hall.walks(bob, { a: 5, b: 3 });
    hall.casinos.forgets(bob.self);
    expect(hall.casinos.barred(bob.self)).toEqual([]);
    expect(hall.sits(bob, hall.placeOf("roulette"))).toBe(true);
    // It also takes away what they only began to think.
    hall.casinos.stand(bob.self);
    hall.peeks(bob, place);
    hall.until("they look", () => (hall.casinos.watched(bob.self)?.nerves ?? 0) > 0);
    hall.casinos.forgets(bob.self);
    expect(hall.casinos.watched(bob.self)?.nerves).toBe(0);
  });
  test("comes back after a quarter of an hour where no day ends, and else not before the next one", () => {
    const free = thrown({}, false);
    free.hall.walks(free.bob, { a: 5, b: 3 });
    free.hall.run(899);
    expect(free.hall.casinos.barred(free.bob.self)).toEqual([DOOR]);
    free.hall.run(2);
    expect(free.hall.casinos.barred(free.bob.self)).toEqual([]);
    const days = thrown();
    days.hall.walks(days.bob, { a: 5, b: 3 });
    days.hall.run(1000);
    expect(days.hall.casinos.barred(days.bob.self)).toEqual([DOOR]);
  });
  test("in a mall no door is shut, but there is no stool for them either", () => {
    const { hall, bob } = thrown({ mall: true });
    expect(hall.casinos.barred(bob.self)).toEqual([]);
    expect(hall.sits(bob, hall.placeOf("roulette"))).toBe(false);
  });
  test("has no door that stays shut when nobody knows through which one they came", () => {
    const { hall, ann, view } = at("casino", "roulette", "roulette");
    for (let k = 0; k < 4; k++) {
      hall.until("the next round", () => view().phase === "bet");
      hall.asks(ann, FIELD, 25);
      hall.asks(ann, GO);
      hall.until("the ball lies still", () => view().phase === "paid");
      hall.scene(ann);
      if (k === 3) Object.assign(ann, { shop: undefined });
      hall.asks(ann, LATE, 25);
    }
    expect(hall.casinos.plays(ann.self)).toBe(false);
    expect(hall.casinos.barred(ann.self)).toEqual([]);
    ann.shop = DOOR;
    expect(hall.sits(ann, hall.placeOf("roulette"))).toBe(false);
  });
  test("leaves on the table what lies there: that is for the house", () => {
    const { hall, ann, view } = at("casino", "roulette", "roulette");
    for (let k = 0; k < 4; k++) {
      hall.until("the next round", () => view().phase === "bet");
      hall.asks(ann, FIELD + NUMBERS + 1, 25);
      hall.asks(ann, GO);
      hall.until("the ball lies still", () => view().phase === "paid");
      hall.scene(ann);
      if (k < 3) hall.asks(ann, LATE, 25);
    }
    const house = hall.casinos.houseOf(hall.shop, 2);
    const [cash, won] = [ann.cash, house.won];
    const late = view().late?.[1] ?? 0;
    expect(late).toBeGreaterThan(0);
    hall.asks(ann, LATE, 25);
    expect(hall.casinos.plays(ann.self)).toBe(false);
    // The chip won already, and that would have come with the next step. They have none of it, and the house has the chip.
    hall.run(1);
    expect(ann.cash).toBe(cash - 25);
    expect(house.won).toBe(won + 25);
  });
});

describe("a scene", () => {
  test("is only in the casino where it happens, and the tables hear of it", () => {
    const { hall, ann, view } = at("casino", "roulette", "roulette");
    hall.asks(ann, FIELD, 25);
    hall.asks(ann, GO);
    hall.until("the ball lies still", () => view().phase === "paid");
    expect(view().late).toBeUndefined();
    const bob = hall.comes("bob");
    bob.shop = 0;
    hall.scene(bob);
    expect(view().late).toBeUndefined();
    bob.shop = DOOR;
    hall.scene(bob);
    expect(hall.casinos.watched(ann.self)?.blind).toBe(true);
    expect(view().late?.[1]).toBeGreaterThan(0);
    hall.until("they look again", () => hall.casinos.watched(ann.self)?.blind === false, 7);
    expect(view().late).toBeUndefined();
  });
});

describe("a machine that breaks", () => {
  /** What comes out of the first one for this game, and what the house won with it. */
  const breaks = (house: HouseName, thing: ThingName, how: How = {}) => {
    const hall = new PaperHouse(house, ["bar" as ThingName, thing], how);
    const ann = hall.comes("ann");
    const [n] = hall.room.things.flatMap((t, k) => (t.thing === thing ? [k] : []));
    const key = hall.keyOf({ n, thing: hall.room.things[n ?? 0] } as Place);
    // In a mall the casino is no bigger here than that machine: it is the shop that this one stands in, and none beside it.
    const [stall] = hall.room.halls?.stalls ?? [];
    Object.assign(stall?.rect ?? {}, { a0: 39, a1: 41, b0: 29, b1: 31 });
    const much = hall.casinos.broken(key, ann.self);
    return { hall, ann, key, much, won: hall.casinos.houseOf(hall.shop, 0).won };
  };
  test("a slot machine has money of the house in it, by the kind of house", () => {
    const all = names.map((house) => breaks(house, "bandit"));
    expect(all.map(({ much }) => much)).toEqual([40, 80, 200, 400, 40, 40, 40]);
    expect(all.map(({ won }) => won)).toEqual([-40, -80, -200, -400, -40, -40, -40]);
    expect(breaks("grand", "slotring").much).toBe(400);
    // Also one in a mall, where it is that of the shop it stands in.
    expect(breaks("grand", "bandit", { mall: true }).much).toBe(400);
  });
  test("a pusher has its chips and its jackpot in it, and that is not from the house", () => {
    const all = names.map((house) => breaks(house, "pusher"));
    expect(all.map(({ much }) => much)).toEqual([150, 150, 300, 750, 100, 100, 100]);
    expect(all.every(({ won }) => won === 0)).toBe(true);
  });
  test("one for points has its coins, and a claw machine all that lies in it", () => {
    for (const thing of ["hammer", "lightgun", "gunbooth", "racer", "moto"] as const) {
      expect(breaks("arcade", thing).much, thing).toBe(45);
    }
    const bears = PRIZES[numberOf("bigbear")]?.pays ?? 0;
    expect(breaks("arcade", "giantclaw").much).toBe(3 * bears);
    // What lies in there is what somebody would have seen who played at it.
    const { hall, ann, much } = breaks("dark", "claw");
    expect(hall.sits(ann, hall.placeOf("claw"))).toBe(true);
    const { lies } = hall.view<"claw">(ann);
    expect(much).toBe(lies.reduce((sum, [, p]) => sum + (PRIZES[p]?.pays ?? 0), 0));
  });
  test("a table has nothing in it, and neither has what nobody can play at", () => {
    for (const thing of ["roulette", "blackjack", "poker", "derby", "sicbo"] as const) {
      expect(breaks("casino", thing).much, thing).toBe(0);
    }
    expect(breaks("casino", "bar" as ThingName).much).toBe(0);
    const { hall, ann } = breaks("casino", "bandit");
    expect(hall.casinos.broken("stuff:0:1:0:1_1", ann.self)).toBe(0);
  });
  test("only for who is in there", () => {
    const { hall, ann, key } = breaks("casino", "bandit");
    for (const shop of [0, 7, DOOR + 1]) {
      ann.shop = shop;
      expect(hall.casinos.broken(key, ann.self), `${shop}`).toBe(0);
    }
    Object.assign(hall.shop, { kind: { ...hall.shop.kind, id: "guns" } });
    ann.shop = DOOR;
    expect(hall.casinos.broken(key, ann.self)).toBe(0);
  });
});
