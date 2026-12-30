/**
 * The rules on a small machine of its own: three drums of eight places. So they hold for any machine, and every
 * chance here can be worked out by hand. The game on the site tests them on its own machine as well.
 */
import { describe, expect, it } from "vitest";
import { type Advice, advise, chanceOf, chanceWith, insteadOf, wordsOf } from "./advice";
import { problemsOf } from "./check";
import { countsAs, isDone, type Machine, type Task } from "./machine";
import {
  type Dice,
  finished,
  type Game,
  grown,
  hasJackpot,
  hold,
  newGame,
  newRecords,
  nudge,
  pull,
  skip,
  takeJackpot,
  tick,
} from "./rules";

const [A, B, C, W] = [0, 1, 2, 3];
/** On every drum: 4 of a, 2 of b, 1 of c, and a wild one. */
const small: Machine = {
  signs: ["a", "b", "c", "wild"].map((name) => ({ id: name, name })),
  joker: W,
  strips: [
    [A, B, A, C, A, B, A, W],
    [A, W, A, B, A, C, A, B],
    [B, A, C, A, W, A, B, A],
  ],
  tasks: [
    { level: "easy", id: "a2", says: "2 a", shows: [A, A], need: { some: 2, of: A } },
    { level: "easy", id: "b1", says: "A b", shows: [B], need: { some: 1, of: B } },
    { level: "easy", id: "two", says: "2 the same", shows: [B, B], need: { same: 2 } },
    { level: "easy", id: "a3", says: "3 a", shows: [A, A, A], need: { some: 3, of: A } },
    { level: "middle", id: "c2", says: "2 c", shows: [C, C], need: { some: 2, of: C } },
    ...(["first", "middle", "last"] as const).map((id, i): Task => {
      const at = [0, 1, 2].map((d) => (d === i ? C : null));
      return { level: "middle", id, says: `A c, ${id}`, shows: at, need: { at } };
    }),
    { level: "hard", id: "b3", says: "3 b", shows: [B, B, B], need: { some: 3, of: B } },
    { level: "hard", id: "w2", says: "2 wild", shows: [W, W], need: { some: 2, of: W } },
    { level: "hard", id: "ends", says: "c c", shows: [C, null, C], need: { at: [C, null, C] } },
    { level: "gold", id: "wilds", says: "w w", shows: [W, null, W], need: { at: [W, null, W] } },
  ],
  pays: { easy: 5, middle: 10, hard: 20, gold: 50 },
  ...{ line: 25, full: 100 },
  jackpot: {
    ...{ says: "3 wild", shows: [W, W, W], need: { some: 3, of: W } },
    ...{ starts: 200, grows: 3 },
  },
};
function dice(seed = 5): Dice {
  let a = seed;
  return () => {
    a = (a * 16807) % 2147483647;
    return (a - 1) / 2147483646;
  };
}
const show = (line: number[]) => line.map((s, i) => (small.strips[i] as number[]).indexOf(s));
const task = (id: string) => small.tasks.findIndex((t) => t.id === id);
/** A card of which only one square is open. */
const game = (id: string, line: number[], over: Partial<Game> = {}): Game => ({
  ...newGame(small, newRecords(small).book, dice()),
  card: [task(id), ...Array(8).fill(task("a2"))],
  ticked: [false, ...Array(8).fill(true)],
  ...{ at: show(line), pulls: 1 },
  ...over,
});

