/** An evening in three ways: whole evenings, what is fair, secrets, the clock, and a host that goes away. */
import {
  CELLS,
  digit,
  HIDDEN,
  kindOf,
  LONGSIDE,
  linesOf,
  SHORT,
  worth,
} from "@games/cards/baccarat";
import { createRandom, GameError } from "@games/game";
import { createTable, type Table, useFastPackCodec } from "@games/game/testing";
import { describe, expect, test } from "vitest";
import { BANCO } from "./bank";
import { type Action, type Config, DEFAULTS, game, type State, type View } from "./game";
import { ALL, LINE } from "./nines";
import { chancesFor, moreWins, worthNow } from "./squeeze";
import { scoreOf, squareOf } from "./state";

// biome-ignore lint/correctness/useHookAtTopLevel: not a React hook, only named like one
useFastPackCodec();
type T = Table<Action, View, Config>;
const MODES = ["nines", "bank", "squeeze"] as const;

/** An evening without a network. Cards can be chosen: `cards` are the next ones that are dealt. */
function evening(friends: number, chosen: Partial<Config> = {}, seed = 5) {
  const random = createRandom(seed);
  const cards: number[] = [];
  const loaded = {
    ...random,
    get state() {
      return random.state;
    },
    int: (most: number) =>
      most === 52 && cards.length > 0 ? (cards.shift() as number) : random.int(most),
  };
  const players = Array.from({ length: friends }, (_, k) => `p${k}`);
  const ctx = { now: 1000, random: loaded };
  const config = { ...DEFAULTS, fill: 0, ...chosen } as Config;
  const setup = (first: number[] = []) => {
    cards.push(...first);
    return game.setup({ ...ctx, players, config });
  };
  return { setup, ctx, cards, players };
}
type Ctx = ReturnType<typeof evening>["ctx"];
const acts = (state: State, ctx: Ctx, seat: number, action: Action) =>
  game.apply(state, action, { ...ctx, actor: `p${seat}` });
const late = (state: State, ctx: Ctx) => {
  ctx.now = (state.deadline as number) + 1;
  game.onDeadline?.(state, ctx);
};
/** A card of this worth. */
const of = (n: number) => (n === 0 ? 11 : n - 1);
const see = (state: State, seat = 0) => game.view(state, `p${seat}`);
/** The card that is bent now falls open. */
const opening = ({ bend }: State): Action => ({ type: "open", id: bend?.id ?? -1 });

/** What somebody can do now who sees only their own view. Null: nothing. */
function moves(view: View, seat: number, luck: (n: number) => number): Action | null {
  const { phase, step, round, bend, bank, nines, ready, money } = view;
  if (phase === "bend" && bend?.turner === seat) {
    const { id, edges } = bend;
    if ((edges & SHORT) === 0) return { type: "bend", id, edge: SHORT };
    if ((edges & LONGSIDE) === 0) return { type: "bend", id, edge: LONGSIDE };
    return { type: "open", id };
  }
  if (phase === "told") return ready[seat] ? null : { type: "ready", round };
  if (phase === "lay" && !ready[seat]) {
    const free = (nines.squares[seat] ?? []).flatMap((card, cell) => (card === null ? [cell] : []));
    return { type: "lay", step, cell: free[luck(free.length)] as number };
  }
  if (phase === "bet" && !ready[seat]) {
    const much = Math.min(money[seat] ?? 0, 10 * (1 + luck(3)));
    return { type: "bet", round, side: luck(2) as 0 | 1, much, ready: true };
  }
  if (phase === "stake" && bank.holder === seat) return { type: "stake", step, much: 10 };
  if (phase === "dare" && !ready[seat]) {
    const most = Math.min(money[seat] ?? 0, bank.pot);
    return {
      type: "dare",
      step,
      much: luck(4) === 0 && most === bank.pot ? BANCO : luck(most + 1),
    };
  }
  const side = bank.leader === seat ? 0 : bank.holder === seat ? 1 : null;
  if (phase === "look" && side !== null && !bank.looked[side]) return { type: "looked", step };
  if (phase === "choose" && side !== null && bank.asks === side) {
    return { type: "choose", step, card: luck(2) === 0 };
  }
  if (phase === "hold" && bank.holder === seat) return { type: "hold", step, on: luck(3) > 0 };
  return null;
}
/** Plays until it is over. `each`: after every step. */
function plays(state: State, ctx: Ctx, friends: number, each: (state: State) => void = () => {}) {
  const random = createRandom(99);
  for (let k = 0; k < 6000; k++) {
    if (state.phase === "over") return k;
    let did = false;
    for (let seat = 0; seat < friends; seat++) {
      const action = moves(see(state, seat), seat, (n) => random.int(n));
      if (!action) continue;
      acts(state, ctx, seat, action);
      did = true;
      each(state);
      if ((state.phase as string) === "over") return k;
    }
    if (did) continue;
    expect(state.deadline).not.toBeNull();
    late(state, ctx);
    each(state);
  }
  throw new Error("It never ended");
}

