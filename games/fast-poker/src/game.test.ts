/** An evening: chips, stakes, who wins it, computer players, the clock, secrets, and a host that goes away. */
import { chipsOn, HIDDEN, pokerSeat, priceOf } from "@games/cards/poker";
import { createRandom, GameError } from "@games/game";
import { createTable, type Table, useFastPackCodec } from "@games/game/testing";
import { describe, expect, test } from "vitest";
import { HANDS, stepIn, WAYS } from "./config";
import { CAST, CREWS, guestsOf } from "./crews";
import {
  type Action,
  type Config,
  DEFAULTS,
  game,
  giftOf,
  isEmpty,
  isRest,
  netOf,
  type State,
  standing,
  turnOf,
  type View,
} from "./game";

// biome-ignore lint/correctness/useHookAtTopLevel: not a React hook, only named like one
useFastPackCodec();
type T = Table<Action, View, Config>;
type Choice = "out" | "stay" | "double";
const WAIT = DEFAULTS.wait * 1000;

/** The rules alone. Friends sit at the first chairs when there are no computer players. */
function evening(friends: number, chosen: Partial<Config> = { fill: 0 }, seed = 5) {
  const random = createRandom(seed);
  const players = Array.from({ length: friends }, (_, k) => `p${k}`);
  const ctx = { now: 1000, random };
  const state = game.setup({ ...ctx, players, config: { ...DEFAULTS, ...chosen } });
  const seatOf = (friend: number) => state.chairs.findIndex((c) => c.player === `p${friend}`);
  const own = {
    ...{ state, ctx, seatOf },
    does(friend: number, action: Action) {
      game.apply(state, action, { ...ctx, actor: `p${friend}` });
    },
    picks(friend: number, choice: Choice) {
      own.does(friend, { type: "pick", choice, turn: turnOf(state.table) });
    },
    next() {
      for (let k = 0; k < friends; k++) {
        if (isRest(state) && state.stage === "play") own.does(k, { type: "next" });
      }
    },
    late() {
      ctx.now = (state.deadline as number) + 1;
      game.onDeadline?.(state, ctx);
    },
    asked: () =>
      players.flatMap((_, k) => {
        const s = pokerSeat(state.table, seatOf(k));
        return s?.asked && s.choice === null ? [k] : [];
      }),
    /** This, or staying when they cannot double: that is what the buttons on the page do. */
    may(friend: number, choice: Choice): Choice {
      const seat = seatOf(friend);
      return priceOf(state.table, seat, choice, state.purses[seat]) === null ? "stay" : choice;
    },
    /** Everybody who is asked chooses this, until the hand is over. */
    all(choice: Choice) {
      while (own.asked().length > 0) {
        const who = own.asked()[0] as number;
        own.picks(who, own.may(who, choice));
      }
    },
    view: (friend: number | null = 0) => game.view(state, friend === null ? null : `p${friend}`),
    /** Everything there is, without what the bank lent. */
    chips: () =>
      state.purses.reduce((a, b) => a + b, 0) -
      state.owes.reduce((a, b) => a + b, 0) +
      chipsOn(state.table),
  };
  return own;
}

