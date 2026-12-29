import { describe, expect, it } from "vitest";
import { type Advice, advise, chanceOf, chanceWith, insteadOf, wordsOf } from "./advice";
import {
  type Dice,
  finished,
  found,
  type Game,
  hold,
  inBook,
  isOver,
  lineAt,
  newCard,
  newGame,
  newRecords,
  nudge,
  pull,
  ready,
  skip,
  tick,
  worth,
} from "./game";
import { readSave, SAVE_KEY, writeSave } from "./store";
import {
  BELL,
  CHERRY,
  JOKER,
  LEMON,
  LEVELS,
  type Level,
  PLACES,
  PLUM,
  type Sign,
  STAR,
  STRIPS,
  TASKS,
} from "./tasks";

/** The same numbers in every run. */
function dice(seed = 5): Dice {
  let a = seed;
  return () => {
    a = (a * 16807) % 2147483647;
    return (a - 1) / 2147483646;
  };
}
const [C, L, P, B, S, J] = [CHERRY, LEMON, PLUM, BELL, STAR, JOKER];
const task = (id: string) => TASKS.findIndex((t) => t.id === id);
const done = (id: string, line: Sign[]) => TASKS[task(id)]?.done(line);
/** Drums that show this line. */
const show = (line: Sign[]) => line.map((s, i) => (STRIPS[i] as readonly Sign[]).indexOf(s));
const CARD = ["plum3", "bell2", "star2", "cherry4", "pairs", "lemon3", "five", "mirror", "ends"];
const game = (line: Sign[], over: Partial<Game> = {}): Game => ({
  ...newGame(newRecords().book, dice()),
  card: CARD.map(task),
  at: show(line),
  pulls: 2,
  ...over,
});

describe("the drums", () => {
  it("have the same signs, so no drum is better than another", () => {
    const sorted = STRIPS.map((strip) => [...strip].sort().join());
    expect(new Set(sorted).size).toBe(1);
    expect(STRIPS.every((strip) => strip.length === PLACES)).toBe(true);
  });
  it("never have the same sign twice in a row: a nudge always changes something", () => {
    for (const strip of STRIPS) {
      for (const [i, s] of strip.entries()) expect(s).not.toBe(strip[(i + 1) % PLACES]);
    }
  });
  it("stop on every place as often as on any other", () => {
    const luck = dice();
    const times = STRIPS.map(() => Array<number>(PLACES).fill(0));
    let g = game([C, C, C, C, C], { pulls: 3 });
    for (let n = 0; n < 16000; n++) {
      g = { ...pull({ ...g, pulls: 3 }, luck) };
      for (const [i, place] of g.at.entries())
        (times[i] as number[])[place] = ((times[i] as number[])[place] ?? 0) + 1;
    }
    for (const n of times.flat()) expect(Math.abs(n - 1000)).toBeLessThan(150);
  });
});

