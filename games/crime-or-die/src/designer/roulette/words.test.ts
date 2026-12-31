/** What the roulette table says, which chips lie there, and that the page and the owner's device count the same. */
import { FIELDS, RED } from "@games/wheels";
import { expect, test } from "vitest";
import { BoardGame, FIELD, GO } from "../../casino/board";
import type { BoardView, Stake } from "../../casino/boardview";
import { FREE, House } from "../../casino/house";
import { Rng } from "../../map/num";
import { alike, endText, heap, nameOf, on, pileOf, resultText, whoText, wonOf } from "./words";

test("chips together, by field", () => {
  const taps: Stake[] = [
    [RED, 25],
    [17, 25],
    [RED, 50],
  ];
  expect(heap(taps)).toEqual([
    [RED, 75],
    [17, 25],
  ]);
  expect(on(taps, RED)).toBe(75);
  expect(alike(heap(taps), [heap(taps)[1] as Stake, heap(taps)[0] as Stake])).toBe(true);
  expect(alike(heap(taps), [[RED, 75]])).toBe(false);
});

test("a stack is made of the chips that you tapped, and never too high", () => {
  const pile = pileOf([25, 50, 100, 250]);
  expect(pile(75, true, [25, 25, 25])).toEqual([25, 25, 25]);
  // After a reload nobody knows them, and of a friend it only has to look like as much.
  expect(pile(75, true, [])).toEqual([50, 25]);
  expect(pile(250, true, Array(10).fill(25))).toEqual([250]);
  expect(pile(175, false, [])).toEqual([100, 50, 25]);
  for (let much = 25; much <= 2000; much += 25) {
    expect(pile(much, true, []).length).toBeLessThanOrEqual(6);
    expect(pile(much, false, []).length).toBeLessThanOrEqual(3);
  }
});

test("what it says at the end", () => {
  const mine: Stake[] = [
    [RED, 50],
    [17, 25],
  ];
  expect(endText(mine, 17)).toBe("17, black. You win +$825");
  expect(endText(mine, 3)).toBe("3, red. You win +$25");
  expect(endText(mine, 2)).toBe("2, black. You lose $75");
  // Nobody loses anything on zero.
  expect(endText(mine, 0)).toBe("Zero. You keep $75");
  expect(endText([], 0)).toBe(resultText(0));
});

test("every field has a short name, and a crowd too", () => {
  const names = FIELDS.map((_, field) => nameOf(field));
  expect(new Set(names).size).toBe(FIELDS.length);
  expect([names[0], names[17], names[RED]]).toEqual(["Zero", "17", "Red"]);
  expect(whoText(["Mo"])).toBe("Mo");
  expect(whoText(["Mo", "Jo"])).toBe("Mo and Jo");
  expect(whoText(["Mo", "Jo", "Kit"])).toBe("Mo and 2 more");
});

test("the page counts what the owner's device pays", () => {
  const rng = new Rng(5, 9);
  // Not more of them: for every spin a real ball has to be found.
  for (let seed = 0; seed < 12; seed++) {
    const table = new BoardGame(new House(3, FREE), new Rng(seed, 1));
    table.sit(0);
    for (let k = 0; k < 6; k++) table.ask(0, FIELD + rng.int(FIELDS.length), 50, 1e6);
    table.ask(0, GO, 0, 1e6);
    const view = () => table.view(0) as BoardView;
    for (let t = 0; t < 20 && view().phase !== "paid"; t += 0.05) table.step(0.05);
    const { mine, result, won } = view();
    expect(wonOf(mine, result[0] as number)).toBe(won);
  }
});
