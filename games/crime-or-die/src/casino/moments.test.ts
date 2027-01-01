/**
 * What a round at every game in a casino or an arcade brought somebody. The coins over the panel and the sound both ask this, so when it is
 * wrong somebody sees a win that is none. Each table here is a real one that somebody played at, and one field of it is another now and then.
 */
import { gotOf, putOf, seatOf } from "@games/cards";
import { pokerSeat } from "@games/cards/poker";
import { describe, expect, test } from "vitest";
import { type HouseName, PaperHouse } from "../features/casino/testcasino";
import type { ThingName } from "../shops/kind";
import { BET, DEAL, SEEN, STAND } from "./blackjack";
import type { GameName } from "./games";
import { takingsOf } from "./moments";
import { entryOf, IN, STAY } from "./poker";
import { PRIZES } from "./prizes";
import { BUY, PULL, SPINS, TICK } from "./slots";
import type { TableView } from "./table";

type Of<G> = Extract<TableView, { game: G }>;
function sits<G extends GameName>(house: HouseName, thing: ThingName, game: G) {
  const hall = new PaperHouse(house, [thing]);
  const ann = hall.comes("ann");
  hall.sits(ann, hall.placeOf(game));
  return { hall, ann, view: () => hall.view<G>(ann) };
}
/** What somebody sees who just sat down, with something else in it. */
function shown<G extends GameName>(house: HouseName, thing: ThingName, game: G) {
  const view = sits(house, thing, game).view();
  return (more: Partial<Of<G>>) => takingsOf({ ...view, ...more } as TableView);
}
const paysOf = (id: (typeof PRIZES)[number]["id"]) => {
  const n = PRIZES.findIndex((p) => p.id === id);
  return [n, PRIZES[n]?.pays ?? 0] as const;
};

test("whoever just sat down won nothing yet, at any game", () => {
  for (const [house, thing, game] of [
    ["casino", "blackjack", "blackjack"],
    ["casino", "roulette", "roulette"],
    ["casino", "baccarat", "baccarat"],
    ["slothall", "moneywheel", "moneywheel"],
    ["casino", "moneywheel", "moneywheel"],
    ["backroom", "sicbo", "dice"],
    ["slothall", "sicbo", "dice"],
    ["casino", "sicbo", "dice"],
    ["backroom", "craps", "craps"],
    ["casino", "craps", "craps"],
    ["casino", "poker", "poker"],
    ["casino", "derby", "race"],
    ["casino", "bandit", "slots"],
    ["arcade", "pusher", "pusher"],
    ["arcade", "claw", "claw"],
    ["arcade", "racer", "brakes"],
    ["arcade", "hammer", "bonk"],
    ["arcade", "lightgun", "cans"],
  ] as const) {
    expect(takingsOf(sits(house, thing, game).view()).won, `${house} ${thing}`).toBe(0);
  }
});

