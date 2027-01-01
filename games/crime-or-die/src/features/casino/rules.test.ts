/**
 * Who plays at which table of a casino, on paper: which way it is played there, whose dice, and who sits down. Who gets what:
 * `rules-money.test.ts`. Behind the dealer, who is thrown out, and a machine that breaks: `rules-dealer.test.ts`.
 */
import { describe, expect, test } from "vitest";
import { FIELD, GO } from "../../casino/board";
import { NUMBERS } from "../../casino/boards";
import { CHIP, says } from "../../casino/crooks";
import type { GameName } from "../../casino/games";
import { FREE } from "../../casino/house";
import { PRIZES, prizesIn } from "../../casino/prizes";
import { DROP } from "../../casino/pusher";
import { PLAY as COIN, endsWith, PRICE } from "../../casino/score";
import { BUY } from "../../casino/slots";
import { redsOf } from "../../casino/wheelstay";
import { Rng } from "../../map/num";
import type { ThingName } from "../../shops/kind";
import { SHOP_KINDS } from "../../shops/kinds";
import { sortOf } from "../../shops/sorts";
import { HOUSES, type HouseName, type PaperGuest, PaperHouse } from "./testcasino";

const names = Object.keys(HOUSES) as HouseName[];
const numberOf = (id: (typeof PRIZES)[number]["id"]) => PRIZES.findIndex((p) => p.id === id);
/** Somebody who sits at the first table for this game. */
function at<G extends GameName>(house: HouseName, thing: ThingName, game: G, cash?: number) {
  const hall = new PaperHouse(house, [thing]);
  const ann = hall.comes("ann", cash);
  expect(hall.sits(ann, hall.placeOf(game))).toBe(true);
  return { hall, ann, view: () => hall.view<G>(ann) };
}

