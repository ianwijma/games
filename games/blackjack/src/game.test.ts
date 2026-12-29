/** An evening: chips, banks, dealers, friends, the clock, and a host that goes away. */
import { bestChoice, HIDDEN, handOf, seatOf } from "@games/cards";
import { createRandom, GameError } from "@games/game";
import { createTable, type Table, useFastPackCodec } from "@games/game/testing";
import { describe, expect, test } from "vitest";
import {
  type Action,
  BETS,
  CHOOSES,
  type Config,
  DEALERS,
  dealerOf,
  game,
  giftOf,
  isEmpty,
  LEAST,
  mostOf,
  PURSE,
  type State,
  type View,
} from "./game";

// biome-ignore lint/correctness/useHookAtTopLevel: not a React hook, only named like one
useFastPackCodec();
type T = Table<Action, View, Config>;
const [TWO, SIX, SEVEN, NINE, TEN, KING] = [1, 5, 6, 8, 9, 12] as const;

// --- The rules alone: with cards that we choose ---

function evening(seats: number, seed = 5) {
  const random = createRandom(seed);
  const players = Array.from({ length: seats }, (_, k) => `p${k}`);
  const ctx = { now: 1000, random };
  const state = game.setup({ ...ctx, players, config: {} });
  return {
    state,
    ctx,
    does(seat: number, action: Action) {
      game.apply(state, action, { ...ctx, actor: `p${seat}` });
    },
    /** The next cards that come out of the shoe. */
    cards(...cards: number[]) {
      state.table.shoe.cards.push(...cards.reverse());
    },
    late() {
      ctx.now = (state.deadline as number) + 1;
      game.onDeadline?.(state, ctx);
    },
    view: (seat = 0) => game.view(state, `p${seat}`),
    /** Everything there is, without what the bank began with. */
    chips: () =>
      state.tray +
      state.purses.reduce((a, b) => a + b, 0) +
      (state.table.phase === "paid"
        ? 0
        : state.table.seats.reduce(
            (sum, s) => sum + (s.hands.length ? s.hands.reduce((a, h) => a + h.bet, 0) : s.bet),
            0,
          )),
  };
}

describe("chips", () => {
  test("a bet comes out of your purse, and the bank pays", () => {
    const { state, does, cards } = evening(1);
    does(0, { type: "stake", much: 30 });
    expect(state.purses).toEqual([PURSE - 30]);
    does(0, { type: "stake", much: 25 });
    expect(state.purses).toEqual([PURSE - 25]);
    cards(TEN, NINE, KING, SEVEN, TWO);
    does(0, { type: "deal", much: 25 });
    expect(state.table.phase).toBe("turn");
    does(0, { type: "choose", choice: "stand" });
    // 20 against 18.
    expect(state.purses).toEqual([PURSE + 25]);
    expect(state.tray).toBe((DEALERS[0]?.bank ?? 0) - 25);
    expect(state.best).toEqual({ player: "p0", much: 25 });
  });
  test("what is not a bet is refused, and changes nothing", () => {
    const { state, does } = evening(1);
    const before = structuredClone(state);
    const most = mostOf(state, 0, 0);
    for (const much of [-5, 2.5, Number.NaN, most + 1, LEAST - 1, 1e9]) {
      expect(() => does(0, { type: "stake", much })).toThrow(GameError);
    }
    expect(() => does(0, { type: "deal", much: 0 })).toThrow(GameError);
    expect(() => does(0, { type: "choose", choice: "hit" })).toThrow(GameError);
    expect(() => does(0, { type: "nonsense" } as unknown as Action)).toThrow(GameError);
    expect(() => does(7, { type: "stake", much: 5 })).toThrow("do not sit");
    expect(state).toEqual(before);
  });
  test("with less than the least you may put in all you have", () => {
    const { state, does } = evening(1);
    state.purses = [3];
    does(0, { type: "stake", much: 3 });
    expect(state.purses).toEqual([0]);
  });
  test("double and split cost what you have, not what you wish", () => {
    const { state, does, cards } = evening(1);
    state.purses = [30];
    cards(SIX, NINE, SIX + 13, SEVEN);
    does(0, { type: "deal", much: 20 });
    expect(() => does(0, { type: "choose", choice: "split" })).toThrow("enough chips");
    expect(() => does(0, { type: "choose", choice: "double" })).toThrow("enough chips");
    expect(state.purses).toEqual([10]);
  });
});

