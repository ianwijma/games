/** The rules on the machine of this game. On a machine of any shape they are tested in `packages/wheels`. */
import {
  type Advice,
  advise,
  chanceOf,
  countsAs,
  type Dice,
  finished,
  found,
  type Game,
  grown,
  hasJackpot,
  hold,
  inBook,
  isDone,
  isOver,
  jokerHelps,
  lineAt,
  madeOf,
  newCard,
  newGame,
  newRecords,
  nudge,
  placesOf,
  problemsOf,
  pull,
  ready,
  type Sign,
  skip,
  tick,
  wordsOf,
  worth,
} from "@games/wheels/slots";
import { describe, expect, it } from "vitest";
import { BELL, CHERRY, fruit, JOKER, LEMON, PLUM, STAR } from "./machines/fruit";
import { fruitKind } from "./machines/fruit-kind";
import { street } from "./machines/street";
import { streetKind } from "./machines/street-kind";
import { JOKERS, keyOf, readSave, writeSave } from "./store";
import { rig } from "./testing";

/** The same numbers in every run. */
function dice(seed = 5): Dice {
  let a = seed;
  return () => {
    a = (a * 16807) % 2147483647;
    return (a - 1) / 2147483646;
  };
}
const [C, L, P, B, S, J] = [CHERRY, LEMON, PLUM, BELL, STAR, JOKER];
const { strips, tasks } = fruit;
const PLACES = placesOf(fruit);
const task = (id: string) => tasks.findIndex((t) => t.id === id);
const done = (id: string, line: Sign[]) => {
  const need = tasks[task(id)]?.need;
  return need && isDone(fruit, need, line);
};
/** Drums that show this line. */
const show = (line: Sign[]) => line.map((s, i) => (strips[i] as readonly Sign[]).indexOf(s));
const CARD = ["plum3", "bell2", "star2", "cherry4", "pairs", "lemon3", "five", "mirror", "ends"];
const book = newRecords(fruit).book;
const game = (line: Sign[], over: Partial<Game> = {}): Game => ({
  ...newGame(fruit, book, dice()),
  card: CARD.map(task),
  at: show(line),
  pulls: 2,
  ...over,
});

