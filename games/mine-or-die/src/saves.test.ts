/// <reference types="node" />
/**
 * Saves in Mine or Die (2B, then 2C: head plus world): `toSave` holds the head and the world's data,
 * `fromSave` checks every field, `meta` and the units (d148), `checkKept` and `migrate` for the
 * version 15 saves of 2B (their kept reports move into the world), `rejoin` (same-room recovery and
 * Continue), a save and load in the middle of a run equals a run that never saved, the old limit's
 * acceptance chain (d143 is gone), and the matrix that loads every checked-in fixture
 * (`test/saves/*.json`) in the current build.
 */
import { readdirSync, readFileSync } from "node:fs";
import { createEnvelope, createRandom, loadSave, type SaveContext } from "@games/game";
import type { WorldSave } from "@games/realtime";
import { describe, expect, it } from "vitest";
import { dayTicks, emptySamples, reportOf, TICKS_PER_MINUTE } from "./day";
import { game } from "./game";
import { GENERATOR_VERSION, generateChunk } from "./gen";
import { countItem } from "./inventory";
import { ORE_ITEMS } from "./items";
import { saves } from "./saves";
import {
  buildStep2,
  busy,
  captureOf,
  furnish,
  leaveACharacter,
  rigInDay,
  saveGame,
  walk,
} from "./saves.fixtures";
import { joinPlayer } from "./seats";
import { type Rig, rigFrom } from "./testing";
import { TUNING } from "./tuning";
import { type Controls, type Head, newScratch, type WorldData } from "./types";
import { tileAt } from "./world";
import { invOf } from "./worldstate";

const CTX: SaveContext = { gameVersion: 16, generatorVersion: GENERATOR_VERSION };
const DEVICE_A = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";

// biome-ignore lint/suspicious/noExplicitAny: the tests edit plain JSON by hand
type Doc = any;

const json = <T>(v: T): T => JSON.parse(JSON.stringify(v));

function must<T>(v: T | undefined | null): T {
  if (v === undefined || v === null) throw new Error("missing");
  return v;
}

/** What the envelope's `data` holds for a rig: the head and the world's data. */
const dataOf = (rig: Rig): Doc => json(captureOf(rig).world);

/** A loaded save as a rig that can run on (the waiting slip is down). */
function rigOfSave(loaded: WorldSave<Head>): Rig {
  const head = structuredClone(loaded.head);
  delete head.waiting;
  const world = must(game.world).create({ config: {}, seed: 0, save: loaded.world });
  return rigFrom(head, world);
}

/** A world with something in every part: a factory, work, crafts, a character left behind. */
function world(): Rig {
  const rig = rigInDay(2);
  leaveACharacter(rig, "p2", "Dana", DEVICE_A);
  furnish(rig);
  walk(rig, 1900);
  busy(rig);
  return rig;
}

/** The checked-in files, as the envelopes they are. */
const dir = new URL("../test/saves/", import.meta.url);
const fixture = (file: string): Doc => JSON.parse(readFileSync(new URL(file, dir), "utf8"));

/** A version 15 save loaded as the page will (2B's `data`, its `kept` beside it). */
function loadV15(envelope: Doc, kept: Record<string, unknown> | undefined = envelope.kept) {
  const to16 = saves.migrate(json(envelope.data), 15, json(kept ?? {}) as never);
  // The core goes on to the build's version one step at a time.
  const data = saves.migrate(to16, 16);
  return saves.fromSave(data, { gameVersion: 15, generatorVersion: GENERATOR_VERSION });
}

