/** What the screen says, and what it expects before the host has answered. */
import { createRandom } from "@games/game";
import { describe, expect, test } from "vitest";
import { foresee } from "./foresee";
import { type Action, DEALERS, DEFAULTS, game, type State } from "./game";
import { endText, oftenText, sumText, toldOf } from "./words";

const [ACE, SIX, SEVEN, NINE, TEN, KING] = [0, 5, 6, 8, 9, 12] as const;

function table(seats: number, ...cards: number[]) {
  const ctx = { now: 0, random: createRandom(3) };
  const players = Array.from({ length: seats }, (_, k) => `p${k}`);
  const state: State = game.setup({ ...ctx, players, config: DEFAULTS });
  state.table.shoe.cards.push(...cards.reverse());
  return {
    state,
    does: (seat: number, action: Action) =>
      game.apply(state, action, { ...ctx, actor: `p${seat}` }),
    // A copy, as every page gets one over the line.
    view: () => structuredClone(game.view(state, "p0")),
  };
}

test("an ace is two numbers, until no more cards come", () => {
  expect(sumText([], false)).toBe("");
  expect(sumText([ACE, SIX], false)).toBe("7 / 17");
  expect(sumText([ACE, SIX], true)).toBe("17");
  expect(sumText([ACE, KING], false)).toBe("21");
  expect(sumText([ACE, SIX, KING], false)).toBe("17");
});

describe("what a round brought you", () => {
  const plays = (seats: number, cards: number[], dealer = 0) => {
    const own = table(seats, ...cards);
    own.state.dealer = dealer;
    for (let k = 0; k < seats; k++) own.does(k, { type: "deal", much: 10 });
    for (let k = 0; k < seats; k++) {
      if (own.state.table.phase === "turn") own.does(k, { type: "choose", choice: "stand" });
    }
    return toldOf(own.view(), 0);
  };
  test("won, lost, a draw, and why", () => {
    expect(plays(1, [TEN, NINE, KING, SEVEN, KING])).toEqual({
      ...{ much: "+10", why: "Ruth is over 21", how: "won" },
    });
    expect(plays(1, [TEN, NINE, SEVEN, KING])).toEqual({ much: "−10", why: "", how: "lost" });
    expect(plays(1, [TEN, NINE, NINE, KING])).toEqual({ much: "Draw", why: "", how: "draw" });
    expect(plays(1, [ACE, NINE, KING, KING])).toMatchObject({ much: "+15", how: "won" });
  });
  test("with friends it says when all of you win", () => {
    const why = plays(2, [TEN, TEN, NINE, KING, KING, SEVEN, KING])?.why;
    expect(why).toBe("Ruth is over 21: all of you win");
  });
  test("a dealer who takes a draw says so", () => {
    const last = DEALERS.length - 1;
    expect(plays(1, [TEN, NINE, NINE, KING], last)?.why).toBe("A draw is for Bruno");
  });
  test("nothing before the end, and nothing for who was not in it", () => {
    const own = table(2, TEN, NINE, SEVEN, KING);
    expect(toldOf(own.view(), 0)).toBeNull();
    own.state.purses[0] = 0;
    own.does(1, { type: "deal", much: 10 });
    own.does(1, { type: "choose", choice: "stand" });
    expect(own.state.table.phase).toBe("paid");
    expect(toldOf(own.view(), 0)).toBeNull();
    expect(toldOf(own.view(), 1)).not.toBeNull();
  });
});

test("a chance is never said more exactly than it was measured", () => {
  expect(oftenText(0.6)).toBe("about half of the evenings");
  expect(oftenText(0.335)).toBe("about 1 evening in 3");
  expect(oftenText(0.026)).toBe("about 1 evening in 40");
  expect(oftenText(0.0083)).toBe("about 1 evening in 100");
});

test("the end of an evening", () => {
  const own = table(1);
  const at = (dealer: number, tray: number) => ({ ...own.view(), dealer, tray });
  expect(endText(at(0, 20), true)).toBe("Ruth has all your chips");
  expect(endText(at(1, 20), true)).toBe("You got past Ruth");
  expect(endText(at(3, 20), true)).toBe("You got past 3 dealers, up to Vera");
  // Whoever began against Otto did not get past Ruth and Stella.
  const later = (dealer: number) => ({
    ...at(dealer, 20),
    config: { ...DEFAULTS, first: 2 },
  });
  expect(endText(later(2), true)).toBe("Otto has all your chips");
  expect(endText(later(3), true)).toBe("You got past Otto");
  expect(endText(later(4), true)).toBe("You got past 2 dealers, up to Bruno");
  expect(endText(at(4, 0), true)).toBe("You broke every bank!");
  expect(endText(at(4, 0), false)).toBe("Together you broke every bank!");
});

describe("what the page expects is what the host then says", () => {
  test("chips down, more of them, and back", () => {
    const own = table(2);
    for (const much of [5, 30, 0, 25]) {
      const before = own.view();
      own.does(0, { type: "stake", much });
      expect(foresee(before, 0, much)).toEqual(own.view());
    }
  });
  test("after a round the first chip takes the cards away", () => {
    const own = table(1, TEN, NINE, KING, SEVEN, KING);
    own.does(0, { type: "deal", much: 10 });
    own.does(0, { type: "choose", choice: "stand" });
    const before = own.view();
    own.does(0, { type: "stake", much: 25 });
    expect(foresee(before, 0, 25)).toEqual(own.view());
  });
  test("nothing on its way, or no time to bet: then it is what it is", () => {
    const own = table(1, TEN, NINE, KING, SEVEN);
    const view = own.view();
    expect(foresee(view, 0, null)).toBe(view);
    expect(foresee(view, -1, 5)).toBe(view);
    own.does(0, { type: "deal", much: 10 });
    const turn = own.view();
    expect(foresee(turn, 0, 5)).toBe(turn);
  });
});
