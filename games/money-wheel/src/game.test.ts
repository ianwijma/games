/** Whole evenings at the wheel: the four ways to play, the clock, secrets, and a host that goes away. */
import { createRandom, GameError } from "@games/game";
import { createTable, type Table, useFastPackCodec } from "@games/game/testing";
import { type Hangs, hangsIn, swingOf } from "@games/wheels/upright";
import { describe, expect, test } from "vitest";
import {
  asksOf,
  type Build,
  countsUp,
  goesPast,
  KINDS,
  knownAfter,
  makePiece,
  type PIECES,
  PLACES,
  paysAt,
  startBuild,
} from "./build";
import { readConfig, readWords, SEATS } from "./config";
import { CREW } from "./crew";
import {
  type Action,
  type Config,
  DEFAULTS,
  evenings,
  game,
  ridersOf,
  type State,
  type Stay,
  type View,
  wordsOn,
} from "./game";
import { bringsAt, offBy } from "./hand";
import { passedBy } from "./roll";
import { freshWheel, GOLD, redsOf, stays, timesIn, WEDGES } from "./stay";

// biome-ignore lint/correctness/useHookAtTopLevel: not a React hook, only named like one
useFastPackCodec();
type T = Table<Action, View, Config>;

function evening(friends: number, chosen: Partial<Config> = {}, seed = 5) {
  const random = createRandom(seed);
  const players = Array.from({ length: friends }, (_, k) => `p${k}`);
  const ctx = { now: 1000, random };
  const state = game.setup({ ...ctx, players, config: { ...DEFAULTS, fill: 0, ...chosen } });
  const does = (seat: number, action: Action) =>
    game.apply(state, action, { ...ctx, actor: `p${seat}` });
  const own = {
    ...{ state, ctx, does },
    stay: state.stay as Stay,
    late() {
      ctx.now = (state.deadline as number) + 1;
      game.onDeadline?.(state, ctx);
    },
    swing: (seat: number, speed = 1.1, from: Hangs = state.owns?.[seat]?.hangs ?? state.hangs) =>
      does(seat, { type: "swing", step: state.step, speed, from }),
    choose: (seat: number, stay: boolean) => does(seat, { type: "choose", step: state.step, stay }),
    view: (seat = 0) => game.view(state, `p${seat}`),
    /** The wheel stops on this wedge, whatever it was going to do. */
    stopsOn(wedge: number) {
      const { roll } = state;
      if (!roll) throw new Error("It does not turn");
      state.roll = { ...roll, wedge };
      own.late();
    },
    /** A wedge that is not red. */
    good: () => own.stay.wedges.findIndex((w) => w > 0),
    red: () => own.stay.wedges.indexOf(0),
  };
  return own;
}

