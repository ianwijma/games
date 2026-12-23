// @vitest-environment node
/// <reference types="node" />
/**
 * A reload of the owner's page of a `world` game, against the REAL real-time session
 * (`createRealtimeTable`), the real world wiring GameShell uses, the real world controller and the
 * real save store on fake-indexeddb ("Missing save after a reload", 2C). Player 0 is the owner's
 * page; a reload makes a new page with a new wiring.
 *
 * R1: a new world has a row from its first moment (a reload before any day end, hide or drain).
 * R2: the old page's last write lands before the new page reads (a slow write is waited for).
 * R3: a save that is really gone shows the sheet and never closes the room by itself.
 */
import "fake-indexeddb/auto";
import { GameError, type SaveEnvelope } from "@games/game";
import type { Json } from "@games/protocol";
import {
  defineRealtimeGame,
  type RealtimeSessionOptions,
  WORLD_SAVE_LOST_MESSAGE,
} from "@games/realtime";
import { createRealtimeTable, type RealtimeTable } from "@games/realtime/testing";
import { IDBFactory } from "fake-indexeddb";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { ownerScreen } from "./owner";
import { type MarkStorage, worldKey } from "./room-mark";
import {
  type AnySaveGame,
  createSaveStore,
  type SaveStore,
  type WorldWriter,
  type WriteResult,
} from "./save-store";
import { createFakeLocks } from "./save-test-util";
import type { RecoveryOptions, WorldController } from "./world-controller";
import { startNewWorld, type WorldStart } from "./world-ops";
import {
  createWorldWiring,
  finalizeLeave,
  type WiringSession,
  type WorldWiring,
} from "./world-wiring";

// -- a tiny world game: the head counts ticks, the world counts belt items -----------------------

interface Head {
  ticks: number;
  note: string;
}
class Belt {
  items = 0;
  constructor(save: Json | null) {
    const saved = save as { items?: number } | null;
    if (typeof saved?.items === "number") this.items = saved.items;
  }
}
const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

const worldGame = defineRealtimeGame<
  Head,
  { dx: number },
  { type: "noop" },
  Record<string, never>,
  { t: number },
  string,
  null,
  Belt,
  { n: number }
>({
  id: "wreload",
  version: 1,
  minPlayers: 2,
  maxPlayers: 4,
  defaultConfig: {},
  owner: "fixed",
  ownerWaitMs: () => 60_000,
  neutralControls: { dx: 0 },
  parseControls: () => ({ dx: 0 }),
  parseAction(raw) {
    if ((raw as { type?: string })?.type === "noop") return { type: "noop" };
    throw new GameError("bad action");
  },
  setup: ({ round }) => ({ ticks: 0, note: `L${round}` }),
  createScratch: () => null,
  tick(state, _scratch, _inputs, ctx) {
    state.ticks++;
    ctx.world.items++;
  },
  action() {},
  playerGone() {},
  result: () => null,
  snapshot: (state) => ({ t: state.ticks }),
  applyEvent() {},
  predict: () => ({ x: 0, y: 0 }),
  world: {
    create: ({ save }) => new Belt(save),
    area: () => [],
    areaAck() {},
    areaReset() {},
    toSave: (head, world) => ({ head: { ticks: head.ticks, note: head.note }, items: world.items }),
    fromSave(data) {
      if (!isRecord(data) || !isRecord(data.head) || typeof data.head.ticks !== "number") {
        throw new Error("bad save");
      }
      return {
        head: { ticks: data.head.ticks, note: String(data.head.note ?? "") },
        world: { items: typeof data.items === "number" ? data.items : 0 },
      };
    },
    meta: (head) => ({ day: head.ticks, money: 0, players: [] }),
    cache: {
      create: () => ({ n: 0 }),
      apply: () => false,
      reset() {},
      news: () => ({}),
    },
  },
});
const saveGame = worldGame as unknown as AnySaveGame;
type Table = RealtimeTable<
  Head,
  { dx: number },
  { type: "noop" },
  Record<string, never>,
  { t: number },
  string
>;

// -- the browser of the owner ----------------------------------------------------------------------

interface Written {
  worldId: string;
  kind: string;
  revision: number;
  ticks: number;
}
let writes: Written[];
let store: SaveStore;
/** Saves of this kind wait until the test releases them (each function once): the old tab's slow write. */
let slow: { kind: string; waiting: (() => void)[] } | null;
/** The pages' linger time (how long a page that went still lets its last write land), real ms. */
let lingerMs = 400;
/**
 * While a list, every `store.get` waits here until the test releases it: a recovery that waits
 * for the old tab's late row is held in that wait.
 */
let holdGets: (() => void)[] | null = null;
/** The newest answer of the runtime's `restore.load` (the page's recovery), once asked. */
let lastLoad: Promise<unknown> | null = null;
/** Every save fails (a full disk) while true; the failed capture is kept for Retry. */
let failSaves = false;
/** Full saves of these kinds never reach the device: the page died before the write (a reload's pagehide). */
let dropKinds: string[] = [];
/** The next this many full saves are lost without a trace (their capture never came). */
let loseFull = 0;
/**
 * While a list, every full save that is not lost waits here until the test releases it (calls
 * each function): the row cannot appear behind the test's back.
 */
