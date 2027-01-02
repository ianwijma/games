/**
 * What a page makes of the head of a round: what the town on that page hears of it, what comes in at all, what the board hears, and where
 * its player wakes up. The page is the real one, `page.ts`, but for the drawing: see `testpage.ts`.
 *
 * The scenes have no page of their own: only what the town hears of the head goes through the same function there. So they cannot see a
 * mistake in the rest of this.
 */
import { afterEach, describe, expect, test, vi } from "vitest";
import type { Hit } from "../features/hitlist/types";
import { todayOf } from "../features/jobs/round";
import { testCity } from "../level/testcity";
import type { Run } from "../play/run";
import * as dens from "../shops/den";
import type { Unit } from "../shops/unit";
import { besideHome } from "./city";
import { TICK } from "./clock";
import type { Head } from "./head";
import type { Mirror } from "./mirror";
import { newRun } from "./run";
import type { Tempo } from "./tempo";
import { HOMES, twoHomes } from "./testday";
import { quiet, seen } from "./testnear";
import { opens } from "./testpage";
import { packNear, packSeats, type TownEvent } from "./wire";

afterEach(() => {
  vi.restoreAllMocks();
});
const RULES = { difficulty: "normal", growth: "step", minutes: 15 } as const;
const HIT: Hit = {
  ...{ kind: "parcel", text: 1, pays: 700, x: 10, y: 5, to: [500, 9], seconds: 90 },
  ...{ state: "open", until: 0 },
};
/** A run on its second day. */
const runOf = (more: Partial<Run> = {}): Run => ({
  ...newRun(RULES, 100, 2),
  ...{ phase: "day", day: 2, until: 900 },
  ...more,
});

/** There is a room below each of them. */
function withRooms() {
  const rooms = HOMES.map((at, k): Unit => {
    return { key: `0:${k}`, house: { x: at.x + 1, y: at.y + 1 } } as unknown as Unit;
  });
  vi.spyOn(dens, "densOf").mockReturnValue(rooms);
  return rooms;
}

describe("what the town on a page hears of the head", () => {
  /** The twelve fields, and what is in each. */
  const told = (m: Mirror) => ({
    ...{ epoch: m.epoch, friendlyFire: m.friendlyFire, carry: m.carry, breaks: m.breaks },
    ...{ strength: m.systems.desk.strength, wallet: m.wallet, shared: m.shared },
    tellers: m.systems.banks.open,
    ...{
      garage: m.garage,
      today: m.systems.jobs.cards,
      wanted: m.systems.dealers.wanted,
      hits: m.hits,
    },
  });

  test("with days, by day", () => {
    const { mirror, head, city, hears } = opens();
    const run = runOf({ wallet: 321, ups: { cars: 1, jobs: 2, damage: 3 } });
    const garage = [null, { name: "packhorse", colour: [1, 2, 3], stands: "in" }, null] as const;
    const wanted = { nr: 2, cars: [] };
    const hits = { ann: { nr: 2, hits: [HIT] }, bo: { nr: 2, hits: [] } };
    const rules = { friendly: false, ammo: "low", breaks: "windows", police: "high" } as const;
    hears({ run, garage: garage as never, wanted, hits, ...rules });
    expect(told(mirror)).toEqual({
      ...{ epoch: 7, friendlyFire: false, carry: "low", breaks: "windows", strength: "high" },
      ...{ tellers: true, wallet: 321, shared: run.ups, garage: { places: garage, day: true } },
      ...{ today: todayOf(city, head), wanted, hits: [HIT] },
    });
    expect(mirror.systems.jobs.cards?.day).toBe(2);
    expect(mirror.hits).toBe(head.hits.ann?.hits);
  });

  test("of the lists only that of who plays here, also when that is not the first one", () => {
    const { page, mirror, hears } = opens();
    const other: Hit = { ...HIT, pays: 5 };
    const hits = { ann: { nr: 2, hits: [HIT] }, bo: { nr: 2, hits: [other] } };
    hears({ hits });
    expect(mirror.hits).toBe(hits.ann.hits);
    page.me = "bo";
    hears();
    expect(mirror.hits).toBe(hits.bo.hits);
    // Somebody who has none yet, and a page that does not know who plays there.
    for (const me of ["cas", null]) {
      page.me = me;
      hears();
      expect(mirror.hits, `${me}`).toEqual([]);
    }
  });

  test("at night no teller takes anything, and in the garage it is not day", () => {
    const { mirror, hears } = opens();
    for (const phase of ["night", "wait", "over"] as const) {
      hears({ run: runOf({ phase }) });
      expect([mirror.systems.banks.open, mirror.garage?.day], phase).toEqual([false, false]);
    }
  });

  test("who roams free has no wallet and no bank, and it is always day", () => {
    const { mirror, hears } = opens();
    hears({ run: runOf() });
    hears({ run: null, hits: {} });
    const { tellers, wallet, shared, garage, today, hits } = told(mirror);
    expect({ tellers, wallet, shared, day: garage?.day, today: today?.day, hits }).toEqual({
      ...{ tellers: false, wallet: null, shared: null, day: true, today: null, hits: [] },
    });
  });

  test("the clock and the sky, when they are not what the map says", () => {
    const { page, view, hears } = opens();
    hears({ sky: null });
    expect(view.look.weather).toBe("fog");
    hears({ sky: "storm", later: 3 });
    expect(view.look.weather).toBe("storm");
    expect((page as unknown as { later: number }).later).toBe(3);
    Object.assign(page, { settings: {} });
    hears({ sky: null });
    expect(view.look.weather).toBe("clear");
  });

  test("nothing as long as the owner's device makes the city, or without a round", () => {
    const { mirror, page, hears } = opens();
    hears({ code: "", friendly: false });
    page.hear({ game: null, latest: null, events: [], near: [], restored: false } as never);
    expect(mirror.epoch).not.toBe(7);
    hears({ code: "AAAAAA", friendly: false });
    expect([mirror.epoch, mirror.friendlyFire]).toEqual([7, false]);
  });
});

