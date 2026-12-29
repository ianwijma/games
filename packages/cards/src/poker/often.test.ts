/** How often somebody wins, as their page asks it: never more than they may know, and never before the table showed it. */
import { afterEach, describe, expect, test, vi } from "vitest";
import type { Dice } from "../cards";
import { countOdds, oddsQuestion } from "./often";
import type { Did, SeatSaid } from "./show";
import type { PokerSeatView, PokerView } from "./table";

const seat = (n: number, cards: number[], more: Partial<PokerSeatView> = {}): PokerSeatView => ({
  ...{ seat: n, plays: true, out: false, all: false, cards, choice: null, under: null },
  ...{ asked: true, doubled: false, put: 5, got: 0, back: 0, open: false, chose: false, ...more },
});
const MINE = [12, 25];
const table = (more: Partial<PokerView> = {}): PokerView =>
  ({
    ...{ phase: "choose", hand: 4, step: 1, board: [1, 2, 3], unit: 5, pot: 15, left: 0, ran: 0 },
    seats: [seat(0, MINE), seat(1, [-1, -1]), seat(2, [-1, -1])],
    ...more,
  }) as PokerView;
/** What the table has shown by now. */
const shown = (
  board: number[],
  seats: Partial<Record<number, [Did, number[]]>> = {},
  told = false,
) => ({
  seats: Object.fromEntries(
    [0, 1, 2].map((s): [number, SeatSaid] => {
      const [did, cards] = seats[s] ?? ["thinks", []];
      return [s, { did, cards, got: 0, put: 5 }];
    }),
  ),
  table: { pot: 15, board, told },
});

describe("what has to be counted", () => {
  test("your own cards against any two for each of the others", () => {
    expect(oddsQuestion(table(), 0, shown([1, 2, 3]))).toEqual({
      ...{ hand: 4, seats: [0, 1, 2], hands: [MINE, null, null], board: [1, 2, 3] },
    });
  });
  test("only the cards that lie there by now: the page has them earlier", () => {
    for (const board of [[], [1], [1, 2]]) {
      expect(oddsQuestion(table(), 0, shown(board))?.board).toEqual([]);
    }
  });
  test("who went counts until their cup has gone up", () => {
    const seats = [seat(0, MINE), seat(1, [-1, -1], { out: true }), seat(2, [-1, -1])];
    const out = table({ seats });
    expect(oddsQuestion(out, 0, shown([], { 1: ["chose", []] }))?.seats).toEqual([0, 1, 2]);
    expect(oddsQuestion(out, 0, shown([], { 1: ["out", []] }))?.seats).toEqual([0, 2]);
  });
  test("nothing when you are out, unless all cards of the others lie open", () => {
    const out = { 0: ["out", MINE] as [Did, number[]] };
    expect(oddsQuestion(table(), 0, shown([1, 2, 3], out))).toBeNull();
    const open = shown([1, 2, 3], { ...out, 1: ["all", [4, 5]], 2: ["all", [6, 7]] });
    expect(oddsQuestion(table(), 0, open)?.hands).toEqual([
      [4, 5],
      [6, 7],
    ]);
  });
  test("nothing in between two hands, against nobody, or when everybody can see who wins", () => {
    expect(oddsQuestion(table({ phase: "rest" }), 0, shown([]))).toBeNull();
    expect(oddsQuestion(table(), 0, shown([1, 2, 3], {}, true))).toBeNull();
    const alone = shown([1, 2, 3], { 1: ["out", []], 2: ["out", []] });
    expect(oddsQuestion(table(), 0, alone)).toBeNull();
    const all = shown([1, 2, 3, 8, 9], { 1: ["all", [4, 5]], 2: ["all", [6, 7]] });
    expect(oddsQuestion(table(), 0, all)).toBeNull();
  });
});

describe("counting it", () => {
  afterEach(() => vi.unstubAllGlobals());
  const dice: Dice = { int: (below) => Math.floor(Math.random() * below) };
  /** Goes on picture after picture, until it is told. */
  function counts(hands: (number[] | null)[], stopAt = Number.POSITIVE_INFINITY) {
    const frames: (() => void)[] = [];
    vi.stubGlobal("requestAnimationFrame", (next: () => void) => frames.push(next));
    vi.stubGlobal("cancelAnimationFrame", () => frames.splice(0));
    let told: Record<number, number> | null = null;
    const question = { hand: 4, seats: [0, 1, 2], hands, board: [1, 2, 3] };
    const stop = countOdds(question, 0, dice, (often) => {
      told = often;
    });
    let pictures = 0;
    for (let next = frames.shift(); next && pictures < 5000; next = frames.shift()) {
      if (++pictures > stopAt) stop();
      else next();
    }
    return { told: told as Record<number, number> | null, pictures };
  }
  test("while they hide their cards it only says something about you", () => {
    const { told } = counts([MINE, null, null]);
    expect(Object.keys(told ?? {})).toEqual(["0"]);
    expect(told?.[0]).toBeGreaterThan(33);
  });
  test("with all cards open it says it of everybody, and that is all there is", () => {
    const { told } = counts([MINE, [4, 5], [6, 7]]);
    expect(Object.keys(told ?? {})).toEqual(["0", "1", "2"]);
    expect(Object.values(told ?? {}).reduce((a, b) => a + b, 0)).toBeCloseTo(100, 3);
  });
  test("whoever is gone hears nothing any more", () => {
    expect(counts([MINE, null, null], 0).told).toBeNull();
  });
});