let holdFull: (() => void)[] | null = null;
/** Recovery copies that were written. */
let recoveries: SaveEnvelope[] = [];
/** Recovery copies that reached the device layer, written or not. */
let copyTries = 0;
/** Every recovery copy fails on the device while true. */
let failCopies = false;
/** Every recovery copy takes this long (real ms) to reach the device: a slow disk. */
let copyDelayMs = 0;
/** The pages of this test keep recovery copies and autosave (2C, decision 281); null: they do not. */
let recoveryOn: RecoveryOptions | null = null;
let held: SaveEnvelope | null = null;
let marks: MarkStorage & { map: Map<string, string> };
let t: Table;
let page: WorldWiring;
let nextOp: WorldStart | null;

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
  const wrap = (writer: WorldWriter): WorldWriter => ({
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
    async saveRecovery(envelope, copyOptions) {
      copyTries++;
      if (failCopies) return { status: "failed", revision: envelope.revision, error: "crash" };
      if (copyDelayMs > 0) await new Promise((r) => setTimeout(r, copyDelayMs));
      const result = await writer.saveRecovery(envelope, copyOptions);
      if (result.status === "written") recoveries.push(envelope);
      return result;
    },
    async save(envelope, o) {
      if (loseFull > 0) {
        // A capture that never made it (a worker still booting): nothing is written, nothing said.
        loseFull--;
        return { status: "stale", revision: envelope.revision };
      }
      const gate = holdFull;
      if (gate) await new Promise<void>((resolve) => gate.push(resolve));
      if (dropKinds.includes(envelope.kind)) {
        // The page died before this write: nothing reaches the device.
        return new Promise<WriteResult>(() => {});
      }
      if (failSaves) {
        held = envelope;
        return { status: "failed", revision: 0, error: "disk full" };
      }
      const late = slow;
      if (late && envelope.kind === late.kind) {
        await new Promise<void>((resolve) => late.waiting.push(resolve));
      }
      const result = await writer.save(envelope, o);
      if (result.status === "written") {
        into.push({
          worldId: writer.worldId,
          kind: envelope.kind,
          revision: envelope.revision,
          ticks: (envelope.data as { head: { ticks: number } }).head.ticks,
        });
      }
      return result;
    },
    async retry() {
      if (!held) return writer.retry();
      if (failSaves) return { status: "failed", revision: 0, error: "disk full" };
      const envelope = held;
      held = null;
      return this.save(envelope);
    },
    failedCapture: () => held ?? writer.failedCapture(),
    markEnded: (expected) => writer.markEnded(expected),
    settled: () => writer.settled(),
    discard: () => writer.discard(),
    release: () => writer.release(),
  });
  return {
    ...inner,
    async open(game, worldId, o) {
      const opened = await inner.open(game, worldId, o);
      return opened.ok ? { ...opened, writer: wrap(opened.writer) } : opened;
    },
    async get(gameId, worldId) {
      const gate = holdGets;
      if (gate) await new Promise<void>((resolve) => gate.push(resolve));
      return inner.get(gameId, worldId);
    },
  };
}

/** Lets every held `store.get` go on, and holds no more. */
function releaseGets() {
  const gate = holdGets ?? [];
  holdGets = null;
  for (const release of gate.splice(0)) release();
}

const owner = () => t.sessions[0] as unknown as WiringSession & Table["sessions"][number];
const view = () => t.sessions[0]?.getSnapshot().view;
const host = () => t.hostGame() as NonNullable<ReturnType<Table["hostGame"]>>;
const controller = () => {
  const c = page.controller;
  if (!c) throw new Error("the owner's page has no world controller");
  return c;
};

function followKey(c: WorldController) {
  const sync = () => {
    if (!t) return;
    const code = owner().getSnapshot().code;
    if (code === null || page?.controller !== c) return;
    const id = c.boundWorldId;
    if (id === null) marks.remove(worldKey(worldGame.id, code));
    else marks.set(worldKey(worldGame.id, code), id);
  };
  c.subscribe(sync);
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
    newWorldId: () => "w-new",
    leave: async () => {
      await drive(owner().leaveConfirmed());
    },
    onController: followKey,
    lockWaitMs: 100,
    lateWriteMs: 1000,
    lingerMs,
    ...(recoveryOn && { recovery: recoveryOn }),
  });
  page = wiring;
  nextOp = null;
  const { restore } = wiring.sessionOptions;
  return {
    ...wiring.sessionOptions,
    // The page's recovery, kept so a test can wait until it settled (whichever way).
    restore: {
      load() {
        const asked = restore?.load() ?? null;
        if (asked) lastLoad = asked;
        return asked;
      },
      loadForStart: () => restore?.loadForStart?.() ?? null,
    },
  };
}

async function step(ms = 10) {
  await t.advance(ms);
  await new Promise((r) => setTimeout(r, 1));
}
async function idle(n = 30) {
  for (let i = 0; i < n; i++) await step();
}
/** The stored envelope of a world (the test reads it to put it back later). */
async function readEnvelope(gameId: string, worldId: string): Promise<SaveEnvelope> {
  const read = await store.readEnvelope(gameId, worldId);
  if (!read.ok) throw new Error(read.message);
  return read.envelope;
}