describe("what happened", () => {
  test("the board hears of everything, for whoever it is, each time right before the town", () => {
    const { page, mirror, says } = opens();
    const heard: unknown[] = [];
    vi.spyOn(mirror, "happened").mockImplementation((e) => {
      heard.push(["town", e]);
    });
    const all: TownEvent[] = [
      { k: "banked", by: "bo", much: 5 },
      { k: "wish", by: "bo", name: "merrow", much: 6 },
      { k: "till", by: "bo", name: "Guns", much: 7 },
      { k: "hit", to: "bo", hit: HIT, what: "on" },
    ];
    // Nobody listens yet.
    for (const e of all) says(e);
    expect(heard).toEqual(all.map((e) => ["town", e]));
    heard.length = 0;
    page.onNews = (e) => heard.push(["board", e]);
    for (const e of all) says(e);
    expect(heard).toEqual(
      all.flatMap((e) => [
        ["board", e],
        ["town", e],
      ]),
    );
  });

  test("of a job on their own list: who has something with them sees where it goes", () => {
    const { me, says } = opens();
    const leads: unknown[] = [];
    if (me) me.lead = (goal) => leads.push(goal);
    says({ k: "hit", to: "bo", hit: HIT, what: "on" });
    says({ k: "hit", to: "ann", hit: HIT, what: "done" });
    expect(leads).toEqual([]);
    says({ k: "hit", to: "ann", hit: HIT, what: "on" });
    expect(leads).toEqual([{ x: 500, y: 9, name: "Drop it here" }]);
    // Of an escape nobody knows where that ends.
    says({ k: "hit", to: "ann", hit: { ...HIT, kind: "escape", to: undefined }, what: "on" });
    expect(leads).toHaveLength(1);
    says({ k: "hit", to: "ann", hit: HIT, what: "on" });
    expect(leads).toHaveLength(2);
  });

  test("the town hears of everything, with who this is, in the order it came", () => {
    const { mirror, hears } = opens();
    const happened = vi.spyOn(mirror, "happened").mockImplementation(() => {});
    const [one, two] = [
      { k: "left", id: "bo" },
      { k: "garage", garage: [] },
    ] as TownEvent[];
    const events = [
      { event: one, tick: 3 },
      { event: two, tick: 4 },
    ];
    hears({}, { events: events as never });
    expect(happened.mock.calls).toEqual([
      [one, "ann"],
      [two, "ann"],
    ]);
  });

  test("nothing of before this city: no event, no place and no message", () => {
    const { page, mirror, hears } = opens();
    const [happened, hear] = [vi.spyOn(mirror, "happened"), vi.spyOn(mirror, "hear")];
    happened.mockImplementation(() => {});
    hear.mockImplementation(() => {});
    // The board does not say anything of it either.
    const words = vi.fn();
    page.onNews = words;
    const event: TownEvent = { k: "banked", by: "bo", much: 5 };
    const d = packNear(quiet({ x: 3, y: 4 })).text;
    const seats = packSeats([null, seen({ x: 9, y: 9 })]);
    const at = (tick: number) => ({
      events: [{ event, tick }],
      near: [{ d, tick }],
      latest: { tick, at: 1000, snapshot: { p: seats } },
    });
    hears({ since: 20 }, at(19) as never);
    const heard = () => [happened, hear, words].map((spy) => spy.mock.calls.length);
    expect(heard()).toEqual([0, 0, 0]);
    expect(page.mate("bo")).toBeNull();
    hears({}, at(20) as never);
    expect(heard()).toEqual([1, 1, 1]);
    // When that was, on the clock of the city.
    expect(hear.mock.calls[0]?.[0]).toBeCloseTo(100 + 20 * TICK, 9);
    expect(page.mate("bo")).toMatchObject({ id: "bo", name: "Bo" });
  });

  test("a message that is cut off, or no message, holds nothing up", () => {
    const { mirror, hears } = opens();
    const hear = vi.spyOn(mirror, "hear").mockImplementation(() => {});
    const d = packNear(quiet({ x: 3, y: 4 })).text;
    const near = [d.slice(0, 8), 5, d].map((one, k) => ({ d: one, tick: 5 + k }));
    hears({}, { near: near as never });
    expect(hear).toHaveBeenCalledTimes(1);
  });
});

