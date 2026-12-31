/** What a machine and a table in a casino sound like, that it happens when they see it, and how big a win is. */
import { priceOf } from "@games/cards/poker";
import { describe, expect, test } from "vitest";
import { BaccaratGame, bendAt } from "../casino/baccarat";
import { BET, Blackjack, DEAL, STAND } from "../casino/blackjack";
import { FIELD, GO } from "../casino/board";
import type { BoardView } from "../casino/boardview";
import { DiceGame } from "../casino/dice";
import { FREE, House } from "../casino/house";
import { bigOf, takingsOf } from "../casino/moments";
import { entryOf, IN, Poker, STAY } from "../casino/poker";
import { BUY, PULL, Slots } from "../casino/slots";
import type { TableView } from "../casino/table";
import { handOf } from "../casino/wheel";
import { FiveColours } from "../casino/wheelcolours";
import { Rng } from "../map/num";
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
const roulette = (more: Partial<BoardView> = {}): BoardView => ({
  ...{ game: "roulette", ...sits, round: 1, phase: "bet", left: null, of: 12, chips: [5] },
  ...{ most: 100, mine: [[0, 5]], others: [], result: [], before: [], ready: false },
  ...{ again: 0, won: 0, decided: 0, seat: 1, ...more },
});
const race = (more: Partial<Of<"race">> = {}): TableView => ({
  ...{ game: "race", ...sits, way: "jump", round: 0, phase: "bet", left: null, of: 12 },
  ...{ chips: [5], most: 50, pays: 500, course: 1, luck: "", deeds: [], since: null },
  ...{ who: 2, put: 0, ready: false, ticket: null, tricks: 0, again: null, won: 0 },
  ...{ over: false, others: [], all: [], before: [], ...more },
});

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

describe("in a casino", () => {
  test("sitting down is no sound, whatever lies there already", () => {
    expect(hears(1, [0, race({ put: 5, over: true, won: 12 })])).toEqual([]);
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
    const shown = roulette({ phase: "shows", result: [17] });
    const paid = roulette({ phase: "paid", result: [17], won: 180, decided: 5 });
    expect(hears(9, [0, roulette()], [0.5, shown], [6, paid])).toEqual([]);
  });
  test("and so at the money wheel, where the leather itself is heard", () => {
    const table = new FiveColours(new House(1, FREE), new Rng(3, 3));
    table.sit(0);
    const view = () => ({ ...sits, ...table.view(0) }) as Of<"moneywheel">;
    const steps: [number, TableView][] = [[0, view()]];
    for (let at = 0.1; at < 40; at += 0.1) {
      const { phase, n, hangs } = view();
      if (phase === "bet") {
        table.ask(0, FIELD, 10, 5000);
        table.throws(0, n + 1, handOf(1.2, hangs));
      }
      table.step(0.1);
      steps.push([at, view()]);
    }
    expect(view().round).toBeGreaterThan(0);
    expect(hears(41, ...steps)).toEqual([]);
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
});

describe("at the race machine", () => {
  const runs = race({ round: 1, phase: "race", put: 5 }) as Of<"race">;
  /** What they hear when it is over at 2 seconds, until they get up. */
  const all = (end: Partial<Of<"race">>, until = 4) =>
    names(
      hears(
        4,
        [0, race()],
        [0.5, race({ put: 5 })],
        [1, runs],
        [2, { ...runs, ...end }],
        [until, null],
      ),
    );
  test("the chips, and what it brought. The race itself makes its own sound", () => {
    expect(all({}).every((n) => n === "chip")).toBe(true);
    // Also when they take their money halfway.
    expect(all({ over: true, won: 12 })).toContain("pays");
    expect(all({ over: true, won: 0, phase: "paid" })).toContain("rake");
    // Only their own money back is a chip on the table.
    expect(all({ over: true, won: 5 }).slice(-1)).toEqual(["chip"]);
  });
  test("who gets up hears no more of it", () => {
    expect(all({ over: true, won: 0, phase: "paid" }, 2.05)).not.toContain("rake");
  });
});

test("how big a win is", () => {
  const big = (won: number, bet: number) => bigOf({ won, bet });
  expect([big(0, 5), big(5, 5), big(10, 5), big(15, 5), big(50, 5)]).toEqual([0, 0, 1, 2, 3]);
  // What roulette pays is only a win when everybody has seen it.
  const shown = roulette({ phase: "shows", won: 180, decided: 5, result: [3] });
  expect(takingsOf(shown).won).toBe(0);
  expect(takingsOf({ ...shown, phase: "paid" })).toEqual({ round: 1, won: 180, bet: 5 });
});
