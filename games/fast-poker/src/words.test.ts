/** What the screen says, what goes in your book, and the hands that explain it. */
import { alive, handWorth, pokerSeat, priceOf } from "@games/cards/poker";
import { createRandom } from "@games/game";
import { describe, expect, test } from "vitest";
import { adds, type Book, EMPTY_BOOK, readBook } from "./book";
import { DEFAULTS, WAYS } from "./config";
import { type Config, CREWS, game, isRest, netOf, type State, turnOf, type View } from "./game";
import { marks } from "./Stats";
import { cardsOf, goesByItself, LESSONS, lessonPicks, lessonTable } from "./school";
import {
  awardsOf,
  endText,
  howItGoes,
  inHand,
  signed,
  times,
  toldOf,
  underName,
  whereText,
} from "./words";

const NAMES = [
  { id: "p0", name: "Ann" },
  { id: "p1", name: "Mo" },
  { id: "p2", name: "Sam" },
];
function evening(friends: number, chosen: Partial<Config> = { fill: 0 }, seed = 5) {
  const ctx = { now: 0, random: createRandom(seed) };
  const players = NAMES.slice(0, friends).map((p) => p.id);
  const state = game.setup({ ...ctx, players, config: { ...DEFAULTS, ...chosen } });
  return {
    state,
    does: (friend: number, action: Parameters<typeof game.apply>[1]) =>
      game.apply(state, action, { ...ctx, actor: `p${friend}` }),
    view: (friend = 0) => game.view(state, `p${friend}`),
  };
}
/** Everybody stays, until the evening is over. */
function plays({ state, does }: ReturnType<typeof evening>, friends: number) {
  for (let n = 0; state.stage === "play"; n++) {
    if (n > 2000) throw new Error("This evening never ends");
    for (let k = 0; k < friends; k++) {
      if (isRest(state) && state.stage === "play") does(k, { type: "next" });
      const seat = state.chairs.findIndex((c) => c.player === `p${k}`);
      const own = pokerSeat(state.table, seat);
      if (own?.asked && !own.choice) {
        does(k, { type: "pick", choice: "stay", turn: turnOf(state.table) });
      }
    }
  }
}
const name = (view: View) => (seat: number) =>
  NAMES.find((p) => p.id === view.chairs[seat]?.player)?.name ?? "Bot";

describe("who has the pot", () => {
  const dealt = () => {
    const own = evening(2);
    own.does(0, { type: "next" });
    own.does(1, { type: "next" });
    return own;
  };
  const pick = (own: ReturnType<typeof evening>, k: number, choice: "out" | "stay" | "double") =>
    own.does(k, { type: "pick", choice, turn: turnOf(own.state.table) });
  test("nobody followed", () => {
    const own = dealt();
    pick(own, 0, "double");
    pick(own, 1, "out");
    const [mine, theirs] = [own.view(0), own.view(1)];
    expect(toldOf(mine, 0, name(mine))).toEqual({
      ...{ headline: "You win +5", why: "Nobody followed you", how: "won" },
    });
    expect(toldOf(theirs, 1, name(theirs))).toEqual({
      ...{ headline: "Ann wins", why: "Nobody followed", how: "lost" },
    });
  });
  test("everybody went", () => {
    const own = dealt();
    pick(own, 0, "out");
    pick(own, 1, "out");
    expect(toldOf(own.view(), 0, () => "")?.headline).toBe("Everybody is out");
  });
  test("in the middle of a hand there is nothing to say", () => {
    expect(toldOf(dealt().view(), 0, () => "")).toBeNull();
  });
  test("cards that you may not know are not a hand", () => {
    expect(inHand([-1, -1], [1, 2, 3])).toBe("");
    expect(inHand(cardsOf("Ks Kd"), [])).toBe("A pair of kings");
  });
  test("under a name: what they did, or what they have as soon as that lies open", () => {
    const said = { did: "double" as const, cards: [], got: 0, put: 10 };
    expect(underName(said, [], 490)).toBe("Double");
    expect(underName({ ...said, did: "thinks" }, [], 1490)).toBe("1,490");
    expect(underName({ ...said, cards: cardsOf("9h 9c") }, cardsOf("Kh 9d 3c"), 1)).toBe("Three");
  });
});

