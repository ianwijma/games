/**
 * What somebody asks of a round and not of the town: which of it is an action at all, who may do it and when, who comes and goes, and what
 * a device makes of the news. The jobs of the group have a test of their own: `features/jobs/round.test.ts`.
 */
import { GameError } from "@games/game";
import { describe, expect, test } from "vitest";
import type { Rgb } from "../drive/vehicles";
import { NOTHING_WANTED } from "../features/dealers/rules-wanted";
import { JOB_IDS } from "../features/jobs/rules-list";
import { ASKED, NO_JOBS } from "../features/jobs/types";
import { LATE, START } from "../people/arms";
import { noGarage } from "../play/garage";
import { tidyConfig } from "./config";
import { game } from "./game";
import type { Action, Head } from "./head";
import { newRun } from "./run";
import { DULL, TestDay } from "./testday";
import { NEUTRAL, type TownEvent } from "./wire";

function must<T>(v: T | null | undefined): T {
  if (v === null || v === undefined) throw new Error("missing");
  return v;
}
const RED: Rgb = [200, 60, 50];
const quota = () => {
  const day = new TestDay({ mode: "quota" });
  day.begins();
  return day;
};

describe("what comes in as an action", () => {
  const parse = must(game.parseAction);

  test("is one of these, and nothing else of it comes along", () => {
    const all: Action[] = [
      { type: "go" },
      { type: "wait", minutes: 5 },
      { type: "pick", place: 0 },
      { type: "pick", place: 3 },
      { type: "friendly", on: false },
      { type: "ready", on: true },
      ...JOB_IDS.map((id): Action => ({ type: "job", id, what: "join" })),
      ...ASKED.map((what): Action => ({ type: "job", id: "slow-money", what })),
    ];
    for (const one of all) expect(parse({ ...one, more: 1 })).toEqual(one);
    // Also when it has what belongs to all the others: it is what its type says.
    const rest = { minutes: 10, place: 2, on: true, id: "snow-day", what: "leave" };
    for (const one of all) expect(parse({ ...rest, ...one })).toEqual(one);
    expect(() => parse({ ...rest, type: "stop" })).toThrow(new GameError("Nothing to do"));
  });

  test("or it is refused", () => {
    for (const bad of [
      ...[null, "go", [], ["go"], {}, { type: "stop" }, { type: "wait" }],
      ...[{ type: "wait", minutes: 7 }, { type: "wait", minutes: "5" }, { type: "pick" }],
      ...[{ type: "pick", place: "1" }, { type: "friendly" }, { type: "ready", on: 1 }],
      ...[{ type: "job" }, { type: "job", id: "slow-money" }, { type: "job", what: "join" }],
      ...[
        { type: "job", id: "no job", what: "join" },
        { type: "job", id: "slow-money", what: "" },
        { type: "job", id: "slow-money", what: "dance" },
      ],
      ...[{ type: "friendly", on: 1 }, { type: "ready" }],
      { type: "wants", on: true },
    ]) {
      expect(() => parse(bad), JSON.stringify(bad)).toThrow(new GameError("Nothing to do"));
    }
  });
});

