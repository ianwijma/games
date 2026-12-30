/** What a machine and a table in a casino sound like, that it happens when they see it, and how big a win is. */
import { priceOf } from "@games/cards/poker";
import { describe, expect, test } from "vitest";
import { BaccaratGame, bendAt } from "../casino/baccarat";
import { BET, Blackjack, DEAL, STAND } from "../casino/blackjack";
import { type AnyBoardView, type BoardView, FIELD, GO } from "../casino/board";
import { BOARDS, type BoardName, RIM } from "../casino/boards";
import { DiceGame } from "../casino/dice";
import { FREE, House } from "../casino/house";
import { bigOf, lies, pegsAt, RESTS, TURNS_ROUND, takingsOf, whirlAt } from "../casino/moments";
import { entryOf, IN, Poker, STAY } from "../casino/poker";
import { BUY, PULL, Slots } from "../casino/slots";
import type { TableView } from "../casino/table";
import { Rng } from "../map/index";
import type { Hear, Speaker } from "./mixer";
import { Tables } from "./tables";

const sits = { sum: 0, mates: [] };
type Of<G> = Extract<TableView, { game: G }>;
/** One of blackjack in which somebody won 10 with a bet of 10. */
function won(): TableView {
  const table = new Blackjack(new House(1, FREE), new Rng(3, 3));
  table.sit(1);
  for (let k = 0; k < 40; k++) {
    table.ask(1, BET, 10, 1000);
    table.ask(1, DEAL, 0, 1000);
    table.ask(1, STAND, 0, 1000);
    const view = { ...sits, ...table.view(1) } as TableView;
    if (takingsOf(view).won > 10) return view;
  }
  throw new Error("Nobody ever wins");
}
const board = (game: BoardName, more: Partial<BoardView> = {}): AnyBoardView => {
  const view: BoardView = {
    ...{ game, ...sits, round: 1, phase: "bet", left: null, of: 12, chips: [5], most: 100 },
    ...{ mine: [[0, 5]], others: [], result: [], before: [], ready: false },
    ...{ again: 0, won: 0, decided: 0, seat: 1, ...more },
  };
  return view as AnyBoardView;
};
/** One result of every table, as `draw` gives them. */
const RESULTS: Record<BoardName, number[]> = {
  ...{ roulette: [17], moneywheel: [23], dice: [2, 5, 6] },
};

/** What they hear in so many seconds. `steps`: what lies on the table from when on. */
function hears(until: number, ...steps: (readonly [at: number, table: TableView | null])[]) {
  const played: { name: string; at: number }[] = [];
  let now = 0;
  const out: Speaker = {
    play: (name: string, _how?: Hear) => void played.push({ name, at: now }),
    keep: () => {},
  };
  const tables = new Tables(out);
  let table: TableView | null = null;
  for (; now < until; now += 1 / 60) {
    for (const [at, next] of steps) if (now >= at) table = next;
    tables.listen(table, now);
  }
  return played;
}
const names = (all: { name: string }[]) => all.map((p) => p.name);
/** What they hear from "no more bets" on. */
function shows(game: BoardName) {
  const shown = board(game, { phase: "shows", result: RESULTS[game] });
  const all = hears(BOARDS[game].shows + 1, [0, board(game)], [0.5, shown]);
  return all.map(({ name, at }) => ({ name, at: at - 0.5 }));
}