describe("every kind of house has its own way to play", () => {
  /** In the order of `HOUSES`. */
  const ways = (thing: ThingName, game: "race" | "craps" | "dice" | "baccarat" | "moneywheel") =>
    names.map((house) => at(house, thing, game).view().way);

  test("the race: tricks where nobody asks, and jumping over in a real casino and a bright arcade", () => {
    const all = ["tricks", "tricks", "jump", "jump", "jump", "tricks", "jump"];
    expect(ways("derby", "race")).toEqual(all);
    expect(ways("horserace", "race")).toEqual(all);
  });
  test("four arcades are dark, and in the others the machines are for children", () => {
    const arcades = SHOP_KINDS.filter((k) => sortOf({ kind: k }) === "Arcade");
    const dark = arcades.filter((kind) => {
      const hall = new PaperHouse("arcade", ["derby", "claw"]);
      Object.assign(hall.unit, { kind });
      const ann = hall.comes("ann");
      hall.sits(ann, hall.placeOf("race"));
      const { way } = hall.view<"race">(ann);
      hall.sits(ann, hall.placeOf("claw"));
      const { kind: claw } = hall.view<"claw">(ann);
      expect(claw, kind.id).toBe(way === "tricks" ? "shady" : "bright");
      return way === "tricks";
    });
    expect(arcades.length).toBeGreaterThan(8);
    expect(dark.map((k) => k.id).sort()).toEqual([
      ...["confess", "evidencecrane", "joystickup", "tokeneffort"],
    ]);
  });
  test("two dice, three dice, baccarat and the money wheel", () => {
    const [none, bank, colours] = ["jump", "bank", "colours"];
    expect(ways("craps", "craps")).toEqual([
      ...["jump", "number", "number", "number"],
      ...[none, none, none],
    ]);
    expect(ways("sicbo", "dice")).toEqual([
      ...["liar", "streak", "open", "open"],
      ...["liar", "liar", "liar"],
    ]);
    expect(ways("baccarat", "baccarat")).toEqual([
      ...["bank", "bank", "squeeze", "squeeze"],
      ...[bank, bank, bank],
    ]);
    expect(ways("moneywheel", "moneywheel")).toEqual([
      ...["colours", "colours", "stay", "stay"],
      ...[colours, colours, colours],
    ]);
  });
  test("a grand casino begins with more red on its wheel", () => {
    const reds = (house: HouseName) => {
      const view = at(house, "moneywheel", "moneywheel").view();
      return "wedges" in view ? redsOf(view.wedges) : 0;
    };
    expect([reds("casino"), reds("grand")]).toEqual([6, 8]);
  });

  test("a slot machine is that of the house, and in an arcade that of a back room", () => {
    const levels = names.map((house) => at(house, "bandit", "slots").view().level);
    expect(levels).toEqual([0, 1, 2, 3, 0, 0, 0]);
    for (const thing of ["slot", "slotring"] as const) {
      expect(at("grand", thing, "slots").view().level).toBe(3);
    }
  });
  test("a coin pusher takes chips in a casino, and coins elsewhere", () => {
    const all = names.map((house) => {
      const { machine, price, big, pot } = at(house, "pusher", "pusher").view();
      return [machine, price, big.map((p) => PRIZES[p]?.id).join(), pot];
    });
    expect(all).toEqual([
      ["chips", 5, "", 50],
      ["chips", 5, "", 50],
      ["chips", 10, "", 100],
      ["chips", 25, "", 250],
      ["coins", 5, "pistol", 0],
      ["coins", 5, "pistol,teddy", 0],
      ["coins", 5, "pistol", 0],
    ]);
  });
  test("a chip that goes in is for the house, and a coin of an arcade nobody counts", () => {
    for (const [house, won] of [
      ["casino", 10],
      ["arcade", 0],
    ] as const) {
      const { hall, ann, view } = at(house, "pusher", "pusher");
      expect(hall.asks(ann, DROP, view().price)).toBe(view().price);
      expect(hall.casinos.houseOf(hall.shop, 0).won).toBe(won);
    }
  });
  test("every claw machine is of the kind that stands there", () => {
    const kind = (house: HouseName, thing: ThingName) => at(house, thing, "claw").view().kind;
    expect(
      (["claw", "claws", "evidence", "giantclaw"] as const).map((t) => kind("dark", t)),
    ).toEqual(["shady", "shady", "evidence", "giant"]);
    expect(names.map((house) => kind(house, "claw"))).toEqual([
      ...["bright", "bright", "bright", "bright"],
      ...["bright", "shady", "bright"],
    ]);
    expect([kind("arcade", "evidence"), kind("arcade", "giantclaw")]).toEqual([
      "evidence",
      "giant",
    ]);
  });
  test("the machines for points know on which thing they are", () => {
    const { view } = at("arcade", "lightgun", "cans");
    expect([view().machine, at("arcade", "gunbooth", "cans").view().machine]).toEqual([
      "lightgun",
      "gunbooth",
    ]);
    const road = (["arcadegame", "racer", "racers", "moto"] as const).map(
      (thing) => at("arcade", thing, "brakes").view().machine,
    );
    expect(road).toEqual(["cabinet", "seat", "seats", "bike"]);
  });
  test("what falls out for points is for children, but in a dark hall nobody asks", () => {
    for (const [thing, game] of [
      ["hammer", "bonk"],
      ["lightgun", "cans"],
      ["gunbooth", "cans"],
    ] as const) {
      for (const [house, bag] of [
        ["arcade", "bright"],
        ["dark", "shady"],
      ] as const) {
        const { hall, ann, view } = at(house, thing, game);
        const fell = new Set<number>();
        for (let k = 0; k < 40; k++) {
          hall.asks(ann, COIN, PRICE);
          hall.run(30);
          for (const what of endsWith(4000)) hall.asks(ann, what);
          const { got } = view();
          if (got !== null) fell.add(got);
        }
        // Only what is in that bag, and also what is in no other.
        expect([...fell].filter((p) => !prizesIn(bag).includes(p))).toEqual([]);
        const own = bag === "shady" ? ["bullets", "tooth", "bottles", "pistol"] : ["duck"];
        expect(own.some((id) => fell.has(numberOf(id as "duck")))).toBe(true);
        expect(fell.size).toBeGreaterThan(3);
      }
    }
  });
});