describe("stay on", () => {
  test("what it stops on is shared by who is on, and turns red", () => {
    const e = evening(3);
    const wedge = e.good();
    const prize = e.stay.wedges[wedge] as number;
    e.swing(0);
    expect(e.state.phase).toBe("turns");
    e.stopsOn(wedge);
    expect(e.state.phase).toBe("choose");
    expect(e.stay.pots).toEqual([0, 1, 2].map(() => Math.ceil(prize / 3)));
    expect(e.stay.wedges[wedge]).toBe(0);
    expect(redsOf(e.stay.wedges)).toBe(DEFAULTS.reds + 1);
  });

  test("who takes it is safe, and who stays loses all of it on red", () => {
    const e = evening(2);
    e.swing(0);
    e.stopsOn(e.good());
    const pot = e.stay.pots[0] as number;
    e.choose(0, false);
    e.choose(1, true);
    expect(e.state.money).toEqual([pot, 0]);
    expect(ridersOf(e.stay)).toEqual([1]);
    expect(e.stay.said).toEqual({ what: "left", seats: [0], took: [pot] });
    // Only one is left, so it is their hand, and the whole prize is for them.
    expect(e.stay.who).toBe(1);
    const next = e.good();
    const prize = e.stay.wedges[next] as number;
    e.swing(1);
    e.stopsOn(next);
    expect(e.stay.pots[1]).toBe(pot + prize);
    e.choose(1, true);
    e.swing(1);
    e.stopsOn(e.red());
    expect(e.state.phase).toBe("rest");
    expect(e.stay.said).toEqual({ what: "red", lost: [1] });
    expect(e.state.money).toEqual([pot, 0]);
  });

  test("red at the first swing of a round does not count", () => {
    const e = evening(2);
    e.swing(0);
    e.stopsOn(e.red());
    expect(e.stay.said).toEqual({ what: "again" });
    expect(e.state.phase).toBe("swing");
    expect(ridersOf(e.stay)).toEqual([0, 1]);
    // And now it is the hand of the other one.
    expect(e.stay.who).toBe(1);
  });

  test("you take turns, and only the one whose hand it is can swing", () => {
    const e = evening(3);
    expect(e.stay.who).toBe(0);
    e.swing(1);
    expect(e.state.phase).toBe("swing");
    for (const who of [0, 1, 2, 0]) {
      expect(e.stay.who).toBe(who);
      e.swing(who);
      e.stopsOn(e.good());
      for (const s of [0, 1, 2]) e.choose(s, true);
    }
  });

  test("nobody can see what the others chose before all of them did", () => {
    const e = evening(3, { fill: 4 });
    e.swing(0);
    e.stopsOn(e.good());
    e.choose(1, false);
    expect(e.view(0).stay?.chosen).toEqual([null, null, null, null]);
    expect(e.view(1).stay?.chosen).toEqual([null, false, null, null]);
    // The computer player has decided already. That it did is no secret.
    expect(e.view(0).chose).toEqual([false, true, false, true]);
    expect(game.view(e.state, null).stay?.chosen).toEqual([null, null, null, null]);
  });

  test("the others wait only so long, and who says nothing takes the money", () => {
    const e = evening(2, { wait: 10 });
    e.swing(0);
    e.stopsOn(e.good());
    expect(e.state.deadline).toBe(null);
    e.choose(0, true);
    expect(e.state.deadline).toBe(e.ctx.now + 10_000);
    const pot = e.stay.pots[1] as number;
    e.late();
    expect(e.state.money[1]).toBe(pot);
    expect(ridersOf(e.stay)).toEqual([0]);
  });

  test("a wheel that nobody takes goes by itself, and nobody waits for who is gone", () => {
    const e = evening(2, { wait: 10 });
    e.swing(0);
    e.stopsOn(e.good());
    for (const s of [0, 1]) e.choose(s, true);
    // It is the hand of number 1 now, and they are not there.
    expect([e.stay.who, e.view(0).away[1]]).toEqual([1, false]);
    e.late();
    expect(e.state.phase).toBe("turns");
    e.stopsOn(e.good());
    e.choose(0, true);
    e.late();
    expect(e.view(0).away[1]).toBe(true);
    e.swing(0);
    e.stopsOn(e.red());
    e.late();
    // In the next round they are on the wheel again, but it is always the hand of who is there.
    expect([e.state.round, ridersOf(e.stay)]).toEqual([2, [0, 1]]);
    for (let k = 0; k < 2; k++) {
      expect(e.stay.who).toBe(0);
      e.swing(0);
      e.stopsOn(e.good());
      e.choose(0, true);
    }
  });

  test("computer players go on without you, and you can skip that", () => {
    const e = evening(1, { fill: 4 }, 9);
    const crew = e.state.chairs.flatMap((c) => (c.guest === null ? [] : [CREW[c.guest]?.name]));
    expect(new Set(crew).size).toBe(3);
    e.swing(0);
    e.stopsOn(e.good());
    e.stay.chosen = [null, true, true, true];
    e.choose(0, false);
    expect(ridersOf(e.stay)).toEqual([1, 2, 3]);
    expect(e.state.deadline).not.toBe(null);
    const round = e.state.round;
    // Too early in another round does nothing.
    e.does(0, { type: "skip", round: round + 1 });
    expect(e.state.round).toBe(round);
    e.does(0, { type: "skip", round });
    expect(e.state.round).toBe(round + 1);
    expect(ridersOf(e.stay)).toEqual([0, 1, 2, 3]);
    expect(redsOf(e.stay.wedges)).toBe(DEFAULTS.reds);
  });

  test("a wheel has as many reds as you chose, apart from each other, and one gold wedge", () => {
    for (const reds of [1, 2, 4]) {
      const wedges = freshWheel(reds, 2, createRandom(reds));
      expect(wedges).toHaveLength(WEDGES);
      expect(redsOf(wedges)).toBe(reds);
      expect(wedges.filter((w) => w === GOLD * 2)).toHaveLength(1);
      const at = wedges.flatMap((w, k) => (w === 0 ? [k] : []));
      for (const [k, place] of at.entries()) {
        const next = (at[k + 1] ?? (at[0] as number) + WEDGES) - place;
        expect(next).toBeGreaterThanOrEqual(WEDGES / reds - 1);
      }
    }
    expect([1, 2, 3, 4, 5].map((r) => timesIn(r, 5))).toEqual([1, 1, 2, 2, 3]);
    expect([1, 2, 3].map((r) => timesIn(r, 3))).toEqual([1, 2, 3]);
  });

  test("a careful one gets off sooner than a wild one", () => {
    const wedges = freshWheel(6, 1, createRandom(3));
    const often = (nerve: number) =>
      Array.from({ length: 200 }, (_, k) =>
        stays({ wedges, pot: 400, riders: 2 }, nerve, createRandom(k + 1)),
      ).filter(Boolean).length;
    expect(often(0.5)).toBeLessThan(often(1));
    expect(often(1)).toBeLessThan(often(2.6));
  });
});