describe("toSave and fromSave", () => {
  it("every part of the head and the world is in the save (a missing one fails here)", () => {
    const rig = world();
    rig.head.rate = 3;
    rig.head.bots = {
      "bot-1": {
        x: 10,
        y: 10,
        face: 1,
        controls: { x: 0.5, y: 0 },
        job: null,
        target: { x: 3, y: 4 },
        wander: null,
        think: 5,
      },
    };
    rig.world.inv["bot-1"] = Array.from({ length: TUNING.inventorySlots }, () => null);
    const loaded = saves.fromSave(dataOf(rig), CTX);
    const expected = json(rig.head);
    for (const play of Object.values(expected.plays) as Doc[]) delete play.fresh;
    // The name of a player who left (Dana) is not saved: no seat, pick or day row reads it.
    delete expected.names.p2;
    expect(loaded.head).toEqual({ ...expected, waiting: true });
    expect(loaded.world).toEqual(dataOf(rig).world);
    expect(Object.keys(rig.world.reports)).toEqual(["1"]);
  });

  it("the saved head holds no world data, and the world is read as it was", () => {
    const rig = world();
    const d = dataOf(rig);
    expect(Object.keys(d.head)).not.toContain("chunks");
    expect(Object.keys(d.head)).not.toContain("samples");
    expect(JSON.stringify(d.head)).not.toContain('"inv"');
    expect(Object.keys(d.world).sort()).toEqual(
      [
        "beltTick",
        "charInv",
        "chunks",
        "inv",
        "market",
        "nextId",
        "reports",
        "samples",
        "seed",
        "settings",
      ].sort(),
    );
  });

  it("the belts' clock is saved; a version 16 save from before it loads with 0, a bad one is refused", () => {
    const rig = world();
    rig.world.beltTick = 4321;
    const d = dataOf(rig);
    expect((d.world as unknown as { beltTick: number }).beltTick).toBe(4321);
    const same = saves.fromSave(d, CTX);
    expect((same.world as unknown as { beltTick: number }).beltTick).toBe(4321);
    delete (d.world as unknown as { beltTick?: number }).beltTick;
    const old = saves.fromSave(d, CTX);
    expect((old.world as unknown as { beltTick: number }).beltTick).toBe(0);
    (d.world as unknown as { beltTick: number }).beltTick = -5;
    expect(() => saves.fromSave(d, CTX)).toThrow();
  });

  it("the saved JSON has no waiting slip; a resumed day waits", () => {
    const rig = world();
    rig.head.waiting = true;
    const d = dataOf(rig);
    expect(d.head.waiting).toBeUndefined();
    expect(saves.fromSave(d, CTX).head.waiting).toBe(true);
    rig.head.phase = "shift";
    rig.head.reportId = rig.head.day;
    delete rig.world.reports["2"];
    rig.world.reports[String(rig.head.day)] = JSON.stringify(reportOf(rig.head, rig.world));
    expect(saves.fromSave(dataOf(rig), CTX).head.waiting).toBeUndefined();
  });

  it("a new world's lobby characters survive a save as they are", () => {
    const rig = rigInDay(1);
    const loaded = saves.fromSave(dataOf(rig), CTX);
    expect(Object.keys(loaded.head.plays)).toEqual(["p0", "p1"]);
    expect(loaded.head.plays.p0?.c).toBe("c1");
  });
});

describe("fromSave checks everything (an imported file can be edited)", () => {
  const edits: [string, (d: Doc) => void][] = [
    ["a map side that is not a multiple of 16", (d) => (d.head.settings.side = 100)],
    ["a map side of 131,072", (d) => (d.head.settings.side = 131_072)],
    ["a map side of 63", (d) => (d.head.settings.side = 63)],
    ["a map side of 1,024.5", (d) => (d.head.settings.side = 1024.5)],
    ["a world with another seed", (d) => (d.world.seed += 1)],
    ["a world with another side than the head", (d) => (d.world.settings.side = 256)],
    ["duplicate seats", (d) => (d.head.seats = ["p0", "p0"])],
    ["a seat without a name", (d) => delete d.head.names.p0],
    ["a reportId that is not the last ended day", (d) => (d.head.reportId += 1)],
    ["a reportFirst above the range", (d) => (d.head.reportFirst = d.head.reportId + 2)],
    ["a missing report", (d) => delete d.world.reports["1"]],
    [
      "a report of another day",
      (d) => (d.world.reports["1"] = d.world.reports["1"].replace('"id":1', '"id":9')),
    ],
    ["a report that is not JSON", (d) => (d.world.reports["1"] = "{")],
    ["items of someone who is not here", (d) => (d.world.inv.nobody = d.world.inv.p0)],
    ["items of a character that does not exist", (d) => (d.world.charInv.c99 = d.world.inv.p0)],
    ["an inventory of the wrong length", (d) => d.world.inv.p0.pop()],
    ["a stack over its size", (d) => (d.world.inv.p0[0] = { item: "plank", n: 21 })],
    ["a building id above nextId", (d) => (d.world.nextId = 1)],
    ["a chunk outside the map", (d) => (d.world.chunks["999,0"] = { taken: { 0: 1 } })],
    ["samples of a player with no name", (d) => (d.world.samples.cur.ghost = { act: 0, walk: 0 })],
    ["a world with no head", (d) => delete d.head],
    ["a world with no world", (d) => delete d.world],
  ];
  for (const [name, edit] of edits) {
    it(`refuses ${name}`, () => {
      const d = dataOf(world());
      edit(d);
      expect(() => saves.fromSave(d, CTX)).toThrow();
    });
  }

  it("accepts the unedited world", () => {
    expect(() => saves.fromSave(dataOf(world()), CTX)).not.toThrow();
  });

  it("refuses a world whose side only a hand could have made (64 and 65,536 pass, the rest do not)", () => {
    for (const side of [64, 65_536, 1024]) {
      const rig = rigInDay(1);
      const d = dataOf(rig);
      d.head.settings.side = side;
      d.world.settings.side = side;
      d.head.players = Object.fromEntries(
        Object.entries(d.head.players as Doc).map(([id, p]) => [
          id,
          { ...(p as Doc), x: 30, y: 30 },
        ]),
      );
      d.world.chunks = {};
      expect(() => saves.fromSave(d, CTX), String(side)).not.toThrow();
    }
  });
});

