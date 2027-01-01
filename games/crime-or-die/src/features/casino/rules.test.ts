/** Who plays at which table of a casino, on paper: which way it is played there, whose dice, who gets what, and who is thrown out. */
import { describe, expect, test, vi } from "vitest";
import { BET, Blackjack, DEAL, HIT, SEEN, STAND } from "../../casino/blackjack";
import { BoardGame, FIELD, GO, LATE, UNDO } from "../../casino/board";
import { NUMBERS } from "../../casino/boards";
import { OUT, PLAY, TAKES } from "../../casino/claw";
import { CHIP, GATE, says, taps } from "../../casino/crooks";
import { LIFT, SHAKE, timed } from "../../casino/dome";
import type { GameName } from "../../casino/games";
import { FREE } from "../../casino/house";
import { entryOf, IN, TWICE } from "../../casino/poker";
import { PRIZES, prizesIn } from "../../casino/prizes";
import { DROP } from "../../casino/pusher";
import { PLAY as COIN, endsWith, PRICE } from "../../casino/score";
import type { Place } from "../../casino/seats";
import { BUY, PULL } from "../../casino/slots";
import { handOf } from "../../casino/wheel";
import { redsOf } from "../../casino/wheelstay";
import { Rng } from "../../map/num";
import type { ThingName } from "../../shops/kind";
import { SHOP_KINDS } from "../../shops/kinds";
import { sortOf } from "../../shops/sorts";
import {
  DOOR,
  HOUSES,
  type HouseName,
  type How,
  PaperGuest,
  PaperHouse,
  THROW,
} from "./testcasino";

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