describe("whole evenings", () => {
  for (const mode of MODES) {
    for (const [friends, fill] of [
      [1, 4],
      [3, 6],
      [2, 0],
      [20, 20],
    ] as const) {
      test(`${mode}: ${friends} friends, ${Math.max(fill, friends)} at the table`, () => {
        const { setup, ctx } = evening(friends, { mode, fill, squares: 1, rounds: 5, times: 1 });
        const state = setup();
        expect(state.chairs).toHaveLength(Math.max(fill, friends));
        plays(state, ctx, friends);
        expect(state.phase).toBe("over");
      });
    }
  }
  test("in Hold the bank no dollar comes or goes: there is no house", () => {
    const { setup, ctx } = evening(4, { mode: "bank", fill: 8, times: 2 });
    const state = setup();
    const all = () => {
      const { bank, chairs, phase } = state;
      const open = phase === "look" || phase === "choose" || phase === "bend" || phase === "show";
      const inPlay = bank.pot + (open ? bank.bets.reduce((a, b) => a + b, 0) : 0);
      const pot = phase === "told" ? 0 : inPlay;
      return chairs.reduce((sum, _, s) => sum + scoreOf(state, s), 0) + pot;
    };
    const began = all();
    let seen = 0;
    plays(state, ctx, 4, () => {
      if (state.phase === "over") return;
      expect(all()).toBe(began);
      seen++;
    });
    expect(seen).toBeGreaterThan(50);
  });
  test("an evening without an end stops when all of you want it", () => {
    const { setup, ctx } = evening(2, { mode: "nines", end: "never" });
    const state = setup();
    acts(state, ctx, 0, { type: "stop", stop: true });
    acts(state, ctx, 1, { type: "stop", stop: true });
    plays(state, ctx, 2);
    expect(state.round).toBe(1);
  });
});

describe("nine cards", () => {
  test("everybody gets the same nine, and what is higher than the bank wins", () => {
    const { setup, ctx } = evening(2, { mode: "nines", squares: 3 });
    // The bank has 2 and 4. Then nine cards that are all worth 3: every line is a 9.
    const state = setup([of(2), of(4), ...Array.from({ length: CELLS }, () => of(3))]);
    for (let n = 0; n < CELLS; n++) {
      expect(state.nines.n).toBe(n + 1);
      acts(state, ctx, 0, { type: "lay", step: state.step, cell: n });
      acts(state, ctx, 1, { type: "lay", step: state.step, cell: CELLS - 1 - n });
    }
    expect(linesOf(squareOf(state.nines.squares[0] ?? [])).every((l) => l.total === 9)).toBe(true);
    expect(state.phase).toBe("bend");
    for (let k = 0; k < 2; k++) {
      acts(state, ctx, state.bend?.turner as number, opening(state));
    }
    expect(state.phase).toBe("told");
    expect(state.gains).toEqual([ALL, ALL]);
  });
  test("a line is ten dollars, and the last square pays double", () => {
    const { setup, ctx, cards } = evening(1, { mode: "nines", squares: 1 });
    const state = setup([of(3), of(4)]);
    cards.push(...[9, 0, 0, 0, 0, 0, 0, 0, 0].map(of));
    // The first card came with the setup already: put it right.
    if (state.nines.card) state.nines.card.card = of(9);
    cards.shift();
    for (let n = 0; n < CELLS; n++) acts(state, ctx, 0, { type: "lay", step: state.step, cell: n });
    for (let k = 0; k < 2; k++) acts(state, ctx, 0, opening(state));
    expect(state.nines.wins).toEqual([2]);
    expect(state.gains).toEqual([2 * LINE * 2]);
  });
  test("it waits for everybody, and you may change your mind until then", () => {
    const { setup, ctx } = evening(2, { mode: "nines" });
    const state = setup();
    const { step } = state;
    acts(state, ctx, 0, { type: "lay", step, cell: 4 });
    expect(state.deadline).toBe(ctx.now + DEFAULTS.wait * 1000);
    acts(state, ctx, 0, { type: "lay", step, cell: 0 });
    expect(see(state, 1).nines.places).toEqual([null, null]);
    acts(state, ctx, 1, { type: "lay", step, cell: 8 });
    expect(state.nines.squares[0]?.[0]).not.toBeNull();
    expect(state.nines.squares[0]?.[4]).toBeNull();
    expect(() => acts(state, ctx, 0, { type: "lay", step, cell: 1 })).toThrow(GameError);
    expect(() => acts(state, ctx, 0, { type: "lay", step: state.step, cell: 0 })).toThrow(
      GameError,
    );
  });
});

