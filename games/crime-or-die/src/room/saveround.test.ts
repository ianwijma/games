/**
 * The save of a round: the order in which its fields are written, what is missing in an old one, what is refused, and what goes along to
 * another room, another Start and another city. Saves that people really have: `oldsave.test.ts`. What is in the city: `saved.ts`.
 *
 * **The order of the fields is a part of the save.** Nothing reads it, but then nobody has to find out whether that is true.
 */
import type { SaveContext } from "@games/game";
import { beforeAll, describe, expect, test } from "vitest";
import { type Rgb, vehicleOf } from "../drive/vehicles";
import { NOTHING_WANTED } from "../features/dealers/rules-wanted";
import { NO_JOBS } from "../features/jobs/types";
import { packLevel } from "../level/index";
import { testCity } from "../level/testcity";
import { fromQuery, MAKER, toQuery } from "../map/link";
import { defaults } from "../map/settings";
import type { City } from "../map/types";
import { noGarage } from "../play/garage";
import { homesOf } from "../play/homes";
import { MODELS } from "../play/models";
import type { Run } from "../play/run";
import { seedOf } from "./cities";
import { LiveCity } from "./city";
import { game, lobbyOf } from "./game";
import type { Gone, Head } from "./head";
import { makeReady } from "./levels";
import oldsave from "./oldsave.json";
import { newRun } from "./run";
import type { SavedWorld } from "./saved";
import { DULL, HOMES, TestDay, twoHomes } from "./testday";

type Bag = Record<string, unknown>;
function must<T>(v: T | null | undefined): T {
  if (v === null || v === undefined) throw new Error("missing");
  return v;
}
const world = must(game.world);
const CTX = {} as SaveContext;
const open = (head: unknown, own: unknown = { time: 1, log: [], kept: {} }) =>
  world.fromSave({ head, world: own } as never, CTX);
/** The least that a save can say. */
const LEAST = { map: "?seed=h", code: "ABCDEF", start: 7, players: {} };
const read = (more: Bag = {}) => open({ ...LEAST, ...more }).head;
/** A text of so many letters. */
const long = (n: number) => "x".repeat(n);

describe("the order of the fields", () => {
  const FIELDS = [
    ...["map", "code", "start", "since", "home", "dice"],
    ...["friendly", "wait", "police", "ammo", "breaks", "later", "sky"],
    ...["run", "jobs", "garage", "wanted", "hits", "players"],
  ];
  /** Read again they stand in another order, and that is how the next save is written. */
  const AGAIN = [
    ...["map", "code", "start", "later", "sky"],
    ...["friendly", "wait", "police", "ammo", "breaks", "since", "home", "dice"],
    ...["run", "jobs", "garage", "wanted", "hits", "players"],
  ];

  test.each(["quota", "roam"] as const)("of a new round and of one from a save: %s", (mode) => {
    const day = new TestDay({ mode, random: true });
    expect(Object.keys(day.head)).toEqual(FIELDS);
    if (mode === "quota") day.begins();
    else day.goes(6);
    const { head } = day.saved();
    expect(Object.keys(head)).toEqual(FIELDS);
    const back = open(head).head;
    expect(Object.keys(back)).toEqual(AGAIN);
    // Once more, as after a second load: from there on it stays the same.
    const next = JSON.parse(JSON.stringify(world.toSave(back, day.live)));
    expect(Object.keys(next.head)).toEqual(AGAIN);
    expect(Object.keys(open(next.head).head)).toEqual(AGAIN);
  });

  test("and in the parts of it", () => {
    const day = new TestDay({ mode: "quota" });
    day.begins();
    day.goes(6);
    const { head } = day.saved();
    const back = open(head).head as unknown as Bag;
    const keysOf = (of: Bag, name: string) => Object.keys(of[name] as object);
    expect(keysOf(head, "jobs")).toEqual(["now", "done", "won", "rests"]);
    expect(keysOf(back, "jobs")).toEqual(["now", "done", "won", "rests"]);
    for (const of of [head, back]) {
      expect(keysOf(of, "wanted")).toEqual(["nr", "cars"]);
      expect(keysOf(of, "hits")).toEqual(["ann", "bo"]);
      expect(Object.keys((of.hits as Record<string, object>).ann ?? {})).toEqual(["nr", "hits"]);
    }
    expect(keysOf(head.players as Bag, "ann")).toEqual(["name", "money", "top", "hair", "legs"]);
    expect(keysOf(back.players as Bag, "ann")).toEqual(["name", "money", "top", "hair", "legs"]);
  });

  test("the save has the head first, and in it the map and the code that the city has now", () => {
    const day = new TestDay();
    // Before the first tick the head does not know them.
    expect([day.head.map, day.head.code]).toEqual(["", ""]);
    const saved = day.saved();
    expect(Object.keys(saved)).toEqual(["head", "world"]);
    expect(saved.head.code).toBe(testCity().code);
    expect(saved.head.map).toContain("seed=h");
    // Only what is not as usual, or the link gets very long.
    expect(String(saved.head.map).length).toBeLessThan(120);
    expect(day.head.map).toBe("");
  });
});

