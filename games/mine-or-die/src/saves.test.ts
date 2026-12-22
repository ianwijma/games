/// <reference types="node" />
/**
 * 2B saves in Mine or Die: `toSave` holds the whole state, `fromSave` checks every field, `meta`
 * and the units (d148), `checkKept`, `rejoin` (same-room recovery and Continue), a save and load in
 * the middle of a run equals a run that never saved, churn at the limit (d143), and the matrix that
 * loads every checked-in fixture (`test/saves/*.json`) in the current build.
 */
import { readdirSync, readFileSync } from "node:fs";
import { createEnvelope, createRandom, loadSave, type SaveContext } from "@games/game";
import { afterEach, describe, expect, it } from "vitest";
import { dayTicks, reportOf } from "./day";
import { game } from "./game";
import { GENERATOR_VERSION } from "./gen";
import {
  bound,
  MESSAGE_CAP,
  OVERHEAD_MAX,
  setWorldLimit,
  WRAPPER_RESERVE,
  worldLimit,
} from "./limit";
import { M } from "./messages";
import { saves } from "./saves";
import {
  buildD4,
  buildD4AtLimit,
  busy,
  furnish,
  leaveACharacter,
  rigInDay,
  saveGame,
  walk,
} from "./saves.fixtures";
import { admitReason, joinPlayer, leavePlayer } from "./seats";
import { setupRound, snapshotOf } from "./sync";
import { createRig, type Rig } from "./testing";
import { TUNING } from "./tuning";
import { type Controls, type Event, newScratch, type State } from "./types";

afterEach(() => setWorldLimit(null));

const CTX: SaveContext = { gameVersion: 15, generatorVersion: GENERATOR_VERSION };
const DEVICE_A = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";

// biome-ignore lint/suspicious/noExplicitAny: the tests edit plain JSON by hand
type Doc = any;

/** The first chunk that has a record of this kind. */
const chunkWith = (d: Doc, map: string): Doc =>
  Object.values(d.chunks as Doc).find((c) => (c as Doc)[map]);

const json = <T>(v: T): T => JSON.parse(JSON.stringify(v));
const roundTrip = (state: State): State => saves.fromSave(json(saves.toSave(state)), CTX);

/** A world with something in every part: a factory, work, crafts, a character left behind. */
function world(): Rig {
  const rig = rigInDay(2);
  leaveACharacter(rig, "p2", "Dana", DEVICE_A);
  furnish(rig);
  walk(rig, 1900);
  busy(rig);
  return rig;
}

describe("toSave and fromSave", () => {
  it("every field of the state is in the save (a missing one fails here)", () => {
    const rig = world();
    const s = rig.state;
    s.rate = 3;
    s.bots = {
      "bot-1": {
        x: 10,
        y: 10,
        face: 1,
        controls: { x: 0.5, y: 0 },
        inv: Array.from({ length: TUNING.inventorySlots }, () => null),
        job: null,
        target: { x: 3, y: 4 },
        wander: null,
        think: 5,
      },
    };
    const p0 = s.players.p0;
    if (p0) Object.assign(p0, { speed: 2, ghost: true, instant: true, free: true });
    const data = saves.toSave(s) as Record<string, unknown>;
    for (const key of Object.keys(s)) {
      if (key === "waiting") continue; // never saved: a resumed world sets it
      expect(Object.keys(data), key).toContain(key);
    }
    expect(Object.keys(data)).not.toContain("waiting");
    const back = roundTrip(s);
    // `fresh` belongs to the room's lobby seat, not to the world; nothing else is lost.
    const expected = json(s);
    for (const play of Object.values(expected.plays)) delete play.fresh;
    expect({ ...back, waiting: undefined }).toEqual(expected);
  });

  it("the saved JSON is clean and has no waiting slip; a resumed day waits", () => {
    const rig = world();
    rig.state.waiting = true;
    const data = saves.toSave(rig.state);
    expect(data).toEqual(json(data));
    expect(JSON.stringify(data)).not.toContain("waiting");
    expect(saves.fromSave(json(data), CTX).waiting).toBe(true);
    // A world saved at the day end has nothing to wait for (the final screen).
    rig.state.waiting = undefined;
    rig.state.phase = "shift";
    expect(saves.fromSave(json(saves.toSave(rig.state)), CTX).waiting).toBeUndefined();
  });

  it("a new world's lobby characters survive a save as they are", () => {
    const rig = createRig(3);
    const back = roundTrip(rig.state);
    expect(Object.keys(back.plays)).toEqual(["p0", "p1", "p2"]);
    expect(back.plays.p1?.c).toBe("c2");
    expect(back.plays.p1?.fresh).toBeUndefined();
  });
});