describe("who may ask for what", () => {
  test("ready: only with days, once the quota is there, and everybody hears it", () => {
    const day = quota();
    const says = (on: boolean) => day.asks("bo", { type: "ready", on });
    expect(() => says(true)).toThrow(new GameError("Not now"));
    day.run.banked = day.run.quota;
    expect(says(true)).toEqual([{ k: "run", run: day.head.run }]);
    expect(day.run.yes).toEqual(["bo"]);
    says(false);
    expect(day.run.yes).toEqual([]);
    const free = new TestDay();
    free.goes();
    expect(() => free.asks("bo", { type: "ready", on: true })).toThrow(new GameError("Not now"));
  });

  test("a place to begin: only while they wait, and only one that is there", () => {
    const day = new TestDay({ mode: "quota" });
    expect(day.asks("bo", { type: "pick", place: 0 })).toEqual([{ k: "run", run: day.head.run }]);
    expect(day.run.picks).toEqual({ bo: 0 });
    expect(() => day.asks("bo", { type: "pick", place: 1 })).toThrow(new GameError("Not now"));
    expect(() => quota().asks("bo", { type: "pick", place: 0 })).toThrow(new GameError("Not now"));
    const free = new TestDay();
    expect(() => free.asks("bo", { type: "pick", place: 0 })).toThrow(new GameError("Not now"));
  });

  test("the rules of the room: only the owner, and nobody hears of what stays the same", () => {
    const day = new TestDay();
    const only = new GameError("Only the owner can change this");
    expect(() => day.asks("bo", { type: "friendly", on: false })).toThrow(only);
    expect(() => day.asks("bo", { type: "wait", minutes: 5 })).toThrow(only);
    expect(() => day.asks("bo", { type: "go" })).toThrow(only);
    expect(day.asks("ann", { type: "friendly", on: true })).toEqual([]);
    expect(day.asks("ann", { type: "wait", minutes: 3 })).toEqual([]);
    expect(day.asks("ann", { type: "friendly", on: false })).toEqual([
      { k: "rules", friendly: false, wait: 3 },
    ]);
    expect(day.asks("ann", { type: "wait", minutes: 10 })).toEqual([
      { k: "rules", friendly: false, wait: 10 },
    ]);
    // The one leaves the other as it is, both ways.
    expect(day.asks("ann", { type: "friendly", on: true })).toEqual([
      { k: "rules", friendly: true, wait: 10 },
    ]);
    expect(day.head).toMatchObject({ friendly: true, wait: 10 });
    expect(() => day.asks("ann", { type: "go" })).toThrow(new GameError("Not yet"));
  });
});

describe("who comes and goes", () => {
  type Tick = Parameters<typeof game.tick>[3];
  /** What everybody hears of it. */
  const context = (day: TestDay) => {
    const events: TownEvent[] = [];
    const ctx = { world: day.live, emit: (e: TownEvent) => events.push(e) } as unknown as Tick;
    return { ctx, events };
  };
  const comes = (day: TestDay, id: string, name: string) => {
    const { ctx, events } = context(day);
    must(game.playerJoined)(day.head, day.scratch, { id, name, seat: 2 } as never, ctx);
    return events;
  };
  const goes = (day: TestDay, id: string) => {
    const { ctx, events } = context(day);
    must(game.playerGone)(day.head, day.scratch, id, ctx);
    return events;
  };
  const PLAIN = { top: null, hair: null, legs: null };

  test("somebody new has what everybody begins with, and on a later day a pistol", () => {
    const day = new TestDay();
    day.goes();
    expect(comes(day, "cas", "Cas")).toEqual([
      { k: "who", id: "cas", p: { name: "Cas", ...PLAIN } },
    ]);
    expect(day.head.players.cas).toEqual({ name: "Cas", money: 250, ...PLAIN });
    expect(day.guest("cas").gear).toEqual(START);
    const days = quota();
    comes(days, "cas", "Cas");
    expect([days.head.players.cas?.money, days.guest("cas").gear]).toEqual([0, START]);
    days.run.day = 2;
    comes(days, "dot", "Dot");
    expect(days.guest("dot").gear).toEqual(LATE);
    // Who was here before keeps what they had, also who only is on the list or only in the city.
    goes(days, "cas");
    comes(days, "cas", "Cas");
    expect(days.guest("cas").gear).toEqual(START);
    goes(days, "dot");
    delete days.head.players.dot;
    days.live.gone.set("dot", { ...must(days.live.gone.get("dot")), gear: START });
    comes(days, "dot", "Dot");
    expect(days.guest("dot").gear).toEqual(START);
    days.live.leave("cas");
    days.live.gone.delete("cas");
    comes(days, "cas", "Cas");
    expect(days.guest("cas").gear).toEqual(START);
  });

  test("who comes back has their money and their clothes, under the name they have now", () => {
    const day = new TestDay();
    day.goes();
    day.guest("bo").money = 40;
    Object.assign(day.head.players.bo as object, { top: RED, money: 9 });
    expect(goes(day, "bo")).toEqual([{ k: "left", id: "bo" }]);
    expect([day.live.guests.has("bo"), day.live.gone.get("bo")?.money]).toEqual([false, 40]);
    // They are still on the list, for when they come back.
    expect(day.head.players).toHaveProperty("bo");
    const [who] = comes(day, "bo", "Bob");
    expect(who).toEqual({ k: "who", id: "bo", p: { name: "Bob", ...PLAIN, top: RED } });
    expect(day.head.players.bo).toEqual({ name: "Bob", money: 40, ...PLAIN, top: RED });
    // Somebody that the city does not know any more has what the list says.
    day.live.leave("bo");
    day.live.gone.delete("bo");
    Object.assign(day.head.players.bo as object, { money: 9 });
    comes(day, "bo", "Bob");
    expect(day.head.players.bo?.money).toBe(9);
  });

  test("with days they leave their cash behind", () => {
    const day = quota();
    day.guest("bo").money = 800;
    goes(day, "bo");
    expect(day.live.gone.get("bo")?.money).toBe(0);
    expect(goes(day, "nobody")).toEqual([{ k: "left", id: "nobody" }]);
  });
});