describe("the tasks", () => {
  it("know when they are on the line", () => {
    expect(done("plum3", [P, C, P, L, P])).toBe(true);
    expect(done("plum3", [P, C, P, L, C])).toBe(false);
    expect(done("pairs", [C, L, C, L, B])).toBe(true);
    expect(done("pairs", [C, C, C, L, B])).toBe(false);
    expect(done("full", [C, L, C, L, C])).toBe(true);
    expect(done("full", [C, C, C, C, L])).toBe(false);
    expect(done("mirror", [P, S, C, S, P])).toBe(true);
    expect(done("mirror", [P, S, C, P, S])).toBe(false);
    expect(done("each", [S, B, P, L, C])).toBe(true);
    expect(done("ends", [B, C, C, C, B])).toBe(true);
    expect(done("ends", [C, B, B, B, C])).toBe(false);
    expect(done("rare", [P, B, S, P, C])).toBe(false);
    expect(done("turns", [C, L, C, L, C])).toBe(true);
    expect(done("turns", [L, C, L, C, L])).toBe(false);
  });
  it("take a joker for what you need, once", () => {
    expect(done("plum3", [P, J, P, L, C])).toBe(true);
    expect(done("five", [J, J, J, J, J])).toBe(true);
    expect(done("each", [S, J, P, L, C])).toBe(true);
    // One joker cannot be the third cherry and the second lemon.
    expect(done("full", [C, C, L, J, B])).toBe(false);
    expect(done("full", [C, C, L, L, J])).toBe(true);
    expect(done("middle", [C, C, J, C, C])).toBe(true);
    expect(done("joker2", [J, C, C, C, S])).toBe(false);
  });
  it("show on the card what they ask for", () => {
    for (const t of TASKS) {
      // What is not shown may be anything: here signs that help nobody.
      const line = [0, 1, 2, 3, 4].map((i) => t.shows[i] ?? ([C, L, S, C, L] as const)[i]);
      expect(t.done(line as Sign[]), t.id).toBe(true);
    }
    const looks = TASKS.map((t) => t.shows.join());
    expect(new Set(looks).size).toBe(TASKS.length);
  });
  it("have the level that their chance asks for, six in each", () => {
    const levels = Object.entries(LEVELS) as [Level, number][];
    for (const [i, t] of TASKS.entries()) {
      const chance = chanceOf(i);
      const level = levels.find(([, least]) => chance >= least)?.[0];
      expect(t.level, `${t.says}: ${(chance * 100).toFixed(1)}%`).toBe(level);
    }
    for (const [level] of levels) {
      expect(TASKS.filter((t) => t.level === level)).toHaveLength(6);
    }
  });
});

describe("a turn", () => {
  it("keeps what is held, and turns the rest", () => {
    let g = pull(game([C, C, C, C, C], { pulls: 3 }), dice());
    g = hold(hold(g, 1), 3);
    const next = pull(g, dice(99));
    expect(next.at[1]).toBe(g.at[1]);
    expect(next.at[3]).toBe(g.at[3]);
    expect(next.at).not.toEqual(g.at);
    expect(next.pulls).toBe(1);
  });
  it("has three pulls, and none when everything is held", () => {
    let g = game([C, L, C, L, C], { pulls: 3 });
    for (let i = 0; i < 3; i++) g = pull(g, dice(i + 3));
    expect(g.pulls).toBe(0);
    expect(pull(g, dice())).toBe(g);
    const stuck = game([C, L, C, L, C], { held: Array(5).fill(true) });
    expect(pull(stuck, dice())).toBe(stuck);
  });
  it("holds nothing before the first pull and after the last one", () => {
    for (const pulls of [3, 0]) {
      const g = game([C, L, C, L, C], { pulls });
      expect(hold(g, 0)).toBe(g);
    }
  });
  it("nudges the sign above or below onto the line, three times on a card", () => {
    let g = game([C, L, C, L, C]);
    const [first] = STRIPS as [readonly Sign[]];
    const at = g.at[0] as number;
    expect(lineAt(nudge(g, 0, 1).at)[0]).toBe(first[(at + 1) % PLACES]);
    expect(lineAt(nudge(g, 0, -1).at)[0]).toBe(first[(at + PLACES - 1) % PLACES]);
    for (let i = 0; i < 3; i++) g = nudge(g, 0, 1);
    expect(g.nudges).toBe(0);
    expect(nudge(g, 0, 1)).toBe(g);
    expect(nudge(game([C, L, C, L, C], { pulls: 3 }), 0, 1).nudges).toBe(3);
  });
  it("ticks only what is on the line, and only once", () => {
    const g = game([P, C, P, L, P]);
    expect(ready(g)).toContain(0);
    expect(tick(g, 1)).toBe(g);
    const next = tick(g, 0);
    expect(next).toMatchObject({ turn: 2, pulls: 3, coins: 10, held: Array(5).fill(false) });
    expect(ready({ ...next, pulls: 2 })).not.toContain(0);
    // Before the first pull the line of the last turn still lies there. It counts no more.
    expect(ready(next)).toEqual([]);
  });
  it("pays for a line, for two at once, and for a full card", () => {
    const but = (square: number) => Array.from({ length: 9 }, (_, i) => i !== square);
    expect(
      worth({ card: CARD.map(task), ticked: [false, true, true, ...Array(6).fill(false)] }, 0),
    ).toMatchObject({ coins: 35, full: false });
    expect(worth({ card: CARD.map(task), ticked: but(4) }, 4)).toMatchObject({
      coins: 5 + 4 * 25 + 100,
      full: true,
    });
  });
  it("is over after nine, also without a square", () => {
    let g = game([C, L, C, L, C]);
    for (let i = 0; i < 9; i++) {
      expect(isOver(g)).toBe(false);
      g = skip({ ...g, pulls: 0 });
    }
    expect(isOver(g)).toBe(true);
    expect(skip(g)).toBe(g);
  });
});