describe("fromSave checks everything (an imported file can be edited)", () => {
  const base = json(saves.toSave(world().state)) as Doc;
  const bad = (name: string, edit: (d: Doc) => void) => {
    it(`refuses ${name}`, () => {
      const d = json(base);
      edit(d);
      expect(() => saves.fromSave(d, CTX)).toThrow();
    });
  };
  it("accepts the unedited world", () => {
    expect(() => saves.fromSave(json(base), CTX)).not.toThrow();
  });
  bad("another generator", (d) => {
    d.gen = 2;
  });
  bad("a side that is not a multiple of 16", (d) => {
    d.settings.side = 100;
  });
  bad("a side past 65,536", (d) => {
    d.settings.side = 131_072;
  });
  bad("an unknown day length", (d) => {
    d.settings.dayMinutes = 7;
  });
  bad("five seats", (d) => {
    d.seats = ["a", "b", "c", "d", "e"];
  });
  bad("a seat with no player record", (d) => {
    delete d.players.p1;
  });
  bad("a player record with no seat", (d) => {
    d.players.zz = d.players.p0;
  });
  bad("a short inventory", (d) => {
    d.players.p0.inv.pop();
  });
  bad("an unknown item", (d) => {
    d.players.p0.inv[0] = { item: "toString", n: 1 };
  });
  bad("a stack over the stack size", (d) => {
    d.players.p0.inv[0] = { item: "plank", n: 21 };
  });
  bad("an empty stack", (d) => {
    d.players.p0.inv[0] = { item: "plank", n: 0 };
  });
  bad("a position outside the map", (d) => {
    d.players.p0.x = 5000;
  });
  bad("a position that is not a number", (d) => {
    d.players.p0.y = null;
  });
  bad("an unknown recipe in the queue", (d) => {
    d.players.p1.craft = [{ recipe: "toString", n: 1, left: 1, held: [0] }];
  });
  bad("a craft group with the wrong held list", (d) => {
    d.players.p1.craft = [{ recipe: "plank", n: 1, left: 1, held: [0, 0] }];
  });
  bad("a chunk outside the map", (d) => {
    d.chunks["99,99"] = {};
  });
  bad("a chunk key that is not a pair", (d) => {
    d.chunks.nope = {};
  });
  bad("a building without its state record", (d) => {
    const chunk = chunkWith(d, "belt");
    delete chunk.belt[Object.keys(chunk.belt)[0] as string];
  });
  bad("a state record without its building", (d) => {
    chunkWith(d, "chest").chest["0"] = [null, null, null];
  });
  bad("a building that sits at another index", (d) => {
    const chunk = chunkWith(d, "b");
    const k = Object.keys(chunk.b)[0] as string;
    chunk.b[k].x += 1;
  });
  bad("a belt with too many items", (d) => {
    const chunk = chunkWith(d, "belt");
    const k = Object.keys(chunk.belt)[0] as string;
    chunk.belt[k].q = Array.from({ length: 5 }, () => ["coal", 1]);
  });
  bad("ore taken beyond a tile's ore", (d) => {
    chunkWith(d, "taken").taken["0"] = 99_999;
  });
  bad("an unknown phase", (d) => {
    d.phase = "lunch";
  });
  bad("money below zero", (d) => {
    d.money = -1;
  });
  bad("money that is not whole", (d) => {
    d.money = 1.5;
  });
  bad("a day clock past the day", (d) => {
    d.dayTick = dayTicks(d.settings.dayMinutes) + 1;
  });
  bad("samples whose money list is not one per minute", (d) => {
    d.samples.minute = 3;
  });
  bad("samples of a player with no name", (d) => {
    d.samples.cur.ghost = { act: 0, walk: 0 };
  });
  bad("a name that is too long", (d) => {
    d.names.p0 = "x".repeat(33);
  });
  bad("a name key that poisons objects", (d) => {
    d.names = JSON.parse('{"__proto__":"x","p0":"a","p1":"b"}');
  });
  bad("a vote of someone who is not seated", (d) => {
    d.votes = ["p9"];
  });
  bad("a seat that plays nothing", (d) => {
    delete d.plays.p0;
  });
  bad("a character whose key is not its id", (d) => {
    d.characters.c9 = d.characters.c1;
  });
  bad("one character played twice", (d) => {
    d.plays.p1.c = d.plays.p0.c;
  });
  bad("a character id that is not an id", (d) => {
    d.characters.c3.id = "<script>";
    d.characters["<script>"] = d.characters.c3;
    delete d.characters.c3;
  });
  bad("a next character number at or below an existing one", (d) => {
    d.nextChar = 1;
  });
  bad("a device that is not a plain id", (d) => {
    d.plays.p0.device = "<b>";
  });
  bad("a pick of a character that is not there", (d) => {
    d.picks.p9 = { c: "c77", device: "" };
  });
  bad("more picks than the room keeps", (d) => {
    for (let i = 0; i < TUNING.picksMax + 1; i++) d.picks[`j${i}`] = { c: null, device: "" };
  });
  bad("a bot with a bad id", (d) => {
    d.bots = { evil: {} };
  });
  bad("a cheat rate out of range", (d) => {
    d.rate = 99;
  });
});

