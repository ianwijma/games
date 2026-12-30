/** What the dice table says, and where its chips lie: always the truth, and never before the dice lie still. */
import {
  BOXES,
  boxField,
  FIELDS,
  FIRST,
  isOpen,
  landsOn,
  ONCE,
  paysOf,
  SEVEN,
} from "@games/tumble/craps";
import { describe, expect, test } from "vitest";
import type { DiceTableView } from "../../casino/dice";
import { chipsOf, FIELDS_OF, isLost, ON, onSpot, puckAt, unitOf } from "./cloth";
import { readKnown } from "./Hint";
import { paysShort } from "./look";
import { fieldOf, NEWS, newsNow, newsText, putTells } from "./news";
import { fieldText, lineOf, money, toldText } from "./words";

const view = (more: Partial<DiceTableView> = {}): DiceTableView => ({
  ...{ game: "craps", way: "number", round: 1, phase: "bet", left: null, of: 12 },
  ...{ chips: [25, 50, 100, 250], most: 250, seat: 0, thrower: 0, thrown: 3, roll: null },
  ...{ point: 8, first: true, mine: [], pot: 0, put: 0, took: 0, jumps: 0, ready: false },
  ...{ again: 0, bet: 0, gain: 0, others: [], before: [], sum: 0, mates: [], ...more },
});
const rolled = (a: number, b: number) => ({
  ...{ n: 3, eyes: [a, b] as const },
  thrown: { from: [0, 6, 7] as const, aside: 0, speed: 240, seed: 1 },
});
const around = { nameAt: (seat: number) => ["You", "Mo", "Jo"][seat] ?? "?", sum: 0, ready: false };
const other = (seat: number, more = {}) => ({
  ...{ seat, bets: [], pot: 0, ready: false, gain: 0, ...more },
});

describe("what a field pays", () => {
  test("is said in whole dollars, and is what the rules pay", () => {
    for (const point of BOXES) {
      for (let field = 0; field < FIELDS; field++) {
        if (field === ONCE || !isOpen(field, point)) continue;
        const text = fieldText(field, point, 25);
        const [, put = 0, wins = 0] = (/\$(\d+) wins \$(\d+)$/.exec(text) ?? []).map(Number);
        expect(put).toBe(unitOf(field, point, 25));
        const sum = field === SEVEN ? 7 : field === FIRST ? point : (BOXES[field - 3] as number);
        const [gets, stays] = landsOn([field, put], { sum, point, first: true });
        expect(gets - (stays ? 0 : put), text).toBeCloseTo(wins, 6);
      }
    }
    expect(BOXES.map((n) => paysShort(boxField(n), 6))).toEqual([
      ...["2:1", "3:2", "6:5", "6:5", "3:2", "2:1"],
    ]);
  });
});

describe("the line below the table", () => {
  test("says nothing about dice in the air", () => {
    const flies = view({ phase: "roll", roll: rolled(4, 4), bet: 0 });
    expect(lineOf(flies, true, around)).toBe("8 or 7?");
    expect(lineOf(view({ point: null, phase: "roll", roll: rolled(4, 4) }), true, around)).toBe(
      "4, 5, 6, 8, 9 or 10?",
    );
    const jump = view({ way: "jump", point: null, phase: "roll", pot: 20, thrower: 1 });
    expect(lineOf(jump, true, around)).toBe("Not a 7!");
    expect(lineOf({ ...jump, pot: 0 }, true, around)).toBe("Mo throws");
  });

  test("says what a throw did at number", () => {
    const told = (a: number, b: number, more: Partial<DiceTableView> = {}) =>
      toldText(view({ phase: "told", roll: rolled(a, b), ...more }));
    expect(told(4, 4, { bet: 50, gain: 60 })).toBe("8 came first. You win +$60");
    expect(told(3, 4, { bet: 50, gain: -50 })).toBe("7 came first. You lose $50");
    expect(told(3, 4)).toBe("7 came first");
    expect(told(2, 2)).toBe("4. Still 8 or 7");
    expect(told(2, 3, { bet: 50, gain: 75 })).toBe("5. You win +$75");
    expect(told(2, 2, { point: null })).toBe("The number is 4");
    expect(told(6, 5, { point: null })).toBe("11 is no number to bet on. Again!");
  });

  test("and at jump off, where cents count and a friend can be off already", () => {
    const jump = { way: "jump", point: null, phase: "told", put: 20 } as const;
    const told = (a: number, b: number, more: Partial<DiceTableView> = {}) =>
      toldText(view({ ...jump, roll: rolled(a, b), ...more }));
    expect(told(4, 4, { pot: 25.2, bet: 24, gain: 1 })).toBe("8! Now you have $25.20");
    expect(told(3, 4, { bet: 25.2, gain: -25 })).toBe("7! It took $25.20");
    expect(told(5, 4, { took: 30 })).toBe("9");
    expect(told(6, 6, { took: 2600, bet: 1500, put: 100 })).toMatch(/^The most there is/);
    expect([money(24), money(25.2), money(30.24999), money(1234.5)]).toEqual([
      ...["$24", "$25.20", "$30.24", "$1,234.50"],
    ]);
  });

  test("says who everybody waits for", () => {
    const slow = view({ others: [other(1), other(2, { ready: true })] });
    expect(lineOf(slow, false, { ...around, ready: true })).toBe("Waiting for Mo");
    const more = view({ others: [other(1), other(2)] });
    expect(lineOf(more, false, { ...around, ready: true })).toBe("Waiting for 2 friends");
    const choose = view({ way: "jump", phase: "choose", thrower: 1, pot: 24, point: null });
    expect(lineOf(choose, false, around)).toBe("You have $24. Stay on?");
    const mine = { ...choose, thrower: 0, others: [other(2, { pot: 24 })] };
    expect(lineOf(mine, false, around)).toBe("Waiting for Jo");
    const throws = view({ phase: "throw", thrower: 1 });
    expect(lineOf(throws, false, around)).toBe("Mo throws: 8 or 7?");
  });
});