describe("a hand", () => {
  test("it begins when everybody is ready, and costs a step each", () => {
    const { state, does } = evening(3);
    does(0, { type: "next" });
    does(1, { type: "next" });
    expect(state.table.phase).toBe("rest");
    does(2, { type: "next" });
    expect(state.table).toMatchObject({ phase: "choose", hand: 1, unit: 5, pot: 15 });
    expect(state.purses).toEqual([495, 495, 495]);
  });
  test("the chips go to who won it, once", () => {
    const own = evening(2);
    const { state } = own;
    own.next();
    own.picks(0, "double");
    own.picks(1, "out");
    expect(state.purses).toEqual([505, 495]);
    // Somebody shows their cards: that is no reason to pay again.
    own.does(0, { type: "show" });
    own.does(1, { type: "next" });
    expect(state.purses).toEqual([505, 495]);
    expect(own.view(1).table.seats[0]?.cards).not.toContain(HIDDEN);
  });
  test("a tap that comes too late does nothing, also when it is another choice now", () => {
    const own = evening(2);
    own.next();
    const turn = turnOf(own.state.table);
    own.picks(0, "stay");
    own.picks(1, "stay");
    const before = structuredClone(own.state);
    // The second tap of somebody in a hurry: they have not seen the next three cards.
    expect(() => own.does(0, { type: "pick", choice: "stay", turn })).toThrow("too late");
    expect(own.state).toEqual(before);
  });
  test("what is not possible is refused, and changes nothing", () => {
    const own = evening(2);
    const { state, does } = own;
    const turn = () => turnOf(state.table);
    expect(() => does(0, { type: "pick", choice: "stay", turn: turn() })).toThrow(GameError);
    own.next();
    const before = structuredClone(state);
    expect(() => does(0, { type: "next" })).toThrow("First this hand");
    expect(() => does(0, { type: "show" })).toThrow(GameError);
    expect(() => does(0, { type: "stop" })).toThrow(GameError);
    expect(() => does(0, { type: "give", to: 1 })).toThrow(GameError);
    expect(() => does(0, { type: "nonsense" } as unknown as Action)).toThrow(GameError);
    for (const choice of ["all", 7, null, "constructor"]) {
      const action = { type: "pick", choice, turn: turn() } as unknown as Action;
      expect(() => does(0, action)).toThrow(GameError);
    }
    expect(() => does(9, { type: "next" })).toThrow("do not sit");
    expect(state).toEqual(before);
    own.picks(0, "stay");
    expect(() => own.picks(0, "double")).toThrow("not possible");
  });
});

describe("how an evening is won", () => {
  test("after so many hands: the most chips, and the last hand counts the most", () => {
    const own = evening(3, { fill: 0, hands: 6 });
    const units: number[] = [];
    while (own.state.stage === "play") {
      own.next();
      units.push(own.state.table.unit);
      own.all("stay");
    }
    expect(units).toEqual([5, 5, 10, 10, 15, 25]);
    const [first, second, third] = standing(own.state).map((s) => netOf(own.state, s));
    expect(first).toBeGreaterThanOrEqual(second as number);
    expect(second).toBeGreaterThanOrEqual(third as number);
    expect(() => own.does(0, { type: "next" })).toThrow("over");
  });
  test("knock-out: until one has everything, and nobody gets new chips", () => {
    const own = evening(3, { fill: 0, win: "knockout", empty: "lend", chips: 250 });
    for (let n = 0; own.state.stage === "play" && n < 200; n++) {
      own.next();
      own.all("double");
    }
    const { state } = own;
    expect([...state.purses].sort((a, b) => a - b)).toEqual([0, 0, 750]);
    expect(state.owes).toEqual([0, 0, 0]);
    // Who went out later is higher.
    const [first, second, third] = standing(state) as [number, number, number];
    expect(state.purses[first]).toBe(750);
    expect(state.left[second]).toBeGreaterThanOrEqual(state.left[third] as number);
  });
  test("first to so many chips: it is over right after that hand", () => {
    const own = evening(2, { fill: 0, win: "chips", goal: 2, empty: "out", chips: 250 });
    for (let n = 0; own.state.stage === "play" && n < 300; n++) {
      own.next();
      own.all("double");
    }
    expect(Math.max(...own.state.purses)).toBeGreaterThanOrEqual(500);
  });
  test("no end: only when somebody stops it, and not in the middle of a hand", () => {
    const own = evening(2, { fill: 0, win: "endless" });
    for (let n = 0; n < 30; n++) {
      own.next();
      expect(own.state.table.unit).toBe(5);
      if (n === 3) expect(() => own.does(0, { type: "stop" })).toThrow("First this hand");
      own.all(n % 2 ? "stay" : "out");
    }
    expect(own.state.stage).toBe("play");
    own.does(1, { type: "stop" });
    expect(own.state.stage).toBe("over");
  });
  test("the stakes never go down, and are always whole chips of five", () => {
    for (const win of WAYS) {
      for (const hands of HANDS) {
        let last = 0;
        for (let hand = 1; hand <= (win === "hands" ? hands : 90); hand++) {
          const unit = stepIn({ win, hands }, hand);
          expect(unit).toBeGreaterThanOrEqual(last);
          expect(unit % 5).toBe(0);
          last = unit;
        }
      }
    }
  });
});