describe("loadSave: the fences of the envelope", () => {
  // The envelope as plain JSON that a test may edit by hand.
  const envelope = (): Doc => json(buildD4());

  it("loads, and recomputes the list columns from the state, never from the file", () => {
    const e = envelope();
    e.meta = { day: 99, money: 12345, players: [] };
    const loaded = loadSave(saveGame, e);
    expect(loaded.ok).toBe(true);
    if (!loaded.ok) return;
    expect(loaded.meta).toEqual({
      day: 4,
      money: 0,
      players: [
        { id: "p0", name: "Bo", device: DEVICE_A },
        { id: "p1", name: "Cy" },
      ],
    });
  });

  it("a newer game version is refused with the d23 text, an ended world on Continue", () => {
    const newer = envelope();
    newer.gameVersion = 16;
    expect(loadSave(saveGame, newer)).toMatchObject({
      ok: false,
      message: "This world was saved by a newer version",
    });
    const ended = envelope();
    ended.ended = true;
    expect(loadSave(saveGame, ended, { refuseEnded: true })).toMatchObject({
      ok: false,
      code: "ended",
    });
    expect(loadSave(saveGame, ended).ok).toBe(true);
  });

  it("a generator this build cannot generate is incompatible, never loaded with other terrain", () => {
    const e = envelope();
    e.generatorVersion = GENERATOR_VERSION + 1;
    expect(loadSave(saveGame, e)).toMatchObject({ ok: false, code: "incompatible" });
    expect(saves.supportsGenerator?.(GENERATOR_VERSION)).toBe(true);
    expect(saves.supportsGenerator?.(GENERATOR_VERSION - 1)).toBe(false);
  });

  it("a bad data shape is incompatible with this game version (d22)", () => {
    const e = envelope();
    e.data.players.p0.inv = [];
    expect(loadSave(saveGame, e)).toMatchObject({
      ok: false,
      message: "This save is incompatible with this game version",
    });
  });

  it("a world over the size limit is refused as incompatible (d143)", () => {
    const e = envelope();
    const loaded = loadSave(saveGame, e);
    if (!loaded.ok) throw new Error("the fixture loads");
    setWorldLimit(bound(loaded.state, loaded.state.seats) - 1);
    expect(loadSave(saveGame, e)).toMatchObject({ ok: false, code: "incompatible" });
  });
});