describe("an old save", () => {
  test("without everything that came later", () => {
    expect(read()).toEqual({
      ...{ map: "?seed=h", code: "ABCDEF", start: 7, later: 0, sky: null, since: 0, home: null },
      ...{ friendly: true, wait: 3, police: "normal", ammo: "normal", breaks: "walls" },
      ...{ dice: null, run: null, jobs: NO_JOBS, garage: noGarage(), wanted: NOTHING_WANTED },
      ...{ hits: {}, players: {} },
    });
  });

  test.each(["run", "jobs", "garage", "wanted", "hits", "dice"])(
    "with everything but %s",
    (name) => {
      const whole = structuredClone(oldsave.whole.head) as Bag;
      const all = open(whole).head as unknown as Bag;
      delete whole[name];
      const back = open(whole).head as unknown as Bag;
      const none: Bag = {
        ...{ run: null, jobs: NO_JOBS, garage: noGarage(), wanted: NOTHING_WANTED, hits: {} },
        dice: null,
      };
      expect(back).toEqual({ ...all, [name]: none[name] });
    },
  );

  test("somebody from before there were trousers for sale has their own on", () => {
    const players = { a: { name: "Ann", money: 3, top: [1, 2, 3], hair: null } };
    expect(read({ players }).players.a).toEqual({
      ...{ name: "Ann", money: 3, top: [1, 2, 3], hair: null, legs: null },
    });
  });
});

describe("the jobs of a save", () => {
  const jobs = (raw: unknown) => read({ jobs: raw }).jobs;

  test("which were done today, in the order of the game. The one that went on is not done", () => {
    const done = ["swing-shift", "slow-money", "a job that is gone"];
    expect(jobs({ done, now: null })).toEqual({ ...NO_JOBS, done: ["slow-money", "swing-shift"] });
    const on = { id: "slow-money", phase: "on" };
    expect(jobs({ done, now: on }).done).toEqual(["swing-shift"]);
    // One that was over did count, and so does one of today that somebody only asked for again.
    for (const phase of ["over", "asks"]) {
      expect(jobs({ done, now: { ...on, phase } }).done).toEqual(["slow-money", "swing-shift"]);
    }
    // Nobody knows any more which they passed, and nobody waits for one.
    expect(jobs({ done, now: on, won: done, rests: "slow-money" })).toMatchObject({
      ...{ now: null, won: [], rests: null },
    });
  });

  test("whatever else it is, there were none", () => {
    for (const raw of [null, "jobs", [], { done: "slow-money" }, { done: { 0: "slow-money" } }]) {
      expect(jobs(raw)).toEqual(NO_JOBS);
    }
    expect(jobs({ done: ["slow-money"], now: "on" }).done).toEqual(["slow-money"]);
  });
});