describe("what it is drawn for", () => {
  test("the wheel really stops there, on every page, and the time says nothing about it", () => {
    const e = evening(1);
    e.swing(0, -1.3);
    const roll = e.view(0).roll;
    if (!roll) throw new Error("no swing");
    const swing = swingOf(roll, roll.stops);
    expect(swing.wedge).toBe(roll.wedge);
    expect(roll.wedge).toBe(roll.drawn?.wedge);
    expect(e.state.deadline).toBeGreaterThanOrEqual(roll.at + swing.sure * 1000);
    // What goes past is every wedge from there to here.
    const passed = passedBy(roll);
    expect(passed.at(-1)).toBe(roll.wedge);
    expect(passed.length).toBe(Math.abs(roll.end.peg - roll.from.peg));
  });

  test("every wedge comes up as often as any other", () => {
    const counts = new Array(WEDGES).fill(0);
    const random = createRandom(21);
    for (let k = 0; k < 24_000; k++) counts[random.int(WEDGES)]++;
    // A thousand each: four times the spread that luck has.
    for (const n of counts) expect(Math.abs(n - 1000)).toBeLessThan(125);
  });

  test("a page cannot make up a swing", () => {
    const e = evening(1);
    for (const speed of [0, 0.2, 5, Number.NaN, "1" as unknown as number]) {
      expect(() => e.swing(0, speed)).toThrow(GameError);
    }
    // A place that the hand cannot have brought it to is not believed: it starts from where it hung.
    const before = e.state.hangs;
    e.swing(0, 1, { at: 400, peg: 3 });
    expect(e.state.roll?.from).toEqual(before);
  });
});