describe("the rules in words", () => {
  test("only what is so at this table", () => {
    const says = (more: Partial<Config>) => howItGoes({ ...DEFAULTS, ...more }).join("\n");
    expect(says({})).toContain("The bank lends");
    expect(says({ empty: "friend" })).toContain("A friend can");
    expect(says({ win: "knockout" })).toContain("Then you are out");
    expect(says({ win: "chips", goal: 5, chips: 1000 })).toContain("First to 5,000 chips");
    for (const win of WAYS) expect(howItGoes({ ...DEFAULTS, win })).toHaveLength(5);
  });
  test("where you are in the evening", () => {
    const { state, view } = evening(2);
    expect(whereText(view())).toBe("Hand 1 of 12");
    state.table.hand = 12;
    expect(whereText(view())).toBe("Last hand");
    expect(whereText({ ...view(), config: { ...DEFAULTS, win: "endless" } })).toBe("Hand 12");
  });
});

describe("the end of an evening", () => {
  const over = (seed: number, chosen: Partial<Config> = { fill: 0, hands: 6 }) => {
    const own = evening(3, chosen, seed);
    plays(own, 3);
    return own;
  };
  test("who won it, also when two have the same", () => {
    const own = over(3);
    own.state.purses = [900, 300, 300];
    own.state.owes = [0, 0, 0];
    const view = own.view();
    expect(endText(view, 0, name(view))).toBe("You won the evening!");
    expect(endText(view, 1, name(view))).toBe("Ann won the evening");
    own.state.purses = [600, 600, 300];
    expect(endText(own.view(), 1, name(view))).toBe("The evening is for Ann and you");
  });
  test("something to tease each other with: only what is there, and lies only at the end", () => {
    for (let seed = 1; seed < 8; seed++) {
      const { view, state } = over(seed);
      const all = awardsOf(view());
      expect(all.length).toBeGreaterThan(3);
      expect(new Set(all.map((a) => a.title)).size).toBe(all.length);
      for (const { detail, seat } of all) {
        expect(detail).not.toMatch(/undefined|null|NaN/);
        expect(state.chairs[seat]).toBeDefined();
      }
      state.stage = "play";
      const during = awardsOf(view()).map((a) => a.title);
      for (const secret of ["Biggest liar", "Caught lying", "Best cards"]) {
        expect(during).not.toContain(secret);
      }
    }
  });
  test("numbers beside the lines are round, few, and inside", () => {
    for (const [lo, hi] of [
      ...[
        [-5, 5],
        [-480, 1310],
        [0, 95],
        [-2500, 17_300],
      ],
    ] as [number, number][]) {
      const all = marks(lo, hi);
      expect(all.length).toBeGreaterThan(1);
      expect(all.length).toBeLessThan(8);
      expect(Math.min(...all)).toBeGreaterThanOrEqual(lo);
      expect(Math.max(...all)).toBeLessThanOrEqual(hi);
    }
    expect([signed(1200), signed(-3), signed(0)]).toEqual(["+1,200", "−3", "0"]);
    expect([0, 1, 2, 3].map(times)).toEqual(["never", "once", "twice", "3 times"]);
  });
});