describe("what is refused", () => {
  const run = newRun({ difficulty: "easy", growth: "step", minutes: 5 }, 3, 1);
  const player = { name: "Ann", money: 3, top: null, hair: null, legs: null };

  test("a text or a number that is longer than it can be, and one that just fits is not", () => {
    const dice = (more: Bag) => ({ dice: { seed: "h", nr: 1, ...more } });
    const rows: [fits: Bag, refused: Bag][] = [
      [{ map: long(20_000) }, { map: long(20_001) }],
      [{ code: long(12) }, { code: long(13) }],
      [{ sky: long(24) }, { sky: long(25) }],
      [{ start: 1e9 }, { start: 1.1e9 }],
      [{ later: -3 }, { later: "3" }],
      [dice({ seed: long(24) }), dice({ seed: long(25) })],
      [dice({ nr: 1e6 }), dice({ nr: 1e6 + 1 })],
      [dice({ nr: 1 }), dice({ nr: 0 })],
      [{ players: { [long(80)]: player } }, { players: { [long(81)]: player } }],
      [
        { players: { a: { ...player, name: long(64) } } },
        { players: { a: { ...player, name: long(65) } } },
      ],
      [
        { hits: { [long(80)]: { nr: 1, hits: [] } } },
        { hits: { [long(81)]: { nr: 1, hits: [] } } },
      ],
      [{ run }, { run: { ...run, day: 0 } }],
      [{ friendly: false }, { friendly: 0 }],
      [{ wait: 10 }, { wait: 7 }],
      [{ police: "off" }, { police: "none" }],
      [{ ammo: "low" }, { ammo: "none" }],
      [{ breaks: "windows" }, { breaks: "doors" }],
    ];
    for (const [fits, refused] of rows) {
      const says = JSON.stringify(refused).slice(0, 60);
      expect(() => read(fits), says).not.toThrow();
      expect(() => read(refused), says).toThrow();
    }
  });

  test("what is not a head, a player, a list or a car", () => {
    for (const head of [
      null,
      3,
      [],
      "head",
      {},
      { ...LEAST, players: null },
      { ...LEAST, players: [] },
    ]) {
      expect(() => open(head), JSON.stringify(head)).toThrow("no head");
    }
    expect(() => read({ players: { a: null } })).toThrow("bad player");
    expect(() => read({ players: { a: [] } })).toThrow("bad player");
    expect(() => read({ players: { a: { ...player, top: [1, 2] } } })).toThrow();
    expect(() => read({ dice: [] })).toThrow("bad dice");
    expect(() => read({ friendly: "yes" })).toThrow("bad rule");
    expect(() => read({ garage: {} })).toThrow("no garage");
    expect(() => read({ garage: null })).toThrow("no garage");
    expect(() => read({ wanted: null })).toThrow("no list");
    expect(() => read({ hits: { a: null } })).toThrow("no list");
    expect(() => world.fromSave([] as never, CTX)).toThrow("no save");
    expect(() => world.fromSave("save" as never, CTX)).toThrow("no save");
    // With no lists at all everybody gets a new one.
    expect(read({ hits: [] }).hits).toEqual({});
    expect(read({ hits: null }).hits).toEqual({});
  });
});