describe("the bank", () => {
  /** Wins with 20 against 18, again and again. */
  function wins(own: ReturnType<typeof evening>, much: number) {
    own.cards(TEN, NINE, KING, NINE + 13);
    own.does(0, { type: "deal", much });
    own.does(0, { type: "choose", choice: "stand" });
  }
  test("broken: the next dealer sits down with more chips and a rule of their own", () => {
    const own = evening(1);
    const { state, does } = own;
    wins(own, 50);
    expect(state.stage).toBe("play");
    wins(own, 50);
    expect(state).toMatchObject({ stage: "broke", tray: 0, purses: [PURSE + 100] });
    expect(() => does(0, { type: "stake", much: 5 })).toThrow("next dealer");
    does(0, { type: "next" });
    expect(state).toMatchObject({ stage: "play", dealer: 1, tray: DEALERS[1]?.bank });
    expect(state.table).toMatchObject({ phase: "bet", round: 2, dealer: [] });
    expect(seatOf(state.table, 0)?.last).toBe(50);
    // A friend who tapped at the same moment.
    does(0, { type: "next" });
    expect(state.dealer).toBe(1);
  });
  test("whoever wins more than there is gets it all the same", () => {
    const own = evening(1);
    own.state.tray = 10;
    wins(own, 50);
    expect(own.state).toMatchObject({ stage: "broke", tray: 0, purses: [PURSE + 50] });
  });
  test("the last dealer: that is the end of the evening, and you won it", () => {
    const own = evening(1);
    own.state.dealer = DEALERS.length - 1;
    own.state.tray = 10;
    wins(own, 50);
    expect(own.state).toMatchObject({ stage: "over", tray: 0 });
    expect(game.isOver?.(own.state)).toBe(true);
  });
  test("a rule of a dealer counts: with Bruno a draw is lost", () => {
    const own = evening(1);
    Object.assign(own.state, { dealer: DEALERS.length - 1, tray: 0 });
    own.cards(TEN, NINE, NINE + 13, KING);
    own.does(0, { type: "deal", much: 50 });
    own.does(0, { type: "choose", choice: "stand" });
    expect(own.state.purses).toEqual([PURSE - 50]);
    expect(own.state.tray).toBe(50);
  });
  test("every dealer has more than the one before, and lets you bet more", () => {
    for (const [k, dealer] of DEALERS.entries()) {
      const before = DEALERS[k - 1];
      if (!before) continue;
      expect(dealer.bank).toBeGreaterThan(before.bank);
      expect(dealer.most).toBeGreaterThan(before.most);
      expect(dealer.rule).not.toBeNull();
    }
  });
});

describe("friends", () => {
  test("the cards come when everybody is ready", () => {
    const { state, does } = evening(3);
    does(0, { type: "deal", much: 10 });
    does(1, { type: "deal", much: 10 });
    expect(state.table.phase).toBe("bet");
    does(2, { type: "deal", much: 10 });
    expect(state.table.phase).not.toBe("bet");
  });
  test("whoever is empty gets some of a friend, with one tap", () => {
    const { state, does, view } = evening(2);
    state.purses = [100, 0];
    expect(isEmpty(view(), 1)).toBe(true);
    does(0, { type: "give", to: "p1" });
    expect(state.purses).toEqual([100 - giftOf(100), giftOf(100)]);
    expect(state.gift).toEqual({ from: "p0", to: "p1", much: giftOf(100), n: 1 });
    expect(() => does(0, { type: "give", to: "p1" })).toThrow("still have chips");
    expect(() => does(0, { type: "give", to: "p0" })).toThrow(GameError);
    expect(() => does(0, { type: "give", to: "nobody" })).toThrow(GameError);
  });
  test("all in is not empty", () => {
    const { state, does, view } = evening(2);
    state.purses = [100, 50];
    does(1, { type: "stake", much: 50 });
    expect(isEmpty(view(), 1)).toBe(false);
    expect(() => does(0, { type: "give", to: "p1" })).toThrow("still have chips");
  });
  test("nobody waits for a friend without chips, and all empty is the end", () => {
    const { state, does, cards } = evening(2);
    state.purses = [50, 0];
    cards(TEN, NINE, SEVEN, KING);
    does(0, { type: "deal", much: 50 });
    expect(state.table.phase).toBe("turn");
    does(0, { type: "choose", choice: "stand" });
    expect(state).toMatchObject({ stage: "over", purses: [0, 0] });
    expect(() => does(0, { type: "stake", much: 5 })).toThrow("over");
  });
});