describe("the dice of a table", () => {
  test("belong to that table alone, and to the secret of this town", () => {
    const luck = (secret: number, k: number) => {
      const hall = new PaperHouse("casino", ["roulette", "roulette"], { secret });
      const ann = hall.comes("ann");
      hall.sits(ann, hall.placeOf("roulette", k));
      return JSON.stringify(hall.view<"roulette">(ann).before);
    };
    expect(luck(1, 0)).toBe(luck(1, 0));
    expect(luck(1, 0)).not.toBe(luck(1, 1));
    expect(luck(1, 0)).not.toBe(luck(2, 0));
  });
  test("are the same whoever played at another table before, of that game or not", () => {
    /** What Bob sees who sits down there. `busy`: Ann played at the first roulette of the same casino, and Cat at two dice. */
    const seen = (game: "roulette" | "moneywheel" | "craps", k: number, busy: boolean) => {
      const hall = new PaperHouse("casino", [
        "roulette",
        "roulette",
        "moneywheel",
        "craps",
        "craps",
      ]);
      if (busy) {
        const [ann, cat] = [hall.comes("ann"), hall.comes("cat")];
        hall.sits(ann, hall.placeOf("roulette"));
        hall.sits(cat, hall.placeOf("craps"));
        hall.evening([ann, cat], 60, new Rng(3, 3));
        expect(hall.view<"roulette">(ann).round).toBeGreaterThan(0);
      }
      const bob = hall.comes("bob");
      hall.sits(bob, hall.placeOf(game, k));
      return JSON.stringify(hall.view(bob));
    };
    for (const [game, k] of [
      ["roulette", 1],
      ["moneywheel", 0],
      ["craps", 1],
    ] as const) {
      expect(seen(game, k, true), game).toBe(seen(game, k, false));
    }
  });
  test("wait when nobody sits there, and go on where they were: no other luck, and not the same again", () => {
    for (const [thing, game] of [
      ["roulette", "roulette"],
      ["craps", "craps"],
      ["moneywheel", "moneywheel"],
      ["derby", "race"],
      ["poker", "poker"],
      ["sicbo", "dice"],
    ] as const) {
      /** Ann plays for a while, gets up, and comes back after so many seconds. Bob plays at another table all the time, or he does not. */
      const back = (seconds: number, bobs: boolean) => {
        const hall = new PaperHouse("slothall", [thing, "bandit"]);
        const [ann, bob] = [hall.comes("ann"), hall.comes("bob")];
        if (bobs) hall.sits(bob, hall.placeOf("slots"));
        const first = hall.sits(ann, hall.placeOf(game)) && JSON.stringify(hall.view(ann));
        hall.evening([ann], 240, new Rng(4, 4));
        hall.casinos.stand(ann.self);
        hall.run(seconds);
        hall.sits(ann, hall.placeOf(game));
        const again = JSON.stringify(hall.view(ann));
        expect(again, game).not.toBe(first);
        return again;
      };
      const soon = back(0, false);
      expect(back(40, false), game).toBe(soon);
      expect(back(40, true), game).toBe(soon);
    }
  });
  test("a ball that rolls and a race stand still as long as nobody is there to see them", () => {
    const races = at("slothall", "derby", "race");
    races.hall.asks(races.ann, says(CHIP + 1), 10);
    races.hall.asks(races.ann, says(GO));
    races.hall.until("they run", () => (races.view().since ?? 0) > 2);
    const rolls = at("slothall", "roulette", "roulette");
    rolls.hall.asks(rolls.ann, FIELD, 10);
    rolls.hall.asks(rolls.ann, GO);
    rolls.hall.until("it rolls", () => (rolls.view().roll?.since ?? 0) > 2);
    for (const { hall, ann, view } of [races, rolls]) {
      const place = hall.placeOf(view().game);
      const { phase, round } = view();
      const since = () => {
        const now = view();
        return "roll" in now ? now.roll?.since : "luck" in now ? [now.since, now.luck] : null;
      };
      const before = since();
      hall.casinos.stand(ann.self);
      hall.run(60);
      hall.sits(ann, place);
      expect(view(), view().game).toMatchObject({ phase, round });
      expect(since(), view().game).toEqual(before);
    }
  });
  test("the secret is thrown once, and never nothing", () => {
    const hall = new PaperHouse("casino", ["roulette"], { secret: 0 });
    const day = { quota: null, alone: 1, throws: (n: number) => n - 1 };
    hall.casinos.today(day as never);
    expect(hall.casinos.secret).toBe(0x7ffffffe);
    hall.casinos.today({ ...day, throws: () => 0 } as never);
    expect(hall.casinos.secret).toBe(0x7ffffffe);
    const other = new PaperHouse("casino", ["roulette"], { secret: 0 });
    other.casinos.today({ ...day, throws: () => 0 } as never);
    expect(other.casinos.secret).toBe(1);
  });
  test("a day says how much there is to win, and without one it stays as it was", () => {
    const hall = new PaperHouse("casino", ["roulette"]);
    hall.casinos.today({ quota: null, alone: 7, throws: () => 0 } as never);
    expect(hall.casinos.stakes).toEqual(FREE);
    hall.casinos.today({ quota: 20_000, alone: 10_000, throws: () => 0 } as never);
    expect(hall.casinos.stakes).toEqual({ all: 20_000, each: 10_000, free: false });
    const ann = hall.comes("ann");
    hall.sits(ann, hall.placeOf("roulette"));
    expect(hall.view<"roulette">(ann)).toMatchObject({ chips: [50, 100, 200, 500], most: 1000 });
  });
});