describe("a card", () => {
  it("has nine different tasks: three easy, three in between, and three hard ones or gold", () => {
    const luck = dice();
    let gold = 0;
    for (let n = 0; n < 600; n++) {
      const levels = newCard(newRecords().book, luck).map((t) => TASKS[t]?.level);
      const of = (level: string) => levels.filter((l) => l === level).length;
      expect([of("easy"), of("middle"), of("hard") + of("gold")]).toEqual([3, 3, 3]);
      gold += of("gold");
    }
    expect(gold / 600).toBeGreaterThan(0.25);
    expect(gold / 600).toBeLessThan(0.42);
  });
  it("always has one that you miss, until only gold is left", () => {
    const luck = dice();
    for (const [missing, { level }] of TASKS.entries()) {
      if (level === "gold") continue;
      const book = TASKS.map((_, i) => (i === missing ? 0 : 1));
      for (let n = 0; n < 40; n++) expect(newCard(book, luck)).toContain(missing);
    }
  });
  it("goes in your records", () => {
    let records = inBook(newRecords(), task("plum3"));
    expect(found(records)).toBe(1);
    records = finished(records, game([C, L, C, L, C], { coins: 80 }));
    records = finished(records, game([C, L, C, L, C], { coins: 60, ticked: Array(9).fill(true) }));
    expect(records).toMatchObject({ cards: 2, full: 1, best: 80 });
  });
});

