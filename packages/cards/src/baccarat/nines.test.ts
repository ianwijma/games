import { describe, expect, test } from "vitest";
import { afterEdges } from "./bend";
import { digit, kindOf, takesThird } from "./count";
import { bestCell, CELLS, freeCells, helpFor, LINES, linesOf, type Square, winsOf } from "./nines";

const empty: Square = Array.from({ length: CELLS }, () => null);
/** A card of this worth. */
const of = (worth: number) => (worth === 0 ? 11 : worth - 1);

function lucky(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

describe("a square of nine", () => {
  test("three rows and three columns, and each place is on two of them", () => {
    for (const cell of empty.keys()) {
      expect(LINES.filter((line) => line.includes(cell))).toHaveLength(2);
    }
  });
  test("a line counts its last digit, and wins above the bank", () => {
    const square = [4, 5, 0, 1, 1, 1, 9, 9, 9].map(of);
    expect(linesOf(square).map((l) => l.total)).toEqual([9, 3, 7, 4, 5, 0]);
    expect(winsOf(square, 4)).toBe(3);
    expect(winsOf(square, 9)).toBe(0);
    expect(linesOf([of(7), of(8), ...empty.slice(2)])[0]).toEqual({ cards: 2, total: 5 });
  });
  test("it knows the place that makes a nine", () => {
    // 4 and 5 is 9 already: a picture keeps it.
    const square = [of(4), of(5), ...empty.slice(2)];
    expect(bestCell(square, [0], 0, () => 0)).toBe(2);
    expect(helpFor(square, [0]).get(2)).toBe(1);
    expect(freeCells(square)).toHaveLength(7);
  });
  test("when nothing is known, no place shines more than another", () => {
    const help = [...helpFor(empty, afterEdges(5, 0)).values()];
    expect(Math.max(...help)).toBeLessThan(0.1);
    // With one place left there is nothing to choose either.
    const last = Array.from({ length: CELLS }, (_, k) => (k === 4 ? null : of(3)));
    expect(helpFor(last, [7]).get(4)).toBeLessThan(0.1);
  });
  test("thinking wins: with the edges in sight clearly more than anywhere", () => {
    const luck = lucky(7);
    const draw = () => Math.floor(luck() * 52);
    const rounds = 1500;
    let [thinks, anywhere] = [0, 0];
    for (let r = 0; r < rounds; r++) {
      const [mine, other] = [[...empty], [...empty]];
      for (let n = 0; n < CELLS; n++) {
        const card = draw();
        mine[bestCell(mine, afterEdges(kindOf(card), 3), 0, luck)] = card;
        other[n] = card;
      }
      const bank = [draw(), draw()];
      if (takesThird(digit(bank))) bank.push(draw());
      thinks += winsOf(mine, digit(bank));
      anywhere += winsOf(other, digit(bank));
    }
    expect(thinks / rounds).toBeGreaterThan(2.6);
    expect(anywhere / rounds).toBeLessThan(2.4);
  });
});