describe("loadSave: the fences of the envelope", () => {
  const step2 = (): Doc => json(buildStep2());

  it("loads, and recomputes the list columns from the head, never from the file", () => {
    const e = step2();
    e.meta = { day: 99, money: 5, players: [] };
    const loaded = loadSave(saveGame, e);
    expect(loaded.ok).toBe(true);
    if (!loaded.ok) return;
    expect(loaded.meta).toMatchObject({
      day: 4,
      players: [{ id: "p0", name: "Bo" }, { id: "p1" }],
    });
  });

  it("a newer game version is refused with the d23 text, an ended world on Continue", () => {
    const e = step2();
    e.gameVersion = game.version + 1;
    expect(loadSave(saveGame, e)).toMatchObject({ ok: false, code: "newer" });
    const ended = step2();
    ended.ended = true;
    expect(loadSave(saveGame, ended, { refuseEnded: true })).toMatchObject({ code: "ended" });
  });

  it("a generator this build cannot generate is incompatible, never loaded with other terrain", () => {
    const e = step2();
    e.generatorVersion = GENERATOR_VERSION + 1;
    expect(loadSave(saveGame, e)).toMatchObject({ ok: false, code: "incompatible" });
  });

  it("a bad data shape is incompatible with this game version (d22)", () => {
    const e = step2();
    e.data.head.seats = "x";
    expect(loadSave(saveGame, e)).toMatchObject({ ok: false, code: "incompatible" });
  });

  it("a map side that is not allowed is incompatible, and the stored row is never opened", () => {
    const e = step2();
    e.data.head.settings.side = 131_072;
    e.data.world.settings.side = 131_072;
    expect(loadSave(saveGame, e)).toMatchObject({ ok: false, code: "incompatible" });
  });
});

describe("meta and the units (d148)", () => {
  it("the list columns: day, money and who played, as the head holds them", () => {
    const rig = rigInDay(3);
    rig.head.money = 1234;
    rig.head.plays.p0 = { c: "c1", name: "Bo", device: DEVICE_A };
    const m = saves.meta(rig.head);
    expect(m).toMatchObject({ day: 3, money: 1234 });
    expect(m.players).toEqual([
      { id: "p0", name: "p0", device: DEVICE_A },
      { id: "p1", name: "p1" },
    ]);
  });

  it("one plank sold by hand: the same integer everywhere, from the snapshot to the restored world", () => {
    const rig = rigInDay(1);
    const c = rig.head.settings.side / 2;
    rig.place(0, c - 2, c + 0.5);
    rig.give(0, "plank", 1);
    rig.act(0, { type: "sell", slot: 0 });
    expect(rig.head.money).toBe(200);
    const loaded = saves.fromSave(dataOf(rig), CTX);
    expect(loaded.head.money).toBe(200);
    expect(saves.meta(loaded.head).money).toBe(200);
  });
});

describe("checkKept (spec Security): the host store of a version 15 save", () => {
  const meta = { day: 5, money: 0, players: [] };
  const report = (n: number) => ({
    id: n,
    day: n,
    startMoney: 0,
    quota: 100,
    money: [0, 1],
    rows: [{ p: "p0", name: "a", from: 0, act: [1], walk: [2] }],
  });
  const check = (kept: Record<string, unknown>) =>
    (saves.checkKept as (k: Record<string, unknown>, m: typeof meta) => boolean)(kept, meta);

  it("takes whole reports of the finished days", () => {
    expect(check({})).toBe(true);
    expect(check({ "day:1": report(1), "day:4": report(4) })).toBe(true);
  });
  it("refuses keys that are not `day:<n>` of a finished day", () => {
    const keys = ["day:0", "day:5", "day:6", "day:01", "day:1234567", "day:-1", "day:1.5"];
    for (const key of [...keys, "x", "day:", "Day:1", "day:1 "]) {
      expect(check({ [key]: report(1) }), key).toBe(false);
    }
  });
  it("refuses a report that is not that day's whole report", () => {
    expect(check({ "day:2": report(3) })).toBe(false);
    expect(check({ "day:2": { ...report(2), rows: "x" } })).toBe(false);
    expect(check({ "day:2": { ...report(2), money: [1.5] } })).toBe(false);
    expect(check({ "day:2": { ...report(2), extra: 1, quota: -1 } })).toBe(false);
    expect(check({ "day:2": 5 })).toBe(false);
  });
  it("refuses more than 1,000 keys", () => {
    const many = Object.fromEntries(
      Array.from({ length: 1001 }, (_, i) => [`day:${i + 1}`, report(i + 1)]),
    );
    expect(check(many)).toBe(false);
  });
  it("loadSave runs it against the state's day", () => {
    const e: Doc = json(fixture("d4.json"));
    expect(loadSave(saveGame, e).ok).toBe(true);
    e.kept["day:4"] = { ...e.kept["day:3"], id: 4, day: 4 };
    expect(loadSave(saveGame, e)).toMatchObject({ ok: false, code: "invalid" });
  });
});