describe("no chips left", () => {
  const poor = (empty: Config["empty"], more: Partial<Config> = {}) => {
    const own = evening(3, { fill: 0, empty, ...more });
    own.state.purses = [600, 900, 0];
    own.state.owes = [0, 0, 0];
    return own;
  };
  test("the bank lends, and that does not count as yours", () => {
    const own = poor("lend");
    own.next();
    expect(own.state.purses[2]).toBe(495);
    expect(own.state.owes).toEqual([0, 0, 500]);
    expect(netOf(own.state, 2)).toBe(495 - 500 - 500);
  });
  test("a friend slides some, and then you are in again", () => {
    const own = poor("friend");
    expect(isEmpty(own.view(), 2)).toBe(true);
    own.does(0, { type: "give", to: 2 });
    expect(own.state.purses).toEqual([600 - giftOf(600), 900, giftOf(600)]);
    expect(own.state.gift).toEqual({ from: 0, to: 2, much: giftOf(600), n: 1 });
    expect(() => own.does(1, { type: "give", to: 2 })).toThrow("still have chips");
    expect(() => own.does(1, { type: "give", to: 1 })).toThrow(GameError);
    expect(() => own.does(1, { type: "give", to: 8 })).toThrow(GameError);
    own.next();
    expect(pokerSeat(own.state.table, 2)?.plays).toBe(true);
  });
  test("where that is not the rule nobody can give", () => {
    for (const own of [poor("lend"), poor("out"), poor("friend", { win: "knockout" })]) {
      expect(() => own.does(0, { type: "give", to: 2 })).toThrow("at this table");
    }
  });
  test("out: the others go on, and nobody waits for you", () => {
    const own = poor("out");
    own.does(0, { type: "next" });
    own.does(1, { type: "next" });
    expect(own.state.table.phase).toBe("choose");
    expect(pokerSeat(own.state.table, 2)?.plays).toBe(false);
  });
  test("in a knock-out nobody waits for who is out either, whatever was chosen", () => {
    for (const empty of ["lend", "friend", "out"] as const) {
      const own = poor(empty, { win: "knockout" });
      own.does(0, { type: "next" });
      own.does(1, { type: "next" });
      expect(own.state.table.phase).toBe("choose");
      expect(own.state.purses[2]).toBe(0);
    }
  });
  test("only one is left: over, but a friend may still give some", () => {
    const wins = (empty: Config["empty"]) => {
      const own = evening(2, { fill: 0, empty });
      own.state.purses = [995, 5];
      for (let n = 0; n < 60 && own.state.purses[1] !== 0 && own.state.stage === "play"; n++) {
        own.next();
        own.all("stay");
      }
      return own;
    };
    expect(wins("out").state.stage).toBe("over");
    const own = wins("friend");
    if ((own.state.purses[1] ?? 0) === 0) {
      expect(own.state.stage).toBe("play");
      own.does(0, { type: "give", to: 1 });
      own.next();
      expect(own.state.table.phase).not.toBe("rest");
    }
  });
});

