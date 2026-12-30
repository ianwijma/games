/** What a slot machine says below its drums, and what it keeps of who knows how it goes. */
import { type Advice, type Game, newGame } from "@games/wheels/slots";
import { describe, expect, test } from "vitest";
import { MACHINES } from "../../casino/slots";
import { lessonsFrom } from "./lessons";
import { adviceText, nextText, overText, paidText } from "./words";

const rules = MACHINES[0];
const CARD = ["plum3", "bell2", "star2", "cherry4", "pairs", "lemon3", "five", "mirror", "ends"];
/** On the fruit machine: three plums, a cherry and a lemon. */
const card = (over: Partial<Game> = {}): Game => ({
  ...newGame(rules, [], () => 0.5),
  card: CARD.map((id) => rules.tasks.findIndex((t) => t.id === id)),
  at: [2, 0, 2, 1, 2].map((s, i) => (rules.strips[i] as readonly number[]).indexOf(s)),
  pulls: 2,
  ...over,
});
const says = (advice: Advice, held: number[] = [], price = 100) =>
  adviceText(
    0,
    { card: card({ held: [0, 1, 2, 3, 4].map((i) => held.includes(i)) }), price },
    advice,
  );

describe("a slot machine says", () => {
  test("what a task pays in dollars, for every price", () => {
    expect(says({ do: "tick", square: 0 })).toBe("Take “3\u00a0plums”: $4");
    expect(says({ do: "tick", square: 0 }, [], 1000)).toBe("Take “3\u00a0plums”: $40");
  });
  test("what to hold, then to pull, and what it costs to hold something else", () => {
    const advice: Advice = { do: "hold", drums: [0, 2, 4], aim: 6 };
    expect(says(advice)).toMatch(/^Hold these 3: \d+% for “5\u00a0the\u00a0same”$/);
    expect(says(advice, [0, 2, 4])).toBe("Now pull the others again");
    expect(says(advice, [0, 1, 2, 4])).toMatch(/^With this one held: .+ Without: /);
  });
  test("what just came out, and why", () => {
    expect(paidText(4, { lines: [], full: false })).toBe("+$4");
    expect(paidText(8, { lines: [[0, 1, 2]], full: false })).toBe("+$8, a line!");
    expect(paidText(28, { lines: [[0, 1, 2]], full: true })).toBe("+$28, a full card!");
    expect(overText({ won: 82, price: 100 })).toBe("This card paid $82 of $100");
  });
  test("what they can do now", () => {
    expect(nextText(0, { card: card({ pulls: 3 }), won: 0 })).toBe("Pull the lever");
    expect(nextText(0, { card: card({ pulls: 3 }), won: 12 })).toBe("$12 so far");
    expect(nextText(0, { card: card(), won: 0 })).toBe("Tap the task that lights up, or pull on");
    const done = CARD.map((id) => id === "plum3");
    expect(nextText(0, { card: card({ ticked: done }), won: 0 })).toBe("Hold what you like");
    expect(nextText(0, { card: card({ ticked: done, pulls: 0 }), won: 0 })).toBe(
      "Nothing on the line",
    );
  });
});

test("whoever is new is told how it goes, and nobody else", () => {
  expect(lessonsFrom(null)).toEqual({ turns: 3, jokers: 3 });
  expect(lessonsFrom("{")).toEqual({ turns: 3, jokers: 3 });
  expect(lessonsFrom('{"turns":0,"jokers":1}')).toEqual({ turns: 0, jokers: 1 });
  expect(lessonsFrom('{"turns":99,"jokers":-1}')).toEqual({ turns: 3, jokers: 3 });
});