describe("rejoin (same-room recovery and Continue)", () => {
  const CHECK = { ...CTX, mode: "recover" as const };

  it("a seat keeps its character; the place and the items come from the save", () => {
    const rig = world();
    const saved = saves.fromSave(dataOf(rig), CTX);
    const current = json(rig.head) as Head;
    const out = must(saves.rejoin?.(saved, current, CHECK));
    expect(out.refused).toEqual([]);
    expect(out.state.head.plays.p0?.c).toBe(saved.head.plays.p0?.c);
    expect(out.state.head.players.p0).toEqual(saved.head.players.p0);
    const items = (out.state.world as unknown as WorldData).inv.p0;
    expect(items).toEqual((saved.world as unknown as WorldData).inv.p0);
    expect(out.state.head.waiting).toBeUndefined();
    // The reports ride along unchanged.
    expect((out.state.world as unknown as WorldData).reports).toEqual(
      (saved.world as unknown as WorldData).reports,
    );
    expect(out.state.head.reportId).toBe(saved.head.reportId);
  });

  it("a seat that left after the save: its character is unassigned with its items", () => {
    const rig = world();
    const saved = saves.fromSave(dataOf(rig), CTX);
    const current = json(rig.head) as Head;
    current.seats = ["p0"];
    delete current.players.p1;
    delete current.plays.p1;
    const out = must(saves.rejoin?.(saved, current, CHECK));
    const c2 = saved.head.plays.p1?.c as string;
    expect(out.state.head.seats).toEqual(["p0"]);
    expect(out.state.head.characters[c2]).toBeDefined();
    // What the crafting queue held goes back into the items (4 wood), as `shelve` does.
    const items = (out.state.world as unknown as WorldData).charInv[c2] ?? [];
    expect(countItem(items, "wood")).toBe(7);
    expect(countItem(items, "plank")).toBe(2);
  });

  it("a guest admitted after the save gets a fresh character next to the pit", () => {
    const rig = world();
    const saved = saves.fromSave(dataOf(rig), CTX);
    const current = json(rig.head) as Head;
    current.seats = [...current.seats, "late"];
    current.names.late = "Late";
    current.plays.late = { c: `c${current.nextChar}`, name: "Late", device: "" };
    current.players.late = { x: 1, y: 1, face: 0, job: null, craft: [] };
    current.nextChar += 1;
    const out = must(saves.rejoin?.(saved, current, CHECK));
    expect(out.state.head.seats).toContain("late");
    expect(out.state.head.plays.late?.c).toBe(current.plays.late.c);
    expect((out.state.world as unknown as WorldData).inv.late?.every((s) => s === null)).toBe(true);
  });

  it("Continue: a new room with other seat ids; a seat picks a saved character, another a new one", () => {
    const rig = world();
    const saved = saves.fromSave(dataOf(rig), CTX);
    const c2 = saved.head.plays.p1?.c as string;
    const fresh = game.setup({
      players: [
        { id: "q0", name: "Qa" },
        { id: "q1", name: "Qb" },
      ],
      config: { seed: 2024, picks: { q0: { c: c2, device: "" } } },
      random: createRandom(1),
      round: 1,
    });
    const out = must(saves.rejoin?.(saved, fresh, { ...CTX, mode: "continue" }));
    expect(out.state.head.seats).toEqual(["q0", "q1"]);
    expect(out.state.head.plays.q0?.c).toBe(c2);
    const q0 = (out.state.world as unknown as WorldData).inv.q0 ?? [];
    expect(countItem(q0, "wood")).toBe(7);
    expect(countItem(q0, "plank")).toBe(2);
    expect(out.state.head.plays.q1?.c).not.toBe(c2);
    expect((out.state.world as unknown as WorldData).inv.q1?.every((s) => s === null)).toBe(true);
    // The old seats are gone, their characters are unassigned.
    expect(Object.keys(out.state.head.players).sort()).toEqual(["q0", "q1"]);
    expect(Object.keys(out.state.head.characters)).toContain(saved.head.plays.p0?.c);
    // And the result is a save that loads.
    expect(() =>
      saves.fromSave(
        json({
          head: out.state.head,
          world: out.state.world,
        }) as never,
        CTX,
      ),
    ).not.toThrow();
  });
});