describe("by hand", () => {
  test("everybody swings at the same time, and close to the gold is worth more", () => {
    const e = evening(2, { mode: "hand" });
    e.swing(0, 0.9);
    // Nobody hears how the others did it.
    expect(e.view(1).hand?.rolls).toEqual([null, null]);
    expect(e.view(1).chose).toEqual([true, false]);
    expect(e.view(0).hand?.rolls[0]).not.toBe(null);
    e.swing(1, 1.4);
    expect(e.state.phase).toBe("turns");
    e.late();
    expect(e.state.phase).toBe("rest");
    const { gold, rolls, ends } = e.state.hand as NonNullable<State["hand"]>;
    expect(ends).toEqual(rolls.map((r) => r?.wedge));
    expect(e.state.gains).toEqual(ends.map((end) => bringsAt(end as number, gold)));
    for (const s of [0, 1]) e.does(s, { type: "next", step: e.state.step });
    expect(e.state.round).toBe(2);
    expect(e.state.phase).toBe("swing");
  });

  test("the same swing always ends the same, and nothing is drawn", () => {
    const [a, b] = [evening(1, { mode: "hand" }, 4), evening(1, { mode: "hand" }, 4)];
    a.swing(0, 1.234);
    b.swing(0, 1.234);
    expect(a.state.hand?.rolls[0]?.wedge).toBe(b.state.hand?.rolls[0]?.wedge);
    expect(a.state.hand?.rolls[0]?.drawn).toBe(null);
  });

  test("how far off, and what that brings", () => {
    expect(offBy(3, 3)).toBe(0);
    expect(offBy(1, 23)).toBe(2);
    expect(offBy(22, 1)).toBe(-3);
    expect([0, 1, 2, 3].map((off) => bringsAt(5 + off, 5))).toEqual([100, 50, 25, 0]);
    expect(bringsAt(4, 5)).toBe(50);
  });

  test("the last swing counts three times, and after it there is a winner", () => {
    const e = evening(1, { mode: "hand", throws: 5, fill: 4 });
    for (let k = 1; k <= 5; k++) {
      const { gold } = e.state.hand as NonNullable<State["hand"]>;
      expect(Math.abs(offBy(gold, (e.state.hangs.peg % 24) as number))).toBeGreaterThan(3);
      e.swing(0);
      e.late();
      const { ends } = e.state.hand as NonNullable<State["hand"]>;
      expect(e.state.gains).toEqual(
        ends.map((end) => bringsAt(end as number, gold) * (k === 5 ? 3 : 1)),
      );
      e.does(0, { type: "next", step: e.state.step });
    }
    expect(e.state.phase).toBe("over");
    expect(game.isOver?.(e.state)).toBe(true);
  });
});