describe("cards", () => {
  test("blackjack: what came back for all their hands, and what they had put on them", () => {
    const { hall, ann, view } = sits("casino", "blackjack", "blackjack");
    let wins = 0;
    for (let k = 1; k <= 30; k++) {
      hall.asks(ann, BET, 50);
      hall.asks(ann, DEAL);
      hall.asks(ann, STAND);
      hall.step();
      const own = seatOf(view().cards, view().seat);
      if (!own) throw new Error("Nobody sits there");
      expect(takingsOf(view())).toEqual({ round: view().round, won: gotOf(own), bet: putOf(own) });
      expect(putOf(own)).toBe(50);
      if (gotOf(own) > 50) wins++;
      hall.run(1);
      hall.asks(ann, SEEN);
    }
    expect(wins).toBeGreaterThan(3);
    // Somebody at whose place nobody sits any more.
    expect(takingsOf({ ...view(), seat: 4 })).toEqual({ round: view().round, won: 0, bet: 0 });
  });
  test("fast poker: what they got out of the pot, and all that they put in", () => {
    const { hall, ann, view } = sits("casino", "poker", "poker");
    const seen = { won: 0, lost: 0 };
    for (let k = 0; k < 400 && Math.min(seen.won, seen.lost) === 0; k++) {
      const { phase } = view().cards;
      if (phase === "rest" || phase === "show") {
        hall.asks(ann, 4);
        hall.asks(ann, IN, entryOf(view(), ann.cash));
      } else for (const steps of [1, 2, 4]) hall.asks(ann, STAY, steps * view().first);
      hall.run(0.5);
      const own = pokerSeat(view().cards, view().seat);
      if (view().cards.phase !== "show" || !own) continue;
      expect(takingsOf(view())).toEqual({ round: view().round, won: own.got, bet: own.put });
      seen[own.got > own.put ? "won" : "lost"]++;
    }
    expect(Math.min(seen.won, seen.lost)).toBeGreaterThan(0);
    expect(takingsOf({ ...view(), seat: 99 })).toEqual({ round: view().round, won: 0, bet: 0 });
  });
  test("baccarat: only when money came, and halfway is at once", () => {
    const is = shown("casino", "baccarat", "baccarat");
    expect(is({ round: 3, put: 50, got: 0 })).toEqual({ round: 3, won: 0, bet: 0 });
    expect(is({ round: 3, put: 50, got: 1 })).toEqual({ round: 3, won: 1, bet: 50 });
    expect(is({ round: 3, put: 50, got: 100 })).toEqual({ round: 3, won: 100, bet: 50 });
  });
});

describe("tables", () => {
  test("roulette: not before everybody saw the ball lie still", () => {
    const is = shown("casino", "roulette", "roulette");
    const all = { round: 2, won: 180, decided: 5 };
    expect(is({ ...all, phase: "shows" })).toEqual({ round: 2, won: 0, bet: 0 });
    expect(is({ ...all, phase: "bet" })).toEqual({ round: 2, won: 0, bet: 0 });
    expect(is({ ...all, phase: "paid" })).toEqual({ round: 2, won: 180, bet: 5 });
  });
  test("three dice and the money wheel: every time that they got some", () => {
    for (const [house, thing, game] of [
      ["backroom", "sicbo", "dice"],
      ["slothall", "sicbo", "dice"],
      ["casino", "sicbo", "dice"],
      ["slothall", "moneywheel", "moneywheel"],
      ["casino", "moneywheel", "moneywheel"],
    ] as const) {
      const is = shown(house, thing, game);
      expect(is({ round: 4, won: 75, bet: 25 })).toEqual({ round: 4, won: 75, bet: 25 });
    }
  });
  test("what still grows under a dome or on the wheel is not theirs yet, so it is no win", () => {
    const grows = { pot: 40, laid: 10, put: 25, gain: 15 };
    const [nothing, some] = [
      { round: 4, won: 0, bet: 0 },
      { round: 4, won: 75, bet: 25 },
    ];
    for (const house of ["backroom", "slothall", "casino"] as const) {
      const is = shown(house, "sicbo", "dice");
      for (const own of [nothing, some]) expect(is({ ...grows, ...own }), house).toEqual(own);
    }
    const is = shown("casino", "moneywheel", "moneywheel");
    for (const own of [nothing, some]) expect(is({ ...grows, ...own })).toEqual(own);
  });
  test("two dice with a number: every throw that decides something, and never less than nothing", () => {
    const is = shown("casino", "craps", "craps");
    const told = { phase: "told", thrown: 7, bet: 20 } as const;
    expect(is({ ...told, gain: 30 })).toEqual({ round: 7, won: 50, bet: 20 });
    expect(is({ ...told, gain: -20 })).toEqual({ round: 7, won: 0, bet: 20 });
    expect(is({ ...told, gain: -30 })).toEqual({ round: 7, won: 0, bet: 20 });
    // While the dice still roll it says nothing.
    expect(is({ ...told, gain: 30, phase: "roll" })).toEqual({ round: 7, won: 0, bet: 0 });
  });
  test("jump off: only what they took, and a bet that grows is not theirs yet", () => {
    const is = shown("backroom", "craps", "craps");
    const grows = { phase: "told", thrown: 7, bet: 20, gain: 30, put: 10, jumps: 2 } as const;
    expect(is({ ...grows, took: 0 })).toEqual({ round: 7, won: 0, bet: 0 });
    // Another number than any throw, or the next one would count as the same win.
    expect(is({ ...grows, took: 1 })).toEqual({ round: -2, won: 1, bet: 10 });
    expect(is({ ...grows, took: 45, phase: "bet" })).toEqual({ round: -2, won: 45, bet: 10 });
  });
  test("the race: as soon as it is over for them, also while the others still run", () => {
    const is = shown("casino", "derby", "race");
    const all = { round: 5, put: 10, won: 31, phase: "race" } as const;
    expect(is({ ...all, over: false })).toEqual({ round: 5, won: 0, bet: 0 });
    expect(is({ ...all, over: true })).toEqual({ round: 5, won: 31, bet: 10 });
  });
});