describe("where they wake up", () => {
  /** The page heard of a day already, and then of this one. */
  function mornings(
    before: Partial<Run>,
    now: Partial<Run>,
    home: Head["home"] = { x: 50, y: 60 },
  ) {
    const own = opens();
    const { me, mirror, hears } = own;
    if (!me) throw new Error("nobody");
    const [dawn, comes] = [vi.spyOn(me, "dawn"), vi.spyOn(me, "comeHome")];
    dawn.mockImplementation(() => {});
    comes.mockImplementation(() => {});
    const town = vi.spyOn(mirror, "dawn").mockImplementation(() => {});
    hears({ run: runOf(before), home });
    expect(dawn).not.toHaveBeenCalled();
    hears({ run: runOf(now) });
    return { ...own, dawn, comes, town };
  }

  test("when another day begins, beside the others, in the safehouse of that day", () => {
    const rooms = withRooms();
    const { dawn, comes, town, page, hears } = mornings({ day: 2 }, { day: 3, place: 1 });
    expect(dawn.mock.calls).toEqual([[...besideHome({ x: 50, y: 60 }, 0)]]);
    expect(town).toHaveBeenCalledTimes(1);
    expect(comes.mock.calls).toEqual([[rooms[1], 0, false]]);
    // Where the others were yesterday nobody shows any more.
    const seats = packSeats([null, seen({ x: 9, y: 9 })]);
    hears({}, { latest: { tick: 9, at: 1000, snapshot: { p: seats } } as never });
    expect(page.mate("bo")).not.toBeNull();
    // Also what came in together with the new day.
    const latest = { tick: 10, at: 1100, snapshot: { p: seats } };
    hears({ run: runOf({ day: 4 }) }, { latest: latest as never });
    expect(page.mate("bo")).toBeNull();
  });

  test("not while they say where it begins, and not of the same day twice", () => {
    const { dawn, town, hears } = mornings({ day: 2 }, { day: 3, phase: "wait" });
    expect(dawn).not.toHaveBeenCalled();
    hears({ run: runOf({ day: 3, phase: "day" }) });
    hears({ run: runOf({ day: 3, phase: "night" }) });
    expect([dawn.mock.calls.length, town.mock.calls.length]).toEqual([1, 1]);
  });

  test("nobody does on the first look, without days, or before the city says where", () => {
    const none = mornings({ day: 2 }, { day: 3 }, null);
    expect(none.dawn).not.toHaveBeenCalled();
    const free = opens();
    const dawn = vi.spyOn(free.mirror, "dawn");
    free.hears({ run: null });
    free.hears({ run: null });
    expect(dawn).not.toHaveBeenCalled();
  });

  test("a new day comes before what happened on it", () => {
    const { mirror, hears } = opens();
    const order: string[] = [];
    vi.spyOn(mirror, "dawn").mockImplementation(() => {
      order.push("dawn");
    });
    vi.spyOn(mirror, "happened").mockImplementation(() => {
      order.push("news");
    });
    hears({ run: runOf({ day: 2 }), home: { x: 1, y: 1 } });
    const events = [{ event: { k: "left", id: "bo" }, tick: 9 }];
    hears({ run: runOf({ day: 3 }) }, { events: events as never });
    expect(order).toEqual(["dawn", "news"]);
  });
});