describe("the clock", () => {
  test("alone there is none", () => {
    const { state, does } = evening(1);
    does(0, { type: "stake", much: 10 });
    expect(state.deadline).toBeNull();
    does(0, { type: "deal", much: 10 });
    expect(state.deadline).toBeNull();
  });
  test("it begins when somebody waits, and then the cards come without the others", () => {
    const { state, does, late, ctx } = evening(3);
    does(0, { type: "stake", much: 10 });
    expect(state.deadline).toBeNull();
    does(0, { type: "deal", much: 10 });
    expect(state.deadline).toBe(ctx.now + BETS);
    // Chips on the table play, also without "ready".
    does(1, { type: "stake", much: 20 });
    expect(state.deadline).toBe(ctx.now + BETS);
    late();
    expect(state.table.seats.map((s) => s.hands.length)).toEqual([1, 1, 0]);
  });
  test("whoever says nothing stands, and after two times nobody waits for them", () => {
    const { state, does, late, cards, ctx } = evening(2);
    for (let round = 0; round < 2; round++) {
      state.stage = "play";
      state.tray = 1000;
      cards(TEN, SIX, NINE, KING, SEVEN, SEVEN + 13);
      does(1, { type: "deal", much: 5 });
      if (state.table.phase === "bet") does(0, { type: "deal", much: 5 });
      does(0, { type: "choose", choice: "stand" });
      expect(state.deadline).toBe(ctx.now + CHOOSES);
      late();
      expect(state.table.phase).toBe("paid");
      expect(state.deadline).toBeNull();
    }
    // Once for each round, but they put chips down in between: that is somebody who is there.
    expect(game.view(state, "p0").away).toEqual([false, false]);
    // And now nothing at all: that is the second time after each other.
    cards(TEN, NINE, KING, SEVEN);
    does(0, { type: "deal", much: 5 });
    late();
    does(0, { type: "choose", choice: "stand" });
    expect(game.view(state, "p0").away).toEqual([false, true]);
    state.stage = "play";
    state.tray = 1000;
    does(0, { type: "deal", much: 5 });
    expect(state.table.phase).not.toBe("bet");
  });
});

test("nobody's page ever gets the hidden card or the shoe", () => {
  for (let seed = 1; seed < 40; seed++) {
    const { state, does, view } = evening(2, seed);
    does(0, { type: "deal", much: 10 });
    does(1, { type: "deal", much: 10 });
    if (state.table.phase !== "turn") continue;
    for (const own of [view(0), view(1), game.view(state, null)]) {
      expect(own.table.dealer).toEqual([state.table.dealer[0], HIDDEN]);
      expect(own.table.shoe).toEqual({ left: expect.any(Number), of: 208, shuffles: 1 });
      expect(JSON.stringify(own).length).toBeLessThan(2000);
    }
  }
});