describe("in a room again", () => {
  const RED: Rgb = [200, 60, 50];
  const wanted = {
    nr: 4,
    cars: [
      { name: must(MODELS[0]).name, colour: RED, price: 1500, x: 1, y: 2, area: "A", sold: false },
    ],
  };
  const hits = { ann: { nr: 1, hits: [{ ...DULL, pays: 1 }] }, bo: { nr: 1, hits: [DULL] } };
  const van = { name: "packhorse", colour: RED } as const;
  /** A round that was saved, with something of everything in it, and where everybody stands. */
  function saved(config = {}) {
    const day = new TestDay(config);
    day.arrives();
    day.goes(2);
    Object.assign(day.head, { wanted, hits, later: 2, sky: "storm" });
    day.head.garage = [{ ...van, stands: "out", tune: { nitro: 1, tyres: 0 } }, null, null];
    [day.guest("ann").money, day.guest("bo").money] = [111, 222];
    Object.assign(day.head.players.ann as object, { money: 111, top: RED });
    Object.assign(day.head.players.bo as object, { money: 222, legs: RED });
    const { head, world: own } = day.saved();
    return { day, back: open(head, own), head };
  }
  const names = (all: Record<string, string>, start = 55): Head => ({
    ...new TestDay().head,
    start,
    players: Object.fromEntries(
      Object.entries(all).map(([id, name]) => {
        return [id, { name, money: 9, top: null, hair: null, legs: null }];
      }),
    ),
  });
  const goesOn = (own: ReturnType<typeof open>, now: Head, mode: "recover" | "continue") => {
    const { state, refused } = must(world.rejoin)(own, now, { mode } as never);
    expect(refused).toEqual([]);
    const inner = state.world as unknown as {
      head: Head;
      world: { kept: Record<string, { money: number }>; time: number };
      again: boolean;
      moved: boolean;
    };
    expect(inner.head).toBe(state.head);
    return { head: state.head, inner };
  };

  test("everybody has their own things back: by their seat, or else by their name", () => {
    const { back } = saved();
    // Ann sits where she sat, under another name. Bo sits somewhere else, and Cas is new.
    const now = names({ ann: "Anna", x: "Player bo", y: "Cas" });
    const { head, inner } = goesOn(back, now, "recover");
    expect(head.players).toEqual({
      ann: { name: "Anna", money: 111, top: RED, hair: null, legs: null },
      x: { name: "Player bo", money: 222, top: null, hair: null, legs: RED },
      y: { name: "Cas", money: 9, top: null, hair: null, legs: null },
    });
    expect([inner.world.kept.ann?.money, inner.world.kept.x?.money]).toEqual([111, 222]);
    expect(inner.world.kept).not.toHaveProperty("y");
    // Their lists go along, and so do those of who is not there.
    expect(Object.keys(head.hits)).toEqual(["ann", "x"]);
    expect(goesOn(saved().back, names({ ann: "Ann" }), "recover").head.hits).toHaveProperty("bo");
  });

  test("with days they sit on other seats in the report as well", () => {
    const day = new TestDay({ mode: "quota" });
    day.begins();
    day.ends();
    const { head, world: own } = day.saved();
    const now = names({ ann: "Player ann", x: "Player bo" });
    const { head: next, inner } = goesOn(open(head, own), now, "continue");
    expect(next.run?.report?.rows.map((r) => r.id)).toEqual(["ann", "x"]);
    expect(next.run?.sums.map((r) => r.id)).toEqual(["ann", "x"]);
    // A round with days goes on where it was at every Start, in the same city.
    expect([inner.again, inner.moved]).toEqual([false, false]);
  });

  test("after a reload it goes on where it was, and at another Start everybody comes in again", () => {
    const { back } = saved();
    const now = names({ ann: "Player ann", bo: "Player bo" });
    const same = goesOn(back, now, "recover");
    expect([same.inner.again, same.inner.moved]).toEqual([false, false]);
    const { head, inner } = goesOn(saved().back, now, "continue");
    expect([inner.again, inner.moved]).toEqual([true, false]);
    // The same city, so all that is in it stays: also the clock.
    const { wanted: list, garage, later, sky, start } = head;
    expect({ list, stands: garage[0]?.stands, later, sky }).toEqual({
      ...{ list: wanted, stands: "out", later: 2, sky: "storm" },
    });
    expect(start).not.toBe(55);
    expect(Object.keys(head.hits)).toEqual(["ann", "bo"]);
  });

  test("with Random another Start is in another city: their cars come along in the garage", () => {
    const { back, head: old } = saved({ random: true });
    expect(old.dice).toEqual({ seed: "h", nr: 1 });
    const now = names({ ann: "Player ann", bo: "Player bo" });
    expect(goesOn(back, now, "recover").inner.moved).toBe(false);
    const { head, inner } = goesOn(saved({ random: true }).back, now, "continue");
    expect([inner.again, inner.moved]).toEqual([true, true]);
    expect(head.dice).toEqual({ seed: "h", nr: 2 });
    const { settings, maker } = fromQuery(head.map);
    expect([settings.seed, maker]).toEqual([seedOf({ seed: "h", nr: 2 }), MAKER]);
    expect(head.map.length).toBeLessThan(120);
    expect(head).toMatchObject({
      code: "",
      start: 55,
      later: 0,
      sky: null,
      wanted: NOTHING_WANTED,
    });
    expect(head.garage[0]).toEqual({ ...van, stands: "in", tune: { nitro: 1, tyres: 0 } });
    expect(head.hits).toEqual({});
    // Their money stays theirs.
    expect(head.players.bo?.money).toBe(222);
    // The order in which all of that is written does not change with it.
    expect(Object.keys(head).slice(-6)).toEqual([
      ...["run", "jobs", "garage", "wanted", "hits", "players"],
    ]);
  });

  test("a save without tools forgets what a cheat did to the sky, and keeps the morning of a day", () => {
    const { head } = saved().day;
    must(world.withoutTools)(head, {} as LiveCity);
    expect([head.sky, head.later]).toEqual([null, 0]);
    const day = new TestDay({ mode: "quota" });
    Object.assign(day.head, { later: 4, sky: "storm" });
    must(world.withoutTools)(day.head, {} as LiveCity);
    expect([day.head.sky, day.head.later]).toEqual([null, 4]);
  });
});