describe("at night", () => {
  test("they are in the safehouse of that day, also who comes in later", () => {
    const rooms = withRooms();
    const { me, hears } = opens();
    if (!me) throw new Error("nobody");
    const comes = vi.spyOn(me, "comeHome").mockImplementation((den) => {
      Object.assign(me, { shut: den });
    });
    hears({ run: runOf({ phase: "day" }) });
    hears({ run: null });
    expect(comes).not.toHaveBeenCalled();
    hears({ run: runOf({ phase: "night", place: 1 }) });
    expect(comes.mock.calls).toEqual([[rooms[1], 0]]);
    // They are in there now.
    hears({ run: runOf({ phase: "night", place: 1 }) });
    expect(comes).toHaveBeenCalledTimes(1);
  });

  test("they go there last: only with the first message about them they are in the city", () => {
    withRooms();
    const { me, mirror, hears } = opens();
    if (!me) throw new Error("nobody");
    const order: string[] = [];
    const notes = (what: string) => () => {
      order.push(what);
    };
    vi.spyOn(mirror, "happened").mockImplementation(notes("news"));
    vi.spyOn(mirror, "hear").mockImplementation(notes("message"));
    vi.spyOn(me, "comeHome").mockImplementation(notes("home"));
    const near = [{ d: packNear(quiet({ x: 3, y: 4 })).text, tick: 9 }];
    const events = [{ event: { k: "left", id: "bo" }, tick: 9 }];
    hears({ run: runOf({ phase: "night" }) }, { near, events } as never);
    expect(order).toEqual(["news", "message", "home"]);
  });

  test("without a safehouse they stay where they are", () => {
    const { me, hears, page } = opens();
    if (!me) throw new Error("nobody");
    const comes = vi.spyOn(me, "comeHome");
    hears({ run: runOf({ phase: "night" }) });
    expect(comes).not.toHaveBeenCalled();
    expect(page.home).toBeNull();
    withRooms();
    expect(page.home).toBe(false);
    Object.assign(me, { shut: {} });
    expect(page.home).toBe(true);
  });
});

describe("where somebody comes in", () => {
  test("they look at the city until they said it", () => {
    const { page, hears } = opens();
    const hear = (asks: boolean) =>
      hears({}, { near: [{ d: packNear(quiet({ x: 3, y: 4, asks })).text, tick: 5 }] as never });
    expect(page.choosing).toBe(false);
    hear(true);
    expect(page.choosing).toBe(true);
    // Until then nobody sees them.
    expect(page.controls()).toMatchObject({ p: null, w: null, k: null });
    hear(false);
    expect(page.choosing).toBe(false);
    expect(page.controls().p).not.toBeNull();
  });

  test("before that safehouse, or in it when there is a room", () => {
    const { page, me } = opens();
    if (!me) throw new Error("nobody");
    const [arrive, comes] = [vi.spyOn(me, "arrive"), vi.spyOn(me, "comeHome")];
    arrive.mockImplementation(() => {});
    comes.mockImplementation(() => {});
    Object.assign(page, { asks: true });
    page.begin(7, 0);
    expect([arrive.mock.calls.length, page.choosing]).toEqual([0, true]);
    page.begin(1, 3);
    expect(arrive.mock.calls).toEqual([[...besideHome(HOMES[1], 3)]]);
    expect(page.choosing).toBe(false);
    const rooms = withRooms();
    page.begin(1, -1);
    expect(comes.mock.calls).toEqual([[rooms[1], 0, false]]);
  });
});