describe("who is new", () => {
  const now = { way: "number", yours: false, bets: false, takes: false, sum: 0 } as const;
  test("hears one thing at a time, and only what they can do now", () => {
    expect(newsNow([], now)).toBeNull();
    expect(newsNow([], { ...now, yours: true })).toBe("throw");
    expect(newsNow([], { ...now, bets: true })).toBe("first");
    // The rest comes after their first chip.
    const bets = { ...now, bets: true, sum: 25 };
    expect(newsNow(putTells("number", FIRST), { ...now, bets: true })).toBeNull();
    expect(newsNow(putTells("number", FIRST), bets)).toBe("seven");
    expect(newsNow(["first", "seven"], bets)).toBe("box");
    expect(newsNow(putTells("number", boxField(6)), bets)).toBe("seven");
    expect(newsNow(["first", "seven", "box"], bets)).toBeNull();
    const jump = { ...now, way: "jump" } as const;
    expect(newsNow([], { ...jump, bets: true })).toBe("bet");
    expect(newsNow(putTells("jump", 0), { ...jump, bets: true })).toBeNull();
    expect(newsNow(["throw"], { ...jump, yours: true, takes: true })).toBe("take");
    expect(newsNow(["throw", "take"], { ...jump, yours: true, takes: true })).toBeNull();
  });

  test("hears only what is true", () => {
    for (const point of BOXES) {
      const [, often] = newsText("first", point);
      const [, rest] = newsText("seven", point);
      const [comes, seven] = [often, rest].map((text) => Number(/\d+/.exec(text)?.[0]));
      expect((comes ?? 0) + (seven ?? 0)).toBe(100);
      // A fair bet wins as often as it pays little: so the money and the words say the same.
      expect(Math.abs((comes ?? 0) / 100 - 1 / (1 + paysOf(FIRST, point)))).toBeLessThan(0.006);
      const box = fieldOf("box", point) as number;
      expect(isOpen(box, point)).toBe(true);
    }
    expect(newsText("first", 8)[0]).toContain("an 8");
  });

  test("is still new when somebody else wrote in their browser", () => {
    expect(readKnown(null, NEWS)).toEqual([]);
    for (const text of ["{", "7", '{"throw":1}', "null"]) {
      expect(readKnown(text, NEWS)).toEqual([]);
    }
    expect(readKnown('["throw","what",3]', NEWS)).toEqual(["throw"]);
  });
});

describe("the cloth", () => {
  test("no field lies over another one, and the dice that wait are free", () => {
    for (const boxes of Object.values(FIELDS_OF)) {
      for (const [k, a] of boxes.entries()) {
        expect(a.z1).toBeLessThan(6.6);
        for (const b of boxes.slice(k + 1)) {
          const beside = a.x1 <= b.x0 + 1e-6 || b.x1 <= a.x0 + 1e-6;
          expect(beside || a.z1 <= b.z0 || b.z1 <= a.z0).toBe(true);
        }
      }
    }
  });

  test("every chip has a name and a place of its own, also with six at the table", () => {
    const bets = Array.from({ length: FIELDS }, (_, f): [number, number] => [f, 25]);
    const others = [1, 2, 3, 4, 5].map((seat) => other(seat, { bets, pot: 30 }));
    const all = chipsOf(view({ mine: bets, others }));
    expect(new Set(all.map((c) => c.id)).size).toBe(6 * FIELDS);
    expect(new Set(all.map(({ spot }) => `${spot.x} ${spot.z}`)).size).toBe(6 * FIELDS);
    const jump = chipsOf(view({ way: "jump", phase: "throw", pot: 24, others }));
    expect(jump.map((c) => c.much)).toEqual([24, 30, 30, 30, 30, 30]);
    for (const { spot } of jump) expect(Math.abs(spot.x)).toBeLessThan(ON.x1 - 1);
    expect(Math.abs(onSpot(false, 0).x - onSpot(true, 0).x)).toBeGreaterThan(3);
    expect(puckAt(null)).toBeNull();
  });

  test("a chip that is gone was lost, or comes home", () => {
    const told = view({ phase: "told", roll: rolled(3, 4) });
    expect([FIRST, SEVEN, boxField(5)].map((f) => isLost(told, `0.${f}`))).toEqual([
      ...[true, false, true],
    ]);
    const made = view({ phase: "told", roll: rolled(4, 4) });
    // The bet on another box is over too, and comes back.
    expect([FIRST, SEVEN, boxField(5)].map((f) => isLost(made, `0.${f}`))).toEqual([
      ...[false, true, false],
    ]);
    expect(isLost(view(), "0.0")).toBe(false);
    expect(isLost(view({ way: "jump", phase: "told", roll: rolled(3, 4) }), "0")).toBe(true);
  });
});