describe("save, load and run on equals a run that never saved (runtime-study, save-resume drift)", () => {
  const controlsAt = (t: number, seat: number): Controls => ({
    x: ((t * (seat + 3)) % 17) / 8 - 1,
    y: ((t * (seat + 5)) % 13) / 8 - 0.75,
  });
  function run(rig: Rig, random: ReturnType<typeof createRandom>, from: number, n: number) {
    const scratch = newScratch();
    for (let t = from + 1; t <= from + n; t++) {
      const inputs = rig.head.seats.map((id, seat) => ({
        player: id,
        seat,
        controls: controlsAt(t, seat),
        fresh: true,
        shots: [],
        connected: true,
      }));
      game.tick(rig.head, scratch, inputs, {
        tick: t,
        random,
        seats: rig.head.seats,
        emit: () => {},
        owner: rig.head.seats[0] ?? null,
        keep: () => {},
        world: rig.world,
      });
    }
  }
  /** The comparable save of a rig: the room's `fresh` marks are not the world's. */
  const state = (rig: Rig): Doc => {
    const d = dataOf(rig);
    for (const play of Object.values(d.head.plays) as Doc[]) delete play.fresh;
    return d;
  };

  it("a save in the middle of a day, loaded, runs on to the same state (random draws included)", () => {
    const base = world();
    const tree = base.find((t) => t.tree);
    if (tree) {
      base.place(1, tree.x + 0.5 - 1, tree.y + 0.5);
      base.act(1, { type: "work", x: tree.x, y: tree.y });
    }
    const start = dataOf(base);
    // Run A never saves.
    const a = rigOfSave(saves.fromSave(json(start), CTX));
    run(a, createRandom(555), 5000, 600);
    // Run B saves after 250 ticks, as another page would load it, and goes on with the same dice.
    const b = rigOfSave(saves.fromSave(json(start), CTX));
    const randomB = createRandom(555);
    run(b, randomB, 5000, 250);
    const resumed = rigOfSave(saves.fromSave(dataOf(b), CTX));
    run(resumed, createRandom(randomB.state), 5250, 350);
    expect(state(resumed)).toEqual(state(a));
  });

  it("a Continue room starts waiting; after Go on it runs", () => {
    const rig = world();
    const s = saves.fromSave(dataOf(rig), CTX);
    expect(s.head.waiting).toBe(true);
    const waiting = rigFrom(
      structuredClone(s.head),
      must(game.world).create({ config: {}, seed: 0, save: s.world }),
    );
    const before = JSON.stringify(captureOf(waiting).world);
    waiting.run(50, [{ x: 1, y: 0 }]);
    expect(JSON.stringify(captureOf(waiting).world)).toBe(before); // waiting: nothing moved
  });
});

/** A version 15 save with the day, the phase and the kept days changed, as 2B could have written it. */
function v15(day: number, phase: "day" | "shift" | "over", kept: number[]): Doc {
  const e = json(fixture("d4.json"));
  const d = e.data;
  d.day = day;
  d.phase = phase;
  d.samples = {
    minute: 2,
    startMoney: 0,
    money: [0, 100],
    players: {
      p0: { from: 0, act: [1, 2], walk: [3, 4] },
      p1: { from: 1, act: [5], walk: [6] },
    },
    cur: { p0: { act: 0, walk: 0 }, p1: { act: 0, walk: 0 } },
  };
  e.kept = Object.fromEntries(
    kept.map((n) => [
      `day:${n}`,
      {
        id: n,
        day: n,
        startMoney: 0,
        quota: 10000,
        money: [0, 50],
        rows: [{ p: "p0", name: "p0", from: 0, act: [n], walk: [n] }],
      },
    ]),
  );
  return e;
}

