import { describe, expect, test } from "vitest";
import { afterEdges, type Edges } from "./bend";
import {
  ANY,
  bankChoice,
  bankTakes,
  chancesOf,
  digit,
  ENDS,
  KINDS,
  kindOf,
  known,
  type May,
  often,
  paysNow,
  priceOf,
  sideChoice,
  worth,
} from "./count";

const near = (a: number, b: number, digits = 10) => expect(a).toBeCloseTo(b, digits);

describe("what a hand is worth", () => {
  test("only the last digit counts, and a ten and pictures are nothing", () => {
    expect(digit([6, 7])).toBe(5); // 7 and 8
    expect(digit([0, 13, 26])).toBe(3); // three aces
    expect(digit([9, 10, 11, 12])).toBe(0);
    expect([9, 10, 12].map(kindOf)).toEqual([10, 0, 0]);
  });
  test("what a hand of its own ends on comes to one", () => {
    near(
      ENDS.reduce((a, b) => a + b, 0),
      1,
    );
    // Six to nine is where a hand can stop, so they come twice as often.
    expect(ENDS[9]).toBeGreaterThan((ENDS[5] ?? 0) * 1.9);
  });
});

describe("one rule for both sides", () => {
  test("both win exactly as often", () => {
    const { win, tie } = chancesOf([], []);
    near(win * 2 + tie, 1);
    near(win, 0.45298, 4);
    near(tie, 0.09405, 4);
  });
  test("what one side wins the other loses, whatever is known", () => {
    const hands: [May[], May[]][] = [
      [[known(3)], [known(8), known(2)]],
      [
        [ANY, afterEdges(7, 2)],
        [known(4), known(9)],
      ],
      [
        [known(1), known(2), afterEdges(9, 1)],
        [known(5), known(12)],
      ],
    ];
    for (const [a, b] of hands) {
      const [mine, theirs] = [chancesOf(a, b), chancesOf(b, a)];
      near(mine.tie, theirs.tie);
      near(mine.win + theirs.win + mine.tie, 1);
    }
  });
  test("an 8 or a 9 ends it: nobody gets a third card", () => {
    // 3 and 5 is 8. The other side has 2 and 5, and would have stayed anyway.
    expect(chancesOf([known(2), known(4)], [known(1), known(4)])).toEqual({ win: 1, tie: 0 });
    // Against a 9 a hand of nothing cannot be saved by a third card.
    expect(chancesOf([known(12), known(11)], [known(8), known(10)])).toEqual({ win: 0, tie: 0 });
  });
});

describe("the price of a bet halfway is fair", () => {
  /** What it is worth now has to be the mean of what it is worth after the next thing that you see. */
  const meanAfter = (hand: May[], theirs: May[], edges: Edges) => {
    const groups = new Map<string, { may: May; often: number }>();
    for (const kind of KINDS) {
      const may = afterEdges(kind, edges);
      const key = may.join();
      const group = groups.get(key) ?? { may, often: 0 };
      groups.set(key, { may, often: group.often + often(kind) / 13 });
    }
    return [...groups.values()].reduce(
      (sum, g) => sum + g.often * priceOf(chancesOf([...hand, g.may], theirs)),
      0,
    );
  };
  test.each([1, 2, 3] as const)("seeing edges %i changes nothing on average", (edges) => {
    for (const theirs of [[], [known(5), known(12)], [known(8), known(0)]]) {
      for (const hand of [[], [known(3)], [known(1), known(1)]]) {
        const now = priceOf(chancesOf(hand, theirs));
        near(meanAfter(hand, theirs, edges), now);
      }
    }
  });
  test("a dollar that goes on it now comes back once, on average", () => {
    for (const hand of [[known(3)], [known(6)], [known(3), known(2)]]) {
      const c = chancesOf(hand, [known(4), known(12)]);
      const pays = paysNow(c) as number;
      near(c.win * (pays + 1) + c.tie, 1);
    }
  });
  test("what is decided has no price", () => {
    expect(paysNow({ win: 0, tie: 0.4 })).toBeNull();
    expect(paysNow({ win: 1, tie: 0 })).toBeNull();
  });
});

describe("the old form, where both choose", () => {
  test("the bank's own best choice is the table of the casinos, but for a hair", () => {
    let worst = 0;
    for (let bank = 0; bank <= 7; bank++) {
      for (const third of [null, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9]) {
        const { card, stay } = bankChoice(bank, third);
        const better = priceOf(card) - priceOf(stay);
        if (better > 0 !== bankTakes(bank, third)) worst = Math.max(worst, Math.abs(better));
      }
    }
    // Three against a nine, five against a four, six when they stay: those are the famous hard ones.
    expect(worst).toBeLessThan(0.08);
  });
  test("against the bank: a card with four or less, none with six or more, and five is a real question", () => {
    for (let mine = 0; mine <= 7; mine++) {
      const { card, stay } = sideChoice(mine);
      const better = priceOf(card) - priceOf(stay);
      if (mine <= 4) expect(better).toBeGreaterThan(0.05);
      if (mine === 5) expect(Math.abs(better)).toBeLessThan(0.05);
      if (mine >= 6) expect(better).toBeLessThan(-0.05);
    }
  });
  test("a kind is worth its last digit", () => {
    expect(KINDS.map(worth)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 0]);
  });
});
