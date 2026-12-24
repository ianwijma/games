// @vitest-environment node
/// <reference types="node" />
/**
 * 2B lifecycle against the REAL real-time session (`createRealtimeTable`: real relay hub, real
 * session, in-process simulation on a fake clock), the real world wiring GameShell uses
 * (`createWorldWiring`, `finalize*`), the real world controller and the real save store on
 * fake-indexeddb. Player 0 is the owner's page; a reload makes a new page with a new wiring.
 *
 * I1: a stored row is never replaced by another run's state or by an older state of its own run.
 * I2: while a run plays on the owner's page, a day end either writes that run's state or the page
 *     tells the owner why not (save error, notice, fenced).
 */
import "fake-indexeddb/auto";
import { createEnvelope, GameError, type SaveEnvelope } from "@games/game";
import {
  defineRealtimeGame,
  type RealtimeCapture,
  type RealtimeSessionOptions,
} from "@games/realtime";
import { createRealtimeTable, type RealtimeTable } from "@games/realtime/testing";
import { IDBFactory } from "fake-indexeddb";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { leaveLabel } from "./RealtimePlay";
import { type MarkStorage, worldKey } from "./room-mark";
import { type AnySaveGame, createSaveStore, type SaveStore, type WorldWriter } from "./save-store";
import { createFakeLocks, REAL_RELOAD_ORDER } from "./save-test-util";
import {
  MISSING_WORLD_NOTICE,
  type RecoveryOptions,
  type WorldController,
} from "./world-controller";
import { startContinue, startNewWorld, type WorldStart } from "./world-ops";
import {
  createWorldWiring,
  finalizeBackToLobby,
  finalizeLeave,
  finalizeMove,
  type WiringSession,
  type WorldWiring,
} from "./world-wiring";

// -- a tiny real-time game with saves: `note` is the world lineage, `ticks` its progress -------