describe("a world of another release", () => {
  const OTHER = "?generator=19&release=0.1.0&seed=h&island-count=2";
  const now = { players: { ann: { name: "Ann", money: 9, top: null, hair: null, legs: null } } };
  /** What becomes of a save with this in it. */
  function becomes(more: Bag, mode: "recover" | "continue") {
    const own = open({ ...LEAST, map: OTHER, later: 2, sky: "storm", ...more });
    const { state } = must(world.rejoin)(own, { start: 55, ...now } as never, { mode } as never);
    const inner = state.world as unknown as Record<string, unknown>;
    return { head: state.head, inner, was: own.head };
  }
  const garage = [{ name: "packhorse", colour: [1, 2, 3], stands: "out" }, null, null];
  const run = {
    ...newRun({ difficulty: "easy", growth: "step", minutes: 15 }, 3, 1),
    ...{ phase: "day", day: 4, total: 900, since: 3, until: 800 },
  };

  test("is one of this release from then on, with the same settings", () => {
    for (const mode of ["recover", "continue"] as const) {
      const { head, inner, was } = becomes({ run, garage }, mode);
      expect([inner.moved, inner.again], mode).toEqual([false, false]);
      // The save as it was comes along: see below.
      expect(inner.fresh, mode).toBe(was);
      expect(was.map, mode).toBe(OTHER);
      // So every page can say it, also without a lobby before it.
      expect(head.madeIn, mode).toBe("0.1.0");
      const { maker, settings } = fromQuery(head.map);
      expect([maker, settings.seed, settings["island-count"]], mode).toEqual([MAKER, "h", 2]);
      // The city says its code again. Until then no page looks at it.
      expect(head.code, mode).toBe("");
      // The day goes on by the same clock, and under the same sky.
      expect(head, mode).toMatchObject({ start: 7, later: 2, sky: "storm" });
      expect(head.run, mode).toMatchObject({ phase: "day", day: 4, total: 900, until: 800 });
      // Where something was says nothing any more.
      expect([head.wanted, head.hits], mode).toEqual([NOTHING_WANTED, {}]);
      expect(head.garage[0], mode).toMatchObject({ name: "packhorse", stands: "in" });
    }
  });

  test("of who roams free with Random goes on to the next city, as always", () => {
    const { head, inner } = becomes({ dice: { seed: "h", nr: 1 } }, "continue");
    expect([inner.fresh, inner.moved, inner.again]).toEqual([null, true, true]);
    expect(fromQuery(head.map).maker).toEqual(MAKER);
    expect(head.madeIn).toBe("0.1.0");
  });

  test("and one of this release stays what it is", () => {
    const { head, inner } = becomes({ map: LEAST.map }, "recover");
    expect(inner.fresh).toBeNull();
    expect(head).not.toHaveProperty("madeIn");
  });

  /** The whole road, with a real but small city: what was saved there, opened here, before its first tick. */
  const SMALL =
    "?generator=19&release=0.1.0&seed=h&island-count=1&hub-size=1&islet-count=0&boat-islands=none&nature-island=no&prison-island=no";
  function opensHere({ head, world: own }: { head: unknown; world: unknown }) {
    const saved = open(structuredClone(head), structuredClone(own));
    const { state } = must(world.rejoin)(saved, saved.head, { mode: "recover" } as never);
    const day = new TestDay({ mode: "quota" }, twoHomes());
    const live = world.create({ config: game.defaultConfig, seed: 1, save: state.world });
    live.hides = () => null;
    live.aims.list = (_v, nr) => ({ nr, hits: [DULL] });
    return Object.assign(day, { live, head: state.head });
  }
  const PACKHORSE = { name: "packhorse", colour: [1, 2, 3] };
  test.each([
    ["day", { ...PACKHORSE, stands: "out" }, { ...PACKHORSE, stands: "out" }],
    // What was bought just now can still go back.
    [
      "night",
      { ...PACKHORSE, stands: "in", paid: 3000 },
      { ...PACKHORSE, stands: "in", paid: 3000 },
    ],
    [
      "wait",
      { ...PACKHORSE, stands: "in", paid: 3000 },
      { ...PACKHORSE, stands: "in", paid: 3000 },
    ],
    // A day that was not enough ends without an evening, so their car was still out.
    ["over", { ...PACKHORSE, stands: "out" }, { ...PACKHORSE, stands: "in" }],
  ])("nothing of theirs gets lost on the way: %s", (phase, before, after) => {
    const there = new TestDay({ mode: "quota" }, twoHomes());
    there.arrives();
    there.goes(2);
    there.guest("bo").money = 321;
    Object.assign(there.head, { garage: [before, null, null] });
    const { time } = there.live;
    const until = phase === "day" ? time + 900 : 0;
    Object.assign(there.run, { phase, day: 4, total: 900, place: 7, since: time - 60, until });
    const { head, world: own } = there.saved();
    const first = { head: { ...head, map: SMALL, code: "ABCDEF" }, world: own };

    // Saved before its first tick it is what it was, for a page of that release too.
    const here = opensHere(first);
    here.says.clear();
    const early = here.saved() as { head: Bag; world: Bag };
    expect([early.head.map, early.head.code, early.head.run]).toEqual([
      ...[SMALL, "ABCDEF", { ...(head.run as Bag), picks: {} }],
    ]);
    expect((early.head.garage as Bag[])[0]).toEqual(before);
    expect(early.world.cars).toEqual(own.cars);
    const late = opensHere(early);
    late.says.clear();

    for (const day of [here, late]) {
      day.goes();
      expect([day.head.madeIn, day.live.fresh]).toEqual(["0.1.0", null]);
      expect(day.head.garage[0]).toMatchObject(after);
      // A safehouse that is there, also for the next day when nobody picks one.
      expect(homesOf(day.live.city)[day.run.place]).toBeDefined();
      // And there they are, at night too.
      const [bo, { home, place }] = [day.guest("bo").hero, day.live];
      expect(place).toBe(day.run.place);
      expect(Math.hypot(bo.x - home.x, bo.y - home.y)).toBeLessThan(15);
      expect(Boolean(day.live.ownCar(0))).toBe(phase === "day");
      const again = day.saved() as { head: Bag; world: Bag };
      expect(fromQuery(String(again.head.map)).maker).toEqual(MAKER);
      expect(again.head).not.toHaveProperty("madeIn");
      // And from there it goes on as any world of this release.
      const next = opensHere(again);
      next.says.clear();
      next.goes(3);
      expect(next.head).not.toHaveProperty("madeIn");
      expect(next.head.garage[0]).toMatchObject(after);
      expect(Boolean(next.live.ownCar(0))).toBe(phase === "day");
      expect(next.run).toMatchObject({ phase, day: 4, total: 900, place: day.run.place });
      expect(next.guest("bo").money).toBe(321);
    }
  });

  test("who roams free has the cars in the garage, and takes them out where they come in", () => {
    const day = new TestDay({}, twoHomes());
    day.live.fresh = { head: day.head, world: day.saved().world as unknown as SavedWorld };
    day.head.garage = [{ name: "packhorse", colour: [1, 2, 3], stands: "in" }, null, null];
    day.goes();
    expect([day.head.garage[0]?.stands, day.live.ownCar(0)]).toEqual(["in", null]);
  });

  test("says in the lobby where it comes from", () => {
    const madeIn = (more: Bag) => lobbyOf({ head: { ...LEAST, ...more } })?.madeIn;
    expect(madeIn({})).toBe("");
    expect(madeIn({ map: OTHER })).toBe("0.1.0");
    expect(madeIn({ map: "?generator=18&seed=h" })).toBe("0.8.0 or older");
    // Also with Random.
    const dice = { seed: "h", nr: 1 };
    expect(madeIn({ map: OTHER, dice })).toBe("0.1.0");
    expect(madeIn({ map: OTHER, dice, run })).toBe("0.1.0");
  });

  test("that is newer than this game, or from long ago, does not open", () => {
    expect(() => read({ map: "?generator=20&seed=h" })).toThrow("no such map maker");
    // Without a word of it in the envelope too.
    expect(() => read({ map: "?generator=10&seed=h" })).toThrow("no such map maker");
    expect(() => read({ map: "?generator=11&seed=h" })).not.toThrow();
  });
});