test("who has the second seat gets that one: at night, in the morning, and when they come in", () => {
  const rooms = withRooms();
  const { page, me, mirror, hears } = opens();
  if (!me) throw new Error("nobody");
  Object.assign(page, { me: "bo" });
  const [dawn, comes] = [vi.spyOn(me, "dawn"), vi.spyOn(me, "comeHome")];
  dawn.mockImplementation(() => {});
  comes.mockImplementation(() => {});
  vi.spyOn(mirror, "dawn").mockImplementation(() => {});
  const home = { x: 50, y: 60 };
  hears({ run: runOf({ day: 2, phase: "night", place: 1 }), home });
  hears({ run: runOf({ day: 3, phase: "day", place: 0 }) });
  page.begin(1, 2);
  expect(comes.mock.calls).toEqual([
    [rooms[1], 1],
    [rooms[0], 1, false],
    [rooms[1], 2, false],
  ]);
  expect(dawn.mock.calls).toEqual([[...besideHome(home, 1)]]);
});

describe("after a break", () => {
  test("the clock and the others begin again, and the town forgets", () => {
    const { page, mirror, hears } = opens();
    const forgets = vi.spyOn(mirror, "forget");
    const seats = packSeats([null, seen({ x: 9, y: 9 })]);
    const latest = { tick: 9, at: 1000, snapshot: { p: seats } };
    hears({}, { latest: latest as never });
    expect(page.mate("bo")).not.toBeNull();
    hears({}, { restored: true });
    expect(page.mate("bo")).toBeNull();
    expect(forgets).toHaveBeenCalledTimes(1);
    // So the same message counts once more.
    hears({}, { latest: latest as never });
    expect(page.mate("bo")).not.toBeNull();
  });

  test("what they missed goes to the town, unless it is about the city before this one", () => {
    const { page, mirror } = opens();
    const missed = vi.spyOn(mirror, "missed").mockImplementation(() => {});
    const [old, now] = [[], []].map((list) => ({ list, whole: true, file: null }));
    if (!old || !now) throw new Error("nothing");
    page.missed(old);
    expect(missed).toHaveBeenCalledTimes(1);
    Object.assign(page, { past: old.list });
    page.missed(old);
    expect(missed).toHaveBeenCalledTimes(1);
    page.missed(now);
    expect(missed).toHaveBeenCalledTimes(2);
  });

  test("what somebody did in all their lives is asked again every time", () => {
    const { page, mirror } = opens();
    const asks = vi.spyOn(mirror, "asksStats").mockImplementation(() => {});
    Object.assign(mirror, { stats: { lives: 3 } });
    expect(page.stats).toEqual({ lives: 3 });
    page.asksStats();
    expect([page.stats, asks.mock.calls.length]).toEqual([null, 1]);
  });
});