interface LifeState {
  ticks: number;
  /** Which world the round plays: a fresh Start makes a new one, a Start from a save keeps its. */
  note: string;
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

/** The next this many `toSave` calls throw (the game's own code failed). */
let toSaveThrows = 0;

const lifeGame = defineRealtimeGame<
  LifeState,
  { dx: number },
  { type: "noop" },
  Record<string, never>,
  { t: number },
  string
>({
  id: "life",
  version: 1,
  minPlayers: 2,
  maxPlayers: 4,
  defaultConfig: {},
  owner: "fixed",
  ownerWaitMs: () => 20_000,
  neutralControls: { dx: 0 },
  parseControls: () => ({ dx: 0 }),
  parseAction(raw) {
    if ((raw as { type?: string })?.type === "noop") return { type: "noop" };
    throw new GameError("bad action");
  },
  setup: ({ round }) => ({ ticks: 0, note: `L${round}` }),
  createScratch: () => null,
  tick(state) {
    state.ticks++;
  },
  action() {},
  playerGone() {},
  result: () => null,
  snapshot: (state) => ({ t: state.ticks }),
  applyEvent() {},
  saves: {
    toSave: (s) => {
      if (toSaveThrows > 0) {
        toSaveThrows--;
        throw new Error("toSave failed");
      }
      return { ticks: s.ticks, note: s.note };
    },
    fromSave(data) {
      if (!isRecord(data) || typeof data.ticks !== "number" || typeof data.note !== "string") {
        throw new Error("bad save");
      }
      return { ticks: data.ticks, note: data.note };
    },
    meta: (s) => ({ day: s.ticks, money: 0, players: [] }),
    checkKept: () => true,
  },
});
const saveGame = lifeGame as unknown as AnySaveGame;
type Table = RealtimeTable<
  LifeState,
  { dx: number },
  { type: "noop" },
  Record<string, never>,
  { t: number },
  string
>;

// -- the browser of the owner: its save store (every written row logged) and local storage -----

interface Written {
  worldId: string;
  revision: number;
  note: string;
  ticks: number;
}
let writes: Written[];
let store: SaveStore;
/** `open` of a world made for a run ("w-new-*"): passes, fails, or waits for `release`. */
let gate: { mode: "pass" | "fail" | "hold"; waiting: (() => void)[] };
let marks: MarkStorage & { map: Map<string, string> };
let newIds: number;
/** Recovery copies and autosave for the pages of this test (2C); null: off. */
let recoveryOn: RecoveryOptions | null;
/** Recovery copies written, in order. */
let copies: number[];

function memoryMarks(): MarkStorage & { map: Map<string, string> } {
  const map = new Map<string, string>();
  return {
    map,
    set: (k, v) => void map.set(k, v),
    remove: (k) => void map.delete(k),
    get: (k) => map.get(k) ?? null,
    keys: () => [...map.keys()],
  };
}

function loggedStore(inner: SaveStore): SaveStore {
  const into = writes;
  const wrap = (writer: WorldWriter): WorldWriter => {
    const log = async (
      envelope: SaveEnvelope,
      result: Promise<Awaited<ReturnType<WorldWriter["save"]>>>,
    ) => {
      const r = await result;
      // A world nobody played in has no lineage to follow yet.
      if (r.status === "written" && r.revision === envelope.revision && !envelope.unplayed) {
        const data = envelope.data as { ticks: number; note: string };
        into.push({
          worldId: writer.worldId,
          revision: envelope.revision,
          note: data.note,
          ticks: data.ticks,
        });
      }
      return r;
    };
    return {
      get gameId() {
        return writer.gameId;
      },
      get worldId() {
        return writer.worldId;
      },
      get gen() {
        return writer.gen;
      },
      get fenced() {
        return writer.fenced;
      },
      get lockLost() {
        return writer.lockLost;
      },
      nextRevision: () => writer.nextRevision(),
      currentRevision: () => writer.currentRevision(),
      saveRecovery: async (envelope, copyOptions) => {
        const r = await writer.saveRecovery(envelope, copyOptions);
        if (r.status === "written") copies.push((envelope.data as { ticks: number }).ticks);
        return r;
      },
      save: (envelope, o) => log(envelope, writer.save(envelope, o)),
      retry: () => {
        const failed = writer.failedCapture();
        const result = writer.retry();
        return failed ? log(failed, result) : result;
      },
      failedCapture: () => writer.failedCapture(),
      markEnded: (expected) => writer.markEnded(expected),
      settled: () => writer.settled(),
      discard: () => writer.discard(),
      release: () => writer.release(),
    };
  };
  return {
    ...inner,
    async open(game, worldId, o) {
      if (worldId.startsWith("w-new")) {
        if (gate.mode === "fail") throw new Error("quota");
        if (gate.mode === "hold") await new Promise<void>((r) => gate.waiting.push(r));
      }
      const opened = await inner.open(game, worldId, o);
      return opened.ok ? { ...opened, writer: wrap(opened.writer) } : opened;
    },
  };
}

// -- the owner's page: one wiring per page load, wired as GameShell wires it -------------------

let t: Table;
/** The current page of player 0. */
let page: WorldWiring;
/** The page a new session of player 0 is made with: set before `reload`. */
let nextOp: WorldStart | null;
/** Events of the owner's page in order (for the fake-session order check). */
let events: string[];

const owner = () => t.sessions[0] as unknown as WiringSession & Table["sessions"][number];
const code = () => owner().getSnapshot().code as string;

/** RoomMark: the room's world key follows the controller's `boundWorldId`. */
function followKey(controller: WorldController) {
  const sync = () => {
    if (!t) return; // the test is over
    const c = owner().getSnapshot().code;
    if (c === null || page?.controller !== controller) return;
    const id = controller.boundWorldId;
    if (id === null) marks.remove(worldKey(lifeGame.id, c));
    else marks.set(worldKey(lifeGame.id, c), id);
  };
  controller.subscribe(sync);
  queueMicrotask(sync);
}

function makePage(): Partial<RealtimeSessionOptions> {
  let mine: WiringSession | null = null;
  const wiring = createWorldWiring({
    saveGame,
    store,
    session: () => {
      mine ??= (t?.sessions[0] as unknown as WiringSession | undefined) ?? null;
      return mine;
    },
    runName: "Ann",
    worldOp: nextOp,
    marks,
    newWorldId: () => `w-new-${++newIds}`,
    leave: async () => {
      await drive(owner().leaveConfirmed());
    },
    onController: (controller) => {
      events.push("controller");
      followKey(controller);
    },
    // A live second tab never lets go of the lock: the recovery steals it after this wait.
    lockWaitMs: 30,
    ...(recoveryOn && { recovery: recoveryOn }),
  });
  page = wiring;
  nextOp = null;
  const { restore } = wiring.sessionOptions;
  return {
    ...wiring.sessionOptions,
    restore: {
      load() {
        const snap = mine?.getSnapshot() ?? t?.sessions[0]?.getSnapshot();
        events.push(`load:phase=${snap?.phase ?? null}`);
        return restore?.load() ?? null;
      },
      loadForStart: () => restore?.loadForStart?.() ?? null,
    },
  };
}

/** Runs fake time and real time (IndexedDB, the controller's timers) until `pending` settles. */
async function drive<T>(pending: Promise<T>, maxSteps = 600): Promise<T> {
  let done = false;
  pending.then(
    () => {
      done = true;
    },
    () => {
      done = true;
    },
  );
  for (let i = 0; i < maxSteps && !done; i++) await step();
  if (!done) throw new Error("did not settle");
  return pending;
}
async function step(ms = 10) {
  await t.advance(ms);
  await new Promise((r) => setTimeout(r, 1));
}
async function idle(n = 30) {
  for (let i = 0; i < n; i++) await step();
}

const controller = () => {
  const c = page.controller;
  if (!c) throw new Error("the owner's page has no world controller");
  return c;
};
const host = () => t.hostGame() as NonNullable<ReturnType<Table["hostGame"]>>;

/** The page is the owner's page of a room made from `op` (New world, Continue). */
async function openRoom(op: WorldStart) {
  nextOp = op;
  t = (await createRealtimeTable(lifeGame, {
    players: 2,
    seed: 5,
    sessionOptions: (i) => (i === 0 ? makePage() : {}),
  })) as Table;
  page.start();
  controller().roomCreated(op.sizeBytes);
  await idle(5);
}
async function newWorld() {
  const outcome = await startNewWorld(store, saveGame, "Ann's world", {
    newWorldId: () => "w-first",
  });
  if (!outcome.ok) throw new Error(outcome.message);
  await openRoom(outcome.start);
}
async function continueWorld(worldId: string) {
  const outcome = await startContinue(store, saveGame, worldId);
  if (!outcome.ok) throw new Error(outcome.message);
  await openRoom(outcome.start);
}
async function seedRow(worldId: string, ticks: number, note: string) {
  const opened = await store.open(saveGame, worldId, { steal: true });
  if (!opened.ok) throw new Error(opened.message);
  await opened.writer.save(
    createEnvelope(saveGame, {
      worldId,
      name: "Old world",
      createdAt: 1,
      savedAt: 2,
      kind: "dayEnd",
      ended: false,
      revision: opened.writer.nextRevision(),
      run: { round: 1, tick: ticks, rng: 1, acts: {}, deadlines: {} } as never,
      state: { ticks, note },
    }),
  );
  opened.writer.release();
}
async function start() {
  await drive(t.start());
  await idle(5);
}
async function backToLobby() {
  await drive(finalizeBackToLobby(controller(), () => owner().backToLobby()));
  await idle(5);
}
async function dayEnd() {
  await drive(controller().saveDayEnd());
  await idle(5);
}
/** The page reloads: the old page goes (as GameShell's cleanup), a new page resumes the seat. */
async function reload() {
  const old = page;
  owner().destroy();
  old.dispose();
  await drive(t.reload(0));
  await idle(40);
}

/**
 * Steps (play goes on, so each copy sees a new tick) until a recovery copy past the first
 * `written` lands. The copies run on real timers and real IndexedDB work: the end is the copy
 * landing, not a number of steps. The deadline only guards against a hang.
 */
async function untilCopy(written: number) {
  const giveUp = Date.now() + 20_000;
  while (copies.length <= written && Date.now() < giveUp) await step();
}

const TOLD = (c: WorldController | null) => {
  const s = c?.getState();
  return s !== undefined && (s.error !== null || s.notice !== null || s.fenced);
};

/** I1: per world, in write order: one lineage, rising revisions, ticks that never go back. */
function expectI1() {
  const byWorld = new Map<string, Written[]>();
  for (const w of writes) byWorld.set(w.worldId, [...(byWorld.get(w.worldId) ?? []), w]);
  for (const [worldId, rows] of byWorld) {
    const first = rows[0] as Written;
    for (const [i, row] of rows.entries()) {
      const label = `${worldId} write ${i}`;
      expect(row.note, label).toBe(first.note);
      if (i === 0) continue;
      const before = rows[i - 1] as Written;
      expect(row.revision, label).toBeGreaterThan(before.revision);
      expect(row.ticks, label).toBeGreaterThanOrEqual(before.ticks);
    }
  }
}

/** I2: a day end of the running round writes this run's state, or the owner is told. */
async function expectI2() {
  await t.ticks(20);
  const { note, tick } = { note: host().game.note, tick: host().tick };
  const count = writes.length;
  if (page.controller) await dayEnd();
  const saved = writes.slice(count).some((w) => w.note === note && w.ticks >= tick);
  expect(saved || TOLD(page.controller), `saved or told (note ${note}, tick ${tick})`).toBe(true);
}

beforeEach(() => {
  writes = [];
  gate = { mode: "pass", waiting: [] };
  marks = memoryMarks();
  newIds = 0;
  nextOp = null;
  events = [];
  toSaveThrows = 0;
  recoveryOn = null;
  copies = [];
  store = loggedStore(
    createSaveStore({
      idb: new IDBFactory(),
      locks: createFakeLocks(),
      storage: null,
      retryDelayMs: 1,
    }),
  );
});
afterEach(() => {
  page?.dispose({ immediate: true });
  for (const s of t?.sessions ?? []) s.destroy();
  // The next table's pages must never see this one's sessions.
  t = undefined as unknown as Table;
});

/** A new world playing, with one day-end save, 40 ticks on. */
async function playing() {
  await newWorld();
  await start();
  await t.ticks(30);
  await dayEnd();
  await t.ticks(40);
}

describe("real session: reload", () => {
  test("reload mid-day with the world key: the row is recovered and saving goes on", async () => {
    await playing();
    const saved = writes.at(-1) as Written;
    await reload();
    expect(controller().boundWorldId).toBe("w-first");
    expect(host().game.note).toBe(saved.note);
    await expectI2();
    expect(writes.at(-1)?.worldId).toBe("w-first");
    expectI1();
  });

  test("reload mid-day without the world key: a Recovered world, the owner is told, it saves", async () => {
    await playing();
    marks.remove(worldKey(lifeGame.id, code()));
    await reload();
    expect(page.controller, "the recovered run has a world controller").not.toBeNull();
    expect(controller().getState().notice).toBe(MISSING_WORLD_NOTICE);
    expect(controller().info.name).toBe("Recovered world");
    expect(controller().boundWorldId).toMatch(/^w-new-/);
    expect(marks.get(worldKey(lifeGame.id, code()))).toBe(controller().boundWorldId);
    await expectI2();
    expect(writes.at(-1)?.worldId).toBe(controller().boundWorldId);
    expectI1();
  });

  test("reload in the lobby of a Continue room, then Start: the round is the saved world", async () => {
    await seedRow("w-old", 50, "LS");
    await continueWorld("w-old");
    marks.set(worldKey(lifeGame.id, code()), "w-old");
    await reload();
    await start();
    expect(host().game.note).toBe("LS");
    await expectI2();
    expect(writes.at(-1)?.worldId).toBe("w-old");
    expectI1();
  });

  test("reload in the lobby of a Continue room: the save is still there for the lobby to read", async () => {
    await seedRow("w-old", 50, "LS");
    await continueWorld("w-old");
    marks.set(worldKey(lifeGame.id, code()), "w-old");
    await reload();
    expect(await page.lobbySave()).toEqual({ ticks: 50, note: "LS" });
    // Read only: the Start still loads it and saves under it.
    await start();
    expect(host().game.note).toBe("LS");
    expect(controller().boundWorldId).toBe("w-old");
  });

  test("the real session asks for the load before its phase is known (REAL_RELOAD_ORDER)", async () => {
    await playing();
    events.length = 0;
    marks.remove(worldKey(lifeGame.id, code()));
    await reload();
    expect(events.slice(0, 2)).toEqual(REAL_RELOAD_ORDER);
  });
});

describe("real session: Start", () => {
  test("Start with the save (Continue): the round is the saved world, saved under it", async () => {
    await seedRow("w-old", 50, "LS");
    await continueWorld("w-old");
    await start();
    expect(host().game.note).toBe("LS");
    expect(host().game.ticks).toBeGreaterThanOrEqual(50);
    await expectI2();
    expect(writes.at(-1)?.worldId).toBe("w-old");
    expectI1();
  });

  test("Start without the save (Back to lobby after a Continue): a new world, the old row stays", async () => {
    await seedRow("w-old", 50, "LS");
    await continueWorld("w-old");
    await start();
    await t.ticks(20);
    await backToLobby();
    const old = await store.get(lifeGame.id, "w-old");
    await start();
    expect(host().game.note).not.toBe("LS");
    expect(controller().boundWorldId).toMatch(/^w-new-/);
    await expectI2();
    expect(writes.at(-1)?.worldId).toBe(controller().boundWorldId);
    expect((await store.get(lifeGame.id, "w-old"))?.revision).toBe(old?.revision);
    expectI1();
  });

  test("New world, Back to lobby, Start: the second run gets a world of its own", async () => {
    await playing();
    await backToLobby();
    await start();
    expect(controller().boundWorldId).toMatch(/^w-new-/);
    await expectI2();
    expectI1();
  });
});

describe("real session: another world picked in the lobby", () => {
  /** Opens a stored world and puts it in the room's lobby. */
  async function pick(worldId: string) {
    const outcome = await startContinue(store, saveGame, worldId);
    if (!outcome.ok) throw new Error(outcome.message);
    const taken = page.pickWorld(outcome.start);
    await idle(5);
    return taken;
  }
  /** Whether another tab could open it: its lock is free. */
  async function free(worldId: string) {
    const opened = await store.open(saveGame, worldId);
    if (opened.ok) opened.writer.release();
    return opened.ok;
  }

  test("a saved world instead of the new one: the same room, and the round is that world", async () => {
    await seedRow("w-old", 50, "LS");
    await newWorld();
    const room = code();
    expect(await pick("w-old")).toBe(true);
    expect(code()).toBe(room);
    expect(controller().info).toMatchObject({ worldId: "w-old", name: "Old world" });
    expect(owner().getSnapshot().roomMeta).toMatchObject({ name: "Old world" });
    expect(marks.get(worldKey(lifeGame.id, room))).toBe("w-old");
    expect(await free("w-first")).toBe(true);
    await start();
    expect(host().game.note).toBe("LS");
    await expectI2();
    expect(writes.at(-1)?.worldId).toBe("w-old");
    // Nobody ever played in the other one: it left nothing behind.
    expect(await store.get(lifeGame.id, "w-first")).toBeNull();
    expectI1();
  });

  test("from one saved world to another and back: each keeps its own", async () => {
    await seedRow("w-a", 50, "LA");
    await seedRow("w-b", 90, "LB");
    await continueWorld("w-a");
    await pick("w-b");
    expect(await free("w-a")).toBe(true);
    await pick("w-a");
    await start();
    expect(host().game.note).toBe("LA");
    await expectI2();
    await backToLobby();
    // After a round too.
    await pick("w-b");
    await start();
    expect(host().game.note).toBe("LB");
    await expectI2();
    expect(new Set(writes.slice(2).map((w) => `${w.worldId} ${w.note}`))).toEqual(
      new Set(["w-a LA", "w-b LB"]),
    );
    expectI1();
  });

  test("a new world instead of a saved one: the saved one stays as it was", async () => {
    await seedRow("w-old", 50, "LS");
    await continueWorld("w-old");
    const old = await store.get(lifeGame.id, "w-old");
    const outcome = await startNewWorld(store, saveGame, "Ravenport", {
      newWorldId: () => "w-fresh",
    });
    if (!outcome.ok) throw new Error(outcome.message);
    expect(page.pickWorld(outcome.start)).toBe(true);
    await idle(5);
    expect(owner().getSnapshot().roomMeta).toEqual({ saveBytes: null, name: "Ravenport" });
    await start();
    expect(host().game.note).not.toBe("LS");
    // The first round of a new world is that world, not one more.
    expect(controller().boundWorldId).toBe("w-fresh");
    await expectI2();
    expect((await store.get(lifeGame.id, "w-old"))?.revision).toBe(old?.revision);
    expectI1();
  });

  test("Back to lobby, then on with the same world: the next round is that world, saved under it", async () => {
    await playing();
    const { note } = host().game;
    await backToLobby();
    expect(await page.keepWorld()).toMatchObject({ note });
    await start();
    expect(host().game.note).toBe(note);
    expect(controller().boundWorldId).toBe("w-first");
    await expectI2();
    expect(new Set(writes.map((w) => w.worldId))).toEqual(new Set(["w-first"]));
    expectI1();
  });

  test("Back to lobby after the end: there is nothing to go on with, and a Start is a new world", async () => {
    await playing();
    await drive(controller().saveDayEnd({ ended: true }));
    await backToLobby();
    expect(await page.keepWorld()).toBeNull();
    const old = await store.get(lifeGame.id, "w-first");
    expect(old?.ended).toBe(true);
    await start();
    expect(controller().boundWorldId).toMatch(/^w-new-/);
    await expectI2();
    expect((await store.get(lifeGame.id, "w-first"))?.revision).toBe(old?.revision);
  });

  test("another world picked while the old one is read again: the picked one stays", async () => {
    await seedRow("w-b", 90, "LB");
    await playing();
    await backToLobby();
    const outcome = await startContinue(store, saveGame, "w-b");
    if (!outcome.ok) throw new Error(outcome.message);
    const kept = page.keepWorld();
    expect(page.pickWorld(outcome.start)).toBe(true);
    expect(await kept).toBeNull();
    await idle(5);
    await start();
    expect(host().game.note).toBe("LB");
    await expectI2();
    expectI1();
  });

  describe("a world nobody played in yet (decision 299)", () => {
    const setup = { seed: "dusk-4821", mode: "quota" };
    /** A new world with settings, put on the device before anybody played in it. */
    async function made() {
      await newWorld();
      controller().setInfo({ ...controller().info, name: "Ravenport", setup });
      await controller().saveUnplayed();
    }

    test("it is on the device with its name and settings, and the room still says it is new", async () => {
      await made();
      const [row] = await store.list(lifeGame.id);
      expect(row).toMatchObject({ worldId: "w-first", name: "Ravenport", unplayed: true });
      expect(owner().getSnapshot().roomMeta).toMatchObject({ saveBytes: null });
      const read = await store.readEnvelope(lifeGame.id, "w-first");
      expect(read.ok && read.envelope.setup).toEqual(setup);
    });

    test("picked again later: its first round is that world, and every save keeps the settings", async () => {
      await seedRow("w-old", 50, "LS");
      await made();
      await pick("w-old");
      const outcome = await startContinue(store, saveGame, "w-first");
      if (!outcome.ok) throw new Error(outcome.message);
      expect(outcome.start).toMatchObject({ envelope: null, savedData: null, sizeBytes: null });
      expect(outcome.start.info.setup).toEqual(setup);
      page.pickWorld(outcome.start);
      await start();
      expect(host().game.note).not.toBe("LS");
      expect(controller().boundWorldId).toBe("w-first");
      await expectI2();
      const read = await store.readEnvelope(lifeGame.id, "w-first");
      expect(read.ok && read.envelope).toMatchObject({ name: "Ravenport", setup });
      expect(read.ok && read.envelope.unplayed).toBeUndefined();
      expectI1();
    });

    test("a page reloaded in the lobby finds it again, and a reload before the first save goes on", async () => {
      await made();
      marks.set(worldKey(lifeGame.id, code()), "w-first");
      await reload();
      expect(controller().info).toMatchObject({ worldId: "w-first", name: "Ravenport", setup });
      await start();
      const { note } = host().game;
      await reload();
      expect(host().game.note).toBe(note);
      await expectI2();
      expect((await store.get(lifeGame.id, "w-first"))?.name).toBe("Ravenport");
      expectI1();
    });

    test("once its round began it is never written as new again", async () => {
      await made();
      await start();
      await t.ticks(20);
      await dayEnd();
      const before = await store.get(lifeGame.id, "w-first");
      await controller().saveUnplayed();
      const after = await store.get(lifeGame.id, "w-first");
      expect(after?.revision).toBe(before?.revision);
      expect(after?.unplayed).toBeUndefined();
    });
  });

  test("not while a round runs, and the lock of the refused world goes back", async () => {
    await seedRow("w-old", 50, "LS");
    await playing();
    const before = controller();
    expect(await pick("w-old")).toBe(false);
    expect(controller()).toBe(before);
    expect(await free("w-old")).toBe(true);
    await expectI2();
    expectI1();
  });

  test("while a reloaded page still reads the old world: the picked one stays", async () => {
    await seedRow("w-a", 50, "LA");
    await seedRow("w-b", 90, "LB");
    await continueWorld("w-a");
    marks.set(worldKey(lifeGame.id, code()), "w-a");
    const old = page;
    owner().destroy();
    old.dispose();
    await drive(t.reload(0));
    await pick("w-b");
    await idle(40);
    expect(controller().info.worldId).toBe("w-b");
    expect(await free("w-a")).toBe(true);
    await start();
    expect(host().game.note).toBe("LB");
    await expectI2();
    expectI1();
  });

  test("reload in the lobby of a new world: it keeps its name, and its first round is that world", async () => {
    await newWorld();
    marks.set(worldKey(lifeGame.id, code()), "w-first");
    await reload();
    expect(controller().info).toMatchObject({ worldId: "w-first", name: "Ann's world" });
    await start();
    expect(controller().boundWorldId).toBe("w-first");
    await expectI2();
    expect((await store.get(lifeGame.id, "w-first"))?.name).toBe("Ann's world");
    expectI1();
  });

  test("a page that hears a moment later that nobody played in it yet waits for no late save", async () => {
    await newWorld();
    marks.set(worldKey(lifeGame.id, code()), "w-first");
    const real = owner();
    page.dispose({ immediate: true });
    // In a browser the page asks for its world before the first view of the room is in.
    let told = false;
    const early = () => ({ ...real.getSnapshot(), phase: null, roomMeta: null });
    const session = new Proxy(real, {
      get: (target, key) =>
        key === "getSnapshot" && !told ? early : Reflect.get(target, key, target),
    });
    page = createWorldWiring({
      saveGame,
      store,
      session: () => session,
      runName: "Ann",
      worldOp: null,
      marks,
      leave: async () => {},
      lockWaitMs: 30,
      // Far longer than this test may take.
      lateWriteMs: 60_000,
    });
    const asked = page.sessionOptions.restore?.loadForStart?.() ?? null;
    expect(asked).not.toBeNull();
    told = true;
    expect(await asked).toEqual({ status: "missing" });
    expect(controller().info).toMatchObject({ worldId: "w-first", name: "Ann's world" });
  });
});

describe("real session: two tabs of one world", () => {
  test("tab B takes the seat and recovers; tab A's late capture is never written over B", async () => {
    await playing();
    const a = page;
    const aController = controller();
    // A capture of tab A's run, stamped by A, that reaches A's writer only after B has written.
    const late = (await drive(
      owner().capture({ pause: false, kind: "linkLost" }),
    )) as RealtimeCapture;
    expect(late.stamp).toEqual(aController.stamp());
    await drive(t.reload(0)); // tab B: a new page of the same seat; A stays open
    await idle(40);
    expect(page).not.toBe(a);
    expect(controller().boundWorldId).toBe("w-first");
    await expectI2();
    const bLast = writes.at(-1) as Written;
    aController.onTeardown(late);
    await idle(20);
    expect(writes.at(-1)).toEqual(bLast);
    expectI1();
    a.dispose({ immediate: true });
  });
});

describe("real session: Retry after a failed world open", () => {
  /** Continue, Start from the save, Back to lobby, Start without it: the new world fails to open. */
  async function unbound() {
    await seedRow("w-old", 50, "LS");
    await continueWorld("w-old");
    await start();
    await t.ticks(20);
    await backToLobby();
    gate.mode = "fail";
    await start();
    await idle(10);
    expect(controller().boundWorldId).toBeNull();
    expect(controller().getState().error).not.toBeNull();
    await t.ticks(40);
    gate.mode = "pass";
  }
  /** What was written for the run's new world when the leave, lobby or move went on. */
  let atProceed: Written[] | null;
  const proceedWith = (then: () => Promise<void>) => () => {
    const id = controller().boundWorldId;
    atProceed = writes.filter((w) => w.worldId === id);
    return then();
  };
  /** Retry on the sheet: the world opens, the run is saved, then the finalization goes on. */
  async function retry<T>(finalizing: Promise<T>) {
    atProceed = null;
    await idle(10);
    expect(controller().getState().error, "the save error sheet").not.toBeNull();
    expect(atProceed, "nothing went on before Retry").toBeNull();
    const note = host().game.note;
    const tick = host().tick;
    await drive(controller().retry());
    const result = await drive(finalizing);
    expect(controller().boundWorldId).toMatch(/^w-new-/);
    const before = atProceed as Written[] | null;
    expect(before?.length, "writes of the run before it went on").toBeGreaterThan(0);
    expect(before?.at(-1)?.note).toBe(note);
    expect(before?.at(-1)?.ticks).toBeGreaterThanOrEqual(tick);
    expectI1();
    return result;
  }

  test("Leave", async () => {
    await unbound();
    const c = controller();
    const leave = proceedWith(() => owner().leaveConfirmed());
    expect(await retry(finalizeLeave(c, leave))).toBe("done");
  });

  test("Back to lobby", async () => {
    await unbound();
    const c = controller();
    const lobby = proceedWith(() => owner().backToLobby());
    expect(await retry(finalizeBackToLobby(c, lobby))).toBe("done");
    expect(owner().getSnapshot().phase).toBe("lobby");
  });

  test("the move", async () => {
    await unbound();
    const c = controller();
    let handoff: string | null = null;
    const moved = await retry(
      finalizeMove(c, (worldId) => {
        handoff = worldId;
        return proceedWith(() => owner().leaveConfirmed())();
      }),
    );
    expect(moved.result).toBe("done");
    expect(handoff).toBe(c.boundWorldId);
    expect(moved.worldId).toBe(c.boundWorldId);
  });

  /**
   * The sheet of `finalizing` shows; the owner switches apps (the run stops and the fence keeps it
   * stopped), so Retry's capture finds no run. `seen`: the link dropped first while the sheet
   * showed, so the controller saw that run's teardown capture.
   */
  async function stoppedOnSheet(seen: boolean) {
    await idle(10);
    expect(controller().getState().error, "the save error sheet").not.toBeNull();
    const note = host().game.note;
    if (seen) {
      await t.disconnect(0);
      await idle(5);
      await t.reconnect(0);
      await idle(20);
    }
    await t.setVisible(0, false);
    await idle(5);
    await drive(controller().retry());
    await idle(10);
    return note;
  }

  test("Leave, run stopped on the sheet, a capture seen: it is written, then the leave", async () => {
    await unbound();
    atProceed = null;
    const c = controller();
    const leaving = finalizeLeave(
      c,
      proceedWith(() => owner().leaveConfirmed()),
    );
    const note = await stoppedOnSheet(true);
    expect(await drive(leaving)).toBe("done");
    const before = atProceed as Written[] | null;
    expect(before?.length, "written before the leave").toBeGreaterThan(0);
    expect(before?.at(-1)?.note).toBe(note);
    expectI1();
  });

  test("Leave, run stopped on the sheet, no capture: the sheet stays until Leave without saving", async () => {
    await unbound();
    atProceed = null;
    const c = controller();
    let left = false;
    const leaving = finalizeLeave(
      c,
      proceedWith(async () => {
        left = true;
      }),
    );
    await stoppedOnSheet(false);
    expect(left, "no leave without a save or the owner's choice").toBe(false);
    expect(c.getState().error?.phase).toBe("leave");
    expect(c.getState().error?.canDiscard).toBe(true);
    await drive(c.leaveWithoutSaving());
    expect(await drive(leaving)).toBe("done");
    expect(left).toBe(true);
  });

  test("the move, run stopped on the sheet, a capture seen: it is written, then the handoff", async () => {
    await unbound();
    atProceed = null;
    const c = controller();
    let handoff: string | null = null;
    const moving = finalizeMove(c, (worldId) => {
      handoff = worldId;
      return proceedWith(() => owner().leaveConfirmed())();
    });
    const note = await stoppedOnSheet(true);
    const moved = await drive(moving);
    expect(moved.result).toBe("done");
    expect(handoff).toBe(c.boundWorldId);
    const before = atProceed as Written[] | null;
    expect(before?.length, "written before the handoff").toBeGreaterThan(0);
    expect(before?.at(-1)?.note).toBe(note);
    expectI1();
  });

  test("the move, run stopped on the sheet, no capture: it stops with the save error", async () => {
    await unbound();
    const c = controller();
    let handoff: string | null = null;
    const moving = finalizeMove(c, async (worldId) => {
      handoff = worldId;
    });
    await stoppedOnSheet(false);
    expect(handoff, "no handoff of a world with no row").toBeNull();
    expect(c.getState().error?.phase).toBe("move");
    await drive(c.retry()); // a second Retry: still no capture, still the sheet
    await idle(10);
    expect(handoff, "no handoff after a second Retry").toBeNull();
    expect(c.getState().error?.phase).toBe("move");
    c.cancelFinalize();
    expect((await drive(moving)).result).toBe("stopped");
    expect(handoff).toBeNull();
  });

  test("the kept save of an earlier run is dropped on a new run: the next run's own is written", async () => {
    await unbound();
    await t.ticks(100);
    await t.disconnect(0); // run 1 (no world) keeps its teardown capture, at a high tick
    await idle(5);
    await t.reconnect(0);
    await idle(20);
    const c = controller();
    const lobby = finalizeBackToLobby(c, () => owner().backToLobby());
    await idle(10);
    await drive(c.leaveWithoutSaving());
    await drive(lobby);
    await idle(5);
    gate.mode = "fail";
    await start(); // run 2: no world either, its link drops at a lower tick
    expect(c.boundWorldId).toBeNull();
    gate.mode = "pass";
    atProceed = null;
    const leaving = finalizeLeave(
      c,
      proceedWith(() => owner().leaveConfirmed()),
    );
    const note = await stoppedOnSheet(true);
    expect(c.getState().error, "run 2's own capture was kept and written").toBeNull();
    expect(await drive(leaving)).toBe("done");
    expect((atProceed as Written[] | null)?.at(-1)?.note).toBe(note);
    expectI1();
  });

  test("a lost game while the run has no world is written ended", async () => {
    await unbound();
    const c = controller();
    await drive(c.saveDayEnd({ ended: true }));
    const leaving = finalizeLeave(
      c,
      proceedWith(() => owner().leaveConfirmed()),
    );
    await stoppedOnSheet(true);
    expect(await drive(leaving)).toBe("done");
    const row = await store.get(lifeGame.id, c.boundWorldId as string);
    expect(row?.ended, "the row of a lost world is ended").toBe(true);
  });

  test("the link drops while Retry opens the world: its written capture counts, no false save error", async () => {
    await unbound();
    atProceed = null;
    const c = controller();
    const leaving = finalizeLeave(
      c,
      proceedWith(() => owner().leaveConfirmed()),
    );
    await idle(10);
    expect(c.getState().error, "the save error sheet").not.toBeNull();
    const note = host().game.note;
    gate.mode = "hold";
    const retrying = c.retry();
    await idle(5);
    await t.disconnect(0);
    await idle(5);
    await t.reconnect(0);
    await idle(20);
    await t.setVisible(0, false);
    await idle(5);
    for (const open of gate.waiting.splice(0)) open();
    await drive(retrying);
    await idle(10);
    expect(c.getState().error, "no save error: the run's capture was written").toBeNull();
    expect(await drive(leaving)).toBe("done");
    expect((atProceed as Written[] | null)?.at(-1)?.note).toBe(note);
    expectI1();
  });
});

describe("real session: Leave while the run's world is still opening", () => {
  test("the page hides before the capture: the save error stays, no silent leave", async () => {
    await seedRow("w-old", 50, "LS");
    await continueWorld("w-old");
    await start();
    await t.ticks(20);
    await backToLobby();
    gate.mode = "hold";
    await start();
    await t.ticks(20);
    const c = controller();
    expect(c.boundWorldId).toBeNull();
    let left = false;
    const leaving = finalizeLeave(c, async () => {
      left = true;
    });
    await idle(5);
    await t.setVisible(0, false);
    await idle(5);
    for (const open of gate.waiting.splice(0)) open();
    await idle(20);
    expect(left, "no leave without a save or the owner's choice").toBe(false);
    expect(c.getState().error?.phase).toBe("leave");
    await drive(c.leaveWithoutSaving());
    expect(await drive(leaving)).toBe("done");
    expect(left).toBe(true);
  });
});

describe("real session: Back to lobby while the link is down", () => {
  /** Back to lobby: the write settles, then the link drops before `finish` is sent. */
  async function finishOffline() {
    await playing();
    const c = controller();
    let lobbies = 0;
    let last = owner().getSnapshot().phase;
    owner().subscribe(() => {
      const phase = owner().getSnapshot().phase;
      if (phase !== last && phase === "lobby") lobbies++;
      last = phase;
    });
    let settled = false;
    const finishing = finalizeBackToLobby(c, async () => {
      settled = !c.getState().writing;
      await t.disconnect(0);
      return owner().backToLobby();
    });
    await idle(20);
    expect(settled, "the write settled before finish").toBe(true);
    expect(owner().getSnapshot().status).toBe("reconnecting");
    return { c, finishing, lobbies: () => lobbies };
  }

  test("no Saving… over the reconnecting state; finish goes out once the link is back", async () => {
    const { c, finishing, lobbies } = await finishOffline();
    expect(c.getState().waiting, "no Saving… once the write settled").toBeNull();
    expect(c.getState().error).toBeNull();
    expect(leaveLabel(owner().getSnapshot().status)).toBe("Close for now");
    await t.reconnect(0);
    expect(await drive(finishing)).toBe("done");
    await idle(10);
    expect(owner().getSnapshot().phase).toBe("lobby");
    expect(lobbies(), "finish went out once").toBe(1);
  });

  test("the owner leaves while finish waits for the link: the leave goes on", async () => {
    const { c, finishing } = await finishOffline();
    finishing.catch(() => {}); // closed with the session at the end
    let left = false;
    const leaving = finalizeLeave(c, async () => {
      left = true;
    });
    expect(await drive(leaving)).toBe("done");
    expect(left).toBe(true);
  });
});

describe("real session: every hold ends (the world runs with copies on, or a sheet says why not)", () => {
  /** The run plays on: its tick moves, and a new recovery copy is written. */
  async function expectRunning(c: WorldController) {
    await idle(10);
    expect(c.getState().error).toBeNull();
    expect(c.getState().waiting).toBeNull();
    const tick = host().tick;
    const written = copies.length;
    await idle(20);
    expect(host().tick, "the world runs").toBeGreaterThan(tick);
    await untilCopy(written);
    expect(copies.length, "the recovery copies are on").toBeGreaterThan(written);
  }

  test("Retry after a toSave that threw: the world goes on at once, no hide and show needed", async () => {
    recoveryOn = { everyMs: 20 };
    await playing();
    const c = controller();
    toSaveThrows = 1;
    c.onHidden(); // the background save pauses the run; the game's toSave throws
    await idle(10);
    expect(c.getState().error, "the save error sheet").not.toBeNull();
    c.onVisible();
    const tick = host().tick;
    await idle(20);
    expect(host().tick, "the sheet holds the run").toBe(tick);
    await drive(c.retry());
    await expectRunning(c);
  });

  test("Back to lobby that fails while the background save held the run: it runs, copies come back", async () => {
    recoveryOn = { everyMs: 20 };
    await playing();
    const c = controller();
    c.onHidden();
    const finishing = finalizeBackToLobby(c, async () => {
      throw new Error("the room refused");
    }).catch(() => "failed");
    c.onVisible();
    expect(await drive(finishing)).toBe("failed");
    await expectRunning(c);
  });

  test("the move whose final capture times out stops on its sheet; Stay here: it runs, copies on", async () => {
    recoveryOn = { everyMs: 20 };
    await playing();
    const c = controller();
    c.onHidden();
    await idle(5);
    t.freezeSimulation(0); // the worker answers nothing: the move's capture times out (1 s)
    let handoff: string | null = null;
    const moving = finalizeMove(c, async (worldId) => {
      handoff = worldId;
    });
    c.onVisible();
    await idle(150);
    expect(c.getState().error?.phase, "a sheet says why not").toBe("move");
    expect(handoff, "no handoff without the save").toBeNull();
    c.cancelFinalize();
    expect((await drive(moving)).result).toBe("stopped");
    await t.wakeSimulation(0);
    await expectRunning(c);
  });

  test("hide, link drop and back, show: it runs, copies on", async () => {
    recoveryOn = { everyMs: 20 };
    await playing();
    const c = controller();
    c.onHidden();
    await idle(5);
    await t.disconnect(0);
    await idle(5);
    await t.reconnect(0);
    await idle(20);
    c.onVisible();
    await expectRunning(c);
  });
});

describe("real session: a worker that boots slowly (frozen before Start, woken after over 1 s)", () => {
  /** A new world started while the owner's worker answers nothing; woken `ms` (fake) later. */
  async function slowBoot(during?: (c: WorldController) => Promise<void>) {
    recoveryOn = { everyMs: 20 };
    await newWorld();
    // Start by hand: the table's `start` waits for every page's full game, which needs the worker.
    t.freezeSimulation(0);
    await drive(Promise.all(t.sessions.map((s) => s.setReady(true))));
    await drive(owner().start());
    const c = controller();
    await idle(150); // 1.5 s: every capture asked meanwhile timed out (1 s)
    await during?.(c);
    expect(writes, "nothing written while the worker answers nothing").toEqual([]);
    await t.wakeSimulation(0);
    await idle(60);
    return c;
  }

  /** One full row of the run, each revision written once, and the world runs with copies on. */
  async function expectSaved(c: WorldController) {
    // After the wake the first full save comes from a retry on a real timer (or at once, when a
    // copy finds no row): wait for it to land, not for a time. The deadline guards against a hang.
    const giveUp = Date.now() + 20_000;
    while (!writes.some((w) => w.worldId === "w-first") && Date.now() < giveUp) await step();
    const mine = writes.filter((w) => w.worldId === "w-first");
    expect(mine.length, "the first full save landed").toBeGreaterThan(0);
    const revisions = mine.map((w) => w.revision);
    expect(new Set(revisions).size, "no revision written twice").toBe(revisions.length);
    expectI1();
    expect(c.getState().error).toBeNull();
    expect(c.getState().waiting).toBeNull();
    const tick = host().tick;
    const written = copies.length;
    await idle(20);
    expect(host().tick, "the world runs").toBeGreaterThan(tick);
    await untilCopy(written);
    expect(copies.length, "the recovery copies are on").toBeGreaterThan(written);
    await expectI2();
  }

  test("the first full save is tried until it lands; copies start after it", async () => {
    const c = await slowBoot();
    await expectSaved(c);
  });

  test("hidden and shown while the worker answers nothing: the run goes on once woken", async () => {
    const c = await slowBoot(async (page) => {
      page.onHidden();
      await idle(120); // the background capture times out too
      page.onVisible();
      await idle(5);
    });
    await expectSaved(c);
  });

  test("Leave while the worker answers nothing: the sheet, and Retry after the wake saves and leaves", async () => {
    let left = false;
    let leaving: Promise<unknown> | null = null;
    const c = await slowBoot(async (page) => {
      leaving = finalizeLeave(page, async () => {
        left = true;
      });
      await idle(120);
      expect(left, "no leave without a save").toBe(false);
      expect(page.getState().error?.phase).toBe("leave");
    });
    await drive(c.retry());
    expect(await drive(leaving as unknown as Promise<unknown>)).toBe("done");
    expect(left).toBe(true);
    const mine = writes.filter((w) => w.worldId === "w-first");
    const revisions = mine.map((w) => w.revision);
    expect(mine.length).toBeGreaterThan(0);
    expect(new Set(revisions).size, "no revision written twice").toBe(revisions.length);
    expectI1();
  });
});

describe("real session: the move while the run's world is still opening", () => {
  test("the handoff carries the world the save went to", async () => {
    await seedRow("w-old", 50, "LS");
    await continueWorld("w-old");
    await start();
    await t.ticks(20);
    await backToLobby();
    gate.mode = "hold";
    await start();
    await t.ticks(20);
    const c = controller();
    expect(c.boundWorldId).toBeNull();
    let handoff: string | null = null;
    const moving = finalizeMove(c, async (worldId) => {
      handoff = worldId;
      await owner().leaveConfirmed();
    });
    await idle(5);
    for (const open of gate.waiting.splice(0)) open();
    const moved = await drive(moving);
    expect(moved.result).toBe("done");
    expect(handoff).toMatch(/^w-new-/);
    expect(handoff).toBe(c.boundWorldId);
    expect(writes.at(-1)?.worldId).toBe(handoff);
    expectI1();
  });
});