/** The city comes out of a file, as one that this device kept. That is quick, and to make a real one takes seconds. */
describe("the city of a save", () => {
  beforeAll(async () => {
    const about = { name: "Crime or Die", settings: defaults() };
    await makeReady((await packLevel(twoHomes(), about)) as Uint8Array<ArrayBuffer>);
  });
  /** What `rejoin` made of the save of a round in it goes to the worker, and that makes the city. */
  function loads(
    more: { again?: boolean; moved?: boolean; fresh?: Head } = {},
    run: Partial<Run> | null = null,
  ) {
    const day = new TestDay(run ? { mode: "quota" } : {}, twoHomes());
    day.arrives();
    day.goes(2);
    if (run) Object.assign(day.run, run);
    const bo = day.guest("bo");
    Object.assign(bo, { money: 321, health: 40 });
    Object.assign(bo.hero, { x: 77, y: 66 });
    day.live.log.push(["thing:4", 1, 2]);
    const { head, world: own } = day.saved();
    const map = toQuery(day.live.settings, { changedOnly: true });
    const save = { head: { ...head, map, code: twoHomes().code }, world: own, ...more };
    const config = game.defaultConfig;
    return { day, live: world.create({ config, seed: 1, save: save as never }) };
  }

  test("is as it was, with its clock", () => {
    const { day, live } = loads();
    expect([live.city.code, live.time, live.place]).toEqual([twoHomes().code, day.live.time, -1]);
    expect(live.settings).toMatchObject({ seed: "h", weather: "clear", traffic: 0 });
    expect(live.log.map(([name]) => name)).toContain("thing:4");
    const bo = live.join("bo");
    expect([bo.money, bo.health, bo.hero.x, bo.hero.y]).toEqual([321, 40, 77, 66]);
  });

  test("in the middle of a day it begins where that day began, and otherwise nowhere yet", () => {
    const [, home] = HOMES;
    const far = (live: LiveCity) => Math.hypot(live.home.x - home.x, live.home.y - home.y);
    const day = loads({}, { phase: "day", place: 1 }).live;
    expect(day.place).toBe(1);
    for (const phase of ["wait", "night"] as const) {
      const { live } = loads({}, { phase, place: 1 });
      expect(live.place, phase).toBe(-1);
      // The city is small: where nobody picked anything is only a few metres further from it.
      expect(far(day), phase).toBeLessThan(far(live) - 1);
    }
  });

  test("at another Start they come in again at the beginning, as good as new, with what they had", () => {
    const { day, live } = loads({ again: true });
    const bo = live.join("bo");
    expect([bo.money, bo.health]).toEqual([321, 100]);
    expect(Math.hypot(bo.hero.x - live.home.x, bo.hero.y - live.home.y)).toBeLessThan(12);
    expect(live.time).toBe(day.live.time);
    expect(live.log.map(([name]) => name)).toContain("thing:4");
  });

  test("in another city nothing of the last one is there, and the clock did not begin", () => {
    const { live } = loads({ again: true, moved: true });
    expect([live.time, live.log]).toEqual([-1, []]);
    expect(live.join("bo").money).toBe(321);
  });

  test("of another release: everybody with their things at the beginning, and the clock goes on", () => {
    const fresh = new TestDay().head;
    const { day, live } = loads({ fresh }, { phase: "day", place: 1 });
    expect([live.time, live.place, live.fresh?.head]).toEqual([day.live.time, 1, fresh]);
    // Nothing of what was gone, and nobody where they stood.
    expect([live.log, live.town.loose]).toEqual([[], []]);
    const bo = live.join("bo");
    expect([bo.money, bo.health]).toEqual([321, 100]);
    expect(Math.hypot(bo.hero.x - live.home.x, bo.hero.y - live.home.y)).toBeLessThan(12);
  });
});