describe("money", () => {
  test("goes to who sat down first, whatever stool they have, and the town sees each of them win", () => {
    const hall = new PaperHouse("casino", ["roulette", "roulette"]);
    const [ann, bob, cat] = [hall.comes("ann"), hall.comes("bob"), hall.comes("cat")];
    const place = hall.placeOf("roulette");
    hall.sits(cat, hall.placeOf("roulette", 1), 2);
    hall.sits(bob, place, 2);
    hall.sits(ann, place, 0);
    // Red and black, odd and even: something always comes back, but for the zero.
    const all = hall.view<"roulette">(ann);
    for (const who of [ann, bob]) {
      for (let f = 0; f < 10; f++) hall.asks(who, FIELD + NUMBERS + f, all.chips[0]);
      hall.asks(who, GO);
    }
    expect([hall.view(ann).sum, hall.view(bob).sum]).toEqual([-250, -250]);
    expect(hall.casinos.owed(ann.self)).toBeGreaterThan(0);
    hall.until("the ball lies still", () => hall.view<"roulette">(ann).phase === "paid");
    hall.step();
    expect(hall.wins.map(([id]) => id)).toEqual(["bob", "ann"]);
    for (const who of [ann, bob]) {
      const { sum, won } = hall.view<"roulette">(who);
      expect(sum).toBe(won - 250);
      expect(who.cash).toBe(100_000 + sum);
      expect(hall.wins.filter(([id]) => id === who.id)).toEqual([[who.id, won]]);
    }
    expect(cat.cash).toBe(100_000);
  });
  test("of two tables that pay at the same moment it is the one where somebody sat down first", () => {
    const hall = new PaperHouse("casino", ["roulette", "roulette"]);
    const [ann, bob, cat] = [hall.comes("ann"), hall.comes("bob"), hall.comes("cat")];
    // The table of Ann is older: Cat played there before. That says nothing.
    hall.sits(cat, hall.placeOf("roulette", 0));
    hall.casinos.stand(cat.self);
    hall.sits(bob, hall.placeOf("roulette", 1));
    hall.sits(ann, hall.placeOf("roulette", 0));
    const pays = vi.spyOn(BoardGame.prototype, "step");
    try {
      pays.mockReturnValue([{ seat: 0, much: 5, bet: 5 }]);
      hall.step();
    } finally {
      pays.mockRestore();
    }
    expect(hall.wins.map(([id]) => id)).toEqual(["bob", "ann"]);
  });
  test("a chip that they take back was never lost", () => {
    const { hall, ann, view } = at("casino", "roulette", "roulette");
    hall.asks(ann, FIELD, 25);
    expect(view().sum).toBe(-25);
    expect(hall.asks(ann, UNDO)).toBe(-25);
    expect([view().sum, ann.cash]).toEqual([0, 100_000]);
  });
  test("nothing for who does not play, or has no pocket", () => {
    const hall = new PaperHouse("casino", ["roulette"]);
    const ann = hall.comes("ann");
    expect(hall.asks(ann, FIELD, 25)).toBe(0);
    hall.casinos.throws(ann.self, 1, THROW);
    expect(hall.casinos.owed(ann.self)).toBe(0);
    const bob = hall.comes("bob");
    Object.assign(bob, { cash: undefined });
    hall.sits(bob, hall.placeOf("roulette"));
    hall.casinos.ask(bob.self, FIELD, 25);
    expect(hall.view<"roulette">(bob).mine).toEqual([]);
  });
  test("only whole dollars can go on a table", () => {
    const { hall, ann } = at("casino", "roulette", "roulette", 24.99);
    expect(hall.asks(ann, FIELD, 25)).toBe(0);
    ann.cash = 25.5;
    expect(hall.asks(ann, FIELD, 25)).toBe(25);
  });
  test("what somebody can carry is theirs, and the rest is sold at once", () => {
    const { hall, ann, view } = at("dark", "claw", "claw");
    const { price } = view();
    const plays = () => {
      hall.asks(ann, PLAY, price);
      hall.run(TAKES + 0.1);
      const [[nr, prize]] = view().lies as [[number, number]];
      const before = ann.cash;
      hall.asks(ann, OUT + nr);
      hall.step();
      return { prize: PRIZES[prize], got: ann.cash - before };
    };
    const seen = { kept: 0, sold: 0, full: 0 };
    for (let k = 0; k < 10; k++) {
      ann.carries = k % 2 === 0;
      const had = ann.found.length;
      const { prize, got } = plays();
      const find = prize && "find" in prize ? prize.find : undefined;
      const isKept = find !== undefined && ann.carries;
      expect(got).toBe(isKept ? 0 : prize?.pays);
      expect(view().got[0]?.[1]).toBe(!isKept);
      expect(view().sold ?? false).toBe(!isKept);
      expect(ann.found.slice(had).map((d) => d.what)).toEqual(isKept ? [find] : []);
      seen[isKept ? "kept" : find ? "full" : "sold"]++;
    }
    expect(Math.min(...Object.values(seen))).toBeGreaterThan(0);
    // It fell where they stand, in there.
    const { x, y } = ann.hero;
    expect(ann.found[0]).toMatchObject({ id: 0, much: 0, from: "", x, y, h: 0, shop: DOOR });
    // What they keep is no money, so nobody hears of a win of $0.
    expect(hall.wins.length).toBe(seen.sold + seen.full);
    expect(hall.wins.every(([, much]) => much > 0)).toBe(true);
  });
  test("nobody hears of nothing: no $0 that comes or goes, but one dollar counts", () => {
    const { hall, ann } = at("casino", "roulette", "roulette");
    expect(hall.view(ann).sold).toBeUndefined();
    // Something that the table does not take, and getting up without anything on it.
    expect(hall.asks(ann, FIELD, 7)).toBe(0);
    hall.casinos.stand(ann.self);
    expect([ann.spent, ann.earns]).toEqual([[], []]);
    // No table has a chip of one dollar, so here it says that itself.
    const { prototype } = BoardGame;
    const spies = [
      vi.spyOn(prototype, "ask").mockReturnValue(1),
      vi.spyOn(prototype, "step").mockReturnValueOnce([{ seat: 0, much: 1, bet: 1 }]),
      vi.spyOn(prototype, "leave").mockReturnValue(1),
    ];
    try {
      hall.sits(ann, hall.placeOf("roulette"));
      hall.asks(ann, FIELD, 1);
      hall.step();
      expect(hall.wins).toEqual([["ann", 1]]);
      hall.casinos.stand(ann.self);
    } finally {
      for (const spy of spies) spy.mockRestore();
    }
    expect(ann.spent).toEqual([1]);
    // Nobody earned what they won: that counts what somebody made in the city.
    expect(ann.earns).toEqual([
      [1, true],
      [1, true],
    ]);
  });
  test("a card pays by itself, and what still turns is theirs in a save", () => {
    const { hall, ann, view } = at("backroom", "bandit", "slots");
    hall.asks(ann, BUY, view().prices[0]);
    expect([ann.cash, view().sum]).toEqual([99_950, -50]);
    hall.asks(ann, PULL);
    expect(view().round).toBe(1);
    expect(hall.casinos.owed(ann.self)).toBeGreaterThan(0);
  });
});