describe("meta and the units (d148)", () => {
  it("the list columns: day, money and who played, as the state holds them", () => {
    const rig = world();
    rig.state.money = 1_234_500;
    expect(saves.meta(rig.state)).toEqual({
      day: 2,
      money: 1_234_500,
      players: [
        { id: "p0", name: "p0" },
        { id: "p1", name: "p1" },
      ],
    });
    rig.state.plays.p0 = { c: "c1", name: "p0", device: DEVICE_A };
    expect(saves.meta(rig.state).players[0]).toEqual({ id: "p0", name: "p0", device: DEVICE_A });
  });

  it("one plank sold by hand: the same integer everywhere, from the snapshot to the restored world", () => {
    const rig = createRig(2, { seed: 5, config: { dayMinutes: 10 } });
    rig.give(0, "plank", 1);
    rig.act(0, { type: "sell", slot: 0 });
    expect(rig.state.money).toBe(200);
    rig.run(1800); // a minute folds
    const point = rig.state.samples.money.at(-1);
    rig.state.quota = 100; // met: the day ends in the shift
    rig.state.dayTick = dayTicks(10) - 1;
    rig.step();
    expect(rig.state.phase).toBe("shift");
    const report = reportOf(rig.state);
    const envelope = createEnvelope(saveGame, {
      worldId: "00000000-0000-4000-8000-000000000001",
      name: "Units",
      createdAt: 1,
      savedAt: 2,
      kind: "dayEnd",
      ended: false,
      revision: 1,
      generatorVersion: GENERATOR_VERSION,
      run: { rng: 1, tick: rig.tick, round: 1, acts: {} },
      state: rig.state,
    });
    // Export, then import: the file's text, parsed again.
    const imported = loadSave(saveGame, JSON.parse(JSON.stringify(envelope)));
    expect(imported.ok).toBe(true);
    if (!imported.ok) return;
    const seen = [
      snapshotOf(rig.state).money,
      point,
      report.money.at(-1),
      (envelope.data as { money: number }).money,
      envelope.meta.money,
      JSON.parse(JSON.stringify(envelope)).meta.money,
      imported.meta.money,
      imported.state.money,
    ];
    expect(seen).toEqual(seen.map(() => 200));
    expect(report.startMoney + 0).toBe(0);
  });
});

describe("checkKept (spec Security)", () => {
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
  it("refuses a report bigger than the world limit and more than 1,000 keys", () => {
    const big = { ...report(2), rows: Array.from({ length: 256 }, () => report(2).rows[0]) };
    setWorldLimit(JSON.stringify(big).length - 1);
    expect(check({ "day:2": big })).toBe(false);
    setWorldLimit(null);
    const many = Object.fromEntries(
      Array.from({ length: 1001 }, (_, i) => [`day:${i + 1}`, report(i + 1)]),
    );
    expect(check(many)).toBe(false);
  });
  it("loadSave runs it against the state's day", () => {
    const e: Doc = json(buildD4());
    expect(loadSave(saveGame, e).ok).toBe(true);
    e.kept["day:4"] = { ...e.kept["day:3"], id: 4, day: 4 };
    expect(loadSave(saveGame, e)).toMatchObject({ ok: false, code: "invalid" });
  });
});