describe("what the list of saves shows", () => {
  test("with days what is in the bank, and otherwise what everybody has together", () => {
    const day = new TestDay({ mode: "quota" });
    Object.assign(day.run, { day: 6, total: 4321, wallet: 5 });
    const players = [
      { id: "ann", name: "Player ann" },
      { id: "bo", name: "Player bo" },
    ];
    expect(world.meta(day.head)).toEqual({ day: 6, mode: "Quota", money: 4321, players });
    const free = new TestDay();
    Object.assign(free.head.players.bo as object, { money: 13 });
    expect(world.meta(free.head)).toEqual({ day: 0, mode: "Free roam", money: 263, players });
  });

  test("the lobby shows the city they are about to go to", () => {
    const save = (more: object, run: object | null = null) => {
      const own = run && {
        ...newRun({ difficulty: "hard", growth: "stack", minutes: 5 }, 3, 1),
        ...run,
      };
      return { head: { ...LEAST, ...more, run: own } };
    };
    const dice = { seed: "h", nr: 2 };
    const [now, next] = [2, 3].map((nr) => seedOf({ seed: "h", nr }));
    // Who roams free goes to another one at every Start.
    expect(lobbyOf(save({ dice }))).toMatchObject({
      ...{ name: "Free roam", mode: "roam", seed: next, random: true },
      ...{ difficulty: "normal", growth: "step", minutes: 15 },
    });
    // With days only after the night in which it is not made yet.
    const quota = { name: "Quota, day 2", mode: "quota", random: true, difficulty: "hard" };
    expect(lobbyOf(save({ dice }, { day: 2, phase: "day" }))).toMatchObject({
      ...quota,
      seed: now,
    });
    expect(lobbyOf(save({ dice }, { day: 2, phase: "night" }))).toMatchObject({
      ...quota,
      seed: next,
    });
    const made = { dice: { ...dice, nr: 3 } };
    expect(lobbyOf(save(made, { day: 2, phase: "night" }))).toMatchObject({ ...quota, seed: next });
    // A world with one city.
    expect(lobbyOf(save({}))).toMatchObject({ seed: "h", random: false });
    expect(lobbyOf(save({}, { day: 2, phase: "night" }))).toMatchObject({
      seed: "h",
      random: false,
    });
  });

  test("nothing of a save that does not open", () => {
    expect(lobbyOf({ head: { ...LEAST, map: 3 } })).toBeUndefined();
    expect(lobbyOf(null)).toBeUndefined();
  });
});