describe("in a casino", () => {
  test("sitting down is no sound, whatever lies there already", () => {
    expect(hears(1, [0, board("roulette", { phase: "shows", result: [3] })])).toEqual([]);
  });
  test("a slot machine is heard itself, so nothing here tells what its drums will show", () => {
    const table = new Slots(new House(1, FREE), new Rng(3, 3), 1);
    table.sit(0);
    const view = () => ({ ...sits, ...table.view(0) }) as TableView;
    const steps: [number, TableView][] = [[0, view()]];
    table.ask(0, BUY, 50, 1000);
    steps.push([0.5, view()]);
    table.ask(0, PULL, 0, 1000);
    expect(hears(5, ...steps, [1, view()])).toEqual([]);
  });
  test("at blackjack the table itself is heard, so nothing here tells how it ends", () => {
    const table = new Blackjack(new House(1, FREE), new Rng(3, 3));
    table.sit(1);
    const before = { ...sits, ...table.view(1) } as TableView;
    expect(hears(3, [0, before], [0.5, won()])).toEqual([]);
  });
  test("and so at fast poker, where a sound could tell who doubled before the cups go up", () => {
    const table = new Poker(new House(1, FREE), new Rng(3, 3), 1);
    table.sit(0);
    const view = () => ({ ...sits, ...table.view(0) }) as Of<"poker">;
    const steps: [number, TableView][] = [[0, view()]];
    table.ask(0, IN, entryOf(view(), 5000), 5000);
    for (let at = 0.5; view().cards.phase !== "show"; at += 0.5) {
      steps.push([at, view()]);
      table.ask(0, STAY, priceOf(view().cards, 0, "stay", 5000) ?? 0, 5000);
    }
    expect(steps.length).toBeGreaterThan(2);
    expect(hears(12, ...steps, [10, view()])).toEqual([]);
  });
  test("and so at roulette, where the ball itself is heard", () => {
    const shown = board("roulette", { phase: "shows", result: RESULTS.roulette });
    const paid = board("roulette", { phase: "paid", result: [17], won: 180, decided: 5 });
    expect(hears(9, [0, board("roulette")], [0.5, shown], [6, paid])).toEqual([]);
  });
  test("and so at two dice, where a sound could tell the number before they lie still", () => {
    const table = new DiceGame("jump", new House(1, FREE), new Rng(3, 3));
    table.sit(0);
    const view = () => ({ ...sits, ...table.view(0) }) as Of<"craps">;
    const steps: [number, TableView][] = [[0, view()]];
    table.ask(0, FIELD, 10, 5000);
    table.ask(0, GO, 0, 5000);
    for (let at = 0.1; at < 6; at += 0.1) {
      const { thrown, phase, thrower } = view();
      if (phase === "throw") table.throws(thrower, thrown + 1, [0, 6, 7, 0.1, 240, 7, 800]);
      table.step(0.1);
      steps.push([at, view()]);
    }
    expect(view().thrown).toBeGreaterThan(0);
    expect(hears(7, ...steps)).toEqual([]);
  });
  test("and so at baccarat, where a sound could tell which card it is before it is bent open", () => {
    const table = new BaccaratGame("squeeze", new House(2, FREE), new Rng(3, 3));
    table.sit(0);
    const view = () => ({ ...sits, ...table.view(0) }) as Of<"baccarat">;
    const steps: [number, TableView][] = [[0, view()]];
    table.ask(0, FIELD, 25, 5000);
    table.ask(0, GO, 0, 5000);
    for (let at = 0.1; at < 30; at += 0.1) {
      const { bend } = view();
      if (bend?.turner === 0) table.ask(0, bendAt(bend.id, 0), 0, 5000);
      table.step(0.1);
      steps.push([at, view()]);
    }
    expect(view().round).toBeGreaterThan(1);
    expect(hears(31, ...steps)).toEqual([]);
  });
  test("who gets up hears no more of it", () => {
    const wheel = board("moneywheel", { phase: "shows", result: RESULTS.moneywheel });
    const last = hears(9, [0, board("moneywheel")], [0.5, wheel], [1, null]).at(-1);
    expect(last?.at).toBeLessThan(1.1);
  });
});