describe("rejoin (same-room recovery and Continue)", () => {
  const ctx = (state: State) => ({
    tick: 1,
    random: createRandom(1),
    seats: state.seats,
    emit: (_e: Event) => {},
    owner: state.seats[0] ?? null,
    keep: () => {},
  });
  /** A saved world: three seated players, p2 with a gear, and p0 and p1 busy. */
  function saved(): State {
    const rig = createRig(3, { seed: 31 });
    rig.give(2, "gear", 4);
    rig.place(2, 70, 60);
    return saves.fromSave(json(saves.toSave(rig.state)), CTX);
  }
  /** The room as the checkpoint has it: the saved world a little later, same lineage. */
  const later = (s: State): State => {
    const c = json(s);
    delete c.waiting;
    return c;
  };
  const rejoin = (s: State, c: State, mode: "recover" | "continue" = "recover") =>
    saves.rejoin?.(s, c, { ...CTX, mode }) as { state: State; refused: string[] };

  it("a seat keeps its character; the place and the items come from the save", () => {
    const s = saved();
    const c = later(s);
    // The checkpoint is ahead: p2 moved and lost the gear after the save.
    const p2 = c.players.p2;
    if (p2) {
      p2.x = 10;
      p2.inv[0] = null;
    }
    const { state, refused } = rejoin(s, c);
    expect(refused).toEqual([]);
    expect(state.players.p2).toMatchObject({ x: 70, y: 60 });
    expect(state.players.p2?.inv[0]).toEqual({ item: "gear", n: 4 });
    expect(state.seats).toEqual(["p0", "p1", "p2"]);
    expect(state.waiting).toBeUndefined();
  });

  it("the owner's reassignment after the save wins", () => {
    const s = saved();
    const c = later(s);
    c.plays.p0 = { c: "c3", name: "p2", device: "" };
    c.plays.p2 = { c: "c1", name: "p0", device: "" };
    const { state } = rejoin(s, c);
    expect(state.plays.p0?.c).toBe("c3");
    expect(state.players.p0?.inv[0]).toEqual({ item: "gear", n: 4 });
    expect(state.plays.p2?.c).toBe("c1");
    expect(state.players.p2?.inv[0]).toBeNull();
    expect(state.players.p0).toMatchObject({ x: 70, y: 60 });
  });

  it("a guest admitted after the save gets a fresh character next to the pit", () => {
    const s = saved();
    const c = later(s);
    joinPlayer(c, { id: "p3", name: "Dana" }, ctx(c));
    expect(c.plays.p3?.c).toBe("c4");
    const { state, refused } = rejoin(s, c);
    expect(refused).toEqual([]);
    expect(state.seats).toEqual(["p0", "p1", "p2", "p3"]);
    expect(state.plays.p3).toEqual({ c: "c4", name: "Dana", device: "" });
    expect(state.players.p3?.inv.every((x) => x === null)).toBe(true);
    expect(state.nextChar).toBe(5);
    expect(state.names.p3).toBe("Dana");
    expect(state.samples.cur.p3).toEqual({ act: 0, walk: 0 });
  });

  it("worldFull refusing the new character puts the seat back to pending", () => {
    const s = saved();
    const c = later(s);
    joinPlayer(c, { id: "p3", name: "Dana" }, ctx(c));
    setWorldLimit(bound(s, s.seats));
    const { state, refused } = rejoin(s, c);
    expect(refused).toEqual(["p3"]);
    expect(state.seats).toEqual(["p0", "p1", "p2"]);
    expect(state.plays.p3).toBeUndefined();
    expect(bound(state, state.seats)).toBeLessThanOrEqual(worldLimit());
  });

  it("a seat that left after the save: its character is unassigned with its items", () => {
    const s = saved();
    const c = later(s);
    leavePlayer(c, "p2", ctx(c));
    const { state } = rejoin(s, c);
    expect(state.seats).toEqual(["p0", "p1"]);
    expect(state.players.p2).toBeUndefined();
    expect(state.characters.c3?.inv[0]).toEqual({ item: "gear", n: 4 });
    expect(state.characters.c3).toMatchObject({ x: 70, y: 60 });
  });

  it("a character made after the save with no seat now is dropped", () => {
    const s = saved();
    const c = later(s);
    joinPlayer(c, { id: "p3", name: "Dana" }, ctx(c));
    leavePlayer(c, "p3", ctx(c));
    expect(c.characters.c4).toBeDefined();
    const { state } = rejoin(s, c);
    expect(state.characters.c4).toBeUndefined();
    expect(state.seats).toEqual(["p0", "p1", "p2"]);
  });

  it("a pending joiner's pick is kept, one for a character that is gone is not", () => {
    const s = saved();
    const c = later(s);
    leavePlayer(c, "p2", ctx(c));
    c.picks.q1 = { c: "c3", device: DEVICE_A };
    c.picks.q2 = { c: "c9", device: "" };
    c.picks.q3 = { c: null, device: "" };
    const { state } = rejoin(s, c);
    expect(Object.keys(state.picks)).toEqual(["q1", "q3"]);
  });

  it("Continue: a new room with other seat ids; a seat picks a saved character, another a new one", () => {
    const s = saved();
    const config = {
      seed: 99,
      side: 128,
      dayMinutes: 10,
      picks: { a: { c: "c3", device: DEVICE_A } },
    };
    const lobby = setupRound({
      players: [
        { id: "a", name: "Ann" },
        { id: "b", name: "Bob" },
      ],
      config,
      random: createRandom(1),
      round: 1,
    });
    expect(lobby.plays.a?.c).toBe("c3");
    // The lobby's own new character: its id is one the save has, so it is marked fresh.
    expect(lobby.plays.b).toMatchObject({ c: "c2", fresh: true });
    const { state, refused } = rejoin(s, lobby, "continue");
    expect(refused).toEqual([]);
    expect(state.seats).toEqual(["a", "b"]);
    // The saved world, with a playing the character that held the gear.
    expect(state.plays.a).toEqual({ c: "c3", name: "p2", device: DEVICE_A });
    expect(state.players.a?.inv[0]).toEqual({ item: "gear", n: 4 });
    // b got a real id above every saved one, not the lobby's "c2" (a saved character).
    expect(state.plays.b?.c).toBe(`c${s.nextChar}`);
    expect(state.plays.b?.fresh).toBeUndefined();
    expect(state.names).toMatchObject({ a: "Ann", b: "Bob" });
    // The old players' characters wait, unassigned, with their items.
    expect(Object.keys(state.characters).sort()).toEqual(["c1", "c2"]);
    // The rest is the saved world; a day in progress waits for "Go on".
    expect(state.seed).toBe(s.seed);
    expect(state.day).toBe(s.day);
    expect(state.waiting).toBe(true);
    // The old seat ids' names are gone, nothing of today's graph reads them.
    expect(state.names.p0).toBeUndefined();
    expect(state.voters).toBe(2);
  });

  it("Continue: the same character picked twice plays once, the second seat gets a new one", () => {
    const s = saved();
    const lobby = setupRound({
      players: [
        { id: "a", name: "Ann" },
        { id: "b", name: "Bob" },
      ],
      config: {
        seed: 99,
        picks: { a: { c: "c3", device: "" }, b: { c: "c3", device: "" } },
      },
      random: createRandom(1),
      round: 1,
    });
    const { state } = rejoin(s, lobby, "continue");
    expect(state.plays.a?.c).toBe("c3");
    expect(state.plays.b?.c).toBe(`c${s.nextChar}`);
  });

  it("Continue at the very same tick as the room's state still continues: the slip stays", () => {
    const s = saved();
    expect(s.waiting).toBe(true);
    // The room's state is the save itself: same seed, day, nextId and nextChar, the same seats.
    const room = json(s);
    const same = rejoin(s, room, "continue");
    expect(same.state.waiting).toBe(true);
    // A lobby-made room with the same counters: the lobby's fresh seat gets a real new id, and
    // the owner's picks of the room do not carry over.
    room.picks.q1 = { c: "c1", device: "" };
    room.plays.p1 = { c: "c1", name: "p1", device: "", fresh: true };
    const { state } = rejoin(s, room, "continue");
    expect(state.waiting).toBe(true);
    expect(state.picks).toEqual({});
    expect(state.plays.p1?.c).toBe(`c${s.nextChar}`);
    expect(state.plays.p1?.fresh).toBeUndefined();
    // The same two inputs as a recovery: the slip is down and the pick stays.
    const back = rejoin(s, room, "recover");
    expect(back.state.waiting).toBeUndefined();
  });

  it("recover where the save and the checkpoint differ still recovers", () => {
    const s = saved();
    const c = later(s);
    // A checkpoint of another world: other seed, a later day and counters.
    c.seed = s.seed + 1;
    c.day = s.day + 3;
    c.nextId = s.nextId + 10;
    c.nextChar = s.nextChar + 2;
    const { state } = rejoin(s, c, "recover");
    expect(state.waiting).toBeUndefined();
    expect(state.seed).toBe(s.seed);
    expect(state.nextChar).toBe(s.nextChar + 2);
    // And a checkpoint behind the save (day and counters lower): still a recovery.
    const behind = later(s);
    behind.day = Math.max(1, s.day - 1);
    behind.nextId = Math.max(1, s.nextId - 1);
    behind.nextChar = 1;
    const out = rejoin(s, behind, "recover").state;
    expect(out.waiting).toBeUndefined();
    expect(out.seats).toEqual(["p0", "p1", "p2"]);
    expect(out.plays.p2?.c).toBe("c3");
  });

  it("the result always fits the world limit and never loses a character", () => {
    const s = saved();
    const c = later(s);
    const { state } = rejoin(s, c);
    const ids = [...Object.keys(state.characters), ...Object.values(state.plays).map((p) => p.c)];
    expect(ids.sort()).toEqual(["c1", "c2", "c3"]);
    expect(bound(state, state.seats)).toBeLessThanOrEqual(worldLimit());
    // And it is a state that saves and loads again.
    expect(() => roundTrip(state)).not.toThrow();
  });
});

