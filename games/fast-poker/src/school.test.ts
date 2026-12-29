/** The hands that explain poker: they can be played like that, and what the words say is true. */
import {
  handWorth,
  KINDS,
  type PokerChoice,
  type PokerTable,
  pokerSeat,
  priceOf,
} from "@games/cards/poker";
import { createRandom } from "@games/game";
import { describe, expect, test } from "vitest";
import {
  aboutOf,
  cardsOf,
  chances,
  goesByItself,
  LESSONS,
  lessonPicks,
  lessonShows,
  lessonTable,
  showsLater,
} from "./school";

type Lesson = (typeof LESSONS)[number];
type Step = Lesson["steps"][number];
/** Plays a hand to the end, and looks at the table before every step. */
function plays(hand: number, look: (step: Step, table: PokerTable, asked: number) => void) {
  const { steps } = LESSONS[hand] as Lesson;
  let table = lessonTable(hand);
  let asked = 0;
  for (const step of steps) {
    if (showsLater(table, hand)) table = lessonShows(table, hand);
    look(step, table, asked);
    if (step.goes === "next" || step.goes === "lift") continue;
    table = lessonPicks(table, hand, asked++, step.goes);
    while (goesByItself(table)) table = lessonPicks(table, hand, asked++, null);
  }
  return { table, asked };
}
const handsOf = (hand: number) => (LESSONS[hand] as Lesson).hands.map(cardsOf);
const boardOf = (hand: number, many = 5) => cardsOf((LESSONS[hand] as Lesson).board).slice(0, many);
/** The step that says this, and the table by then. */
function when(hand: number, says: string) {
  let found: { step: Step; table: PokerTable } | null = null;
  plays(hand, (step, table) => {
    if (`${step.says} ${step.why}`.includes(says)) found ??= { step, table };
  });
  if (!found) throw new Error(`Nobody says "${says}" in hand ${hand + 1}`);
  return found as { step: Step; table: PokerTable };
}
const often = (hand: number, many: number) => {
  const { table } = when(hand, (LESSONS[hand] as Lesson).steps.at(-1)?.says as string);
  // Jo goes at the first question in every one of them.
  expect(pokerSeat(table, 3)?.out).toBe(true);
  return chances(handsOf(hand), boardOf(hand, many), [false, false, false, true]);
};

describe.each(LESSONS.map((l, k) => [l.title, k] as const))("%s", (_, hand) => {
  const lesson = LESSONS[hand] as Lesson;

  test("thirteen different cards, and it goes as it is written down", () => {
    const all = [...handsOf(hand).flat(), ...boardOf(hand)];
    expect(all.every((c) => c >= 0 && c < 52)).toBe(true);
    expect(new Set(all).size).toBe(13);
    const { table, asked } = plays(hand, ({ goes, says }, now) => {
      if (goes === "next" || goes === "lift") return;
      expect(priceOf(now, 0, goes), says).not.toBeNull();
    });
    // Everything that was written down for the others was used, and the hand is over.
    expect(asked).toBe(lesson.others.length);
    expect(table.phase).toBe("show");
    const wins = [0, 1, 0][hand];
    expect(table.seats.filter((s) => s.got > 0).map((s) => s.seat)).toEqual([wins]);
  });

  test("short words, about something that lies there, and an answer to every other choice", () => {
    plays(hand, (step, table) => {
      const { says, why, goes, not = {}, at } = step;
      // One line, and three short ones.
      expect(says.length, says).toBeLessThan(40);
      for (const text of [why, ...Object.values(not)]) expect(text.length, text).toBeLessThan(90);
      const open = [...table.board, ...(pokerSeat(table, 0)?.cards ?? [])];
      for (const s of table.seats) if (s.open) open.push(...s.cards);
      for (const card of aboutOf(at).cards) expect(open, says).toContain(card);
      if (goes === "next" || goes === "lift") return expect(step.not).toBeUndefined();
      const others = (["out", "stay", "double"] as PokerChoice[]).filter(
        (c) => c !== goes && priceOf(table, 0, c) !== null,
      );
      expect(Object.keys(not).sort(), says).toEqual(others.sort());
    });
  });
});