describe("computer players", () => {
  test("they fill up the table, between the friends, and never more than eight", () => {
    const { state } = evening(2, { fill: 6 });
    expect(state.chairs.map((c) => c.player !== null)).toEqual([
      ...[true, false, true, false, false, false],
    ]);
    expect(evening(5, { fill: 4 }).state.chairs).toHaveLength(5);
    expect(evening(8, { fill: 8 }).state.chairs).toHaveLength(8);
    // Alone there is always somebody to play against.
    expect(evening(1, { fill: 0 }).state.chairs).toHaveLength(2);
  });
  test("first the regulars of the table, and nobody twice", () => {
    for (const [k, crew] of CREWS.entries()) {
      const all = guestsOf(k, 7);
      expect(all.slice(0, 3).map((g) => CAST[g]?.name)).toEqual(crew.regulars.map((r) => r.name));
      expect(new Set(all).size).toBe(7);
    }
    expect(new Set(CAST.map((c) => c.name)).size).toBe(CAST.length);
  });
  test("you never wait for them", () => {
    const own = evening(1, { fill: 8 });
    own.next();
    for (let n = 0; own.asked().length > 0; n++) {
      expect(n).toBeLessThan(9);
      expect(own.state.table.seats.filter((s) => s.asked && !s.choice)).toHaveLength(1);
      own.picks(0, "stay");
    }
    expect(own.state.table.phase).toBe("show");
  });
  test("you went: they play it out at once", () => {
    const own = evening(1, { fill: 8 });
    own.next();
    own.picks(0, "out");
    expect(own.state.table.phase).toBe("show");
    expect(own.state.paid).toBe(1);
  });
  test("harder tables judge better, and everybody has a tell", () => {
    for (const [k, crew] of CREWS.entries()) {
      const before = CREWS[k - 1];
      if (before) expect(crew.dull).toBeLessThan(before.dull);
      for (const { tell } of crew.regulars) expect(tell.length).toBeGreaterThan(8);
    }
  });
});

describe("the clock", () => {
  test("it only runs when somebody waits, and who says nothing is out", () => {
    const own = evening(3);
    const { state, ctx } = own;
    own.next();
    expect(state.deadline).toBeNull();
    own.picks(0, "stay");
    expect(state.deadline).toBe(ctx.now + WAIT);
    ctx.now += 3000;
    own.picks(1, "stay");
    // Still the same question, so the time goes on.
    expect(state.deadline).toBe(1000 + WAIT);
    own.late();
    expect(pokerSeat(state.table, 2)?.out).toBe(true);
    expect(state.table).toMatchObject({ phase: "choose", step: 1 });
    expect(state.deadline).toBeNull();
  });
  test("after two times nobody waits for them, until they do something", () => {
    const own = evening(3);
    const { state } = own;
    for (let n = 0; n < 2; n++) {
      own.does(0, { type: "next" });
      own.does(1, { type: "next" });
      if (n === 1 || state.table.phase === "rest" || state.table.phase === "show") own.late();
      own.picks(0, "stay");
      own.picks(1, "stay");
      own.late();
      while (own.asked().length > 0) own.picks(own.asked()[0] as number, "stay");
    }
    expect(own.view().away).toEqual([false, false, true]);
    own.does(0, { type: "next" });
    own.does(1, { type: "next" });
    expect(state.table).toMatchObject({ phase: "choose", hand: 3 });
    expect(pokerSeat(state.table, 2)?.plays).toBe(false);
    own.all("out");
    own.does(2, { type: "next" });
    expect(own.view().away).toEqual([false, false, false]);
  });
  test("alone, and where the owner does not want one, there is none", () => {
    const alone = evening(1, { fill: 4 });
    alone.next();
    expect(alone.state.deadline).toBeNull();
    const calm = evening(2, { fill: 0, wait: 0 });
    calm.next();
    calm.picks(0, "stay");
    expect(calm.state.deadline).toBeNull();
  });
});