/** Fake time and real time (IndexedDB, timers) until `pending` settles. */
async function drive<T>(pending: Promise<T>, maxSteps = 900): Promise<T> {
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

/** Steps fake and real time until `done()` (a page that reads IndexedDB needs both to move). */
async function until(done: () => boolean, ms = 250, maxSteps = 600) {
  for (let i = 0; i < maxSteps && !done(); i++) {
    await t.advance(ms);
    await new Promise((r) => setTimeout(r, 3));
  }
  if (!done()) throw new Error("the condition never came true");
}

/** Waits (real time, it is IndexedDB work) until `check` passes. A guard against a hang only. */
const eventually = (check: () => unknown) =>
  vi.waitFor(check as () => void, { timeout: 20_000, interval: 5 });

/**
 * A new world playing. `firstRow` (default): returns only once the world's first row is on the
 * device, so no test reads, reloads or counts before that write landed.
 */
async function newWorld({ firstRow = true } = {}) {
  await newWorldUnsaved();
  if (firstRow) {
    await eventually(async () => expect(await store.get(worldGame.id, "w-first")).not.toBeNull());
  }
}

async function newWorldUnsaved() {
  const outcome = await startNewWorld(store, saveGame, "Ann's world", {
    newWorldId: () => "w-first",
  });
  if (!outcome.ok) throw new Error(outcome.message);
  nextOp = outcome.start;
  t = (await createRealtimeTable(worldGame, {
    players: 2,
    seed: 5,
    sessionOptions: (i) => (i === 0 ? makePage() : {}),
  })) as Table;
  page.start();
  controller().roomCreated(outcome.start.sizeBytes);
  await idle(5);
  await drive(t.start());
  await idle(10);
}

/** The page reloads: the old page goes (as GameShell's cleanup), a new page resumes the seat. */
async function reload() {
  const old = page;
  owner().destroy();
  old.dispose();
  await drive(t.reload(0));
}

beforeEach(() => {
  writes = [];
  slow = null;
  lingerMs = 400;
  holdGets = null;
  lastLoad = null;
  failSaves = false;
  dropKinds = [];
  loseFull = 0;
  holdFull = null;
  recoveries = [];
  copyTries = 0;
  failCopies = false;
  copyDelayMs = 0;
  recoveryOn = null;
  held = null;
  marks = memoryMarks();
  nextOp = null;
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
  t = undefined as unknown as Table;
});

describe("a new world is saved at once", () => {
  test("its row exists before any day end, hide or drain", async () => {
    await newWorld();
    await idle(20);
    const row = await store.get(worldGame.id, "w-first");
    expect(row, "a row for the new world").not.toBeNull();
    expect(row?.kind).toBe("background");
    expect(writes.length).toBeGreaterThanOrEqual(1);
    expect(writes[0]?.ticks).toBeLessThan(10);
  });

  test("a reload before the first day end keeps the room: the world goes on from the first row", async () => {
    await newWorld();
    await t.ticks(40);
    const guest = t.sessions[1]?.getSnapshot().me as string;
    await reload();
    // The reload reads the row (IndexedDB) before the world is built: wait for that, not a time.
    await until(() => t.hostGame() !== null || owner().saveLost() !== null, 10);
    expect(view()?.loadFailed).toBeUndefined();
    expect(owner().saveLost()).toBeNull();
    expect(t.hub.snapshot().rooms).toHaveLength(1);
    expect(t.sessions[1]?.getSnapshot().closed).toBeNull();
    expect(host().seats).toContain(guest);
    // The world was built from the saved row and plays on.
    const tick = host().tick;
    await t.ticks(20);
    expect(host().tick).toBeGreaterThan(tick);
    expect(controller().boundWorldId).toBe("w-first");
  });
});

describe("the old page's last write lands before the new page reads", () => {
  test("a slow write of the old page's teardown capture is waited for: the world goes on from it", async () => {
    // The old page's teardown write is held until the test lets it land. Its linger time is long
    // enough that only the landing, never the time, can end the new page's wait.
    lingerMs = 600_000;
    await newWorld();
    await t.ticks(120); // the first row is at tick 0; nothing else was saved since
    const before = host().tick;
    expect(before).toBeGreaterThan(100);
    slow = { kind: "linkLost", waiting: [] };
    const late = slow;
    await reload();
    await eventually(() => expect(late.waiting).toHaveLength(1));
    // The new page holds while the old page's write is on its way; it reads after it.
    await idle(10);
    expect(t.hostGame(), "still waiting for the old page's write").toBeNull();
    slow = null;
    for (const land of late.waiting.splice(0)) land();
    await until(() => t.hostGame() !== null, 10);
    expect(view()?.loadFailed).toBeUndefined();
    expect(t.hub.snapshot().rooms).toHaveLength(1);
    const teardown = writes.find((w) => w.kind === "linkLost");
    expect(teardown, "the old page's write landed").toBeDefined();
    // The new page read that row, not the first one: nothing since the teardown was lost.
    expect(host().game.ticks).toBeGreaterThanOrEqual(teardown?.ticks as number);
    expect(teardown?.ticks as number).toBeGreaterThan(100);
  });
});

describe("a save that is really gone", () => {
  test("the sheet shows after the reads; the room stays open until the owner taps Leave", async () => {
    await newWorld();
    await t.ticks(20);
    await store.delete(worldGame.id, "w-first");
    await reload();
    // Reading again, a second apart: no sheet yet, the room is open.
    await idle(40);
    expect(view()?.loadFailed).toBeUndefined();
    expect(t.hub.snapshot().rooms).toHaveLength(1);
    // The reads are used up.
    await until(() => owner().saveLost() !== null);
    expect(owner().saveLost()).toBe("missing");
    expect(view()?.loadFailed).toBe(true);
    expect(view()?.loadMessage).toBe(WORLD_SAVE_LOST_MESSAGE);
    // Nothing is installed; no row was made from the checkpoint; the room is still there.
    expect(t.hostGame()).toBeNull();
    expect(await store.get(worldGame.id, "w-first")).toBeNull();
    await idle(100);
    expect(owner().getSnapshot().status).toBe("connected");
    expect(t.hub.snapshot().rooms).toHaveLength(1);
    expect(t.sessions[1]?.getSnapshot().closed).toBeNull();
    // Only the owner's tap on Leave closes the room.
    const left = await drive(finalizeLeave(controller(), () => owner().leaveConfirmed()));
    expect(left).toBe("done");
    await idle(20);
    expect(t.hub.snapshot().rooms).toHaveLength(0);
    expect(t.sessions[1]?.getSnapshot().closed).not.toBeNull();
  });

  test("a page that goes during the wait for a late row opens nothing and fences no one", async () => {
    await newWorld();
    await t.ticks(20);
    const envelope = await readEnvelope(worldGame.id, "w-first");
    await store.delete(worldGame.id, "w-first");
    // The new page's look for the old tab's late row is held in its read: it is still waiting
    // when it goes, however slow the machine.
    holdGets = [];
    const held = holdGets;
    lastLoad = null;
    await reload();
    await eventually(() => expect(held.length).toBeGreaterThan(0));
    expect(t.hostGame(), "still waiting for a late row").toBeNull();
    const recovery = lastLoad as Promise<unknown> | null;
    expect(recovery, "the page's recovery runs").not.toBeNull();
    // Meanwhile the world is played on in another tab, and this page goes (closed, or the room
    // changed).
    const live = await store.open(saveGame, "w-first", { steal: true });
    if (!live.ok) throw new Error(live.message);
    const open = vi.spyOn(store, "open");
    owner().destroy();
    page.dispose();
    releaseGets();
    // The recovery ends (whichever way): only then is "it opened nothing" a fact.
    await recovery;
    expect(open, "the page that went opened the world").not.toHaveBeenCalled();
    expect(live.writer.fenced).toBe(false);
    const written = await live.writer.save({ ...envelope, revision: live.writer.nextRevision() });
    expect(written.status).toBe("written");
    live.writer.release();
  });

  test("the old tab is still writing when the new tab opens: its write is waited for, not fenced", async () => {
    await newWorld();
    await t.ticks(60);
    const envelope = await readEnvelope(worldGame.id, "w-first");
    await store.delete(worldGame.id, "w-first");
    // The delete reset the claim counter: one claim is burned so the page's writer is fenced.
    const burnt = await store.open(saveGame, "w-first", { steal: true });
    if (!burnt.ok) throw new Error(burnt.message);
    burnt.writer.release();
    // The old tab: it holds the world's lock and writes its last save a moment later.
    const oldTab = await store.open(saveGame, "w-first", { steal: true });
    if (!oldTab.ok) throw new Error(oldTab.message);
    // The new tab opens now, in the real order: the old one has not written yet. Its look for the
    // late row is held in its read, so it is certainly waiting when the old tab writes.
    holdGets = [];
    const held = holdGets;
    await reload();
    await eventually(() => expect(held.length).toBeGreaterThan(0));
    const late = await oldTab.writer.save({ ...envelope, revision: oldTab.writer.nextRevision() });
    releaseGets();
    await until(() => t.hostGame() !== null || owner().saveLost() !== null, 50);
    expect(late.status, "the old tab's write was not fenced").toBe("written");
    expect(owner().saveLost()).toBeNull();
    expect(t.hostGame(), "the world was built from the late row").not.toBeNull();
    expect(t.hub.snapshot().rooms).toHaveLength(1);
    oldTab.writer.release();
  });

  test("a row that lands during the reads is found: the room never closed and the world is the saved one", async () => {
    await newWorld();
    await t.ticks(60);
    // Take the row away, reload, and put a newer row back while the page reads again.
    const row = await store.get(worldGame.id, "w-first");
    expect(row).not.toBeNull();
    const { readEnvelope } = store;
    const envelope = await readEnvelope(worldGame.id, "w-first");
    if (!envelope.ok) throw new Error(envelope.message);
    await store.delete(worldGame.id, "w-first");
    await reload();
    await idle(20);
    expect(t.hostGame()).toBeNull();
    // The old page's late write, now: a new writer of the world writes the saved envelope.
    const opened = await store.open(saveGame, "w-first", { steal: true });
    if (!opened.ok) throw new Error(opened.message);
    await opened.writer.save({ ...envelope.envelope, revision: opened.writer.nextRevision() });
    opened.writer.release();
    await until(() => t.hostGame() !== null);
    expect(owner().saveLost()).toBeNull();
    expect(t.hostGame(), "the world was built from the late row").not.toBeNull();
    expect(t.hub.snapshot().rooms).toHaveLength(1);
    expect(controller().info.name).toBe("Ann's world");
  });
});

describe("the owner's page hides and shows again", () => {
  /** As GameShell's visibility listener: the controller first, then the session. */
  async function hide() {
    controller().onHidden();
    await t.setVisible(0, false);
  }
  async function show() {
    await t.setVisible(0, true);
    controller().onVisible();
  }
  let guestView: ReturnType<NonNullable<Table["sessions"][number]>["attach"]> | null = null;
  const guestTicks = () => {
    guestView ??= t.sessions[1]?.attach() ?? null;
    return guestView?.frame().latest?.tick ?? 0;
  };
  const ticks = () => host().game.ticks;
  const resumes = () => vi.spyOn(owner(), "resumeCapture");

  test("hide and show: the world goes on within 2.5 s for the owner and the guest", async () => {
    await newWorld();
    await idle(20);
    const resume = resumes();
    await hide();
    await idle(30);
    const frozen = ticks();
    const guestFrozen = guestTicks();
    await idle(100);
    expect(ticks()).toBe(frozen);
    await show();
    await idle(250);
    expect(ticks(), "the owner's clock").toBeGreaterThan(frozen + 5);
    expect(guestTicks(), "the guest's clock").toBeGreaterThan(guestFrozen + 5);
    expect(resume).toHaveBeenCalledTimes(1);
    expect(controller().getState().error).toBeNull();
  });

  test("hide and show twice quickly: one resume per pause (the pause ends once the capture is taken), the world goes on", async () => {
    await newWorld();
    await idle(20);
    const resume = resumes();
    await hide();
    await show();
    await hide();
    await show();
    await idle(250);
    const after = ticks();
    await idle(50);
    expect(ticks()).toBeGreaterThan(after);
    expect(resume).toHaveBeenCalledTimes(2);
  });

  test("hide and show during a day end: the world goes on", async () => {
    await newWorld();
    await idle(20);
    const resume = resumes();
    const dayEnd = controller().saveDayEnd();
    await hide();
    await show();
    await drive(dayEnd);
    await idle(100);
    const after = ticks();
    await idle(100);
    expect(ticks()).toBeGreaterThan(after + 5);
    expect(resume).toHaveBeenCalledTimes(1);
  });

  test("a failed background save: the error sheet keeps it paused until the owner retries", async () => {
    await newWorld();
    await idle(20);
    const resume = resumes();
    failSaves = true;
    await hide();
    await idle(30);
    await show();
    await idle(250);
    expect(controller().getState().error, "the error sheet").not.toBeNull();
    const frozen = ticks();
    await idle(100);
    expect(ticks()).toBe(frozen);
    expect(resume).not.toHaveBeenCalled();
    failSaves = false;
    await drive(controller().retry());
    await idle(100);
    expect(controller().getState().error).toBeNull();
    expect(resume).toHaveBeenCalledTimes(1);
    expect(ticks()).toBeGreaterThan(frozen + 5);
  });

  test("showing during a Leave keeps the world paused", async () => {
    await newWorld();
    await idle(20);
    const resume = resumes();
    await hide();
    await idle(30);
    let release: () => void = () => {};
    const gate = new Promise<void>((r) => {
      release = r;
    });
    const leaving = finalizeLeave(controller(), () => gate);
    await idle(20);
    await show();
    await idle(100);
    const frozen = ticks();
    await idle(100);
    expect(ticks()).toBe(frozen);
    expect(resume).not.toHaveBeenCalled();
    release();
    expect(await drive(leaving)).toBe("done");
  });
});

describe("a plain reload loses a few seconds at most (2C, decision 281)", () => {
  /**
   * Plays `seconds` of fake time in steps of 3 s. After each step the play stands still (no fake
   * time) until the copy of that very tick is written (`written`), or until a copy reached the
   * device and failed (`tried`). However slow the machine, every step ends with its copy: the
   * real clock only decides how long the wait takes, never what is checked.
   */
  async function play(seconds: number, copies: "written" | "tried" | null = null) {
    for (let s = 0; s < seconds; s += 3) {
      await t.ticks(90);
      if (copies === "written") {
        const tick = host().game.ticks;
        await vi.waitFor(
          () => {
            const newest = recoveries.at(-1)?.data as { head: { ticks: number } } | undefined;
            expect(newest?.head.ticks ?? -1).toBeGreaterThanOrEqual(tick);
          },
          { timeout: 20_000, interval: 5 },
        );
      } else if (copies === "tried") {
        const tries = copyTries;
        await vi.waitFor(() => expect(copyTries).toBeGreaterThan(tries), {
          timeout: 20_000,
          interval: 5,
        });
      }
    }
  }
  /** The reload of a page that dies before its own last write (pagehide, teardown) reaches the device. */
  async function reloadThatDies() {
    dropKinds = ["linkLost", "background", "leave", "release"];
    await reload();
    dropKinds = [];
    await until(() => t.hostGame() !== null, 10);
  }

  test("30 s after the last full save, a reload goes back about 1 s, not 30 s", async () => {
    recoveryOn = { everyMs: 40, autosaveMs: 100_000_000 };
    await newWorld();
    const first = (await store.get(worldGame.id, "w-first"))?.revision;
    expect(first, "the first row").toBe(1);
    await play(30, "written");
    await t.ticks(30); // one more second, since the last copy
    const before = host().game.ticks;
    expect(before).toBeGreaterThan(850);
    expect(recoveries.length, "copies were written").toBeGreaterThan(3);
    // No full save was written in these 30 s.
    expect(writes.filter((w) => w.revision > 1)).toEqual([]);
    await reloadThatDies();
    expect(view()?.loadFailed).toBeUndefined();
    expect(t.hub.snapshot().rooms).toHaveLength(1);
    // The world is the newest copy: at most about 4 s (120 ticks) were lost, not the 30 s.
    expect(before - host().game.ticks).toBeLessThanOrEqual(120);
    expect(host().game.ticks).toBeGreaterThan(700);
    // And it plays on from there.
    const tick = host().tick;
    await t.ticks(20);
    expect(host().tick).toBeGreaterThan(tick);
  });

  test("a worker that is busy all the time and a slow disk: the copies keep coming, a reload loses little", async () => {
    // The waits the controller arms between two copies, read where they are armed: what is checked
    // is the wait it chose, never how many copies a stretch of real time happened to hold.
    const realSetTimeout = globalThis.setTimeout;
    const copyWaits: number[] = [];
    const armed = vi.spyOn(globalThis, "setTimeout").mockImplementation(((
      fn: () => void,
      ms?: number,
      ...rest: unknown[]
    ) => {
      if (new Error().stack?.includes("scheduleRecovery")) copyWaits.push(ms ?? 0);
      return realSetTimeout(fn, ms, ...rest);
    }) as typeof setTimeout);
    try {
      recoveryOn = { everyMs: 100, autosaveMs: 100_000_000 };
      await newWorld();
      // Every copy: the worker answers only after 60 ms (busy with something else), the write
      // takes another 60 ms. The old rule (50 times the elapsed time) would wait 6 s and more
      // after three copies; a copy's own blocking time here is nothing (the worker's fake clock).
      copyDelayMs = 60;
      for (let copy = 0; copy < 6; copy++) {
        const landed = recoveries.length;
        const giveUp = Date.now() + 20_000; // a guard against a hang only
        while (recoveries.length <= landed && Date.now() < giveUp) {
          t.freezeSimulation(0);
          await new Promise((r) => realSetTimeout(r, 60));
          await t.wakeSimulation(0);
          await t.ticks(3);
        }
        expect(recoveries.length, `copy ${copy + 1} landed`).toBeGreaterThan(landed);
        // Each wait is the base interval or the short rest, never stretched by the busy worker
        // or the slow disk.
        expect(Math.max(...copyWaits), `the waits after copy ${copy + 1}`).toBeLessThanOrEqual(100);
      }
    } finally {
      armed.mockRestore();
    }
    // Play stands still: the next copy holds this very tick, and the reload loses nothing of it.
    const played = host().game.ticks;
    await eventually(() => {
      const newest = recoveries.at(-1)?.data as { head: { ticks: number } } | undefined;
      expect(newest?.head.ticks ?? -1).toBeGreaterThanOrEqual(played);
    });
    await reloadThatDies();
    expect(host().game.ticks).toBeGreaterThanOrEqual(played);
  });

  test("what the pages show on an owner reload: the slip until the saved world is in, then that world, never an older one", async () => {
    recoveryOn = { everyMs: 40, autosaveMs: 100_000_000 };
    await newWorld();
    await play(12, "written");
    await t.ticks(30); // a second of play the copy does not have: the reload loses it
    const guest = t.sessions[1];
    const guestBoard = guest?.attach();
    // What a page draws: the newest snapshot of the round, else its copy of the round (a full game
    // just installed, before its first snapshot). Its tick; none when the page has neither.
    const pictureOf = (board: typeof guestBoard | null) => {
      const frame = board?.frame();
      return frame?.latest?.tick ?? frame?.game?.tick;
    };
    const lastSeen = pictureOf(guestBoard) as number;
    const newest = recoveries.at(-1)?.data as { head: { ticks: number } } | undefined;
    const saved = newest?.head.ticks ?? -1;
    expect(saved, "the newest copy is behind the guest's last picture").toBeLessThan(lastSeen);
    type Look = {
      installed: boolean;
      owner: ReturnType<typeof ownerScreen>;
      ownerPicture: number | undefined;
      guest: ReturnType<typeof ownerScreen>;
      guestPicture: number | undefined;
    };
    const looks: Look[] = [];
    let ownerSession = t.sessions[0];
    let ownerBoard: typeof guestBoard | null = null;
    const look = () => {
      if (t.sessions[0] !== ownerSession) {
        ownerSession = t.sessions[0];
        ownerBoard = ownerSession?.attach() ?? null;
      }
      const o = t.sessions[0]?.getSnapshot();
      const g = guest?.getSnapshot();
      const screen = (s: typeof o) =>
        s
          ? ownerScreen(
              s.fixedOwner,
              s.me,
              s.view?.loadFailed === true,
              s.view?.ownerLoading === true,
            )
          : null;
      looks.push({
        installed: t.hostGame() !== null,
        owner: screen(o),
        ownerPicture: pictureOf(ownerBoard),
        guest: screen(g),
        guestPicture: pictureOf(guestBoard),
      });
    };
    // The old page dies before its own last write lands (a real reload's pagehide).
    dropKinds = ["linkLost", "background", "leave", "release"];
    const old = page;
    owner().destroy();
    old.dispose();
    const reloading = drive(t.reload(0));
    const giveUp = Date.now() + 20_000; // a guard against a hang only
    while (t.hostGame() === null && Date.now() < giveUp) {
      await step();
      look();
    }
    await reloading;
    dropKinds = [];
    for (let i = 0; i < 20; i++) {
      await step();
      look();
    }
    const holding = looks.filter((l) => !l.installed);
    const after = looks.filter((l) => l.installed);
    expect(holding.length, "the world was held back while the save was read").toBeGreaterThan(0);
    // Until the saved world is in: the owner sees the loading slip and no picture at all.
    for (const l of holding) {
      expect(l.owner, "the owner's slip while the world loads").toBe("loading");
      expect(l.ownerPicture, "the owner shows no picture yet").toBeUndefined();
      // The guest: its last picture, frozen, under a slip ("Waiting for…", then "loading").
      expect(["waiting", "loading"], "the guest's slip").toContain(l.guest);
      expect(l.guestPicture, "the guest keeps its last picture").toBe(lastSeen);
    }
    // Then the saved world itself (the newest copy), on both: what the owner sees first is it.
    const ownerFirst = after.find((l) => l.ownerPicture !== undefined)?.ownerPicture as number;
    expect(ownerFirst, "the owner's first picture: the save").toBeGreaterThanOrEqual(saved);
    expect(ownerFirst).toBeLessThan(saved + 30);
    // The guest goes from its last picture straight to the saved world: never anything between,
    // and no empty board unless its slip covers it.
    for (const l of after) {
      if (l.guestPicture === undefined) {
        expect(l.guest, `an empty board under the slip ${JSON.stringify(after)}`).toBe("loading");
      }
    }
    const guestPictures = after
      .map((l) => l.guestPicture)
      .filter((p): p is number => p !== undefined && p !== lastSeen);
    expect(guestPictures.length).toBeGreaterThan(0);
    for (const p of guestPictures) expect(p).toBeGreaterThanOrEqual(saved);
    expect(after.at(-1)?.owner, "no slip once the world is in").toBeNull();
    expect(after.at(-1)?.guest).toBeNull();
  });

  test("without copies the same reload goes back to the last full save (the blocker, as it was)", async () => {
    await newWorld();
    await idle(20);
    await play(30);
    const before = host().game.ticks;
    await reloadThatDies();
    expect(before - host().game.ticks).toBeGreaterThan(800);
  });

  test("a full save that landed after the copies is what loads, and the copy is gone", async () => {
    recoveryOn = { everyMs: 40, autosaveMs: 100_000_000 };
    await newWorld();
    await idle(20);
    await play(12, "written");
    await drive(controller().saveNow({ kind: "background", pause: false }));
    const saved = (await store.get(worldGame.id, "w-first"))?.revision;
    expect(saved).toBe(2);
    const fullTicks = writes[writes.length - 1]?.ticks as number;
    expect(fullTicks).toBeGreaterThan(300);
    await reloadThatDies();
    // The full save, or a copy made after it: never a copy from before it.
    expect(host().game.ticks).toBeGreaterThanOrEqual(fullTicks);
  });

  test("the first full saves are lost and the page hides right after Start: a row still comes, and a reload finds the world", async () => {
    recoveryOn = { everyMs: 40, autosaveMs: 100_000_000 };
    loseFull = 2; // the save of the first moment and the hide's save never reach the device
    // Every full save after those two waits at the gate until the check below is done: the
    // retries (a growing wait, and at once when a copy finds no row) cannot write the row early.
    const gate: (() => void)[] = [];
    holdFull = gate;
    await newWorld({ firstRow: false });
    controller().onHidden();
    await t.setVisible(0, false);
    // Both lost saves reached the device layer (in whichever order the triggers came).
    await eventually(() => expect(loseFull).toBe(0));
    expect(await store.get(worldGame.id, "w-first"), "no row yet").toBeNull();
    holdFull = null;
    for (const release of gate.splice(0)) release();
    await t.setVisible(0, true);
    controller().onVisible();
    // Tried again, with a wait that grows, until a row exists.
    await vi.waitFor(async () => expect(await store.get(worldGame.id, "w-first")).not.toBeNull(), {
      timeout: 8000,
      interval: 50,
    });
    await idle(10);
    await t.ticks(30);
    await reloadThatDies();
    expect(view()?.loadFailed).toBeUndefined();
    expect(owner().saveLost()).toBeNull();
    expect(t.hub.snapshot().rooms).toHaveLength(1);
    expect(controller().boundWorldId).toBe("w-first");
  });

  test("a copy that cannot be written costs nothing: the reload loads the full save", async () => {
    recoveryOn = { everyMs: 40, autosaveMs: 100_000_000 };
    await newWorld();
    await idle(20);
    // Every copy fails on the device (the write is lost); full saves still work.
    failCopies = true;
    await play(9, "tried");
    expect(controller().getState().error, "a lost copy shows no error").toBeNull();
    const before = host().game.ticks;
    await reloadThatDies();
    expect(view()?.loadFailed).toBeUndefined();
    expect(host().game.ticks).toBeLessThan(before);
    expect(host().game.ticks).toBeLessThan(20); // the first row
  });
});

// -- the holds of the owner's run, with a `world` game (its worker outlives the link) -----------

describe("world game: every hold ends (the world runs with copies on, a sheet says why not, or the page left)", () => {
  /** As GameShell's visibility listener: the controller first, then the session. */
  async function hide() {
    controller().onHidden();
    await t.setVisible(0, false);
  }
  async function show() {
    await t.setVisible(0, true);
    controller().onVisible();
  }
  /**
   * Steps (play goes on, so each copy sees a new tick) until a recovery copy past the first
   * `written` lands. The copies run on real timers and real IndexedDB work: the end is the copy
   * landing, not a number of steps; the deadline only guards against a hang.
   */
  async function untilCopy(written: number) {
    const giveUp = Date.now() + 20_000;
    while (recoveries.length <= written && Date.now() < giveUp) await step();
  }
  async function expectRunning() {
    await idle(10);
    const c = controller();
    expect(c.getState().error).toBeNull();
    expect(c.getState().waiting).toBeNull();
    expect(c.getState().fenced).toBe(false);
    const tick = host().tick;
    const written = recoveries.length;
    await idle(30);
    expect(host().tick, "the world runs").toBeGreaterThan(tick);
    await untilCopy(written);
    expect(recoveries.length, "the recovery copies are on").toBeGreaterThan(written);
  }
  async function playing() {
    recoveryOn = { everyMs: 20 };
    await newWorld();
    await idle(20);
  }
  const finalize = (phase: "leave" | "finish" | "move", proceed: () => Promise<void>) =>
    controller().finalize(
      phase === "move"
        ? {
            phase,
            kind: "release",
            stopOnFenced: true,
            canDiscard: false,
            onProceedError: "cancel",
            proceed,
          }
        : {
            phase,
            kind: "leave",
            canDiscard: true,
            onProceedError: phase === "leave" ? "release" : "cancel",
            proceed,
          },
    );

  // The four real-session hold cases of world-lifecycle.test.ts, again with a `world` game.

  test("Retry after a failed background save: the world goes on at once, no hide and show needed", async () => {
    await playing();
    failSaves = true;
    await hide();
    await idle(30);
    await show();
    await idle(20);
    expect(controller().getState().error, "the save error sheet").not.toBeNull();
    const tick = host().tick;
    await idle(20);
    expect(host().tick, "the sheet holds the run").toBe(tick);
    failSaves = false;
    await drive(controller().retry());
    await expectRunning();
  });

  test("Back to lobby that fails while the background save held the run: it runs, copies come back", async () => {
    await playing();
    await hide();
    const finishing = finalize("finish", async () => {
      throw new Error("the room refused");
    }).catch(() => "failed");
    await show();
    expect(await drive(finishing)).toBe("failed");
    await expectRunning();
  });

  test("the move whose final capture times out stops on its sheet; Stay here: it runs, copies on", async () => {
    await playing();
    await hide();
    await idle(5);
    t.freezeSimulation(0);
    let handoff = false;
    const moving = finalize("move", async () => {
      handoff = true;
    });
    await show();
    await idle(150);
    expect(controller().getState().error?.phase, "a sheet says why not").toBe("move");
    expect(handoff).toBe(false);
    controller().cancelFinalize();
    expect(await drive(moving)).toBe("stopped");
    await t.wakeSimulation(0);
    await expectRunning();
  });

  test("hide, link drop and back, show: it runs, copies on", async () => {
    await playing();
    await hide();
    await idle(5);
    await t.disconnect(0);
    await idle(5);
    await t.reconnect(0);
    await idle(20);
    await show();
    await expectRunning();
  });

  // Review items.

  test("Leave while the worker does not answer, after the world's first save: the sheet, never a silent leave", async () => {
    await playing();
    expect(writes.length, "the first save came in through onCapture").toBeGreaterThan(0);
    t.freezeSimulation(0);
    let left = false;
    const leaving = finalizeLeave(controller(), async () => {
      left = true;
    });
    await idle(150);
    expect(left, "no leave without the save").toBe(false);
    expect(controller().getState().error?.phase).toBe("leave");
    await t.wakeSimulation(0);
    await drive(controller().retry());
    expect(await drive(leaving)).toBe("done");
    expect(left).toBe(true);
  });

  test("the move's write fails, the link drops, Stay here, the link comes back: the world runs", async () => {
    await playing();
    failSaves = true;
    const moving = finalize("move", async () => {});
    await until(() => controller().getState().error !== null, 10);
    await t.disconnect(0);
    await idle(5);
    controller().cancelFinalize();
    failSaves = false;
    expect(await drive(moving)).toBe("stopped");
    await idle(5);
    await t.reconnect(0);
    await idle(30);
    // The failed write's sheet is gone with the move; a later save clears any other.
    await expectRunning();
  });

  test("the hide's own save finds another tab took the world: stopped here, the bar says so", async () => {
    await playing();
    const other = await store.open(saveGame, "w-first", { steal: true });
    if (!other.ok) throw new Error(other.message);
    await hide();
    await idle(30);
    await show();
    const c = controller();
    // The hide's save (or a copy) finds the takeover once its IndexedDB work is done.
    await eventually(() => expect(c.getState().fenced).toBe(true));
    expect(c.getState().error).toBeNull();
    const tick = host().tick;
    await idle(60);
    expect(host().tick, "this tab does not run the world").toBe(tick);
    expect(c.holdsRun()).toBe(true);
    expect(c.hosting?.(), "still the host: the bar says leaving closes the room").toBe(true);
    other.writer.release();
  });

  test("the takeover is found while the worker does not answer: the world stays stopped once it does", async () => {
    await playing();
    failSaves = true;
    await drive(controller().saveDayEnd()); // fails: the sheet, its capture kept for Retry
    expect(controller().getState().error).not.toBeNull();
    const other = await store.open(saveGame, "w-first", { steal: true });
    if (!other.ok) throw new Error(other.message);
    failSaves = false;
    t.freezeSimulation(0); // the stopping capture will time out
    await drive(controller().retry()); // Retry finds the takeover
    expect(controller().getState().fenced).toBe(true);
    await idle(150); // past the capture's 1 s
    await t.wakeSimulation(0);
    await idle(20);
    const tick = host().tick;
    await idle(60);
    expect(host().tick, "the bar says stopped, and it is").toBe(tick);
    other.writer.release();
  });

  test("another tab takes the world while it plays: it stops here too", async () => {
    await playing();
    const other = await store.open(saveGame, "w-first", { steal: true });
    if (!other.ok) throw new Error(other.message);
    await drive(controller().saveDayEnd());
    await idle(30);
    expect(controller().getState().fenced).toBe(true);
    const tick = host().tick;
    await idle(60);
    expect(host().tick, "this tab does not run the world").toBe(tick);
    other.writer.release();
  });

  // The hold table, on the real session with a `world` game.

  type Kind = "background" | "leave" | "finish" | "move";
  type Way = "success" | "fail+retry" | "cancel" | "link drop" | "hide/show" | "proceed fails";
  const expected = (kind: Kind, way: Way) => {
    if (kind === "background") return "running";
    if (way === "cancel") return "running";
    if (way === "proceed fails") return kind === "leave" ? "left" : "running";
    return "left";
  };
  for (const kind of ["background", "leave", "finish", "move"] as Kind[]) {
    for (const way of [
      "success",
      "fail+retry",
      "cancel",
      "link drop",
      "hide/show",
      "proceed fails",
    ] as Way[]) {
      test(`table: ${kind} × ${way}`, async () => {
        await playing();
        const c = controller();
        if (way === "fail+retry") failSaves = true;
        let proceeded = false;
        let finalizing: Promise<unknown> | null = null;
        if (kind === "background") await hide();
        else {
          finalizing = finalize(kind, async () => {
            if (way === "proceed fails") {
              if (kind === "leave") proceeded = true; // the page's own leave error
              throw new Error("no link");
            }
            proceeded = true;
          }).catch(() => null);
        }
        if (way === "fail+retry") {
          await until(() => c.getState().error !== null, 10);
          if (kind === "background") await show();
          failSaves = false;
          await drive(c.retry());
        } else if (way === "cancel") {
          c.cancelFinalize(); // Stay here at once, while the worker answers the capture
        } else if (way === "link drop") {
          await t.disconnect(0);
          await idle(5);
          await t.reconnect(0);
          await idle(20);
        } else if (way === "hide/show") {
          c.onHidden();
          await idle(10);
          c.onVisible();
        }
        if (finalizing) await drive(finalizing);
        if (kind === "background") await show();
        await idle(10);
        let end: string;
        if (proceeded) end = "left";
        else if (c.getState().error !== null || c.getState().fenced) end = "sheet";
        else {
          await expectRunning();
          end = "running";
        }
        expect(end).toBe(expected(kind, way));
      });
    }
  }
});