describe("what the words say is true", () => {
  test("how often everybody wins before there is a card on the table", { timeout: 40_000 }, () => {
    const random = createRandom(4);
    for (const [hand, { begins }] of LESSONS.entries()) {
      if (!begins) continue;
      expect(begins.reduce((a, b) => a + b, 0)).toBe(100);
      const hands = handsOf(hand);
      const left = Array.from({ length: 52 }, (_, c) => c).filter((c) => !hands.flat().includes(c));
      const won = [0, 0, 0, 0];
      const many = 6000;
      for (let n = 0; n < many; n++) {
        const board = new Set<number>();
        while (board.size < 5) board.add(left[random.int(left.length)] as number);
        const scores = hands.map((own) => handWorth([...own, ...board]).score);
        const best = Math.max(...scores);
        const winners = scores.flatMap((s, k) => (s === best ? [k] : []));
        for (const k of winners) won[k] = (won[k] as number) + 100 / winners.length / many;
      }
      for (const [k, much] of begins.entries()) {
        expect(Math.abs((won[k] as number) - much), `hand ${hand + 1}, ${k}`).toBeLessThan(2.5);
      }
    }
  });

  test("hand 1: ahead, far ahead, and then nobody can beat you", () => {
    const [you = 0, ...others] = LESSONS[0]?.begins ?? [];
    expect(you).toBeGreaterThan(Math.max(...others));
    // "You still lose 2 of 3 times."
    expect((100 - you) / 100).toBeCloseTo(2 / 3, 1);
    // "85 of 100 times."
    expect(Math.round(often(0, 3)[0] as number)).toBe(85);
    expect(often(0, 5)).toEqual([100, 0, 0, 0]);
    const worth = [0, 1].map((k) => handWorth([...(handsOf(0)[k] as number[]), ...boardOf(0)]));
    expect(worth.map((w) => KINDS[w.kind])).toEqual(["Two pair", "A pair"]);
    // The five that light up are the five that count.
    const best = when(0, "best five").step.at;
    expect(cardsOf(best).sort()).toEqual([...(worth[0]?.best ?? [])].sort());
    // "Mo can still find a third nine": there are two left.
    const seen = [...handsOf(0).flat(), ...boardOf(0, 3)];
    expect([8, 21, 34, 47].filter((c) => !seen.includes(c))).toHaveLength(2);
    // "Mo pays only 20. Double, and it is 40."
    const { table } = when(0, "only one pair");
    expect([priceOf(table, 0, "stay"), priceOf(table, 0, "double")]).toEqual([20, 40]);
    // "Everybody put in 5."
    expect(lessonTable(0).seats.map((s) => s.put)).toEqual([5, 5, 5, 5]);
  });

  test("hand 2: behind, and then without a chance", () => {
    const [you = 0, mo = 0] = LESSONS[1]?.begins ?? [];
    expect(mo).toBeGreaterThan(you);
    // "3 of 10 times", and a look costs 5.
    expect(you / 10).toBeCloseTo(3, 0);
    expect(priceOf(lessonTable(1), 0, "stay")).toBe(5);
    // "Only 1 of 100 times", for 10, and you put in 10 already.
    expect(Math.round(often(1, 3)[0] as number)).toBe(1);
    const { table } = when(1, "Three kings");
    expect([priceOf(table, 0, "stay"), pokerSeat(table, 0)?.put]).toEqual([10, 10]);
    // "That cost Sam 50, and you only 10."
    const end = when(1, "Sam had two eights").table;
    expect([pokerSeat(end, 2)?.put, pokerSeat(end, 0)?.put]).toEqual([50, 10]);
  });

  test("hand 3: you have nothing, and Sam goes with more", () => {
    const worth = handsOf(2).map((own) => handWorth([...own, ...boardOf(2, 3)]));
    expect(KINDS[worth[0]?.kind ?? -1]).toBe("High card");
    for (const k of [1, 2]) expect(worth[k]?.score).toBeGreaterThan(worth[0]?.score as number);
    const { table } = when(2, "two nines");
    expect(pokerSeat(table, 2)).toMatchObject({ out: true, open: true });
    // Nobody can look at the cards of the others before that.
    expect(lessonTable(2).seats.some((s) => s.open)).toBe(false);
    // "Only two are left."
    const asks = when(2, "High cards").table;
    expect(asks.seats.filter((s) => s.seat !== 0 && !s.out)).toHaveLength(2);
  });
});