describe("any machine", () => {
  it("has as many drums, places and signs as it says", () => {
    const g = newGame(small, newRecords(small).book, dice());
    expect(g.at).toHaveLength(3);
    expect(g.held).toEqual([false, false, false]);
    const luck = dice();
    for (let n = 0; n < 200; n++) {
      for (const at of pull(small, g, luck).at) expect(at).toBeLessThan(8);
    }
    // Past the end of the drum, and back again.
    const edge = game("a2", [A, A, A], { at: [7, 0, 0] });
    expect(nudge(small, edge, 0, 1).at[0]).toBe(0);
    expect(nudge(small, edge, 1, -1).at[1]).toBe(7);
  });
  it("has chances that can be worked out by hand", () => {
    // Two drums that turn once: 2 b and a wild one of 8, both.
    const g = game("b3", [B, A, A]);
    expect(chanceWith(small, g, 0, [0])).toBeCloseTo((3 / 8) ** 2, 6);
    expect(chanceWith(small, { ...g, pulls: 2 }, 0, [0])).toBeCloseTo((1 - (5 / 8) ** 2) ** 2, 6);
    // In a whole turn every drum has three chances.
    expect(chanceOf(small, { some: 3, of: B })).toBeCloseTo((1 - (5 / 8) ** 3) ** 3, 6);
  });
  it("only takes a joker where a joker is asked for", () => {
    expect(isDone(small, { at: [W, null, null] }, [A, B, C])).toBe(false);
    expect(isDone(small, { at: [W, null, null] }, [W, B, C])).toBe(true);
    expect(isDone(small, { some: 2, of: W }, [W, B, C])).toBe(false);
  });
  it("says which sign a joker is, and which drums play no part", () => {
    expect(countsAs(small, { some: 2, of: B }, [B, W, A])).toEqual([B, B, null]);
    expect(countsAs(small, { some: 2, of: B }, [B, W, B])).toEqual([B, null, B]);
    expect(countsAs(small, { each: true }, [C, W, A])).toEqual([C, B, A]);
    expect(countsAs(small, { mirror: true }, [W, C, A])).toEqual([A, C, A]);
    expect(countsAs(small, { groups: [2, 1] }, [B, W, A])).toEqual([B, A, A]);
    expect(countsAs(small, { without: [A] }, [B, W, C])).toEqual([B, W, C]);
    // A joker that is asked for is a joker.
    expect(countsAs(small, { some: 2, of: W }, [W, B, W])).toEqual([W, null, W]);
    expect(countsAs(small, { at: [W, null, null] }, [W, B, C])).toEqual([W, null, null]);
  });
  it("may have no joker", () => {
    const plain: Machine = { ...small, joker: null };
    expect(isDone(plain, { some: 2, of: B }, [B, W, A])).toBe(false);
    expect(isDone(small, { some: 2, of: B }, [B, W, A])).toBe(true);
    // Then the wild one is a sign like any other.
    expect(isDone(plain, { each: true }, [B, W, A])).toBe(true);
    expect(isDone(plain, { same: 2 }, [W, W, A])).toBe(true);
  });
  it("may have drums that are not the same", () => {
    const odd: Machine = { ...small, strips: [...small.strips.slice(0, 2), Array(8).fill(C)] };
    expect(chanceOf(odd, { at: [null, null, C] })).toBeCloseTo(1, 6);
    expect(chanceOf(odd, { at: [C, null, null] })).toBeCloseTo(1 - (6 / 8) ** 3, 6);
  });
});

describe("the check of a machine", () => {
  it("finds nothing wrong with this one", () => expect(problemsOf(small)).toEqual([]));
  it("says what is wrong, with the right number", () => {
    const wrong = (over: Partial<Machine>) => problemsOf({ ...small, ...over }).join("\n");
    const [first, ...rest] = small.tasks;
    if (!first) throw new Error("no tasks");
    expect(wrong({ tasks: [{ ...first, level: "gold" }, ...rest] })).toContain(
      "so it is easy and not gold",
    );
    expect(wrong({ tasks: [...small.tasks, first] })).toContain("Two tasks are called a2");
    expect(wrong({ tasks: small.tasks.filter((t) => t.level !== "gold") })).toContain(
      "0 tasks are gold",
    );
    expect(wrong({ strips: [[A, A, B, C, A, B, A, W], ...small.strips.slice(1)] })).toContain(
      "Drum 1 has the same sign on 1",
    );
    expect(wrong({ strips: [[A, B, C, W], ...small.strips.slice(1)] })).toContain(
      "Drum 2 has 8 places, and the first one 4",
    );
    const often = { says: "1 a", shows: [A], need: { some: 1, of: A }, starts: 10, grows: 1 };
    expect(wrong({ jackpot: often })).toContain("more often than a task");
    expect(wrong({ jackpot: often })).toContain("less than a gold task pays");
  });
});