describe("your book", () => {
  const ends = (purses: number[], chosen: Partial<Config> = { fill: 0, hands: 6 }): State => {
    const own = evening(2, chosen, 9);
    plays(own, 2);
    own.state.purses = own.state.chairs.map((_, k) => purses[k] ?? 0);
    own.state.owes = own.state.chairs.map(() => 0);
    return own.state;
  };
  const write = (book: Book, state: State, friend = 0) => {
    const seat = state.chairs.findIndex((c) => c.player === `p${friend}`);
    return adds(book, game.view(state, `p${friend}`), seat, NAMES);
  };
  test("an evening goes in once, for who won it and for who did not", () => {
    const state = ends([800, 200]);
    const book = write(EMPTY_BOOK, state);
    expect(book).toMatchObject({ evenings: 1, won: 1, row: 1, net: 300, best: 300, hands: 6 });
    expect(book.rivals).toEqual({ Mo: { evenings: 1, they: 0, you: 1 } });
    // The page is loaded again at the end.
    expect(write(book, state)).toBe(book);
    expect(write(EMPTY_BOOK, state, 1)).toMatchObject({
      ...{ won: 0, row: 0, net: -300, worst: -300 },
      rivals: { Ann: { evenings: 1, they: 1, you: 0 } },
    });
  });
  test("not before it is over", () => {
    const { view } = evening(2);
    expect(adds(EMPTY_BOOK, view(), 0, NAMES)).toBe(EMPTY_BOOK);
  });
  // It plays six evenings, and the machines of CI are many times slower.
  test("a harder table opens when you beat the hardest one that is open", {
    timeout: 40_000,
  }, () => {
    const wins = (book: Book, chosen: Partial<Config>, purses = [5000]) =>
      write({ ...book, seen: [] }, ends(purses, { hands: 6, fill: 5, ...chosen })).beaten;
    expect(wins(EMPTY_BOOK, { crew: 0 })).toBe(1);
    expect(wins(EMPTY_BOOK, { crew: 0 }, [0, 5000])).toBe(0);
    // An old one again opens nothing, and neither do friends alone or an evening without an end.
    expect(wins({ ...EMPTY_BOOK, beaten: 2 }, { crew: 0 })).toBe(2);
    expect(wins(EMPTY_BOOK, { crew: 0, fill: 0 })).toBe(0);
    const last = { ...EMPTY_BOOK, beaten: CREWS.length };
    expect(wins(last, { crew: CREWS.length - 1 })).toBe(CREWS.length);
  });
  test("what lies on the device may be broken, and the good parts stay", () => {
    for (const text of [null, "", "{", "[]", "7", "null", '{"top":{"kind":1}}']) {
      expect(readBook(text)).toEqual(EMPTY_BOOK);
    }
    const book = write(EMPTY_BOOK, ends([800, 200]));
    expect(readBook(JSON.stringify(book))).toEqual(book);
    expect(readBook('{"won":3,"net":"x","beaten":99,"rivals":{"Mo":{"they":1}}}')).toEqual({
      ...{ ...EMPTY_BOOK, won: 3, beaten: CREWS.length },
    });
  });
});

describe("poker in three hands", () => {
  test.each(LESSONS.map((l, k) => [l.title, k] as const))("%s", (_, hand) => {
    const lesson = LESSONS[hand] as (typeof LESSONS)[number];
    const all = [...lesson.hands.flatMap(cardsOf), ...cardsOf(lesson.board)];
    expect(all.every((c) => c >= 0 && c < 52)).toBe(true);
    expect(new Set(all).size).toBe(13);
    let table = lessonTable(hand);
    let asked = 0;
    for (const { says, goes } of lesson.steps) {
      // Four short lines on a small phone.
      expect(says.length, says).toBeLessThan(108);
      if (goes === "next" || goes === "lift") continue;
      expect(priceOf(table, 0, goes), says).not.toBeNull();
      table = lessonPicks(table, hand, asked++, goes);
      while (goesByItself(table)) table = lessonPicks(table, hand, asked++, null);
    }
    // Everything that was written down for the others was used, and the hand is over.
    expect(asked).toBe(lesson.others.length);
    expect(table.phase).toBe("show");
    const wins = [0, 1, 0][hand];
    expect(table.seats.filter((s) => s.got > 0).map((s) => s.seat)).toEqual([wins]);
  });
  test("what the words say is true", () => {
    const worth = (hand: number, seat: number) =>
      handWorth([
        ...cardsOf(LESSONS[hand]?.hands[seat] as string),
        ...cardsOf(LESSONS[hand]?.board as string),
      ]);
    // Three kings and three nines.
    expect([worth(0, 0).kind, worth(0, 1).kind]).toEqual([3, 3]);
    for (const seat of [1, 2, 3]) {
      expect(worth(0, 0).score).toBeGreaterThan(worth(0, seat).score);
      // In the hand with the lie nearly everybody has more than you.
      if (seat < 3) expect(worth(2, seat).score).toBeGreaterThan(worth(2, 0).score);
    }
    expect(worth(2, 0).kind).toBe(0);
    expect(alive(lessonTable(2)).every((s) => !s.open)).toBe(true);
    expect(netOf(evening(2).view(), 0)).toBe(0);
  });
});