describe("a machine", () => {
  it("is as good as it says: this one, and another one with other signs", () => {
    expect(problemsOf(fruit)).toEqual([]);
    expect(problemsOf(street)).toEqual([]);
    // Another shape too, or it would prove little.
    expect(placesOf(street)).not.toBe(PLACES);
    expect(street.signs.length).not.toBe(fruit.signs.length);
  });
  it("has six tasks of every level here", () => {
    for (const level of ["easy", "middle", "hard", "gold"]) {
      expect(tasks.filter((t) => t.level === level)).toHaveLength(6);
    }
  });
  it("is kept under a name of its own", () => {
    expect(keyOf(fruitKind)).toBe("games:slot-machine");
    expect(keyOf(streetKind)).not.toBe(keyOf(fruitKind));
  });
  it("stops on every place as often as on any other", () => {
    const luck = dice();
    const times = strips.map(() => Array<number>(PLACES).fill(0));
    const g = game([C, C, C, C, C], { pulls: 3 });
    for (let n = 0; n < 16000; n++) {
      for (const [i, place] of pull(fruit, g, luck).at.entries()) {
        const own = times[i] as number[];
        own[place] = (own[place] ?? 0) + 1;
      }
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
  it("say what a joker is, on every line of every machine", () => {
    // With the signs that it counts as in place of the jokers, it has to be done without any joker.
    const wrong: string[] = [];
    let checked = 0;
    for (const m of [fruit, street]) {
      const [signs, drums] = [m.signs.length, m.strips.length];
      for (let n = 0; n < signs ** drums; n++) {
        const line = Array.from({ length: drums }, (_, i) => Math.floor(n / signs ** i) % signs);
        for (const { id, need } of m.tasks) {
          if (!isDone(m, need, line)) continue;
          checked++;
          const as = countsAs(m, need, line);
          const real = as.every((s, i) => s === null || s === line[i] || line[i] === m.joker);
          const good = isDone(
            { ...m, joker: null },
            need,
            as.map((s) => s ?? -1),
          );
          if (!real || !good) wrong.push(`${id}: ${line} as ${as}`);
        }
      }
    }
    expect(wrong.slice(0, 5)).toEqual([]);
    expect(checked).toBeGreaterThan(20000);
  });
  it("show why they are ready: the line of somebody who thought that it was broken", () => {
    const card = [
      "middle",
      "lemon3",
      "cherry5",
      "four",
      "plum3",
      "each",
      "cherry4",
      "pairs",
      "rare",
    ];
    const ticked = card.map((id) => ["lemon3", "cherry4", "pairs"].includes(id));
    const g = game([J, L, J, L, L], { card: card.map(task), ticked, turn: 6 });
    expect(ready(fruit, g)).toEqual([0, 3]);
    // The joker in the middle is the plum. For four alike it takes one more lemon, and not two.
    expect(madeOf(fruit, g, 0)).toEqual([null, null, P, null, null]);
    expect(madeOf(fruit, g, 3)).toEqual([L, L, null, L, L]);
    expect(jokerHelps(fruit, g)).toEqual({ drum: 2, as: P, square: 0 });
  });
  it("say nothing about a joker that does not help", () => {
    // Three lemons are there without it.
    expect(jokerHelps(fruit, game([L, L, L, C, J]))).not.toBeNull();
    const only = { ticked: CARD.map((id) => id !== "lemon3") };
    expect(jokerHelps(fruit, game([L, L, L, C, J], only))).toBeNull();
    expect(jokerHelps(fruit, game([P, C, P, L, P]))).toBeNull();
  });
  it("can be asked for in a test version, on every machine", () => {
    for (const m of [fruit, street]) {
      const luck = dice();
      for (let n = 0; n < 50; n++) {
        const before = hold(pull(m, newGame(m, newRecords(m).book, luck), luck), 2);
        const next = rig(m, before, "joker", luck);
        expect(jokerHelps(m, next)?.drum).toBe(2);
        // A drum that is held does not turn, so it would show something else.
        expect(next.held).not.toContain(true);
        expect(hasJackpot(m, rig(m, before, "jackpot", luck))).toBe(true);
      }
    }
  });
});

describe("a turn", () => {
  it("keeps what is held, and turns the rest", () => {
    let g = pull(fruit, game([C, C, C, C, C], { pulls: 3 }), dice());
    g = hold(hold(g, 1), 3);
    const next = pull(fruit, g, dice(99));
    expect(next.at[1]).toBe(g.at[1]);
    expect(next.at[3]).toBe(g.at[3]);
    expect(next.at).not.toEqual(g.at);
    expect(next.pulls).toBe(1);
  });
  it("has three pulls, and none when everything is held", () => {
    let g = game([C, L, C, L, C], { pulls: 3 });
    for (let i = 0; i < 3; i++) g = pull(fruit, g, dice(i + 3));
    expect(g.pulls).toBe(0);
    expect(pull(fruit, g, dice())).toBe(g);
    const stuck = game([C, L, C, L, C], { held: Array(5).fill(true) });
    expect(pull(fruit, stuck, dice())).toBe(stuck);
  });
  it("holds nothing before the first pull and after the last one", () => {
    for (const pulls of [3, 0]) {
      const g = game([C, L, C, L, C], { pulls });
      expect(hold(g, 0)).toBe(g);
    }
  });
  it("nudges the sign above or below onto the line, three times on a card", () => {
    let g = game([C, L, C, L, C]);
    const [first] = strips as [readonly Sign[]];
    const at = g.at[0] as number;
    const sign = (way: 1 | -1) => lineAt(fruit, nudge(fruit, g, 0, way).at)[0];
    expect(sign(1)).toBe(first[(at + 1) % PLACES]);
    expect(sign(-1)).toBe(first[(at + PLACES - 1) % PLACES]);
    for (let i = 0; i < 3; i++) g = nudge(fruit, g, 0, 1);
    expect(g.nudges).toBe(0);
    expect(nudge(fruit, g, 0, 1)).toBe(g);
    expect(nudge(fruit, game([C, L, C, L, C], { pulls: 3 }), 0, 1).nudges).toBe(3);
  });
  it("ticks only what is on the line, and only once", () => {
    const g = game([P, C, P, L, P]);
    expect(ready(fruit, g)).toContain(0);
    expect(tick(fruit, g, 1)).toBe(g);
    const next = tick(fruit, g, 0);
    expect(next).toMatchObject({ turn: 2, pulls: 3, coins: 10, held: Array(5).fill(false) });
    expect(ready(fruit, { ...next, pulls: 2 })).not.toContain(0);
    // Before the first pull the line of the last turn still lies there. It counts no more.
    expect(ready(fruit, next)).toEqual([]);
  });
  it("pays for a line, for more at once, and for a full card", () => {
    const but = (square: number) => Array.from({ length: 9 }, (_, i) => i !== square);
    const card = CARD.map(task);
    const row = [false, true, true, ...Array(6).fill(false)];
    expect(worth(fruit, { card, ticked: row }, 0)).toMatchObject({ coins: 35, full: false });
    const last = { coins: 5 + 4 * 25 + 100, full: true };
    expect(worth(fruit, { card, ticked: but(4) }, 4)).toMatchObject(last);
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
      const card = newCard(fruit, book, luck);
      expect(new Set(card).size).toBe(9);
      const levels = card.map((t) => tasks[t]?.level);
      const of = (level: string) => levels.filter((l) => l === level).length;
      expect([of("easy"), of("middle"), of("hard") + of("gold")]).toEqual([3, 3, 3]);
      gold += of("gold");
    }
    expect(gold / 600).toBeGreaterThan(0.25);
    expect(gold / 600).toBeLessThan(0.42);
  });
  it("always has one that you miss, until only gold is left", () => {
    const luck = dice();
    for (const [missing, { level }] of tasks.entries()) {
      if (level === "gold") continue;
      const all = tasks.map((_, i) => (i === missing ? 0 : 1));
      for (let n = 0; n < 40; n++) expect(newCard(fruit, all, luck)).toContain(missing);
    }
  });
  it("goes in your records", () => {
    let records = inBook(newRecords(fruit), task("plum3"));
    expect(found(records)).toBe(1);
    records = finished(records, game([C, L, C, L, C], { coins: 80 }));
    // A jackpot does not make it a better card.
    records = finished(records, game([C, L, C, L, C], { coins: 60, jackpot: 900 }));
    expect(records).toMatchObject({ cards: 2, full: 0, best: 80 });
  });
});

describe("the advice", () => {
  const on = (g: Game, pot = 250) => {
    const a = advise(fruit, g, pot) as Advice;
    return { a, words: wordsOf(fruit, g, a) };
  };
  it("holds what is nearly there, and says for which task", () => {
    const ticked = CARD.map((name) => name !== "plum3");
    const { a, words } = on(game([P, C, P, L, C], { ticked, pulls: 1 }));
    expect(a).toMatchObject({ do: "hold", drums: [0, 2], aim: 0 });
    // Three drums turn, and 4 of their 16 places are a plum or a joker: 1 - 0.75 ** 3.
    expect(words).toBe("Hold these 2: 58% for “3\u00a0plums”");
  });
  it("names what you go for, and not what is on the line already", () => {
    // Four cherries are there, and the fifth is still to be had: 6 of 16 places are a cherry or a joker.
    const ticked = CARD.map((name) => !["cherry4", "five"].includes(name));
    const { a, words } = on(game([C, C, C, C, B], { ticked, pulls: 1 }));
    expect(a).toMatchObject({ do: "hold", drums: [0, 1, 2, 3], aim: CARD.indexOf("five") });
    expect(words).toBe("Hold these 4: 38% for “5\u00a0the\u00a0same”");
  });
  it("takes a square when more pulls bring less", () => {
    const ticked = CARD.map((name) => name !== "plum3");
    expect(on(game([P, C, P, L, P], { ticked })).a).toEqual({ do: "tick", square: 0 });
  });
  it("sees that one nudge is enough", () => {
    const ticked = CARD.map((name) => name !== "ends");
    const [first] = strips as [readonly Sign[]];
    // The bell is just above the line of the first drum.
    const at = show([C, C, C, C, B]);
    at[0] = first.indexOf(B) - 1;
    const g = game([C, C, C, C, B], { ticked, at, pulls: 0 });
    expect(on(g).a).toMatchObject({ do: "nudge", drum: 0, way: 1, aim: 8 });
    expect(on({ ...g, nudges: 0 }).a).toEqual({ do: "skip" });
  });
  it("gives up a square for a big jackpot that is near, but not for a small one", () => {
    // Four stars. The fifth, or a joker, is 2 of 16: 13%. And two pairs, no: only the stars count here.
    const g = game([S, S, S, S, C], { pulls: 1, nudges: 0 });
    expect(on(g, 2000)).toMatchObject({
      a: { do: "hold", drums: [0, 1, 2, 3], aim: "jackpot" },
      words: "Hold these 4: 13% for the jackpot",
    });
    expect(chanceOf(fruit, fruit.jackpot?.need ?? { same: 1 })).toBeCloseTo(
      (1 - 0.875 ** 3) ** 5,
      6,
    );
  });
  it("says nothing before the first pull", () => {
    expect(advise(fruit, game([C, C, C, C, C], { pulls: 3 }), 250)).toBeNull();
  });
  it("is good: whoever follows it does much better than whoever only pulls", () => {
    const play = (follow: boolean, luck: Dice) => {
      let g = newGame(fruit, book, luck);
      while (!isOver(g)) {
        g = pull(fruit, g, luck);
        for (;;) {
          const a = advise(fruit, g, 250);
          if (!a) break;
          if (a.do === "tick") g = tick(fruit, g, a.square);
          else if (a.do === "skip") g = skip(g);
          else if (a.do === "nudge") g = follow ? nudge(fruit, g, a.drum, a.way) : skip(g);
          else {
            for (const i of follow ? a.drums : []) g = hold(g, i);
            g = pull(fruit, g, luck);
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
  it("comes back as it was, for every kind of machine by itself", () => {
    const to = area();
    const records = grown(fruit, inBook(newRecords(fruit), 3));
    const save = {
      game: game([P, C, P, L, C], { turn: 4, jackpot: 700, hit: 2 }),
      records: { ...records, jackpots: 1, biggest: 700 },
      ...{ lessons: 1, jokers: 2 },
    };
    writeSave(fruitKind, save, to);
    const other = {
      game: newGame(street, newRecords(street).book, dice()),
      records: newRecords(street),
      ...{ lessons: 3, jokers: 3 },
    };
    writeSave(streetKind, other, to);
    expect(readSave(fruitKind, to)).toEqual(save);
    expect(readSave(streetKind, to)).toEqual(other);
  });
  it("still knows a game from before there was a jackpot", () => {
    // As it was written by the first preview, commit e2178991.
    const old = {
      version: 1,
      game: {
        card: ["pairs", "star1", "lemon3", "cherry4", "plum3", "middle", "bell3", "each", "rare"],
        ticked: [true, false, false, false, true, false, false, false, false],
        at: [3, 0, 15, 7, 9],
        held: [false, true, false, false, true],
        ...{ turn: 3, pulls: 1, nudges: 2, coins: 15 },
      },
      records: { book: { pairs: 4, plum3: 1, gone: 7 }, cards: 6, full: 1, best: 210 },
      lessons: 0,
    };
    const to = area();
    to.setItem("games:slot-machine", JSON.stringify(old));
    const save = readSave(fruitKind, to);
    expect(save?.game).toMatchObject({ turn: 3, coins: 15, jackpot: 0, hit: 0, at: old.game.at });
    expect(save?.game?.card.map((t) => tasks[t]?.id)).toEqual(old.game.card);
    expect(save?.records).toMatchObject({ cards: 6, best: 210, pot: 250, jackpots: 0, biggest: 0 });
    expect(save?.records.book[task("pairs")]).toBe(4);
    expect(found(save?.records ?? newRecords(fruit))).toBe(2);
    // Nobody told them what a joker is.
    expect(save?.jokers).toBe(JOKERS);
  });
  it("starts a new card when that one was over or is broken, and keeps the book", () => {
    const records = inBook(newRecords(fruit), 3);
    for (const over of [
      { turn: 10 },
      { at: [99, 0, 0, 0, 0] },
      { card: [0, 0, 0, 0, 0, 0, 0, 0, 0] },
      { pulls: -1 },
    ]) {
      const to = area();
      const rest = { records, lessons: 0, jokers: 0 };
      writeSave(fruitKind, { game: game([C, L, C, L, C], over), ...rest }, to);
      expect(readSave(fruitKind, to)).toEqual({ game: null, ...rest });
    }
  });
  it("is nothing when it is no game at all", () => {
    for (const text of ["", "{", "null", '{"version":99}', '{"version":1}']) {
      const to = area();
      to.setItem("games:slot-machine", text);
      expect(readSave(fruitKind, to)).toBeNull();
    }
    expect(readSave(fruitKind, null)).toBeNull();
  });
});
