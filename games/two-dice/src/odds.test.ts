/** Is every bet exactly fair? Worked out, and not thrown: a dollar brings back a dollar. */
import { createRandom } from "@games/game";
import { describe, expect, test } from "vitest";
import { CREW, guestBets, guestGoesOn, guestJumps } from "./crew";
import {
  BOARD_TURNS,
  BOXES,
  boxField,
  boxOf,
  FIELDS,
  FIRST,
  growsBy,
  isOpen,
  landsOn,
  ONCE,
  paysOf,
  SEVEN,
  type Stake,
  smallest,
  unitOf,
  waysOf,
} from "./odds";

const SUMS = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
const chance = (sum: number) => waysOf(sum) / 36;

/** What a bet brings in all, on average, until the number or a 7 is there. */
function worth(bet: Stake, point: number): number {
  let brings = 0;
  let stays = 0;
  for (const sum of SUMS) {
    const [gain, stay] = landsOn(bet, { sum, point, first: true });
    brings += chance(sum) * gain;
    if (stay) stays += chance(sum);
  }
  // As long as it stays, it is the same bet once more.
  return stays > 0 ? brings / (1 - stays) : brings;
}

test("two dice are together what they are", () => {
  expect(SUMS.map(waysOf)).toEqual([1, 2, 3, 4, 5, 6, 5, 4, 3, 2, 1]);
  expect(SUMS.reduce((all, sum) => all + chance(sum), 0)).toBeCloseTo(1, 12);
});

describe("the bets on the cloth", () => {
  test("bring back a dollar for every dollar, whatever the number is", () => {
    for (const point of BOXES) {
      for (let field = 0; field < FIELDS; field++) {
        if (!isOpen(field, point)) continue;
        expect(worth([field, 60], point), `field ${field} with ${point}`).toBeCloseTo(60, 9);
      }
    }
  });

  test("pay whole dollars for every number of chips", () => {
    for (const each of [100, 200, 500, 1000]) {
      for (const point of BOXES) {
        for (let field = 0; field < FIELDS; field++) {
          if (!isOpen(field, point)) continue;
          const unit = unitOf(field, point, smallest(each));
          expect(Number.isInteger(unit)).toBe(true);
          expect(unit).toBeLessThanOrEqual(each);
          for (const sum of SUMS) {
            const [gain] = landsOn([field, unit * 3], { sum, point, first: true });
            expect(Number.isInteger(gain)).toBe(true);
          }
        }
      }
    }
  });

  test("say what they win", () => {
    expect([4, 5, 6, 8, 9, 10].map((n) => 10 * paysOf(FIRST, n))).toEqual([20, 15, 12, 12, 15, 20]);
    // On the 7 you put down more, and win a chip.
    expect([4, 5, 6].map((n) => unitOf(SEVEN, n, 10))).toEqual([20, 15, 12]);
    for (const n of BOXES) expect(unitOf(SEVEN, n, 10) * paysOf(SEVEN, n)).toBeCloseTo(10, 12);
    expect(paysOf(boxField(9), 6)).toBe(1.5);
  });

  test("a box pays again and again, and comes back when the number is there", () => {
    const eight: Stake = [boxField(8), 20];
    const at = (sum: number) => landsOn(eight, { sum, point: 6, first: false });
    expect(at(8)).toEqual([24, true]);
    expect(at(5)).toEqual([0, true]);
    expect(at(6)).toEqual([20, false]);
    expect(at(7)).toEqual([0, false]);
  });

  test("this throw is only for this throw", () => {
    const at = (sum: number, first = true) => landsOn([ONCE, 10], { sum, point: 5, first });
    expect(SUMS.map((sum) => at(sum)[0])).toEqual([40, 20, 20, 0, 0, 0, 0, 20, 20, 20, 40]);
    expect(SUMS.every((sum) => !at(sum)[1])).toBe(true);
    expect(at(12, false)).toEqual([0, false]);
  });

  test("the box of the number itself is closed: that is the same bet", () => {
    expect(isOpen(boxField(6), 6)).toBe(false);
    expect(isOpen(boxField(8), 6)).toBe(true);
    expect([FIRST, SEVEN, ONCE].every((f) => isOpen(f, 6))).toBe(true);
    expect(isOpen(FIELDS, 6)).toBe(false);
    expect(boxOf(ONCE)).toBeNull();
  });
});

test("one more throw on the ladder is worth exactly what you have", () => {
  const next = SUMS.reduce((all, sum) => all + chance(sum) * growsBy(sum), 0);
  expect(next).toBeCloseTo(1, 12);
  expect(growsBy(7)).toBe(0);
});

describe("the computer players", () => {
  test("only bet what they have, on open fields, in whole chips", () => {
    const random = createRandom(4);
    for (const guest of CREW) {
      for (const point of BOXES) {
        for (let k = 0; k < 12; k++) {
          const bets = guestBets(guest, { point, much: 100, chip: 10 }, random);
          expect(bets.length).toBeGreaterThan(0);
          expect(bets.reduce((sum, [, much]) => sum + much, 0)).toBeLessThanOrEqual(100);
          for (const [field, much] of bets) {
            expect(isOpen(field, point)).toBe(true);
            expect(much % unitOf(field, point, 10)).toBe(0);
          }
        }
      }
    }
  });

  test("do not all jump off at the same time", () => {
    const random = createRandom(9);
    const on = (has: number) => CREW.filter((g) => !guestJumps(g, has, random)).length;
    expect(on(1.1)).toBeGreaterThan(12);
    const middle = on(1.9);
    expect(middle).toBeGreaterThan(3);
    expect(middle).toBeLessThan(15);
    expect(on(8)).toBe(0);
  });

  test("lock what is lit when there is enough, and never in the last turn", () => {
    const [odette] = CREW;
    if (!odette) throw new Error("nobody");
    expect(guestGoesOn(odette, 1, 5, BOARD_TURNS - 1)).toBe(true);
    expect(guestGoesOn(odette, 3, 3, 2)).toBe(false);
    expect(guestGoesOn(odette, 5, 1, 0)).toBe(true);
  });

  test("have names of their own", () => {
    expect(new Set(CREW.map((g) => g.name)).size).toBe(CREW.length);
    expect(CREW.length).toBe(19);
  });
});