describe("the squeeze", () => {
  const bets = (state: State, ctx: Ctx, seat: number, side: 0 | 1, much: number) =>
    acts(state, ctx, seat, { type: "bet", round: state.round, side, much, ready: true });
  const opens = (state: State, ctx: Ctx) => {
    const turner = state.bend?.turner;
    if (turner == null) return late(state, ctx);
    acts(state, ctx, turner, opening(state));
  };

  test("five or less gets one more card, on both sides, and a win pays one to one", () => {
    const { setup, ctx, cards } = evening(1, { mode: "squeeze" });
    const state = setup();
    // Player 2 and 3, Bank 1 and 0. Then the third ones: the Bank opens first here, because the money is on Player.
    cards.push(...[2, 3, 1, 0, 6, 4].map(of));
    bets(state, ctx, 0, 0, 50);
    expect(state.squeeze.first).toBe(1);
    const { money } = state;
    for (let k = 0; k < 6; k++) opens(state, ctx);
    expect(state.squeeze.hands.map((h) => digit(h.map((c) => c.card)))).toEqual([9, 7]);
    expect(state.phase).toBe("told");
    expect(state.gains).toEqual([50]);
    expect(money).toEqual([250]);
  });
  test("a draw gives everything back", () => {
    const { setup, ctx, cards } = evening(1, { mode: "squeeze" });
    const state = setup();
    cards.push(...[4, 4, 3, 5].map(of));
    bets(state, ctx, 0, 1, 40);
    while (state.phase === "bend") opens(state, ctx);
    expect(state.squeeze.road).toEqual([2]);
    expect(state.money).toEqual([200]);
  });
  test("who bet the most on a side bends its cards, and nobody has to when all is decided", () => {
    const { setup, ctx, cards } = evening(3, { mode: "squeeze" });
    const state = setup();
    // Bank first: 9 at once. Player can only draw level with a 9, so the first card still counts.
    cards.push(...[2, 4, 4, 5].map(of));
    bets(state, ctx, 0, 0, 20);
    bets(state, ctx, 1, 0, 60);
    bets(state, ctx, 2, 1, 10);
    expect(state.bend?.turner).toBe(2);
    expect(() => acts(state, ctx, 0, opening(state))).toThrow(GameError);
    opens(state, ctx);
    opens(state, ctx);
    expect(state.bend?.turner).toBe(1);
    opens(state, ctx);
    // 2, and only a 7 makes it 9: still a question.
    expect(state.bend?.turner).toBe(1);
    opens(state, ctx);
    expect(state.phase).toBe("told");
  });
  test("take: you get what it is worth at that moment, and nothing more after it", () => {
    const { setup, ctx, cards } = evening(1, { mode: "squeeze" });
    const state = setup();
    cards.push(...[6, 1, 3, 4].map(of));
    bets(state, ctx, 0, 0, 100);
    opens(state, ctx);
    opens(state, ctx);
    const now = see(state);
    const price = worthNow(now.squeeze.bets[0] as never, chancesFor(now, 0));
    acts(state, ctx, 0, { type: "take", step: state.step });
    expect(state.money).toEqual([100 + price]);
    expect(() => acts(state, ctx, 0, { type: "take", step: state.step })).toThrow(GameError);
    while (state.phase === "bend") opens(state, ctx);
    expect(state.money).toEqual([100 + price]);
    expect(state.gains).toEqual([price - 100]);
  });
  test("more: as much again, once, for the price of that moment", () => {
    const { setup, ctx, cards } = evening(1, { mode: "squeeze" });
    const state = setup();
    cards.push(...[4, 4, 3, 4].map(of));
    bets(state, ctx, 0, 0, 50);
    opens(state, ctx);
    opens(state, ctx);
    const now = see(state);
    const wins = moreWins(now.squeeze.bets[0] as never, chancesFor(now, 0)) as number;
    acts(state, ctx, 0, { type: "more", step: state.step });
    expect(() => acts(state, ctx, 0, { type: "more", step: state.step })).toThrow(GameError);
    while (state.phase === "bend") opens(state, ctx);
    // 8 against 7.
    expect(state.gains).toEqual([50 + wins]);
    expect(state.money).toEqual([200 + 50 + wins]);
  });
  test("a tap for a price that has just changed does nothing", () => {
    const { setup, ctx } = evening(1, { mode: "squeeze" });
    const state = setup();
    bets(state, ctx, 0, 0, 50);
    const { step } = state;
    opens(state, ctx);
    expect(() => acts(state, ctx, 0, { type: "take", step })).toThrow("price");
  });
  test("the house keeps nothing, whatever you do halfway", () => {
    // Many short evenings, with a player who always takes, one who always doubles, and one who only looks.
    for (const does of ["take", "more", null] as const) {
      let [put, back] = [0, 0];
      for (let seed = 1; seed <= 1200; seed++) {
        const { setup, ctx } = evening(1, { mode: "squeeze", purse: 1000 }, seed);
        const state = setup();
        bets(state, ctx, 0, (seed % 2) as 0 | 1, 500);
        let k = 0;
        while (state.phase === "bend") {
          if (does && k++ === 2) {
            try {
              acts(state, ctx, 0, { type: does, step: state.step });
            } catch {
              // It was decided already.
            }
          }
          opens(state, ctx);
        }
        const bet = state.squeeze.bets[0];
        put += 500 + (bet?.more?.much ?? 0);
        back += 500 + (bet?.more?.much ?? 0) + (state.gains[0] ?? 0);
      }
      expect(back / put).toBeGreaterThan(0.93);
      expect(back / put).toBeLessThan(1.07);
    }
  });
  test("who is broke borrows, and it goes off at the end", () => {
    const { setup, ctx, cards } = evening(1, { mode: "squeeze", rounds: 5 });
    const state = setup();
    cards.push(...[1, 1, 4, 5].map(of));
    bets(state, ctx, 0, 0, 200);
    while (state.phase === "bend") opens(state, ctx);
    expect(state.money).toEqual([0]);
    acts(state, ctx, 0, { type: "ready", round: 1 });
    expect(state.money).toEqual([200]);
    expect(scoreOf(state, 0)).toBe(0);
  });
});