describe("what a device makes of the news", () => {
  const apply = must(game.applyEvent);
  const fresh = (): Head => new TestDay().head;
  /** Which fields of the head are other ones after this. */
  const changed = (e: TownEvent) => {
    const [head, before] = [fresh(), fresh()];
    apply(head, e);
    const names = Object.keys(before) as (keyof Head)[];
    const other = names.filter((k) => JSON.stringify(head[k]) !== JSON.stringify(before[k]));
    return Object.fromEntries(other.map((k) => [k, head[k]]));
  };

  test("each kind has its own fields", () => {
    const run = newRun({ difficulty: "easy", growth: "step", minutes: 5 }, 3, 1);
    const jobs = { ...NO_JOBS, done: ["slow-money" as const] };
    const van = { name: "packhorse", colour: RED, stands: "in" as const };
    const garage = [van, null, null];
    const wanted = { ...NOTHING_WANTED, nr: 3 };
    const list = { nr: 2, hits: [DULL] };
    const city = {
      ...{ map: "?seed=x", code: "AAAAAA", start: 5, since: 6, home: { x: 1, y: 2 } },
      dice: { seed: "x", nr: 2 },
    };
    expect(changed({ k: "city", ...city })).toEqual(city);
    expect(changed({ k: "run", run })).toEqual({ run });
    expect(changed({ k: "jobs", jobs })).toEqual({ jobs });
    expect(changed({ k: "garage", garage })).toEqual({ garage });
    expect(changed({ k: "wanted", wanted })).toEqual({ wanted });
    expect(changed({ k: "hits", id: "bo", list })).toEqual({ hits: { bo: list } });
    expect(changed({ k: "rules", friendly: false, wait: 10 })).toEqual({
      friendly: false,
      wait: 10,
    });
    expect(changed({ k: "mood", later: 3, sky: "storm" })).toEqual({ later: 3, sky: "storm" });
  });

  test("the lists of the others stay", () => {
    const head = fresh();
    for (const id of ["ann", "bo"]) apply(head, { k: "hits", id, list: { nr: 1, hits: [DULL] } });
    apply(head, { k: "hits", id: "bo", list: { nr: 2, hits: [] } });
    expect(head.hits).toEqual({ ann: { nr: 1, hits: [DULL] }, bo: { nr: 2, hits: [] } });
  });

  test("somebody looks different, and somebody new has what everybody begins with", () => {
    const head = fresh();
    Object.assign(head.players.bo as object, { money: 13 });
    const p = { name: "Bob", top: RED, hair: null, legs: null };
    apply(head, { k: "who", id: "bo", p });
    apply(head, { k: "who", id: "cas", p: { ...p, name: "Cas" } });
    expect(head.players.bo).toEqual({ ...p, money: 13 });
    expect(head.players.cas).toEqual({ ...p, name: "Cas", money: 250 });
  });

  test("what is no part of the head changes nothing", () => {
    expect(changed({ k: "left", id: "bo" })).toEqual({});
    expect(changed({ k: "took", at: 0, keys: ["a", "1", "2"] })).toEqual({});
    expect(changed({ k: "banked", by: "bo", much: 5 })).toEqual({});
    expect(changed({ k: "hit", to: "bo", hit: DULL, what: "done" })).toEqual({});
  });
});

