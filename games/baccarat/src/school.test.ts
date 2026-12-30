/** Every lesson is played to the end by the real rules, and what its words claim is worked out again. */
import {
  bestCell,
  CELLS,
  chancesOf,
  digit,
  ENDS,
  known,
  LONGSIDE,
  linesOf,
  SHORT,
  winsOf,
} from "@games/cards/baccarat";
import { describe, expect, test } from "vitest";
import { MODES, type Mode } from "./config";
import { BASICS } from "./counting";
import type { Action, State, View } from "./game";
import { choicesFor } from "./help";
import {
  BEGUN,
  cardOf,
  doesInLesson,
  goesOnInLesson,
  LESSONS,
  opensLesson,
  type Step,
  seesLesson,
  wordsOf,
} from "./school";
import { facesOf, squareOf } from "./state";
import type { Tap } from "./Table";

/** What the page does for this tap. Null: nothing that the table has to know. */
function actionFor(tap: Tap, { step, round, bend, bank }: View): Action[] {
  const [what, n] = tap.split(" ");
  if (what === "cell") return [{ type: "lay", step, cell: Number(n) }];
  if (tap === "open") {
    return bend ? [{ type: "open", id: bend.id }] : [{ type: "looked", step }];
  }
  if (tap === "bend") return bend ? [{ type: "bend", id: bend.id, edge: LONGSIDE }] : [];
  if (what === "stake") return [{ type: "stake", step, much: [10, 20, 50, 100][Number(n)] ?? 0 }];
  if (tap === "card" || tap === "stay") return [{ type: "choose", step, card: tap === "card" }];
  if (tap === "on" || tap === "takes") return [{ type: "hold", step, on: tap === "on" }];
  if (tap === "box 0") return [{ type: "bet", round, side: 0, much: 10, ready: false }];
  if (tap === "deal") return [{ type: "bet", round, side: 0, much: 10, ready: true }];
  if (tap === "more" || tap === "take") return [{ type: tap, step }];
  void bank;
  return [];
}
/** Plays it as it tells you to. `each`: at every step, before you do what it says. */
function takes(mode: Mode, each: (step: Step, view: View, state: State) => void) {
  const lesson = LESSONS[mode];
  let state = opensLesson(lesson, 1000);
  for (const [k, step] of lesson.steps.entries()) {
    let waited = 0;
    while (!step.when(seesLesson(state))) {
      // The table goes on by itself until there is something to say.
      if (state.deadline === null || waited++ > 12) throw new Error(`step ${k} never comes`);
      state = goesOnInLesson(state, lesson, state.deadline);
    }
    each(step, seesLesson(state), state);
    if (step.goes === "next") continue;
    for (const action of actionFor(step.goes, seesLesson(state))) {
      state = doesInLesson(state, lesson, action, 1000);
    }
  }
  return state;
}

describe("counting", () => {
  test("every question has one right answer, and it is right", () => {
    for (const { cards, answers } of BASICS) {
      const right = answers.filter(({ total }) => total === digit(cards));
      expect(right).toHaveLength(1);
      expect(new Set(answers.map((a) => a.total)).size).toBe(answers.length);
    }
  });
});

describe.each(MODES)("the lesson of %s", (mode) => {
  test("can be played to its end, and every step has something to say", () => {
    let said = 0;
    const end = takes(mode, (step, view) => {
      const [says, why] = wordsOf(step, view);
      expect(says.length).toBeGreaterThan(3);
      // A line that has to be read while you play is short.
      expect(says.length).toBeLessThan(44);
      expect(why.length).toBeLessThan(170);
      said++;
    });
    expect(end.phase).toBe("told");
    expect(said).toBe(LESSONS[mode].steps.length);
  });
  test("something else that you could tap never does anything", () => {
    takes(mode, (step, view) => {
      for (const tap of ["cell 4", "stay", "takes", "on", "take", "box 1", "stake 0"] as const) {
        const words = tap === step.goes ? null : step.not?.(tap, view);
        if (words) expect(words.join(" ").length).toBeGreaterThan(20);
      }
    });
  });
});

describe("what the words claim", () => {
  test("nine cards: the corner is the best place, the middle a bad one, and all six win", () => {
    const square = BEGUN.map((n, k) => (n === null ? null : cardOf(n, k)));
    expect(linesOf(square)[0]?.total).toBe(9);
    expect(bestCell(square, [6, 7, 8], 0, () => 0)).toBe(6);
    const with_ = (cell: number, n: number) =>
      linesOf(square.map((c, k) => (k === cell ? cardOf(n, k) : c)));
    for (const n of [6, 7, 8]) {
      const corner = with_(6, n);
      expect([corner[2]?.total, corner[3]?.total].every((t) => (t ?? 0) >= 7)).toBe(true);
      const middle = with_(4, n);
      expect([middle[1]?.total, middle[4]?.total].every((t) => (t ?? 9) <= 3)).toBe(true);
    }
    const end = takes("nines", () => {});
    const bank = digit(facesOf(end.nines.bank));
    expect(bank).toBe(6);
    expect(end.nines.bank).toHaveLength(3);
    expect(winsOf(squareOf(end.nines.squares[0] ?? []), bank)).toBe(6);
    expect(end.nines.squares[0]?.filter((c) => c !== null)).toHaveLength(CELLS);
    // More than half of the time the bank ends on six to nine.
    expect(ENDS.slice(6).reduce((a, b) => a + b, 0)).toBeGreaterThan(0.5);
  });
  test("hold the bank: 4 against one who took a 2, then 9 against 7, and a 9 at once", () => {
    const seen: string[] = [];
    takes("bank", (step, view) => {
      if (step.goes === "card") {
        const choices = choicesFor(view, 0);
        expect(choices?.has).toBe(4);
        expect(choices?.card.win ?? 0).toBeGreaterThan(choices?.stay.win ?? 1);
      }
      if (step.goes === "on" || step.goes === "takes") {
        const [a, b] = view.bank.hands.map((h) => digit(facesOf(h)));
        seen.push(`${b} against ${a}, ${view.bank.pot}, ${view.bank.hands[1].length} cards`);
      }
    });
    expect(seen).toEqual(["9 against 7, 40, 3 cards", "9 against 6, 80, 2 cards"]);
  });
  test("the squeeze: two pips is half of the time, and the price says so", () => {
    let halfway = "";
    const end = takes("squeeze", (step, view) => {
      if (step.goes === "more") halfway = wordsOf(step, view).join(" ");
    });
    const now = chancesOf([known(1), known(2), [4, 5]], [known(2), known(3)]);
    expect(now).toEqual({ win: 0.5, tie: 0 });
    expect(halfway).toContain("$10 extra");
    expect(end.gains[0]).toBe(20);
    expect(end.squeeze.hands.map((h) => digit(facesOf(h)))).toEqual([9, 7]);
    // The Bank has 7, so only an 8 or a 9 wins.
    expect(SHORT).toBe(1);
  });
});