describe("hold the bank", () => {
  /** p0 is the bank with 20 in it. */
  const begun = (friends = 3, chosen: Partial<Config> = {}) => {
    const own = evening(friends, { mode: "bank", ...chosen });
    const state = own.setup();
    acts(state, own.ctx, 0, { type: "stake", step: state.step, much: 20 });
    return { state, ctx: own.ctx, cards: own.cards };
  };
  const dare = (state: State, ctx: Ctx, seat: number, much: number) =>
    acts(state, ctx, seat, { type: "dare", step: state.step, much });
  const looks = (state: State, ctx: Ctx, ...seats: number[]) => {
    for (const seat of seats) acts(state, ctx, seat, { type: "looked", step: state.step });
  };

  test("who comes first round the table is covered first, and who bet the most plays", () => {
    const { state, ctx } = begun();
    dare(state, ctx, 1, 5);
    dare(state, ctx, 2, 20);
    expect(state.bank.banco).toBe(2);
    const other = begun();
    dare(other.state, other.ctx, 1, 8);
    dare(other.state, other.ctx, 2, 15);
    expect(other.state.bank.bets).toEqual([0, 8, 12]);
    expect(other.state.bank.leader).toBe(2);
  });
  test("two bancos: the first one after the bank is alone against it", () => {
    const { state, ctx } = begun(4);
    dare(state, ctx, 3, BANCO);
    dare(state, ctx, 1, 10);
    dare(state, ctx, 2, BANCO);
    expect(state.bank.bets).toEqual([0, 0, 20, 0]);
  });
  test("the bank wins, doubles, goes on, and takes it", () => {
    const { state, ctx, cards } = begun();
    dare(state, ctx, 1, BANCO);
    // Against it 7, the bank 6: nobody has 8 or 9.
    cards.push(...[3, 4, 2, 4].map(of));
    expect(state.phase).toBe("dare");
    dare(state, ctx, 2, 0);
    looks(state, ctx, 0, 1);
    acts(state, ctx, 1, { type: "choose", step: state.step, card: false });
    cards.push(of(3));
    acts(state, ctx, 0, { type: "choose", step: state.step, card: true });
    expect(state.bend?.turner).toBe(0);
    acts(state, ctx, 0, opening(state));
    expect(state.phase).toBe("show");
    late(state, ctx);
    expect(state.phase).toBe("hold");
    expect(state.bank.pot).toBe(40);
    acts(state, ctx, 0, { type: "hold", step: state.step, on: true });
    expect(state.phase).toBe("dare");
    dare(state, ctx, 1, 0);
    dare(state, ctx, 2, 0);
    // Nobody dares: then it is over, and all of it is theirs.
    expect(state.bank.end).toBe("nobody");
    expect(state.money).toEqual([220, 180, 200]);
  });
  test("a loss ends it, and what nobody bet against stays theirs", () => {
    const { state, ctx, cards } = begun();
    cards.push(...[4, 4, 1, 1].map(of));
    dare(state, ctx, 1, 10);
    dare(state, ctx, 2, 5);
    looks(state, ctx, 0, 1);
    // An 8: everything opens at once.
    expect(state.phase).toBe("show");
    late(state, ctx);
    expect(state.bank.end).toBe("side");
    expect(state.money).toEqual([185, 210, 205]);
    expect(state.gains).toEqual([-15, 10, 5]);
  });
  test("a computer that has the bank listens to you", () => {
    for (const shout of ["on", "take"] as const) {
      const { setup, ctx } = evening(2, { mode: "bank", fill: 4 }, 11);
      const state = setup();
      state.round = 3;
      Object.assign(state.bank, { holder: 2, pot: 60, wins: 1, bets: [0, 0, 0, 0] });
      Object.assign(state, { phase: "hold", deadline: ctx.now + 100 });
      state.bank.shouts = [null, null, null, null];
      acts(state, ctx, 0, { type: "shout", shout });
      late(state, ctx);
      expect(state.phase).toBe(shout === "on" ? "dare" : "told");
    }
  });
});