describe("a new round", () => {
  const begins = (more: object, dice = 0) => {
    const asked: number[] = [];
    const int = (n: number) => {
      asked.push(n);
      return dice;
    };
    const players = [
      { id: "ann", name: "Ann" },
      { id: "bo", name: "Bo" },
    ];
    const config = tidyConfig({ seed: "h", ...more });
    const head = game.setup({ players, config, random: { int } as never, round: 1 });
    return { head, asked };
  };

  test("everything as the owner picked it, and nothing of what comes later", () => {
    const more = { friendly: false, police: "low", ammo: "high", breaks: "nothing" };
    const { head } = begins(more);
    const plain = { top: null, hair: null, legs: null };
    expect(head).toEqual({
      ...{ map: "", code: "", start: head.start, since: 0, home: null, dice: null },
      ...{ friendly: false, wait: 3, police: "low", ammo: "high", breaks: "nothing" },
      ...{ later: 0, sky: null, run: null, jobs: NO_JOBS, garage: noGarage() },
      ...{ wanted: NOTHING_WANTED, hits: {} },
      players: {
        ann: { name: "Ann", money: 250, ...plain },
        bo: { name: "Bo", money: 250, ...plain },
      },
    });
    expect(begins({ random: true }).head.dice).toEqual({ seed: "", nr: 1 });
  });

  test("it begins at nine in the morning, and up to a minute later", () => {
    const { head, asked } = begins({ mode: "quota", minutes: 15 });
    expect(asked).toEqual([60]);
    expect(begins({ mode: "quota", minutes: 15 }, 41).head.start - head.start).toBe(41);
    // Of 24 minutes for a whole day and night on that clock.
    const { "time-of-day": from } = new TestDay({ mode: "quota", minutes: 15 }).live.settings;
    expect((Number(from) + head.start / 60) % 24).toBeCloseTo(9, 6);
  });

  test("with days: nobody has a thing, and the quota is for so many", () => {
    const { head } = begins({ mode: "quota", difficulty: "hard", growth: "stack", minutes: 30 });
    const rules = { difficulty: "hard", growth: "stack", minutes: 30 } as const;
    expect(head.run).toEqual(newRun(rules, head.start, 2));
    expect([head.players.ann?.money, head.players.bo?.money]).toEqual([0, 0]);
  });
});

test("what the runtime asks of it", () => {
  const { head, scratch } = new TestDay();
  expect([game.id, game.version, game.minPlayers, game.maxPlayers]).toEqual([
    ...["crime-or-die", 2, 1, 8],
  ]);
  expect([game.owner, game.lateJoin, game.approveJoiners?.({} as never, null)]).toEqual([
    ...["fixed", true, true],
  ]);
  expect(game.neutralControls).toBe(NEUTRAL);
  // Whoever has no quota looks at the end for as long as they like.
  expect(game.result(head)).toBeNull();
  scratch.seats = "seats";
  expect(game.snapshot(head, scratch)).toEqual({ p: "seats" });
  const { ownerWaitMs } = game;
  head.wait = 5;
  expect([ownerWaitMs?.({} as never, head), ownerWaitMs?.({} as never, null)]).toEqual([
    300_000, 180_000,
  ]);
});