describe("your wheel", () => {
  const built = (...kinds: (keyof typeof PIECES | null)[]): Build => ({
    ...startBuild(),
    wedges: Array.from({ length: PLACES }, (_, k) => {
      const kind = kinds[k];
      return kind ? makePiece(kind) : null;
    }),
  });

  test("what goes past pays, and where it stops pays more", () => {
    const b = built("toll", "bell", "bell", "coin");
    expect([0, 1, 2, 3, 4].map((k) => goesPast(b.wedges, k))).toEqual([1, 1, 1, 0, 0]);
    // Twice round, and then on to the coin.
    const passed = [...Array.from({ length: 24 }, (_, k) => k % PLACES), 0, 1, 2, 3];
    const { past, stop, got } = countsUp(b, passed, 3);
    expect([past, stop, got]).toEqual([9, 60, 69]);
    expect([b.coins, b.swings]).toEqual([69, 3]);
  });

  test("a pig eats, a snowball grows, a double doubles, and once more is free", () => {
    const pig = built("pig", "double", "toll", "again", "snow");
    const round = Array.from({ length: PLACES }, (_, k) => k);
    expect(countsUp(pig, [...round, ...round, 0], 0).got).toBe(6 + 2);
    expect(pig.wedges[0]?.has).toBe(0);
    expect(countsUp(pig, [...round, 0, 1], 1).got).toBe(2);
    expect(countsUp(pig, [], 3)).toMatchObject({ got: 25, free: true });
    expect(pig.swings).toBe(2);
    expect(countsUp(pig, [], 4).got).toBe(40);
    expect(countsUp(pig, [], 4).got).toBe(80);
  });

  test("a mirror looks at both sides, oil helps, and a gate can cost something but never your coins", () => {
    const b = built("coin", "mirror", "gem", "toll", "oil", "gate");
    expect(paysAt(b.wedges, 1)).toBe(210);
    expect(goesPast(b.wedges, 3)).toBe(2);
    expect(goesPast(b.wedges, 5)).toBe(6);
    expect(goesPast(b.wedges, 2)).toBe(-1);
    expect(countsUp(b, [], 5).got).toBe(0);
    expect(paysAt(built("crown", "coin", "toll").wedges, 0)).toBe(30);
    expect(goesPast(built("empty", "coin").wedges, 0)).toBe(10);
  });

  test("an evening: swing, put something on it, and more is asked every time", () => {
    const e = evening(1, { mode: "build" });
    const own = e.state.owns?.[0];
    if (!own) throw new Error("no wheel");
    e.swing(0);
    // It has to stop first, and then something has to be put on it.
    e.swing(0);
    expect(own.roll?.id).toBe(1);
    e.late();
    expect(own.brought?.wedge).toBe(own.roll?.wedge);
    e.swing(0);
    expect(own.roll?.id).toBe(1);
    const [kind] = own.offers as [keyof typeof PIECES];
    const put = (what: string, place: number) =>
      e.does(0, { type: "place", step: 0, kind: what as typeof kind, place });
    const other = KINDS.find((k) => !own.offers?.includes(k)) as string;
    expect(() => put(other, 2)).toThrow(GameError);
    expect(() => put(kind, 12)).toThrow(GameError);
    put(kind, 2);
    expect(own.build.wedges[2]).toEqual(makePiece(kind));
    expect(own.offers).toBe(null);
    own.build.coins = 1000;
    while (own.build.evening === 1) {
      e.swing(0);
      e.late();
      if (own.offers) put(own.offers[0] as string, 5);
    }
    expect(own.build).toMatchObject({ evening: 2, coins: 0, swings: 4 });
    for (let k = 1; k < 20; k++) expect(asksOf(k + 1)).toBeGreaterThan(asksOf(k));
  });

  test("an evening that asked too much ends it, and with friends the others go on", () => {
    const e = evening(2, { mode: "build" });
    const [a, b] = e.state.owns ?? [];
    if (!a || !b) throw new Error("no wheels");
    a.build.wedges = built().wedges;
    a.build.swings = 1;
    e.swing(0);
    e.swing(1);
    while (e.state.deadline !== null) e.late();
    expect(a.over).toBe(true);
    expect(evenings(a)).toBe(0);
    expect(b.offers).toHaveLength(3);
    expect(e.state.phase).toBe("swing");
    b.offers = null;
    b.build = { ...built(), swings: 1 };
    e.swing(1);
    e.late();
    expect(e.state.phase).toBe("over");
  });

  test("more can come on it once you did more evenings, ever", () => {
    expect(knownAfter(0)).toHaveLength(6);
    expect(knownAfter(5)).toEqual(KINDS);
    const e = evening(1, { mode: "build" });
    e.does(0, { type: "bring", evenings: 2 });
    expect(e.state.owns?.[0]?.known).toEqual(knownAfter(2));
    e.swing(0);
    // Not halfway.
    e.does(0, { type: "bring", evenings: 9 });
    expect(e.state.owns?.[0]?.known).toEqual(knownAfter(2));
  });
});