describe("save, load and run on equals a run that never saved (runtime-study, save-resume drift)", () => {
  const controlsAt = (t: number, seat: number): Controls => ({
    x: ((t * (seat + 3)) % 17) / 8 - 1,
    y: ((t * (seat + 5)) % 13) / 8 - 0.75,
  });
  function run(
    state: State,
    random: ReturnType<typeof createRandom>,
    scratch = newScratch(),
    from: number,
    n: number,
  ) {
    for (let t = from + 1; t <= from + n; t++) {
      const inputs = state.seats.map((id, seat) => ({
        player: id,
        seat,
        controls: controlsAt(t, seat),
        fresh: true,
        shots: [],
        connected: true,
      }));
      game.tick(state, scratch, inputs, {
        tick: t,
        random,
        seats: state.seats,
        emit: () => {},
        owner: state.seats[0] ?? null,
        keep: () => {},
      });
    }
  }

  it("a save in the middle of a day, loaded, runs on to the same state (random draws included)", () => {
    const rig = world();
    // A tree in work, so the dice roll too.
    const tree = rig.find((t) => t.tree);
    if (tree) {
      rig.place(1, tree.x + 0.5 - 1, tree.y + 0.5);
      rig.act(1, { type: "work", x: tree.x, y: tree.y });
    }
    const start = json(rig.state);
    // Run A never saves.
    const a = json(start);
    const randomA = createRandom(555);
    run(a, randomA, newScratch(), 5000, 600);
    // Run B saves after 250 ticks, as another page would load it, and goes on with the same dice.
    const b = json(start);
    const randomB = createRandom(555);
    const scratch = newScratch();
    run(b, randomB, scratch, 5000, 250);
    const saved = saves.fromSave(json(saves.toSave(b)), CTX);
    const resumed = saves.rejoin?.(saved, b, { ...CTX, mode: "recover" })?.state as State;
    expect(resumed.waiting).toBeUndefined();
    run(resumed, createRandom(randomB.state), newScratch(), 5250, 350);
    // Equal as values (the order of keys is nothing the rules read); `fresh` is the room's, not the world's.
    const expected = json(a);
    for (const play of Object.values(expected.plays)) delete play.fresh;
    expect(json(resumed)).toEqual(expected);
  });

  it("a Continue room starts waiting; after Go on it runs the same as the saved world would", () => {
    const rig = world();
    const s = saves.fromSave(json(saves.toSave(rig.state)), CTX);
    expect(s.waiting).toBe(true);
    const before = JSON.stringify(s);
    run(s, createRandom(1), newScratch(), 100, 50);
    expect(JSON.stringify(s)).toBe(before); // waiting: nothing moved
  });
});