describe("migrate: a version 15 save becomes head plus world (2C, 'Saves with a world')", () => {
  const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
  const idsOf = (w: WorldData) =>
    Object.keys(w.reports)
      .map(Number)
      .sort((x, y) => x - y);

  it("D4: the kept days become reports of the world, as they are; reportId is the last ended day", () => {
    const e = fixture("d4.json");
    const loaded = loadV15(e);
    const w = loaded.world as unknown as WorldData;
    expect(loaded.head).toMatchObject({ day: 4, phase: "day", reportId: 3, reportFirst: 1 });
    expect(idsOf(w)).toEqual([1, 2, 3]);
    for (const n of [1, 2, 3]) {
      expect(JSON.parse(w.reports[String(n)] as string)).toEqual(e.kept[`day:${n}`]);
    }
    // The state of 2B moved into the world.
    expect(Object.keys(w.chunks).length).toBeGreaterThan(0);
    expect(w.inv.p0?.[0]).toEqual({ item: "plank", n: 12 });
    expect(w.charInv.c3).toBeDefined();
    expect(JSON.stringify(loaded.head)).not.toContain('"chunks"');
  });

  it("a shift of day 10 with days 1 to 9 kept: reportFirst 1, reportId 10, day 10 built from the samples", () => {
    const e = v15(10, "shift", range(1, 9));
    const loaded = loadV15(e);
    const w = loaded.world as unknown as WorldData;
    expect(loaded.head).toMatchObject({ reportFirst: 1, reportId: 10 });
    expect(idsOf(w)).toEqual(range(1, 10));
    const ten = JSON.parse(w.reports["10"] as string);
    expect(ten).toEqual(reportOf(loaded.head, w));
    expect(ten.rows.map((r: Doc) => r.p)).toEqual(["p0", "p1"]);
    for (const n of range(1, 9)) {
      expect(JSON.parse(w.reports[String(n)] as string)).toEqual(e.kept[`day:${n}`]);
    }
  });

  it("a mid-day 10 with days 1 to 9 kept: reportId 9", () => {
    const loaded = loadV15(v15(10, "day", range(1, 9)));
    expect(loaded.head).toMatchObject({ reportFirst: 1, reportId: 9 });
    expect(idsOf(loaded.world as unknown as WorldData)).toEqual(range(1, 9));
  });

  it("a mid-day 10 with only days 6 to 9 kept (a 2B fallback lost 1 to 5): reportFirst 6", () => {
    const loaded = loadV15(v15(10, "day", range(6, 9)));
    expect(loaded.head).toMatchObject({ reportFirst: 6, reportId: 9 });
    expect(idsOf(loaded.world as unknown as WorldData)).toEqual(range(6, 9));
  });

  it("reportFirst after a fallback mid-day: kept empty, samples hold day 6: reportId 5, reportFirst 6", () => {
    const loaded = loadV15(v15(6, "day", []));
    expect(loaded.head).toMatchObject({ reportFirst: 6, reportId: 5 });
    expect(idsOf(loaded.world as unknown as WorldData)).toEqual([]);
    // After day 6 ends, day 6 opens.
    const rig = rigOfSave(loaded);
    rig.head.earned = rig.head.quota;
    rig.head.dayTick = dayTicks(rig.head.settings.dayMinutes) - 1;
    rig.step();
    expect(rig.head).toMatchObject({ phase: "shift", reportId: 6, reportFirst: 6 });
    expect(idsOf(rig.world)).toEqual([6]);
  });

  it("the same fallback saved in the shift of day 6: reportFirst 6, reportId 6, day 6 opens", () => {
    const loaded = loadV15(v15(6, "shift", []));
    expect(loaded.head).toMatchObject({ reportFirst: 6, reportId: 6 });
    expect(idsOf(loaded.world as unknown as WorldData)).toEqual([6]);
  });

  it("day 1 mid-day with nothing kept: reportId 0, reportFirst 1, an empty range", () => {
    const loaded = loadV15(v15(1, "day", []));
    expect(loaded.head).toMatchObject({ reportFirst: 1, reportId: 0 });
    expect(idsOf(loaded.world as unknown as WorldData)).toEqual([]);
  });

  it("days ended after the load are kept whole, and the range stays unbroken", () => {
    const rig = rigOfSave(loadV15(v15(10, "day", range(1, 9))));
    for (let i = 0; i < 3; i++) {
      rig.head.earned = rig.head.quota;
      rig.head.dayTick = dayTicks(rig.head.settings.dayMinutes) - 1;
      rig.step();
      rig.act(0, { type: "continueDay" });
    }
    expect(rig.head).toMatchObject({ reportFirst: 1, reportId: 12, day: 13 });
    expect(idsOf(rig.world)).toEqual(range(1, 12));
    // And the whole thing is a save that loads again.
    expect(() => saves.fromSave(dataOf(rig), CTX)).not.toThrow();
  });

  it("without the kept store (an old core) the save still loads: its range is empty", () => {
    const loaded = loadV15(fixture("d4.json"), {});
    expect(loaded.head).toMatchObject({ reportFirst: 4, reportId: 3 });
  });
});