describe("the jackpot", () => {
  const rich = { ...newRecords(small), pot: 700 };

  it("grows with every pull, and pays all of it once", () => {
    expect(newRecords(small).pot).toBe(200);
    expect(grown(small, rich).pot).toBe(703);
    const g = game("a2", [W, W, W]);
    expect(hasJackpot(small, g)).toBe(true);
    expect(hasJackpot(small, game("a2", [W, C, W]))).toBe(false);
    const { game: after, records } = takeJackpot(small, g, rich);
    expect(after).toMatchObject({ jackpot: 700, coins: 0, turn: g.turn, pulls: g.pulls });
    expect(records).toMatchObject({ pot: 200, jackpots: 1, biggest: 700 });
    // The same line still lies there.
    expect(hasJackpot(small, after)).toBe(false);
    expect(takeJackpot(small, after, records).records).toBe(records);
    // In the next turn it can come again.
    expect(hasJackpot(small, { ...skip(after), pulls: 1 })).toBe(true);
  });
  it("is on top of the card: you may still tick a square, and your best card stays the best card", () => {
    const g = game("c2", [W, W, W]);
    const { game: after, records } = takeJackpot(small, g, rich);
    const last = tick(small, after, 0);
    // The square, three lines and the full card.
    expect(last).toMatchObject({ jackpot: 700, coins: 10 + 3 * 25 + 100 });
    expect(finished(records, last)).toMatchObject({ best: 185, full: 1, cards: 1, pot: 200 });
  });
  it("does not come from the line of the last turn, or after the card", () => {
    expect(hasJackpot(small, game("a2", [W, W, W], { pulls: 3 }))).toBe(false);
    expect(hasJackpot(small, game("a2", [W, W, W], { turn: 10 }))).toBe(false);
    expect(hasJackpot({ ...small, jackpot: null }, game("a2", [W, W, W]))).toBe(false);
  });
});

describe("the advice", () => {
  const on = (g: Game, pot = 200) => {
    const a = advise(small, g, pot) as Advice;
    return { a, words: wordsOf(small, g, a) };
  };
  it("goes for the jackpot when the pot is worth it, and says the chance", () => {
    // Two wild ones lie there. The third comes in 1 of 8, and 3 b for the card in 3 of 8.
    const g = game("b3", [W, W, A], { nudges: 0 });
    const { a, words } = on(g, 700);
    expect(a).toEqual({ do: "hold", drums: [0, 1], aim: "jackpot" });
    expect(words).toBe("Hold these 2: 13% for the jackpot");
    expect(on(g, 300).a).toEqual({ do: "hold", drums: [0, 1], aim: 0 });
  });
  it("goes for the card again when the jackpot was in this turn", () => {
    const g = game("b3", [B, B, A], { hit: 1, jackpot: 700 });
    expect(on(g).a).toEqual({ do: "hold", drums: [0, 1], aim: 0 });
  });
  it("never misses a jackpot that is one nudge away", () => {
    // The wild one of the last drum lies just above the line, and the card has something ready.
    const at = show([W, W, A]);
    at[2] = (small.strips[2] as number[]).indexOf(W) - 1;
    const g = game("c2", [W, W, A], { at, pulls: 0 });
    expect(on(g).a).toEqual({ do: "nudge", drum: 2, way: 1, aim: "jackpot" });
    expect(on(g).words).toBe("One nudge here gives you the jackpot");
    expect(on({ ...g, nudges: 0 }).a).toEqual({ do: "tick", square: 0 });
  });
  it("says what a weaker choice costs, with a digit more when it is small", () => {
    const g = game("w2", [A, A, W], { pulls: 1 });
    const a: Advice & { do: "hold" } = { do: "hold", drums: [2], aim: 0 };
    // One of two drums has to be wild, 1 of 8 each.
    expect(wordsOf(small, g, a)).toBe("Hold this one: 23% for “2\u00a0wild”");
    expect(insteadOf(small, g, a, [0])).toBe("With this one held: 13%. Without: 23%");
    const rare = game("w2", [A, A, A], { pulls: 1 });
    expect(wordsOf(small, rare, { do: "hold", drums: [0], aim: "jackpot" })).toBe(
      "Hold this one: 0% for the jackpot",
    );
    expect(wordsOf(small, rare, { do: "hold", drums: [0], aim: 0 })).toBe(
      "Hold this one: 1.6% for “2\u00a0wild”",
    );
  });
  it("needs drums to hold: with all of them held nothing turns", () => {
    let g = game("a3", [A, A, B], { pulls: 2 });
    for (const drum of [0, 1, 2]) g = hold(g, drum);
    expect(pull(small, g, dice())).toBe(g);
  });
});