describe("secrets", () => {
  /** Two worlds that are the same, but for one card that nobody may know. */
  const worlds = (
    mode: Config["mode"],
    at: (state: State) => void,
    change: (state: State) => void,
  ) => {
    const make = () => {
      const { setup } = evening(3, { mode });
      const state = setup();
      at(state);
      return state;
    };
    const [a, b] = [make(), make()];
    change(b);
    return [a, b] as const;
  };
  const same = (a: State, b: State, seats: number[]) => {
    for (const seat of seats) {
      expect(JSON.stringify(see(a, seat))).toBe(JSON.stringify(see(b, seat)));
    }
    expect(JSON.stringify(game.view(a, null))).toBe(JSON.stringify(game.view(b, null)));
  };

  test("nine cards: a 6 and an 8 are the same to every page until they lie there", () => {
    const [a, b] = worlds(
      "nines",
      (state) => {
        if (state.nines.card) state.nines.card.card = of(6);
      },
      (state) => {
        if (state.nines.card) state.nines.card.card = of(8);
        state.nines.bank = state.nines.bank.map(({ id }) => ({ id, card: of(1) }));
      },
    );
    same(a, b, [0, 1, 2]);
    expect(see(a).peek?.may.map(worth)).toEqual([6, 7, 8]);
    expect(see(a).nines.card?.card).toBe(HIDDEN);
  });
  test("the squeeze: not before an edge was seen, and then only that edge", () => {
    const begin = (state: State) => {
      const ctx = { now: 1000, random: createRandom(3) } as never as Ctx;
      for (const seat of [0, 1, 2]) {
        acts(state, ctx, seat, { type: "bet", round: 1, side: 1, much: 10, ready: true });
      }
    };
    const hand = (cards: number[][]) => (state: State) => {
      state.squeeze.hands = state.squeeze.hands.map((h, s) =>
        h.map(({ id }, k) => ({ id, card: of(cards[s]?.[k] ?? 0) })),
      ) as never;
    };
    const [a, b] = worlds("squeeze", begin, () => {});
    hand([
      [4, 2],
      [3, 3],
    ])(a);
    hand([
      [9, 1],
      [7, 5],
    ])(b);
    same(a, b, [0, 1, 2]);
    for (const state of [a, b]) if (state.bend) state.bend.edges = SHORT;
    same(a, b, [0, 1, 2]);
    expect(see(a).peek?.may.map(kindOfMay)).toEqual([4, 5, 6, 7, 8, 9, 10]);
    for (const state of [a, b]) if (state.bend) state.bend.edges = 3;
    expect(see(a).peek?.may).toEqual([4, 5]);
    expect(see(b).peek?.may).toEqual([9, 10]);
  });
  test("hold the bank: your cards are yours, and nobody hears what you dare", () => {
    const { setup, ctx, cards } = evening(3, { mode: "bank" });
    const state = setup();
    acts(state, ctx, 0, { type: "stake", step: state.step, much: 20 });
    acts(state, ctx, 1, { type: "dare", step: state.step, much: 15 });
    expect(see(state, 2).bank.dares).toEqual([null, null, null]);
    expect(see(state, 1).bank.dares).toEqual([null, 15, null]);
    cards.push(...[2, 3, 1, 4].map(of));
    acts(state, ctx, 2, { type: "dare", step: state.step, much: 5 });
    const faces = (seat: number) =>
      see(state, seat).bank.hands.map((h) =>
        h.map((c) => (c.card === HIDDEN ? "?" : kindOf(c.card))),
      );
    expect(faces(0)).toEqual([
      ["?", "?"],
      [1, 4],
    ]);
    expect(faces(1)).toEqual([
      [2, 3],
      ["?", "?"],
    ]);
    expect(faces(2)).toEqual([
      ["?", "?"],
      ["?", "?"],
    ]);
    for (const seat of [0, 1]) acts(state, ctx, seat, { type: "looked", step: state.step });
    cards.push(of(9));
    acts(state, ctx, 1, { type: "choose", step: state.step, card: true });
    // Also who gets the card does not know it before it is bent.
    expect(faces(1)[0]).toEqual([2, 3, "?"]);
    acts(state, ctx, 1, opening(state));
    expect(faces(2)[0]).toEqual(["?", "?", 9]);
  });
  const kindOfMay = (kind: number) => kind;
});