/** How the evenings below ended: past how many dealers they got. */
const ended: { past: number; won: boolean }[] = [];
test.each([1, 2, 3, 4, 5])("evenings with %i: no chip appears or vanishes", (seats) => {
  for (let n = 1; n <= 12; n++) {
    const own = evening(seats, n * 5 + seats);
    const { state, does } = own;
    for (let turn = 0; state.stage !== "over"; turn++) {
      if (turn > 40_000) throw new Error("This evening never ends");
      if (state.stage === "broke") {
        does(0, { type: "next" });
        continue;
      }
      if (state.table.phase !== "turn") {
        for (let k = 0; k < seats; k++) {
          if (!isEmpty(state, k)) continue;
          const rich = state.purses.indexOf(Math.max(...state.purses));
          if (giftOf(state.purses[rich] ?? 0) > 0) does(rich, { type: "give", to: `p${k}` });
        }
      }
      const before = own.chips();
      const bank = state.tray;
      if (state.table.phase !== "turn") {
        for (let k = 0; k < seats; k++) {
          if ((state.purses[k] ?? 0) <= 0) continue;
          const most = mostOf(state, k, 0);
          const much = Math.min(most, Math.max(LEAST, Math.floor((state.purses[k] ?? 0) / 20) * 5));
          does(k, { type: "deal", much });
        }
      }
      for (let k = 0; k < seats && state.table.phase === "turn"; k++) {
        const { rules } = dealerOf(state);
        const lies = rules.open ? state.table.dealer : state.table.dealer.slice(0, 1);
        for (let h = handOf(seatOf(state.table, k)); h; h = handOf(seatOf(state.table, k))) {
          const poor = (state.purses[k] ?? 0) < h.bet;
          const may = poor ? { ...rules, double: false, split: false } : rules;
          does(k, { type: "choose", choice: bestChoice(h, lies, may) });
          if (state.table.phase !== "turn") break;
        }
      }
      // Only a bank that breaks pays more than it has.
      if (state.tray > 0) expect(own.chips()).toBe(before);
      else expect(own.chips()).toBeGreaterThanOrEqual(before);
      expect(bank).toBeGreaterThan(0);
      expect(Math.min(...state.purses)).toBeGreaterThanOrEqual(0);
    }
    ended.push({ past: state.dealer, won: state.tray === 0 });
  }
});
test("most of those evenings got past the first dealer, and few past the last one", () => {
  expect(ended).toHaveLength(60);
  expect(ended.reduce((sum, e) => sum + e.past, 0) / 60).toBeGreaterThan(0.8);
  expect(ended.filter((e) => e.won).length).toBeLessThan(20);
});

// --- With the runtime: a host that goes away, and deadlines ---

async function started(players: number): Promise<T> {
  const table = await createTable<State, Action, View, Config>(game, { players });
  await table.start();
  return table;
}
const seatIn = (table: T, i: number) =>
  table.view(i).players.indexOf(table.sessions[i]?.getSnapshot().me as string);

/** Everybody bets and stands, once. */
async function round(table: T, seats: number, after?: () => Promise<void>) {
  for (let i = 0; i < seats; i++) {
    if (table.view(i).stage === "broke") await table.act(i, { type: "next" });
    if (table.view(i).stage === "over") return;
    if ((table.view(i).purses[seatIn(table, i)] ?? 0) < 10) continue;
    await table.act(i, { type: "deal", much: 10 });
    await after?.();
  }
  for (let i = 0; i < seats; i++) {
    const own = () => handOf(seatOf(table.view(i).table, seatIn(table, i)));
    if (table.view(i).table.phase === "turn" && own()) {
      await table.act(i, { type: "choose", choice: "stand" });
      await after?.();
    }
  }
}

describe("in a room", () => {
  test("an evening to the end", async () => {
    const table = await started(1);
    for (let n = 0; n < 400 && table.view(0).stage !== "over"; n++) {
      if (table.view(0).stage === "broke") await table.act(0, { type: "next" });
      const much = mostOf(table.view(0), 0, 0);
      await table.act(0, { type: "deal", much });
      if (table.view(0).table.phase === "turn") {
        await table.act(0, { type: "choose", choice: "stand" });
      }
    }
    expect(table.view(0).stage).toBe("over");
    expect(table.sessions[0]?.getSnapshot().phase).toBe("ended");
    await expect(table.act(0, { type: "deal", much: 5 })).rejects.toThrow();
  });
  test("the host goes away after every move, and nothing is lost", async () => {
    const table = await started(3);
    let last = "";
    for (let n = 0; n < 2; n++) {
      await round(table, 3, async () => {
        const before = JSON.stringify(table.view(0).table);
        const host = table.hostIndex();
        await table.killHost();
        expect(table.hostIndex()).not.toBe(host);
        await table.reconnect(host);
        for (const i of [0, 1, 2]) expect(JSON.stringify(table.view(i).table)).toBe(before);
        last = before;
      });
      expect(table.view(0).table.phase).toBe("paid");
    }
    expect(last).not.toBe("");
  });
  test("a friend who does nothing: the cards come without them", async () => {
    const table = await started(2);
    await table.act(0, { type: "deal", much: 10 });
    expect(table.view(1).deadline).not.toBeNull();
    await table.advance(BETS + 1);
    const { seats, phase } = table.view(1).table;
    expect(phase).not.toBe("bet");
    expect(seats.filter((s) => s.hands.length > 0)).toHaveLength(1);
  });
});