describe("the small things that are gone, for who comes in later", () => {
  const cache = must(world.cache);
  const gone = (n: number, from = 0) =>
    Array.from({ length: n }, (_, k) => [`thing:${from + k}`, k, -k] as const);
  const pieces = (live: LiveCity, id: string, budget: number) =>
    must(world.area)(live, {} as Head, id, null, budget) as {
      at: number;
      of: number;
      keys: string[];
    }[];
  const city: City = testCity();
  const opens = () => {
    const live = new LiveCity(city, new TestDay().live.settings, 12);
    live.join("ann");
    return live;
  };

  test("in pieces of about five thousand bytes, as many as fit now", () => {
    const live = opens();
    live.log.push(...gone(400));
    const first = pieces(live, "ann", 1);
    expect(first).toHaveLength(1);
    const { at, of, keys } = must(first[0]);
    expect([at, of]).toEqual([0, 400]);
    const bytes = (all: string[]) =>
      all.filter((_, i) => i % 3 === 0).reduce((sum, name) => sum + name.length + 26, 0);
    expect(bytes(keys)).toBeGreaterThanOrEqual(5000);
    expect(bytes(keys.slice(0, -3))).toBeLessThan(5000);
    // The rest at once, with room for it: each goes on where the one before it stopped.
    const rest = pieces(live, "ann", 1e6);
    expect(rest).toHaveLength(2);
    const ends = [...first, ...rest].map((p) => p.at + p.keys.length / 3);
    expect(rest.map((p) => p.at)).toEqual(ends.slice(0, -1));
    const all = [...first, ...rest].flatMap((p) => p.keys.filter((_, i) => i % 3 === 0));
    expect(all).toEqual(live.log.map(([name]) => name));
    expect(pieces(live, "ann", 1e6)).toEqual([]);
    expect(pieces(live, "nobody", 1e6)).toEqual([]);
    // Their device was away: from the beginning again.
    world.areaReset(live, "ann");
    world.areaReset(live, "nobody");
    expect(pieces(live, "ann", 1)[0]?.at).toBe(0);
    // That nothing is gone is news too, once.
    const quietly = opens();
    expect(pieces(quietly, "ann", 1e6)).toEqual([{ at: 0, of: 0, keys: [] }]);
    expect(pieces(quietly, "ann", 1e6)).toEqual([]);
  });

  test("a page puts them together, and notices when one is missing", () => {
    const own: Gone = cache.create();
    expect(own).toEqual({ list: [], whole: false });
    const piece = (at: number, of: number, n: number) => ({
      ...{ at, of },
      keys: gone(n, at).flatMap(([name, x, y]) => [name, String(x), String(y)]),
    });
    expect(cache.apply(own, piece(0, 5, 2))).toBe(true);
    expect([own.list.length, own.whole]).toEqual([2, false]);
    expect(cache.apply(own, piece(3, 5, 1))).toBe(false);
    expect(cache.apply(own, piece(2, 5, 3))).toBe(true);
    expect([own.list.length, own.whole]).toEqual([5, true]);
    expect(own.list[3]).toEqual(["thing:3", 1, -1]);
    // From the beginning it is another list: a page sees by that that it is a new one.
    const before = own.list;
    expect(cache.apply(own, { at: 0, of: 0, keys: [] })).toBe(true);
    expect(own.list).not.toBe(before);
    expect([own.list, own.whole]).toEqual([[], true]);
    for (const bad of [null, [], { at: 0, of: 1 }, "piece"]) {
      expect(cache.apply(own, bad as never)).toBe(false);
    }
    expect(cache.news(own)).toBeNull();
  });
});

test("in a car of the team they come back to it after a load", () => {
  const day = new TestDay();
  day.arrives();
  day.goes(2);
  const car = day.live.town.free(vehicleOf("merrow"), [1, 2, 3], 0.5, 0, 0, 1);
  day.live.town.board(day.guest("ann"), car);
  day.guest("ann").hero.car = car;
  const { world: own } = day.saved();
  expect((own.kept as Record<string, Bag>).ann?.car).toBe(car.id);
});