describe("machines", () => {
  test("a slot machine: every square that pays, for the price of the card", () => {
    const { hall, ann, view } = sits("backroom", "bandit", "slots");
    const [price = 0] = view().prices;
    expect(takingsOf(view())).toEqual({ round: 0, won: 0, bet: 0 });
    hall.asks(ann, BUY, price);
    let paid = 0;
    for (let k = 0; k < 40 && paid < 3; k++) {
      hall.asks(ann, PULL);
      hall.run(SPINS + 0.1);
      for (let square = 0; square < 9; square++) hall.asks(ann, TICK + square);
      const now = takingsOf(view());
      expect(now).toEqual({ round: view().paid, won: view().won, bet: price });
      paid = view().paid;
      hall.run(1);
    }
    expect(paid).toBeGreaterThan(0);
    expect(takingsOf(view()).won).toBeGreaterThan(0);
  });
  test("a coin pusher shows its own coins, so nothing here", () => {
    const is = shown("arcade", "pusher", "pusher");
    expect(is({ round: 6, won: 50, paid: 200 })).toEqual({ round: 6, won: 0, bet: 0 });
  });
  test("a claw: what each thing is worth, also when they keep it, as soon as it is known what became of it", () => {
    const is = shown("arcade", "claw", "claw");
    const [[bear, pays], [vest, more]] = [paysOf("bear"), paysOf("vest")];
    const { price } = sits("arcade", "claw", "claw").view();
    expect(is({ out: 9, got: [] })).toEqual({ round: 9, won: 0, bet: price });
    expect(is({ out: 9, got: [[bear, null]] })).toEqual({ round: 8, won: 0, bet: price });
    expect(
      is({
        out: 9,
        got: [
          [bear, true],
          [vest, null],
        ],
      }),
    ).toEqual({ round: 8, won: pays, bet: price });
    expect(
      is({
        out: 9,
        got: [
          [bear, true],
          [vest, false],
        ],
      }),
    ).toEqual({ round: 9, won: pays + more, bet: price });
  });
  test("for points: the record, and what fell out", () => {
    const [tooth, pays] = paysOf("tooth");
    for (const [thing, game] of [
      ["hammer", "bonk"],
      ["lightgun", "cans"],
    ] as const) {
      const is = shown("dark", thing, game);
      expect(is({ round: 3, paid: 0, got: null })).toEqual({ round: 3, won: 0, bet: 2 });
      expect(is({ round: 3, paid: 75, got: null })).toEqual({ round: 3, won: 75, bet: 2 });
      expect(is({ round: 3, paid: 75, got: tooth })).toEqual({ round: 3, won: 75 + pays, bet: 2 });
      // The first thing of the list is one too.
      const [spider, few] = paysOf("spider");
      expect(is({ round: 3, paid: 0, got: spider })).toEqual({ round: 3, won: few, bet: 2 });
    }
    const road = shown("arcade", "racer", "brakes");
    expect(road({ round: 3, paid: 75 })).toEqual({ round: 3, won: 75, bet: 2 });
  });
});