describe("the tables where one result decides", () => {
  const every = (Object.keys(BOARDS) as BoardName[]).filter((game) => game !== "roulette");
  test("each of them has a sound of its own, and none is silent for long", () => {
    const own = new Map(every.map((game) => [game, new Set(names(shows(game)))]));
    for (const game of every) {
      const rest = every.filter((o) => o !== game).flatMap((o) => [...(own.get(o) ?? [])]);
      const mine = [...(own.get(game) ?? [])].filter((n) => !rest.includes(n));
      expect(mine.length, game).toBeGreaterThan(0);

      const at = shows(game).map((p) => p.at);
      const gaps = at.map((t, k) => (at[k + 1] ?? t) - t);
      expect(Math.max(...gaps), game).toBeLessThan(1.6);
      expect(at.at(-1), game).toBeGreaterThan(BOARDS[game].shows * 0.6);
      expect(at.at(-1), game).toBeLessThanOrEqual(BOARDS[game].shows);
    }
  });
  test("the leather hits a peg as often as pegs go by, and slower and slower", () => {
    const lasts = BOARDS.moneywheel.shows - RESTS.moneywheel;
    const pegs = RIM.length * TURNS_ROUND - 23;
    const at = pegsAt(pegs, lasts, 0.055);
    expect(at.length).toBeGreaterThan(30);
    const gaps = at.slice(1).map((t, k) => t - (at[k] as number));
    expect(gaps[0]).toBeLessThan(0.08);
    expect(gaps.at(-1)).toBeGreaterThan(0.12);
    expect(whirlAt(0)).toBeCloseTo(0, 3);
    expect(whirlAt(1)).toBeCloseTo(1, 3);
    expect(names(shows("moneywheel")).filter((n) => n === "flap")).toHaveLength(at.length);
  });
  test("a die is heard when it lies still", () => {
    const dice = shows("dice").filter((p) => p.name === "lands");
    const lasts = BOARDS.dice.shows - RESTS.dice;
    expect(dice).toHaveLength(3);
    for (const [k, p] of dice.entries()) expect(p.at).toBeCloseTo(lasts * lies(k), 1);
  });
  test("at the race machine: the chips, and what it brought. The race itself makes its own sound", () => {
    const race = (more: Partial<Of<"race">>): TableView => ({
      ...{ game: "race", ...sits, way: "jump", round: 0, phase: "bet", left: null, of: 12 },
      ...{ chips: [5], most: 50, pays: 500, course: 1, luck: "", deeds: [], since: null },
      ...{ who: 2, put: 0, ready: false, ticket: null, tricks: 0, again: null, won: 0 },
      ...{ over: false, others: [], all: [], before: [], ...more },
    });
    const runs = race({ round: 1, phase: "race", put: 5 });
    const all = (end: Partial<Of<"race">>) =>
      names(
        hears(
          4,
          [0, race({})],
          [0.5, race({ put: 5 })],
          [1, runs],
          [2, { ...runs, ...end } as TableView],
        ),
      );
    expect(all({}).every((n) => n === "chip")).toBe(true);
    // Also when they take their money halfway.
    expect(all({ over: true, won: 12 })).toContain("pays");
    expect(all({ over: true, won: 0, phase: "paid" })).toContain("rake");
  });
  test("a lost bet: the chips go away. And who had nothing on it hears nothing", () => {
    const shown = board("dice", { phase: "shows", result: RESULTS.dice });
    const paid = (more: Partial<BoardView>) => {
      const over = board("dice", { phase: "paid", result: RESULTS.dice, ...more });
      const all = names(hears(9, [0, board("dice")], [0.1, shown], [6, over]));
      return all.filter((n) => !["shake", "lands"].includes(n));
    };
    expect(paid({ decided: 5 })).toEqual(["rake"]);
    expect(paid({ decided: 0 })).toEqual([]);
    expect(paid({ decided: 5, won: 10 })).toEqual(["pays"]);
    expect(paid({ decided: 5, won: 5 })).toEqual(["chip"]);
  });
});

test("how big a win is", () => {
  const big = (won: number, bet: number) => bigOf({ won, bet });
  expect([big(0, 5), big(5, 5), big(10, 5), big(15, 5), big(50, 5)]).toEqual([0, 0, 1, 2, 3]);
  // What a board pays is only a win when everybody has seen it.
  const shown = board("roulette", { phase: "shows", won: 180, decided: 5, result: [3] });
  expect(takingsOf(shown).won).toBe(0);
  expect(takingsOf({ ...shown, phase: "paid" })).toEqual({ round: 1, won: 180, bet: 5 });
});