describe("another city", () => {
  test("a page forgets the last one, and what is gone there says nothing about this one", () => {
    const { page, mirror, view, hears } = opens();
    const missed = vi.spyOn(mirror, "missed").mockImplementation(() => {});
    const gone = { list: [], whole: true, file: null };
    const seats = packSeats([null, seen({ x: 9, y: 9 })]);
    hears({ run: runOf() }, { latest: { tick: 9, at: 1000, snapshot: { p: seats } } as never });
    page.missed(gone);
    Object.assign(page, { asks: true, said: true });
    const settings = page.use("?seed=other&weather=storm");
    expect(settings).toMatchObject({ seed: "other", weather: "storm" });
    // The page says itself how late it is, so on the screen the clock of the map stands still.
    expect(view.look).toEqual({ ...settings, "day-length": 0, lightning: settings.lightning });
    expect(page).toMatchObject({ world: null, mirror: null, day: null, asks: false, said: false });
    expect([page.home, page.choosing, page.code, page.stats]).toEqual([null, false, null, null]);
    expect(page.mate("bo")).toBeNull();
    // Nothing of what comes in now does a thing, until that city is there.
    hears({ friendly: false, run: runOf({ day: 9 }) });
    page.asksStats();
    page.begin(0, 0);
    expect(page.controls().p).toBeNull();
    Object.assign(page, { mirror });
    page.missed(gone);
    expect(missed).toHaveBeenCalledTimes(1);
  });

  test("whoever does not want to see lightning does not see it there either", () => {
    const { page, view } = opens();
    Object.assign(page, { settings: { lightning: true } });
    page.flashes = true;
    expect(view.look.lightning).toBe(true);
    page.flashes = false;
    expect([view.look.lightning, page.flashes, view.flashes]).toEqual([false, false, false]);
  });

  test("they come in where the owner's device has them, once this page knows who is there", async () => {
    const { page, mirror, head, hears } = opens(false);
    const enters = vi.fn();
    Object.assign(page, { enter: enters, me: "bo" });
    const hear = vi.spyOn(mirror, "hear").mockImplementation(() => {});
    // Nobody is there yet, so nobody wakes up or goes home.
    hears({ run: runOf(), home: { x: 1, y: 1 } });
    hears({ run: runOf({ day: 3, phase: "night" }) });
    expect(enters).not.toHaveBeenCalled();
    // That takes a few slices, and the page goes on meanwhile. What came in until then comes again.
    const all = vi.spyOn(mirror.systems.dealers, "finds").mockImplementation(function* () {
      const until = performance.now() + 30;
      while (performance.now() < until) yield;
      return [];
    });
    const says = (x: number, tick: number) =>
      hears({}, { near: [{ d: packNear(quiet({ x, y: 4 })).text, tick }] as never });
    says(2, 5);
    says(2, 6);
    expect(enters).not.toHaveBeenCalled();
    expect(hear).not.toHaveBeenCalled();
    await vi.waitFor(() => {
      says(3, 7);
      expect(enters).toHaveBeenCalled();
    });
    expect(enters.mock.calls).toEqual([[3, 4, 1, head]]);
    expect(hear).toHaveBeenCalledTimes(1);
    expect(all).toHaveBeenCalledTimes(1);
  });

  test("they come in too when something goes wrong in what is worked out before that", () => {
    const { page, mirror, hears } = opens(false);
    const enters = vi.fn();
    Object.assign(page, { enter: enters, me: "bo" });
    vi.spyOn(mirror, "hear").mockImplementation(() => {});
    vi.spyOn(mirror.systems.dealers, "finds").mockImplementation(() => {
      throw new Error("no pier");
    });
    vi.spyOn(mirror.flow.rounds, "workAt").mockImplementation(function* () {});
    for (const tick of [5, 6]) {
      hears({}, { near: [{ d: packNear(quiet({ x: 3, y: 4 })).text, tick }] as never });
    }
    expect(enters).toHaveBeenCalledTimes(1);
  });
});

test("the clock of a page follows the messages, each of them once", () => {
  const { page, hears } = opens();
  const { tempo } = page as unknown as { tempo: Tempo };
  const heard = vi.spyOn(tempo, "heard");
  const latest = { tick: 30, at: 2500, snapshot: { p: packSeats([null]) } };
  hears({}, { latest: latest as never });
  hears({}, { latest: latest as never });
  expect(heard.mock.calls.map((call) => call.map((v) => Math.round(v * 1000)))).toEqual([
    [101_000, 2500],
  ]);
  const clears = vi.spyOn(tempo, "clear");
  hears({}, { restored: true });
  expect(clears).toHaveBeenCalledTimes(1);
});

test("the safehouse of a day is the closest one, up and down the map too", () => {
  const { me, hears } = opens();
  if (!me) throw new Error("nobody");
  const [{ x, y }] = HOMES;
  const rooms = [-y, y + 1].map((at) => ({ house: { x, y: at } }) as unknown as Unit);
  vi.spyOn(dens, "densOf").mockReturnValue(rooms);
  const comes = vi.spyOn(me, "comeHome").mockImplementation(() => {});
  hears({ run: runOf({ phase: "night", place: 0 }) });
  expect(comes.mock.calls).toEqual([[rooms[1], 0]]);
});

test("the small city has the two places that this counts on", () => {
  expect(twoHomes().code).not.toBe(testCity().code);
});