describe("the advice", () => {
  const on = (g: Game) => {
    const a = advise(g) as Advice;
    return { a, words: wordsOf(g, a) };
  };
  it("holds what is nearly there, and says for which task", () => {
    const only = (id: string) => CARD.map((name) => name !== id);
    const last = game([P, C, P, L, C], { ticked: only("plum3"), pulls: 1 });
    const { a, words } = on(last);
    expect(a).toMatchObject({ do: "hold", drums: [0, 2], square: 0 });
    // Three drums turn, and 4 of their 16 places are a plum or a joker: 1 - 0.75 ** 3.
    expect(words).toBe("Hold these 2: 58% for “3\u00a0plums”");
    // With two pulls every drum has two chances: 1 - 0.75 ** 6.
    expect(chanceWith({ ...last, pulls: 2 }, 0, [0, 2])).toBeCloseTo(1 - 0.75 ** 6, 5);
  });
  it("names what you go for, and not what is on the line already", () => {
    // Four cherries are there, and the fifth is still to be had: 6 of 16 places are a cherry or a joker.
    const ticked = CARD.map((name) => !["cherry4", "five"].includes(name));
    const { a, words } = on(game([C, C, C, C, B], { ticked, pulls: 1 }));
    expect(a).toMatchObject({ do: "hold", drums: [0, 1, 2, 3], square: CARD.indexOf("five") });
    expect(words).toBe("Hold these 4: 38% for “5\u00a0the\u00a0same”");
  });
  it("says what a weaker choice costs", () => {
    const ticked = CARD.map((name) => name !== "plum3");
    const g = game([P, C, P, L, C], { ticked, pulls: 1 });
    const a = advise(g) as Advice & { do: "hold" };
    // One drum less that turns: 1 - 0.75 ** 2.
    expect(insteadOf(g, a, [1])).toBe("With this one held: 44%. Without: 58%");
    expect(insteadOf(g, a, [1, 3])).toBe("With these 2 held: 25%. Without: 58%");
    expect(insteadOf(g, { ...a, square: null }, [1])).toBe("Better let this one turn again");
  });
  it("takes a square when more pulls bring less", () => {
    const ticked = CARD.map((name) => name !== "plum3");
    expect(on(game([P, C, P, L, P], { ticked })).a).toEqual({ do: "tick", square: 0 });
  });
  it("sees that one nudge is enough", () => {
    const ticked = CARD.map((name) => name !== "ends");
    const [first] = STRIPS as [readonly Sign[]];
    // The bell is just above the line of the first drum.
    const at = show([C, C, C, C, B]);
    at[0] = first.indexOf(B) - 1;
    const g = game([C, C, C, C, B], { ticked, at, pulls: 0 });
    expect(on(g).a).toMatchObject({ do: "nudge", drum: 0, way: 1, square: 8 });
    expect(on({ ...g, nudges: 0 }).a).toEqual({ do: "skip" });
  });
  it("says nothing before the first pull", () => {
    expect(advise(game([C, C, C, C, C], { pulls: 3 }))).toBeNull();
  });
  it("is good: whoever follows it does much better than whoever only pulls", () => {
    const play = (follow: boolean, luck: Dice) => {
      let g = newGame(newRecords().book, luck);
      while (!isOver(g)) {
        g = pull(g, luck);
        for (;;) {
          const a = advise(g);
          if (!a) break;
          if (a.do === "tick") g = tick(g, a.square);
          else if (a.do === "skip") g = skip(g);
          else if (a.do === "nudge") g = follow ? nudge(g, a.drum, a.way) : skip(g);
          else {
            for (const i of follow ? a.drums : []) g = hold(g, i);
            g = pull(g, luck);
          }
          if (g.pulls === 3) break;
          // The next pull begins with nothing held, as when somebody lets all of them go.
          g = { ...g, held: Array(5).fill(false) };
        }
      }
      return g.coins;
    };
    const luck = dice(11);
    const mean = (follow: boolean) =>
      Array.from({ length: 6 }, () => play(follow, luck)).reduce((a, b) => a + b, 0) / 6;
    expect(mean(true)).toBeGreaterThan(mean(false) * 1.5);
  });
});

describe("what is kept", () => {
  const area = () => {
    const all = new Map<string, string>();
    return {
      getItem: (k: string) => all.get(k) ?? null,
      setItem: (k: string, v: string) => void all.set(k, v),
      all,
    };
  };
  it("comes back as it was", () => {
    const to = area();
    const save = {
      game: game([P, C, P, L, C], { turn: 4 }),
      records: inBook(newRecords(), 3),
      lessons: 1,
    };
    writeSave(save, to);
    expect(readSave(to)).toEqual(save);
  });
  it("starts a new card when that one was over or is broken, and keeps the book", () => {
    const records = inBook(newRecords(), 3);
    for (const over of [
      { turn: 10 },
      { at: [99, 0, 0, 0, 0] },
      { card: [0, 0, 0, 0, 0, 0, 0, 0, 0] },
      { pulls: -1 },
    ]) {
      const to = area();
      writeSave({ game: game([C, L, C, L, C], over), records, lessons: 0 }, to);
      expect(readSave(to)).toEqual({ game: null, records, lessons: 0 });
    }
  });
  it("is nothing when it is no game at all", () => {
    for (const text of ["", "{", "null", '{"version":99}', '{"version":1}']) {
      const to = area();
      to.setItem(SAVE_KEY, text);
      expect(readSave(to)).toBeNull();
    }
    expect(readSave(null)).toBeNull();
  });
});