describe("the clock", () => {
  test("alone nothing ever hurries you", () => {
    for (const mode of MODES) {
      const { setup } = evening(1, { mode, fill: 0 });
      expect(setup().deadline).toBeNull();
    }
  });
  test("who is gone twice is not waited for any more, until they do something", () => {
    const { setup, ctx } = evening(2, { mode: "nines" });
    const state = setup();
    for (let k = 0; k < 2; k++) {
      acts(state, ctx, 0, { type: "lay", step: state.step, cell: k });
      late(state, ctx);
    }
    expect(see(state).away).toEqual([false, true]);
    acts(state, ctx, 0, { type: "lay", step: state.step, cell: 2 });
    expect(state.nines.n).toBe(4);
    // The table laid for them all the time.
    expect(state.nines.squares[1]?.filter((c) => c !== null)).toHaveLength(3);
    acts(state, ctx, 1, {
      type: "lay",
      step: state.step,
      cell: state.nines.squares[1]?.indexOf(null) as number,
    });
    expect(see(state).away).toEqual([false, false]);
  });
});

describe("a card in your hand", () => {
  const squeezed = (friends = 2) => {
    const { setup, ctx, cards } = evening(friends, { mode: "squeeze" });
    const state = setup();
    // Both sides have 5 or less, so all of them get a third card.
    cards.push(...[2, 3, 1, 0].map(of));
    for (let seat = 0; seat < friends; seat++) {
      const much = 60 - seat * 10;
      acts(state, ctx, seat, {
        type: "bet",
        round: 1,
        side: seat === 1 ? 1 : 0,
        much,
        ready: true,
      });
    }
    return { state, ctx };
  };
  test("a thumb that is faster than the network: it looks and opens before it heard anything", () => {
    const { state, ctx } = squeezed();
    const { id, turner } = state.bend ?? { id: -1, turner: null };
    expect(turner).toBe(1);
    for (const edge of [SHORT, LONGSIDE] as const) acts(state, ctx, 1, { type: "bend", id, edge });
    acts(state, ctx, 1, { type: "open", id });
    expect(state.squeeze.opened).toEqual([0, 1]);
    // The same thing twice, after a host that went away. It does not open the next card.
    acts(state, ctx, 1, { type: "open", id });
    acts(state, ctx, 1, { type: "bend", id, edge: SHORT });
    expect(state.squeeze.opened).toEqual([0, 1]);
    expect(state.bend?.edges).toBe(0);
  });
  test("you cannot open what is not yours, or what is not there", () => {
    const { state, ctx } = squeezed();
    expect(() => acts(state, ctx, 0, opening(state))).toThrow("Somebody else");
    for (const id of [-1, 1.5, state.dealt, Number.NaN]) {
      expect(() => acts(state, ctx, 1, { type: "open", id })).toThrow("no such card");
    }
  });
  test("who lets one card lie does not get the next one", () => {
    const { state, ctx } = squeezed(3);
    acts(state, ctx, 1, opening(state));
    acts(state, ctx, 1, opening(state));
    // Player: the first seat has more on it than the third one.
    expect(state.bend?.turner).toBe(0);
    late(state, ctx);
    expect(state.bend?.turner).toBe(2);
    late(state, ctx);
    // Nobody is left there, and nobody has to wait for that.
    expect(state.phase).toBe("bend");
    if (state.bend?.turner == null) expect(state.deadline).toBeLessThan(ctx.now + 3000);
    expect(see(state).away).toEqual([false, false, false]);
  });
});