describe("secrets", () => {
  /** Everything that the pages of the others get, as text. */
  const others = (own: ReturnType<typeof evening>, but: number, friends: number) =>
    JSON.stringify(
      [null, ...Array.from({ length: friends }, (_, k) => k).filter((k) => k !== but)].map((k) =>
        own.view(k),
      ),
    );
  test("what somebody chose is nowhere: not in their chips, the pot, the notes or the clock", () => {
    for (const steps of [0, 1, 2]) {
      const seen = (["out", "stay", "double"] as const).map((choice) => {
        const own = evening(3);
        own.next();
        for (let n = 0; n < steps; n++) for (const k of [0, 1, 2]) own.picks(k, "stay");
        own.picks(1, choice);
        return others(own, 1, 3);
      });
      expect(new Set(seen).size).toBe(1);
      expect(seen[0]).toContain('"chose":true');
    }
  });
  test("nobody gets a card that is not theirs, and never the deck or a secret", {
    timeout: 40_000,
  }, () => {
    for (const seed of [1, 2, 3]) {
      const own = evening(2, { fill: 4, hands: 6 }, seed);
      while (own.state.stage === "play") {
        own.next();
        while (own.asked().length > 0) {
          for (const k of [0, 1, null]) {
            const view = own.view(k);
            const mine = k === null ? -1 : own.seatOf(k);
            for (const s of view.table.seats) {
              if (s.seat === mine) continue;
              expect(s.cards.every((c) => c === HIDDEN)).toBe(true);
              expect([s.choice, s.under]).toEqual([null, null]);
            }
            for (const secret of ["deck", "tally", "missed", "paid"]) {
              expect(view).not.toHaveProperty(secret);
              expect(view.table).not.toHaveProperty(secret);
            }
            expect(view.notes.every((n) => n.secrets === null)).toBe(true);
          }
          const who = own.asked()[0] as number;
          own.picks(who, own.may(who, seed % 3 ? "stay" : "double"));
        }
      }
      expect(own.view(null).notes.every((n) => n.secrets !== null)).toBe(true);
    }
  });
});

describe("what is written down", () => {
  test("a bluff that works, and one that does not, and only the end tells", () => {
    const own = evening(2);
    const { state } = own;
    /** Seven and two against aces, with nothing on the table. */
    const deals = () => {
      own.next();
      (pokerSeat(state.table, 0) as { cards: number[] }).cards = [6, 14];
      (pokerSeat(state.table, 1) as { cards: number[] }).cards = [0, 13];
      state.table.deck.push(3, 29, 47, 23, 38);
    };
    deals();
    own.picks(0, "double");
    own.picks(1, "out");
    deals();
    own.picks(0, "double");
    own.all("stay");
    expect(state.notes[0]).toMatchObject({
      ...{ hands: 2, won: 1, doubles: 2, outs: 0, shown: 1, shownWon: 0 },
      best: { much: 5, hand: 1 },
      secrets: { lies: 2, worked: 1, caught: 1 },
    });
    expect(state.notes[1]).toMatchObject({ outs: 1, early: 1, follows: 1, shownWon: 1 });
    expect(state.notes[0]?.line).toEqual([5, netOf(state, 0)]);
    expect(own.view(1).notes[0]?.secrets).toBeNull();
    state.stage = "over";
    expect(own.view(1).notes[0]?.secrets).toMatchObject({ lies: 2 });
  });
});

test("what was chosen in the lobby is read, and nonsense is refused", () => {
  const read = (config: unknown) => game.validateConfig?.(config);
  expect(read({})).toEqual(DEFAULTS);
  expect(read({ win: "knockout", nonsense: 1 })).toEqual({ ...DEFAULTS, win: "knockout" });
  for (const bad of [
    ...[null, 7, "x", { win: "x" }, { hands: 7 }, { chips: "500" }, { fill: 1 }, { fill: 9 }],
    ...[{ crew: 5 }, { crew: -1 }, { crew: 0.5 }, { empty: "" }, { wait: 1 }, { goal: 0 }],
  ]) {
    expect(() => read(bad)).toThrow(GameError);
  }
});