describe("a bet that comes too late", () => {
  /** What they know of who watches them. */
  const nerves = (hall: PaperHouse, who: PaperGuest) => hall.casinos.watched(who.self)?.nerves;
  /** One more chip while everybody looks at a scene: that is one time too often, but not yet the end. */
  function slips(hall: PaperHouse, ann: PaperGuest, much: number, costs = much) {
    hall.scene(ann);
    expect(nerves(hall, ann)).toBe(0);
    expect(hall.asks(ann, LATE, much)).toBe(costs);
    hall.step();
    expect(nerves(hall, ann)).toBe(1);
    // A second one in the same round does nothing, so nobody minds.
    expect(hall.asks(ann, LATE, much)).toBe(0);
    hall.step();
    expect(nerves(hall, ann)).toBe(1);
    expect(hall.casinos.plays(ann.self)).toBe(true);
  }
  /** Rounds until this can be done with it. */
  function until(what: string, round: () => boolean) {
    for (let k = 0; k < 60; k++) if (round()) return;
    throw new Error(`Never ${what}`);
  }

  test("is cheating at roulette", () => {
    const { hall, ann, view } = at("casino", "roulette", "roulette");
    // Before anything came out it is only a chip that nobody takes.
    expect(hall.asks(ann, LATE, 25)).toBe(0);
    hall.asks(ann, FIELD, 25);
    hall.asks(ann, GO);
    hall.until("the ball lies still", () => view().phase === "paid");
    slips(hall, ann, 25);
  });
  test("is cheating at two dice with a number", () => {
    const { hall, ann, view } = at("slothall", "craps", "craps");
    until("a throw that wins something", () => {
      hall.until("they can go on", () => ["bet", "throw"].includes(view().phase));
      if (view().phase === "bet") {
        hall.asks(ann, FIELD, view().chips[0]);
        hall.asks(ann, GO);
        hall.step();
      }
      hall.casinos.throws(ann.self, view().thrown + 1, THROW);
      hall.until("they lie still", () => !["roll", "throw"].includes(view().phase));
      if (view().phase !== "told" || view().point === null) return false;
      hall.scene(ann);
      if (view().late) return true;
      hall.run(8);
      return false;
    });
    slips(hall, ann, view().chips[0] ?? 0);
  });
  test("is cheating at the dome of a real casino", () => {
    const { hall, ann, view } = at("grand", "sicbo", "dice");
    const now = (what: number) => {
      hall.asks(ann, timed(what, view()));
      hall.run(0.1);
    };
    now(SHAKE);
    hall.asks(ann, FIELD, view().chips[0]);
    for (let k = 0; k < 40 && view().opened.length < 3; k++) {
      now(LIFT);
      hall.run(0.4);
    }
    expect(view()).toMatchObject({ phase: "told", way: "open" });
    slips(hall, ann, view().chips[0] ?? 0);
  });
  test("is cheating at baccarat with the squeeze", () => {
    const { hall, ann, view } = at("casino", "baccarat", "baccarat");
    until("a side that won", () => {
      hall.until("the next round", () => view().phase === "bet");
      hall.asks(ann, FIELD, 25);
      hall.asks(ann, GO);
      for (let k = 0; k < 90 && view().phase !== "told"; k++) {
        const { bend } = view();
        if (bend) hall.asks(ann, 64 + (bend.id % 48) * 4);
        hall.run(0.25);
      }
      return view().phase === "told" && view().won !== 2;
    });
    slips(hall, ann, 25);
  });
  test("is cheating at the wheel with colours", () => {
    const { hall, ann, view } = at("slothall", "moneywheel", "moneywheel");
    hall.asks(ann, FIELD, view().chips[0]);
    hall.casinos.throws(ann.self, view().n + 1, handOf(1.2, view().hangs));
    hall.until("it stands", () => view().phase === "told");
    slips(hall, ann, view().chips[0] ?? 0);
  });
  test("and it is their own bet back at the wheel that they stay on", () => {
    const { hall, ann, view } = at("casino", "moneywheel", "moneywheel");
    until("red", () => {
      hall.until("the next round", () => ["bet", "choose"].includes(view().phase));
      if (view().phase === "bet") hall.asks(ann, FIELD, 100);
      hall.casinos.throws(ann.self, view().n + 1, handOf(1.2, view().hangs));
      hall.until("it stands", () => view().phase !== "turns");
      return view().phase === "told" && view().gain < 0;
    });
    slips(hall, ann, 0, -100);
  });
  test("one in every round, and at the fourth they are put outside", () => {
    const { hall, ann, view } = at("casino", "roulette", "roulette");
    let many = 0;
    for (; many < 9 && hall.casinos.plays(ann.self); many++) {
      hall.until("the next round", () => view().phase === "bet");
      hall.asks(ann, FIELD, 25);
      hall.asks(ann, GO);
      hall.until("the ball lies still", () => view().phase === "paid");
      hall.scene(ann);
      expect(hall.casinos.barred(ann.self)).toEqual([]);
      hall.asks(ann, LATE, 25);
    }
    expect(many).toBe(4);
    expect(hall.casinos.barred(ann.self)).toEqual([DOOR]);
  });
  test("the same number is something else at other games: to double, to draw a card, a banana", () => {
    // What it is called there is the same as a late chip.
    expect([TWICE, HIT, taps(0, 3)]).toEqual([LATE, LATE, LATE]);
    const poker = at("casino", "poker", "poker");
    let doubled = 0;
    for (let k = 0; k < 600 && doubled < 4; k++) {
      const { hall, ann, view } = poker;
      if (["rest", "show"].includes(view().cards.phase)) {
        hall.asks(ann, 4);
        hall.asks(ann, IN, entryOf(view(), ann.cash));
      } else {
        for (const steps of [1, 2, 4, 8]) {
          if (hall.asks(ann, TWICE, steps * view().first) > 0) doubled++;
        }
      }
      hall.run(0.5);
    }
    expect(doubled).toBeGreaterThanOrEqual(4);
    expect(nerves(poker.hall, poker.ann)).toBe(0);

    const race = at("slothall", "derby", "race");
    let tricks = 0;
    for (let k = 0; k < 12 && tricks < 4; k++) {
      const { hall, ann, view } = race;
      hall.until("the next race", () => view().phase === "bet");
      hall.asks(ann, says(CHIP + 1), 10);
      hall.asks(ann, says(GO));
      hall.until("they run", () => (view().since ?? 0) > GATE);
      for (let t = 0; t < 80 && view().phase === "race"; t++) {
        // Of the tick that they saw only the last bits go along, and at 0 of them it is the number of a late chip.
        if (hall.asks(ann, LATE, 1000) > 0) tricks++;
        hall.run(0.1);
      }
    }
    expect(tricks).toBeGreaterThanOrEqual(4);
    expect(nerves(race.hall, race.ann)).toBe(0);
  });
});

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