describe("acceptance, from the old limit (d143 is gone): d4-at-limit.json", () => {
  const ctxFor = (rig: Rig) => rig.ctx();
  const headBytes = (rig: Rig): number => JSON.stringify(rig.head).length;

  it("loads, and passes the old limit through every former guard, each one accepted", () => {
    const e = fixture("d4-at-limit.json");
    const loaded = loadV15(e);
    const rig = rigOfSave(loaded);
    const seats = rig.head.seats.length;
    expect(seats).toBe(2);
    expect(headBytes(rig)).toBeLessThan(48_000);
    // The world past the old 40,000 bytes: more than the old bound allowed was never refused.
    expect(JSON.stringify(captureOf(rig).world).length).toBeGreaterThan(12_000);
    const c = rig.head.settings.side / 2;

    // A belt.
    rig.place(0, c - 4.5, c + 4.5);
    const slotOf = (item: string) => invOf(rig.world, "p0").findIndex((s) => s?.item === item);
    rig.give(0, "belt", 5);
    rig.act(0, { type: "place", slot: slotOf("belt"), item: "belt", x: c - 6, y: c + 4, rot: 0 });
    expect(rig.beltAt(c - 6, c + 4)).toBeDefined();

    // A mine over fresh ore.
    const spot = must(rig.mineSpot("coal", 1) ?? rig.mineSpot("iron-ore", 1));
    rig.give(0, "mine", 1);
    rig.place(0, spot.x + 0.5, spot.y + 2.5);
    rig.act(0, { type: "place", slot: slotOf("mine"), item: "mine", x: spot.x, y: spot.y, rot: 0 });
    expect(rig.mineAt(spot.x, spot.y)).toBeDefined();

    // The first ore of a fresh tile by hand.
    const ore = must(
      rig.find((t, x, y) => t.ore !== null && t.left === 600 && (x !== spot.x || y !== spot.y)),
    );
    rig.place(1, ore.x + 0.5 - 1, ore.y + 0.5);
    rig.act(1, { type: "work", x: ore.x, y: ore.y });
    rig.run(70);
    expect(tileAt(rig.world, ore.x, ore.y).left).toBeLessThan(600);

    // A felled tree.
    const tree = must(rig.find((t) => t.tree));
    rig.place(1, tree.x + 0.5 - 1, tree.y + 0.5);
    rig.act(1, { type: "work", x: tree.x, y: tree.y });
    rig.run(40);
    expect(tileAt(rig.world, tree.x, tree.y).tree).toBe(false);

    // A new character in the lobby (a new seat, a new character), and a mid-day admission.
    joinPlayer(rig.head, rig.world, { id: "p5", name: "Eli" }, ctxFor(rig));
    expect(rig.head.plays.p5).toBeDefined();
    rig.head.picks.p6 = { c: null, device: "" };
    joinPlayer(rig.head, rig.world, { id: "p6", name: "Fay" }, ctxFor(rig));
    expect(rig.head.seats).toContain("p6");
    expect(headBytes(rig)).toBeLessThan(48_000);
  });

  it("a 60-minute day with every seat: the head stays under 48,000 and the report under 17,000", () => {
    const rig = rigOfSave(loadV15(fixture("d4-at-limit.json")));
    for (let i = rig.head.seats.length; i < TUNING.maxSeats; i++) {
      joinPlayer(rig.head, rig.world, { id: `q${i}`, name: `N${i}` }, rig.ctx());
      rig.ids.push(`q${i}`);
      rig.connected.push(true);
    }
    expect(rig.head.seats).toHaveLength(20);
    // The factory's thousand belts would only slow the hour down; the head and the report do not
    // depend on them.
    rig.world.chunks = {};
    rig.head.settings.dayMinutes = 60;
    rig.head.dayTick = 0;
    rig.head.earned = 0;
    rig.head.rate = 10; // the cheat's time rate: the hour takes a tenth of the ticks
    rig.world.samples = emptySamples(rig.head.seats, rig.head.money);
    const need = dayTicks(60) / 10;
    // Walk everyone about for the whole hour, in big steps.
    for (let t = 0; t < need; t += 500) {
      rig.run(
        Math.min(500, need - t),
        rig.ids.map((_, i) => ({ x: ((i % 3) - 1) / 2, y: 0.25 })),
      );
      expect(JSON.stringify(rig.head).length).toBeLessThan(48_000);
    }
    expect(rig.head.phase).not.toBe("day");
    const report = rig.world.reports[String(rig.head.reportId)] as string;
    expect(new TextEncoder().encode(report).length).toBeLessThanOrEqual(17_000);
    expect(JSON.parse(report).rows).toHaveLength(20);
  }, 120_000);
});