const MIXES: Partial<Config>[] = [
  { fill: 0 },
  { fill: 6, crew: 2 },
  { fill: 5, win: "knockout" },
  { fill: 4, win: "chips", empty: "out", crew: 4 },
  { fill: 8, win: "chips", empty: "friend", crew: 1 },
  { fill: 0, win: "knockout", chips: 2500 },
];
// The machines of CI are many times slower, and whole evenings are a lot to play: they get the time.
test.each(MIXES)(
  "whole evenings with %o: no chip appears or vanishes",
  { timeout: 40_000 },
  (chosen) => {
    for (let seed = 1; seed <= 2; seed++) {
      const own = evening(3, chosen, seed * 7);
      const { state } = own;
      const begin = own.chips();
      for (let n = 0; state.stage === "play"; n++) {
        if (n > 3000) throw new Error("This evening never ends");
        if (isRest(state)) {
          const [empty] = [0, 1, 2].filter((k) => isEmpty(state, own.seatOf(k)));
          const rich = [0, 1, 2].find((k) => giftOf(state.purses[own.seatOf(k)] ?? 0) > 0);
          if (state.config.empty === "friend" && empty !== undefined && rich !== undefined) {
            own.does(rich, { type: "give", to: own.seatOf(empty) });
          }
          own.next();
        }
        const [who] = own.asked();
        if (who !== undefined) {
          const roll = own.ctx.random.int(10);
          own.picks(who, own.may(who, roll < 2 ? "out" : roll < 7 ? "stay" : "double"));
        }
        if (own.chips() !== begin) throw new Error(`${own.chips()} chips, and not ${begin}`);
        if (Math.min(...state.purses) < 0) throw new Error(`Less than nothing: ${state.purses}`);
      }
      expect(JSON.stringify(state).length).toBeLessThan(40_000);
      expect(structuredClone(state)).toEqual(JSON.parse(JSON.stringify(state)));
    }
  },
);

// --- With the runtime: a host that goes away, and deadlines ---

async function started(players: number, config: Partial<Config> = {}): Promise<T> {
  const table = await createTable<State, Action, View, Config>(game, { players });
  const [owner] = table.sessions;
  await table.run((owner as NonNullable<typeof owner>).configure({ ...DEFAULTS, ...config }));
  await table.start();
  return table;
}
const seatIn = (table: T, i: number) => {
  const me = table.sessions[i]?.getSnapshot().me;
  return table.view(i).chairs.findIndex((c) => c.player === me);
};
/** Everybody stays until the hand is over. */
async function hand(table: T, friends: number, after?: () => Promise<void>) {
  for (let i = 0; i < friends; i++) {
    if (isRest(table.view(i)) && table.view(i).stage === "play") {
      await table.act(i, { type: "next" });
      await after?.();
    }
  }
  for (let n = 0; n < 40; n++) {
    const i = Array.from({ length: friends }, (_, k) => k).find((k) => {
      const own = pokerSeat(table.view(k).table, seatIn(table, k));
      return own?.asked && own.choice === null;
    });
    if (i === undefined) return;
    await table.act(i, { type: "pick", choice: "stay", turn: turnOf(table.view(i).table) });
    await after?.();
  }
}

describe("in a room", () => {
  test("an evening to the end, with computer players", async () => {
    const table = await started(1, { hands: 6 });
    for (let n = 0; n < 8 && table.view(0).stage !== "over"; n++) await hand(table, 1);
    expect(table.view(0).table.hand).toBe(6);
    expect(table.sessions[0]?.getSnapshot().phase).toBe("ended");
    await expect(table.act(0, { type: "next" })).rejects.toThrow();
  });
  test("the host goes away after every move, and nothing is lost", async () => {
    const table = await started(3, { fill: 5 });
    await hand(table, 3, async () => {
      const before = [0, 1, 2].map((i) => JSON.stringify(table.view(i)));
      const host = table.hostIndex();
      await table.killHost();
      expect(table.hostIndex()).not.toBe(host);
      await table.reconnect(host);
      expect([0, 1, 2].map((i) => JSON.stringify(table.view(i)))).toEqual(before);
    });
    expect(table.view(0).table.phase).toBe("show");
  });
  test("a friend who does nothing: the hand goes on without them", async () => {
    const table = await started(2, { fill: 0 });
    await table.act(0, { type: "next" });
    expect(table.view(1).deadline).not.toBeNull();
    await table.advance(WAIT + 1);
    expect(table.view(1).table.phase).toBe("choose");
    await table.act(0, { type: "pick", choice: "stay", turn: turnOf(table.view(0).table) });
    await table.advance(WAIT + 1);
    expect(pokerSeat(table.view(0).table, seatIn(table, 1))?.out).toBe(true);
    expect(table.view(0).purses[seatIn(table, 0)]).toBe(505);
  });
});