describe("churn at the limit (d143)", () => {
  it("a save at the limit loads, resumes and still fits every cap", () => {
    const loaded = loadSave(saveGame, json(buildD4AtLimit()));
    expect(loaded.ok).toBe(true);
    if (!loaded.ok) return;
    const b = bound(loaded.state, loaded.state.seats);
    expect(b).toBeLessThanOrEqual(worldLimit());
    expect(b).toBeGreaterThan(worldLimit() - 175);
    expect(b + OVERHEAD_MAX + WRAPPER_RESERVE).toBeLessThanOrEqual(MESSAGE_CAP);
  });

  it("30 devices join and leave in one day with 32-character names: each passes or stays pending", () => {
    const loaded = loadSave(saveGame, json(buildD4AtLimit()));
    if (!loaded.ok) throw new Error("fixture");
    const state = loaded.state;
    delete state.waiting;
    const name = "\u0001".repeat(32); // 32 characters, 192 bytes escaped
    let passed = 0;
    let waiting = 0;
    const joined: string[] = [];
    const ctx = () => ({
      tick: 1,
      random: createRandom(1),
      seats: state.seats,
      emit: (_e: Event) => {},
      owner: "p0",
      keep: () => {},
    });
    for (let i = 0; i < 30; i++) {
      const id = `d${String(i).padStart(2, "0")}`;
      // Half of them pick a new character, half an existing unassigned one.
      const free = Object.keys(state.characters);
      state.picks[id] = {
        c: i % 2 === 0 || free.length === 0 ? null : (free[0] as string),
        device: DEVICE_A,
      };
      if (state.seats.length >= TUNING.maxSeats) {
        const out = joined.shift();
        if (out) leavePlayer(state, out, ctx());
      }
      if (state.seats.length >= TUNING.maxSeats) {
        delete state.picks[id];
        continue;
      }
      const why = admitReason(state, { id, name });
      if (why === null) {
        joinPlayer(state, { id, name }, ctx());
        joined.push(id);
        passed++;
        expect(bound(state, state.seats), id).toBeLessThanOrEqual(worldLimit());
      } else {
        waiting++;
        expect(why).toBe(M.full);
        delete state.picks[id];
      }
      const message = bound(state, state.seats) + OVERHEAD_MAX + WRAPPER_RESERVE;
      expect(message).toBeLessThanOrEqual(MESSAGE_CAP);
    }
    expect(passed + waiting).toBeGreaterThan(0);
    // And the world after the churn is still a world that saves, loads and fits.
    expect(() => roundTrip(state)).not.toThrow();
  });
});