describe("your own words", () => {
  test("anybody can swing it, and it never ends", () => {
    const e = evening(3, { mode: "words", words: ["Mo", "Bea", "Ziggy"] });
    expect(wordsOn(["Mo", "Bea", "Ziggy"])).toHaveLength(12);
    for (const seat of [2, 0, 0, 1, 1, 2]) {
      e.swing(seat);
      e.late();
    }
    expect(e.state.told).toHaveLength(5);
    expect(["Mo", "Bea", "Ziggy"]).toContain(e.state.told[0]);
    expect(e.state.phase).toBe("swing");
  });

  test("words are cut to what fits, and empty lines are left out", () => {
    expect(readWords("  a \n\n b\n")).toEqual(["a", "b"]);
    expect(readWords("x".repeat(90))[0]).toHaveLength(24);
    expect(readWords(Array.from({ length: 40 }, (_, k) => `${k}`).join("\n"))).toHaveLength(24);
    expect(() => readConfig({ ...DEFAULTS, mode: "words", words: ["one"] })).toThrow(GameError);
    expect(() => readConfig({ ...DEFAULTS, words: [3] })).toThrow(GameError);
    expect(() => readConfig({ ...DEFAULTS, reds: 7 })).toThrow(GameError);
  });
});

describe("in a room", () => {
  /** Plays it to the end, with whatever each of them can do. */
  async function plays(table: T, after: () => Promise<void> = async () => {}) {
    for (let k = 0; k < 400; k++) {
      const { sessions } = table;
      if (sessions[0]?.getSnapshot().phase === "ended") return;
      const view = table.view(0) as View;
      const { stay, hand, owns, step } = view;
      let did = false;
      for (const s of sessions.keys()) {
        const own = table.view(s) as View;
        if (own.step !== step) continue;
        const from = own.owns?.[s]?.hangs ?? own.hangs;
        const swing: Action = { type: "swing", step, speed: 1.1 + s / 10, from };
        const mine = own.owns?.[s];
        const can: Action | null =
          own.phase === "swing" && ((stay && stay.who === s) || (hand && !own.chose[s]))
            ? swing
            : own.phase === "choose" && stay?.on[s] && !own.chose[s]
              ? { type: "choose", step, stay: stay.swings < 3 }
              : own.phase === "rest" && hand && !own.ready[s]
                ? { type: "next", step }
                : owns && mine && !mine.over && mine.offers
                  ? { type: "place", step, kind: mine.offers[0] ?? "coin", place: k % 12 }
                  : owns && mine && !mine.over && (!mine.roll || mine.brought)
                    ? swing
                    : null;
        if (!can) continue;
        await table.act(s, can);
        did = true;
        break;
      }
      if (!did) await table.advance(16_000);
      await after();
    }
    throw new Error("It never ends");
  }

  test.each(["stay", "hand", "build"] as const)("%s goes on to the end", async (mode) => {
    const table: T = await createTable(game, { players: 2 });
    await table.run(
      table.sessions[0]?.configure({ ...DEFAULTS, mode, rounds: 3, throws: 5 }) as Promise<void>,
    );
    await table.start();
    await plays(table);
    expect(table.sessions[1]?.getSnapshot().phase).toBe("ended");
  });

  test("a host that goes away changes nothing", async () => {
    const table: T = await createTable(game, { players: 3 });
    await table.run(
      table.sessions[0]?.configure({ ...DEFAULTS, rounds: 3, fill: 0 }) as Promise<void>,
    );
    await table.start();
    let kills = 0;
    await plays(table, async () => {
      if (kills++ > 8) return;
      const before = table.view(1) as View;
      const host = table.hostIndex();
      await table.killHost();
      await table.reconnect(host);
      const now = table.view(1) as View;
      expect([now.step, now.money, now.stay?.wedges]).toEqual([
        before.step,
        before.money,
        before.stay?.wedges,
      ]);
    });
  });

  test("twenty of you fit at one wheel, and then there is more to share", () => {
    const e = evening(SEATS);
    expect(Math.max(...e.stay.wedges)).toBe(GOLD * 5);
    expect(evening(1, { fill: 20 }).state.chairs).toHaveLength(20);
    expect(() => e.does(30, { type: "next", step: 1 })).toThrow(GameError);
    expect(hangsIn(24, 3).peg).toBe(3);
  });
});
