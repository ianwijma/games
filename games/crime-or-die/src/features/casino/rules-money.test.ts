/** Money at the tables of a casino: what somebody pays and gets, and a bet that comes too late. See `rules.test.ts`. */
import { describe, expect, test, vi } from "vitest";
import { HIT } from "../../casino/blackjack";
import { BoardGame, FIELD, GO, LATE, UNDO } from "../../casino/board";
import { NUMBERS } from "../../casino/boards";
import { OUT, PLAY, TAKES } from "../../casino/claw";
import { CHIP, GATE, says, taps } from "../../casino/crooks";
import { LIFT, SHAKE, timed } from "../../casino/dome";
import type { GameName } from "../../casino/games";
import { entryOf, IN, TWICE } from "../../casino/poker";
import { PRIZES } from "../../casino/prizes";
import { BUY, PULL } from "../../casino/slots";
import { handOf } from "../../casino/wheel";
import type { ThingName } from "../../shops/kind";
import { DOOR, type HouseName, type PaperGuest, PaperHouse, THROW } from "./testcasino";

/** Somebody who sits at the first table for this game. */
function at<G extends GameName>(house: HouseName, thing: ThingName, game: G, cash?: number) {
  const hall = new PaperHouse(house, [thing]);
  const ann = hall.comes("ann", cash);
  expect(hall.sits(ann, hall.placeOf(game))).toBe(true);
  return { hall, ann, view: () => hall.view<G>(ann) };
}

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