describe("the checked-in saves load in this build (matrix)", () => {
  const dir = new URL("../test/saves/", import.meta.url);
  const files = readdirSync(dir).filter((f) => f.endsWith(".json"));

  it("there is a fixture for every game version that saves can have", () => {
    const versions = new Set(
      files.map((f) => JSON.parse(readFileSync(new URL(f, dir), "utf8")).gameVersion),
    );
    expect(versions.has(game.version), `no fixture for game version ${game.version}`).toBe(true);
    expect(files).toContain("d4.json");
    expect(files).toContain("d4-at-limit.json");
  });

  for (const file of files) {
    it(`${file}: loads, recomputes its columns, resumes and runs on`, () => {
      const envelope = JSON.parse(readFileSync(new URL(file, dir), "utf8"));
      const loaded = loadSave(saveGame, envelope);
      expect(loaded.ok, JSON.stringify(loaded)).toBe(true);
      if (!loaded.ok) return;
      expect(loaded.meta).toEqual(envelope.meta);
      expect(bound(loaded.state, loaded.state.seats)).toBeLessThanOrEqual(worldLimit());
      // The same-room path: seats as they are, and the day goes on.
      const room = json({ ...loaded.state, waiting: undefined });
      const resumed = saves.rejoin?.(loaded.state, room, { ...CTX, mode: "recover" });
      expect(resumed?.refused).toEqual([]);
      const state = resumed?.state as State;
      const scratch = newScratch();
      const random = createRandom(envelope.run.rng);
      for (let t = 1; t <= 60; t++) {
        game.tick(
          state,
          scratch,
          state.seats.map((player, seat) => ({
            player,
            seat,
            controls: { x: 0, y: 0 },
            fresh: false,
            shots: [],
            connected: true,
          })),
          {
            tick: envelope.run.tick + t,
            random,
            seats: state.seats,
            emit: () => {},
            owner: null,
            keep: () => {},
          },
        );
      }
      expect(state.day).toBe(envelope.meta.day);
    });
  }

  it("d4-at-limit.json has a bound within 175 bytes of the limit", () => {
    const loaded = loadSave(
      saveGame,
      JSON.parse(readFileSync(new URL("d4-at-limit.json", dir), "utf8")),
    );
    if (!loaded.ok) throw new Error("does not load");
    const b = bound(loaded.state, loaded.state.seats);
    expect(worldLimit() - b).toBeGreaterThanOrEqual(0);
    expect(worldLimit() - b).toBeLessThan(175);
  });

  it("d4.json is mid-day in day 4 with three kept days, a job, a craft and a free character", () => {
    const loaded = loadSave(saveGame, JSON.parse(readFileSync(new URL("d4.json", dir), "utf8")));
    if (!loaded.ok) throw new Error("does not load");
    const s = loaded.state;
    expect(s.day).toBe(4);
    expect(s.phase).toBe("day");
    expect(s.players.p0?.job).not.toBeNull();
    expect(s.players.p1?.craft.length).toBeGreaterThan(0);
    expect(Object.keys(s.characters)).toEqual(["c3"]);
    expect(Object.keys(loaded.envelope.kept ?? {})).toEqual(["day:1", "day:2", "day:3"]);
  });
});