describe("in a real room", () => {
  const FRIENDS = 3;
  /** Plays until it is over, and takes the host away now and then. Says how often. */
  const settle = async (table: T) => {
    const random = createRandom(4);
    let gone = 0;
    for (let k = 0; k < 900; k++) {
      if (table.sessions.every((s) => s.getSnapshot().phase === "ended")) return gone;
      const seat = Array.from({ length: FRIENDS }, (_, s) => s).find((s) =>
        moves(table.view(s), s, () => 0),
      );
      if (seat === undefined) {
        await table.advance(1500);
        continue;
      }
      await table.act(seat, moves(table.view(seat), seat, (n) => random.int(n)) as Action);
      if (k % 7 !== 3 || gone > 7) continue;
      gone++;
      const host = table.hostIndex();
      expect(await table.killHost()).not.toBe(host);
      await table.reconnect(host);
      const steps = Array.from({ length: FRIENDS }, (_, s) => table.view(s).step);
      expect(new Set(steps).size).toBe(1);
    }
    throw new Error("It never ended");
  };
  test.each(MODES)("%s: the host goes away in the middle, and it goes on", async (mode) => {
    const table = await createTable(game, { players: FRIENDS });
    const session = table.sessions[0];
    if (!session) throw new Error("no room");
    await table.run(
      session.configure({ ...DEFAULTS, mode, squares: 1, rounds: 5, times: 1, fill: 0 }),
    );
    await table.start();
    expect(await settle(table)).toBeGreaterThan(2);
    expect(table.view(0).phase).toBe("over");
    for (const seat of [1, 2]) expect(table.view(seat).money).toEqual(table.view(0).money);
  });
});