describe("the checked-in saves load in this build (matrix, chain)", () => {
  const files = readdirSync(dir).filter((f) => f.endsWith(".json"));

  it("there is a fixture for every game version that saves can have", () => {
    const versions = new Set(files.map((f) => fixture(f).gameVersion));
    expect(versions.has(game.version), `no fixture for game version ${game.version}`).toBe(true);
    expect(versions.has(15)).toBe(true);
    expect(files).toContain("d4.json");
    expect(files).toContain("d4-at-limit.json");
    expect(files).toContain("step2.json");
  });

  for (const file of files) {
    it(`${file}: loads, recomputes its columns, resumes and runs on`, () => {
      const envelope = fixture(file);
      // A version 15 file goes through `migrate` with its kept reports, as the core will hand them.
      const loaded = envelope.gameVersion === 15 ? loadV15(envelope) : null;
      const direct = loadSave(saveGame, envelope);
      expect(direct.ok, JSON.stringify(direct)).toBe(true);
      if (!direct.ok) return;
      expect(direct.meta).toEqual(envelope.meta);
      const state = loaded ?? direct.state;
      expect(JSON.stringify(state.head).length).toBeLessThan(48_000);
      const room = json({ ...state.head, waiting: undefined }) as Head;
      const resumed = must(saves.rejoin?.(state, room, { ...CTX, mode: "recover" }));
      expect(resumed.refused).toEqual([]);
      const rig = rigOfSave(resumed.state);
      const day = rig.head.day;
      rig.run(60);
      expect(rig.head.day).toBe(day);
      expect(JSON.stringify(rig.head).length).toBeLessThan(48_000);
    });
  }

  it("d4.json is mid-day in day 4 with three kept days, a job, a craft and a free character", () => {
    const e = fixture("d4.json");
    const loaded = loadV15(e);
    expect(loaded.head.day).toBe(4);
    expect(loaded.head.phase).toBe("day");
    expect(loaded.head.players.p0?.job).not.toBeNull();
    expect(loaded.head.players.p1?.craft.length).toBeGreaterThan(0);
    expect(Object.keys(loaded.head.characters)).toEqual(["c3"]);
    expect(Object.keys(e.kept)).toEqual(["day:1", "day:2", "day:3"]);
  });

  it("chain: D4, then the step 2 save: each loads, with the same terrain from the same seed", () => {
    const d4 = rigOfSave(loadV15(fixture("d4.json")));
    const loadedStep2 = loadSave(saveGame, fixture("step2.json"));
    expect(loadedStep2.ok, JSON.stringify(loadedStep2)).toBe(true);
    if (!loadedStep2.ok) return;
    const s2 = rigOfSave(loadedStep2.state);
    expect(d4.head.seed).toBe(s2.head.seed);
    expect(d4.head.gen).toBe(s2.head.gen);
    // Every tile of both loaded worlds, edited chunks and untouched ones, is what a fresh generator
    // makes from the save's own seed: ground everywhere, ore and trees too where nothing was edited.
    const c = d4.head.settings.side / 2;
    const fresh = (w: Rig["world"]) => (cx: number, cy: number) =>
      generateChunk(w.seed, cx, cy, w.settings);
    let compared = 0;
    let edited = 0;
    for (const rig of [d4, s2]) {
      const make = fresh(rig.world);
      const first = Math.floor((c - 30) / 16);
      const last = Math.floor((c + 30) / 16);
      for (let cy = first; cy <= last; cy++) {
        for (let cx = first; cx <= last; cx++) {
          const chunk = make(cx, cy);
          const touched = rig.world.chunks[`${cx},${cy}`] !== undefined;
          if (touched) edited += 1;
          for (let ty = 0; ty < 16; ty++) {
            for (let tx = 0; tx < 16; tx++) {
              const i = ty * 16 + tx;
              const got = tileAt(rig.world, cx * 16 + tx, cy * 16 + ty);
              expect(got.ground).toBe(chunk.ground[i]);
              if (touched) continue;
              const o = chunk.overlay[i] as number;
              expect(got.tree).toBe(o === 5);
              expect(got.ore).toBe(
                o >= 1 && o <= 4 && (chunk.amount[i] as number) > 0 ? ORE_ITEMS[o - 1] : null,
              );
              expect(got.left).toBe(o >= 1 && o <= 4 ? (chunk.amount[i] as number) : 0);
              compared += 1;
            }
          }
        }
      }
    }
    expect(compared).toBeGreaterThan(5_000);
    expect(edited).toBeGreaterThan(0);
    // Golden values from the fixtures: the generator must keep making these worlds (a change of the
    // terrain needs a GENERATOR_VERSION bump and new goldens, not a quiet edit).
    const hash = (chunk: ReturnType<typeof generateChunk>): number => {
      let h = 0x811c9dc5;
      for (const arr of [chunk.ground, chunk.overlay, chunk.amount]) {
        for (const v of arr) h = Math.imul(h ^ v, 0x01000193) >>> 0;
      }
      return h;
    };
    const pit = [Math.floor((c - 1) / 16), Math.floor((c + 1) / 16)];
    const goldens: Record<string, number> = {};
    const spots = [[0, 0], ...pit.flatMap((y) => pit.map((x) => [x, y]))] as [number, number][];
    for (const [cx, cy] of spots) {
      goldens[`${cx},${cy}`] = hash(generateChunk(d4.world.seed, cx, cy, d4.world.settings));
    }
    expect({ seed: d4.world.seed, side: d4.head.settings.side, goldens }).toEqual({
      seed: 2024,
      side: 128,
      goldens: {
        "0,0": 1475757245,
        "3,3": 1522608612,
        "3,4": 1985333381,
        "4,3": 4041566073,
        "4,4": 331125069,
      },
    });
    // A save of the first release loads again after a round trip through this build.
    const again = createEnvelope(saveGame, {
      worldId: "00000000-0000-4000-8000-000000000016",
      name: "again",
      createdAt: 1,
      savedAt: 2,
      kind: "background",
      ended: false,
      revision: 1,
      generatorVersion: GENERATOR_VERSION,
      run: { rng: 1, tick: 1, round: 1, acts: {} },
      state: captureOf(s2),
    });
    expect(loadSave(saveGame, json(again)).ok).toBe(true);
  });

  it("one 60-minute step of the rig is a minute of the day (the clock the reports read)", () => {
    expect(TICKS_PER_MINUTE).toBe(1800);
  });
});