describe("sitting down", () => {
  test("only on a stool that is there and free, from so close", () => {
    const hall = new PaperHouse("casino", ["roulette", "blackjack"]);
    const [ann, bob] = [hall.comes("ann"), hall.comes("bob")];
    const place = hall.placeOf("roulette");
    const { n, stools } = place;
    const sits = (who: PaperGuest, stool: number) =>
      hall.casinos.sit(who.self, hall.unit, n, stool);
    hall.walks(ann, stools[0] as { a: number; b: number });
    expect(sits(ann, 9)).toBe(false);
    expect(hall.casinos.sit(ann.self, hall.unit, 7, 0)).toBe(false);
    expect(hall.casinos.plays(ann.self)).toBe(false);
    expect(hall.casinos.view(ann.self)).toBeNull();
    // Six metres, and not one step more.
    const stool = stools[0] as { a: number; b: number };
    hall.walks(ann, { a: stool.a, b: stool.b - 6.01 });
    expect(sits(ann, 0)).toBe(false);
    hall.walks(ann, { a: stool.a, b: stool.b - 5.99 });
    expect(sits(ann, 0)).toBe(true);
    expect(hall.casinos.plays(ann.self)).toBe(true);
    hall.walks(bob, stool);
    expect(sits(bob, 0)).toBe(false);
    expect([0, 1].map((k) => hall.casinos.taken(hall.unit, n, k))).toEqual([true, false]);
    expect(hall.casinos.taken(hall.unit, n + 1, 0)).toBe(false);
    expect(hall.casinos.taken({ ...hall.unit, key: "0:2:0" }, n, 0)).toBe(false);
    // Not for who sits on it themselves.
    expect(hall.casinos.taken(hall.unit, n, 0, ann.self)).toBe(false);
    expect(sits(bob, 1)).toBe(true);
    expect(hall.view(ann).mates).toEqual([[1, "bob"]]);
    expect(hall.view(bob).mates).toEqual([[0, "ann"]]);
  });
  test("not at what is broken, and not in a shop that has machines only to look at", () => {
    const hall = new PaperHouse("casino", ["roulette"]);
    const ann = hall.comes("ann");
    const place = hall.placeOf("roulette");
    hall.taken.add(hall.keyOf(place));
    expect(hall.sits(ann, place)).toBe(false);
    hall.taken.clear();
    expect(hall.sits(ann, place)).toBe(true);
    const shop = new PaperHouse("casino", ["roulette"]);
    Object.assign(shop.unit, { kind: { ...shop.unit.kind, id: "guns" } });
    expect(shop.sits(shop.comes("bob"), shop.placeOf("roulette"))).toBe(false);
  });
  test("somewhere else is getting up here first, and a friend at another table is no mate", () => {
    const hall = new PaperHouse("casino", ["roulette", "blackjack"]);
    const [ann, bob] = [hall.comes("ann"), hall.comes("bob")];
    hall.sits(ann, hall.placeOf("roulette"));
    hall.asks(ann, FIELD + NUMBERS, 25);
    expect(ann.cash).toBe(99_975);
    hall.sits(bob, hall.placeOf("roulette"), 1);
    expect(hall.sits(ann, hall.placeOf("blackjack"))).toBe(true);
    // The chip that still lay there came along.
    expect(ann.cash).toBe(100_000);
    expect([hall.view(ann).game, hall.view(ann).sum]).toEqual(["blackjack", 0]);
    expect([hall.view(ann).mates, hall.view(bob).mates]).toEqual([[], []]);
    expect(hall.casinos.taken(hall.unit, hall.placeOf("roulette").n, 0)).toBe(false);
    hall.casinos.stand(ann.self);
    hall.casinos.stand(ann.self);
    expect(ann.cash).toBe(100_000);
  });
  test("whoever hears no keeps the stool that they have, their bet and their money", () => {
    /** Ann has $25 on a number, and asks for that stool of that thing. What she has before and after it, and what she hears. */
    const asks = (
      stool: number,
      n: number | null,
      first: (hall: PaperHouse) => void = () => {},
    ) => {
      const hall = new PaperHouse("casino", ["roulette", "blackjack"]);
      const ann = hall.comes("ann");
      const own = hall.placeOf("roulette");
      hall.sits(ann, own);
      hall.asks(ann, FIELD, 25);
      first(hall);
      const has = () => {
        const { mine, sum } = hall.view<"roulette">(ann);
        const taken = hall.casinos.taken(hall.unit, own.n, 0);
        const { cash, earns, spent } = ann;
        const all = { cash, earns, spent, owed: hall.casinos.owed(ann.self), mine, sum, taken };
        return JSON.stringify(all);
      };
      const before = has();
      expect(before).toContain('"cash":99975');
      expect(before).toContain('"owed":25');
      const hears = hall.casinos.sit(ann.self, hall.unit, n ?? own.n, stool);
      return [hears, has() === before];
    };
    const no = [false, true];
    const bobSits = (hall: PaperHouse) =>
      expect(hall.sits(hall.comes("bob"), hall.placeOf("roulette"), 1)).toBe(true);
    expect(asks(1, null, bobSits), "Bob sits there").toEqual(no);
    expect(asks(9, null), "there is no such stool").toEqual(no);
    expect(asks(0, 7), "there is no such table").toEqual(no);
    expect(asks(0, 1), "it is too far away").toEqual(no);
    const breaks = (hall: PaperHouse) => hall.taken.add(hall.keyOf(hall.placeOf("roulette")));
    expect(asks(1, null, breaks), "it is broken").toEqual(no);
    const isOut = ({ casinos, shop }: PaperHouse) => {
      const { bans } = casinos as unknown as { bans: object[] };
      bans.push({ who: "ann", shop: shop.key, door: 0, until: 99 });
    };
    expect(asks(1, null, isOut), "they are not welcome").toEqual(no);
    const closes = ({ shop }: PaperHouse) =>
      void Object.assign(shop, { kind: { ...shop.kind, id: "guns" } });
    expect(asks(1, null, closes), "it is no casino").toEqual(no);
    // And with a yes the chip comes along, also on the stool that they have.
    expect([asks(1, null), asks(0, null)]).toEqual([
      [true, false],
      [true, false],
    ]);
  });
  test("in a mall it is the shop on that floor whose tables they are", () => {
    const hall = new PaperHouse("grand", ["bandit"], { mall: true });
    const ann = hall.comes("ann");
    expect(hall.sits(ann, hall.placeOf("slots"))).toBe(true);
    expect(hall.view<"slots">(ann).level).toBe(3);
    // And its safe: the floor has none.
    const [price = 0] = hall.view<"slots">(ann).prices;
    expect(hall.asks(ann, BUY, price)).toBe(price);
    expect(hall.casinos.houseOf(hall.shop, 3).won).toBe(price);
    expect(hall.casinos.houseOf(hall.unit, 3).won).toBe(0);
    // Beside that shop, in the hall itself, there is no casino.
    const [stall] = hall.room.halls?.stalls ?? [];
    Object.assign(stall?.rect ?? {}, { a0: 300 });
    hall.casinos.stand(ann.self);
    expect(hall.sits(ann, hall.placeOf("slots"))).toBe(false);
  });
});
