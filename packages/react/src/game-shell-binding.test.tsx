// @vitest-environment jsdom
/// <reference types="node" />
/**
 * 2B: a save row is only ever replaced by a newer state of its own world, and saving never stops
 * without the owner being told. The real GameShell, world controller and save store (on
 * fake-indexeddb) around a fake real-time session that models one relay room: its round, tick,
 * day and the world lineage the round plays (the toy state's `note`).
 */
import "fake-indexeddb/auto";
import { createEnvelope, type SaveEnvelope, type SaveKind } from "@games/game";
import type { Json } from "@games/protocol";
import {
  type CaptureOptions,
  createRealtimeSession,
  type RealtimeCapture,
  type RestoreOutcome,
} from "@games/realtime";
import { IDBFactory } from "fake-indexeddb";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { GameShell } from "./GameShell";
import { createSaveStore, type SaveStore, type WorldWriter } from "./save-store";
import {
  createFakeLocks,
  type Faults,
  flakyFactory,
  REAL_RELOAD_ORDER,
  toyGame,
  toyRun,
  toyState,
} from "./save-test-util";
import type { AnyGameModule } from "./types";
import { useWorldSave } from "./world-context";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock("@games/realtime", async (original) => {
  const real = await original<typeof import("@games/realtime")>();
  return { ...real, createRealtimeSession: vi.fn(), workerPort: vi.fn() };
});
vi.mock("./Chat", () => ({ Chat: () => null }));

const CODE = "ABC234";
const SEAT = `games:seat:toy:${CODE}`;
const WORLD_KEY = `games:world:toy:${CODE}`;

// -- the relay room the fake sessions share ----------------------------------------------

interface RoomModel {
  exists: boolean;
  phase: "lobby" | "playing";
  round: number;
  tick: number;
  day: number;
  /** Which world the round plays: a fresh Start makes a new one, a Start from a save keeps its. */
  lineage: string;
  ended: boolean;
}
let room: RoomModel;
let lineages = 0;

type Options = Record<string, unknown> & {
  onCapture?: (c: RealtimeCapture) => void;
  stampCapture?: () => unknown;
  onRunStart?: (e: { usedSave: boolean; round: number }) => void;
  restore?: {
    load(): Promise<RestoreOutcome> | null;
    loadForStart?(): Promise<RestoreOutcome> | null;
  };
  fromSave?: SaveEnvelope;
};

interface Fake {
  options: Options;
  snap: Record<string, unknown>;
  /** This page runs the room's round (the host's worker). */
  running: boolean;
  set(patch: Record<string, unknown>): void;
  start(): void;
  close(closed: { reason: string; why?: string; code?: string }): void;
  loadFailed: boolean;
  destroy: ReturnType<typeof vi.fn>;
}
const fakes: Fake[] = [];
/** The owner page's events in order, as REAL_RELOAD_ORDER names them. */
const events: string[] = [];

const captureOf = (kind: SaveKind, ended: boolean, stamp: unknown): RealtimeCapture => {
  const { tick, round, day, lineage } = room;
  const state = toyState({ day, note: lineage });
  return {
    kind,
    tick,
    round,
    state,
    run: toyRun({ tick, round }),
    ended,
    ...(stamp !== undefined && { stamp }),
    toEnvelope: (world: Parameters<RealtimeCapture["toEnvelope"]>[0]) =>
      createEnvelope(toyGame, { ...world, kind, ended, run: toyRun({ tick, round }), state }),
  } as RealtimeCapture;
};

function makeFake(options: Options) {
  const listeners = new Set<() => void>();
  let shared: Promise<RestoreOutcome> | null = null;
  let startSave: SaveEnvelope | null = options.fromSave ?? null;
  const f = {
    options,
    running: false,
    loadFailed: false,
    snap: {
      status: "connected",
      code: null,
      me: "p1",
      isHost: true,
      isOwner: true,
      isPlayer: true,
      phase: null,
      players: [],
      config: {},
      view: null,
      closed: null,
      drainAt: null,
      fixedOwner: null,
      roomMeta: null,
    } as Record<string, unknown>,
  } as Fake;
  const notify = () => {
    f.snap = { ...f.snap };
    for (const l of [...listeners]) l();
  };
  f.set = (patch) => {
    Object.assign(f.snap, patch);
    notify();
  };
  const view = () =>
    room.phase === "playing"
      ? { seat: 0, game: null, result: null, joiners: [], inputEnabled: true }
      : null;
  const enter = () =>
    f.set({
      code: CODE,
      phase: room.phase,
      view: view(),
      fixedOwner: { creator: "p1", deadline: null, loading: false },
      players: [
        { id: "p1", name: "Ann", ready: true, connected: true, isOwner: true, isYou: true },
      ],
    });
  /** The runtime's teardown capture: stamped at the trigger, answered a moment later. */
  const teardown = () => {
    if (!f.running) return;
    f.running = false;
    const stamp = options.stampCapture?.();
    const capture = captureOf("linkLost", false, stamp);
    setTimeout(() => options.onCapture?.(capture), 20);
  };
  const ask = (viaStart: boolean) => {
    if (!viaStart) events.push(`load:phase=${f.snap.phase}`);
    if (shared) return shared;
    const asked = (viaStart ? options.restore?.loadForStart?.() : options.restore?.load()) ?? null;
    shared = asked;
    return asked;
  };
  f.start = () => {
    const usedSave = startSave !== null && !startSave.ended;
    if (usedSave && startSave) {
      const data = startSave.data as { day: number; note: string };
      room.lineage = data.note;
      room.day = data.day;
      room.tick = startSave.run.tick;
    } else {
      room.lineage = `L${++lineages}`;
      room.day = 1;
      room.tick = 0;
    }
    startSave = null;
    room.round++;
    room.phase = "playing";
    room.ended = false;
    f.running = true;
    options.onRunStart?.({ usedSave, round: room.round });
    enter();
  };
  f.close = (closed) => {
    teardown();
    if (["left", "kicked", "room-closed", "resume-failed"].includes(closed.reason)) {
      localStorage.removeItem(SEAT);
    }
    f.set({ closed, status: "closed" });
  };
  f.destroy = vi.fn(() => teardown());
  const session = {
    create: vi.fn(async () => {
      Object.assign(room, { exists: true, phase: "lobby", round: 0, tick: 0, day: 0 });
      localStorage.setItem(SEAT, "token");
      enter();
      return CODE;
    }),
    join: vi.fn(async () => {}),
    resume: vi.fn(async () => {
      if (!room.exists) throw Object.assign(new Error("gone"), { code: "room-not-found" });
      if (room.phase === "lobby") {
        enter();
        void ask(true)?.then((outcome) => {
          if (outcome.status === "save" && !(outcome.envelope as SaveEnvelope).ended) {
            startSave ??= outcome.envelope as SaveEnvelope;
          }
        });
        return;
      }
      // Host of a running round as the fixed owner: the runtime asks for the load while the
      // snapshot has the room and its owner but no phase yet (REAL_RELOAD_ORDER), then the phase.
      f.set({
        code: CODE,
        fixedOwner: { creator: "p1", deadline: null, loading: true },
        phase: null,
      });
      const load = ask(false);
      enter();
      if (load === null) {
        f.running = true;
        return;
      }
      const outcome = await load;
      if (outcome.status === "save") {
        const env = outcome.envelope as SaveEnvelope;
        const data = env.data as { day: number; note: string };
        room.lineage = data.note;
        room.day = data.day;
        room.tick = env.run.tick;
        f.running = true;
      } else if (outcome.status === "missing") f.running = true;
      else f.loadFailed = true;
    }),
    hasSeat: () => localStorage.getItem(SEAT) !== null,
    leave: vi.fn(),
    leaveConfirmed: vi.fn(async () => {
      room.exists = false;
      f.running = false;
      localStorage.removeItem(SEAT);
    }),
    destroy: f.destroy,
    getSnapshot: () => f.snap,
    subscribe: (l: () => void) => {
      listeners.add(l);
      return () => void listeners.delete(l);
    },
    act: vi.fn(async () => {}),
    setReady: vi.fn(async () => {}),
    configure: vi.fn(async () => {}),
    start: vi.fn(async () => f.start()),
    backToLobby: vi.fn(async () => {
      room.phase = "lobby";
      f.running = false;
      enter();
    }),
    setRoomMeta: vi.fn((meta: Json) => f.set({ roomMeta: meta })),
    serverNow: () => Date.now(),
    rtt: () => null,
    chat: {},
    attach: () => ({ detach() {}, setControls() {}, frame: () => ({}) }),
    capture: vi.fn(async (o: CaptureOptions = {}) => {
      const stamp = options.stampCapture?.();
      await Promise.resolve();
      if (!f.running) return null;
      room.tick += 1;
      if (o.ended) room.ended = true;
      return captureOf(o.kind ?? "leave", o.ended ?? false, stamp);
    }),
    resumeCapture: vi.fn(),
    fence: vi.fn(() => ({ release() {}, cancel() {}, setError() {} })),
    pickSave: vi.fn((envelope: SaveEnvelope | null) => {
      if (room.phase !== "lobby") return false;
      startSave = envelope;
      return true;
    }),
    retryLoad: vi.fn(),
    kept: { get: () => ({ state: "missing" }), keys: () => [] },
    approveJoiners: () => false,
    joiners: () => [],
    letIn: () => false,
    refuse: () => false,
  };
  fakes.push(f);
  return Object.assign(f, { session });
}

vi.mocked(createRealtimeSession).mockImplementation(
  ((_definition: unknown, options: Options) =>
    (makeFake(options) as unknown as { session: never }).session) as never,
);

// -- the game ---------------------------------------------------------------------------

let api: ReturnType<typeof useWorldSave> = null;
const Board = ({ backToLobby }: { backToLobby(): Promise<void> }) => {
  api = useWorldSave();
  if (api !== null && !events.includes("controller")) events.push("controller");
  return (
    <button type="button" onClick={() => void backToLobby().catch(() => {})}>
      board-lobby
    </button>
  );
};
const savesModule = {
  kind: "realtime",
  definition: {
    id: "toy",
    version: 2,
    minPlayers: 1,
    maxPlayers: 4,
    defaultConfig: {},
    owner: "fixed",
    saves: toyGame.saves,
  },
  title: "Toy",
  description: "",
  Board,
  createWorker: () => {
    throw new Error("no worker");
  },
} as unknown as AnyGameModule;

// -- the store, every written row logged ---------------------------------------------------

interface Written {
  worldId: string;
  revision: number;
  lineage: string;
  round: number;
  tick: number;
  day: number;
}
let writes: Written[];
let store: SaveStore;
let faults: Faults;

/** The store the shell uses: every Written result is logged with what it wrote. */
function loggedStore(inner: SaveStore): SaveStore {
  // This test's log: a late write of the test before (its page lingers) never lands in it.
  const into = writes;
  const wrap = (writer: WorldWriter): WorldWriter => {
    const log = async (
      envelope: SaveEnvelope,
      result: Promise<Awaited<ReturnType<WorldWriter["save"]>>>,
    ) => {
      const r = await result;
      // A capture another one replaced in the queue resolves with the newer one's result.
      if (r.status === "written" && r.revision === envelope.revision) {
        const data = envelope.data as { day: number; note: string };
        into.push({
          worldId: writer.worldId,
          revision: envelope.revision,
          lineage: data.note,
          round: envelope.run.round,
          tick: envelope.run.tick,
          day: data.day,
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
      saveRecovery: (envelope, copyOptions) => writer.saveRecovery(envelope, copyOptions),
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
      const opened = await inner.open(game, worldId, o);
      return opened.ok ? { ...opened, writer: wrap(opened.writer) } : opened;
    },
  };
}

// -- harness ----------------------------------------------------------------------------

let roots: { host: HTMLElement; root: Root }[] = [];

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  localStorage.setItem("games:name", "Ann");
  fakes.length = 0;
  events.length = 0;
  writes = [];
  lineages = 0;
  room = { exists: false, phase: "lobby", round: 0, tick: 0, day: 0, lineage: "", ended: false };
  api = null;
  faults = { failTx: 0, hangTx: false, blockedOpen: false };
  vi.stubGlobal("CompressionStream", undefined);
  store = loggedStore(
    createSaveStore({
      idb: flakyFactory(new IDBFactory(), faults),
      locks: createFakeLocks(),
      storage: null,
      retryDelayMs: 1,
    }),
  );
  vi.mocked(createRealtimeSession).mockClear();
});
afterEach(() => {
  for (const r of roots) {
    act(() => r.root.unmount());
    r.host.remove();
  }
  roots = [];
  vi.unstubAllGlobals();
});

const wait = (ms = 60) => act(async () => void (await new Promise((r) => setTimeout(r, ms))));
const tab = (i = roots.length - 1) => roots[i] as { host: HTMLElement; root: Root };
const text = (i?: number) => tab(i).host.textContent ?? "";
const button = (label: string, i?: number) =>
  [...tab(i).host.querySelectorAll("button")].find((b) => b.textContent === label) as
    | HTMLButtonElement
    | undefined;
const click = async (label: string, i?: number) => {
  const el = button(label, i);
  expect(el, label).toBeTruthy();
  await act(async () => el?.click());
  await wait();
};
const last = () => fakes[fakes.length - 1] as Fake;

/** A new tab (or the reloaded page) of the game. With a seat on file it resumes the room. */
async function openTab() {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  roots.push({ host, root });
  if (localStorage.getItem(SEAT) !== null) localStorage.setItem("games:last:toy", CODE);
  await act(async () =>
    root.render(<GameShell game={savesModule} relayUrl="ws://relay.test" saveStore={store} />),
  );
  await wait(120);
}
/** Closes the tab: unmounts it (the worker's teardown capture still arrives). */
async function closeTab(i = roots.length - 1) {
  const r = tab(i);
  await act(async () => r.root.unmount());
  r.host.remove();
  roots.splice(i, 1);
  await wait(150);
}
/** The room is created and its lobby shows (store work and the deferred create are done). */
async function untilLobby() {
  for (let i = 0; i < 40 && !text().includes("Invite code"); i++) await wait(50);
  expect(text()).toContain("Invite code");
}
async function newWorld() {
  await openTab();
  await click("Create a room");
  await untilLobby();
  await wait(100);
}
async function continueWorld() {
  await newWorld();
  await click("My worlds");
  await wait(60);
  await act(async () => (tab().host.querySelector(".world-open") as HTMLElement).click());
  await wait(200);
}
async function start(f = last()) {
  await act(async () => f.start());
  await wait(120);
}
/** Play on: the room's round moves on by a day. */
function playDay() {
  room.tick += 100;
  room.day += 1;
}
async function dayEnd(ended = false) {
  await act(async () => void (await api?.saveDayEnd({ ended })));
  await wait(120);
}
async function seedRow(worldId: string, day: number, lineage: string) {
  const opened = await store.open(toyGame, worldId, { steal: true });
  if (!opened.ok) throw new Error(opened.message);
  await opened.writer.save(
    createEnvelope(toyGame, {
      worldId,
      name: "Old world",
      createdAt: 1,
      savedAt: 2,
      kind: "dayEnd",
      ended: false,
      revision: opened.writer.nextRevision(),
      run: toyRun({ tick: day * 100, round: 1 }),
      state: toyState({ day, note: lineage }),
    }),
  );
  opened.writer.release();
  await wait(20);
}

describe("finding 2: a close that keeps the seat keeps the world key", () => {
  test("tab B takes the room, tab A closes late (replaced): the world key stays for B's reload", async () => {
    await newWorld();
    await start();
    playDay();
    await dayEnd();
    const worldId = localStorage.getItem(WORLD_KEY);
    expect(worldId).toBeTruthy();
    const a = last();
    // Tab B resumes the same seat; A hears `replaced` only afterwards.
    a.running = false;
    await openTab();
    await act(async () => a.close({ reason: "replaced" }));
    await wait();
    expect(localStorage.getItem(WORLD_KEY)).toBe(worldId);
  });
});

describe("the fake session keeps the real session's order of events", () => {
  test("reload mid-day: the load is asked before the phase is known, then the world (REAL_RELOAD_ORDER)", async () => {
    await newWorld();
    await start();
    playDay();
    await closeTab();
    events.length = 0;
    localStorage.removeItem(WORLD_KEY);
    await openTab();
    expect(events.slice(0, 2)).toEqual(REAL_RELOAD_ORDER);
  });
});

describe("finding 2: an owner resume with no world key does not run unsaved", () => {
  test("the owner is told, and the run is saved under a world of its own", async () => {
    await newWorld();
    await start();
    playDay();
    await closeTab();
    localStorage.removeItem(WORLD_KEY);
    await openTab();
    expect(text()).toContain("was not found on this device");
    playDay();
    await dayEnd();
    const latest = writes.at(-1);
    expect(latest?.lineage).toBe(room.lineage);
    expect(latest?.tick).toBe(room.tick);
  });
});

describe("finding 4: an unbound run leaves no world key to another run, and the sheet offers Leave", () => {
  test("Start without the save, the new world cannot be opened: no old key, Leave without saving is there", async () => {
    await seedRow("w-old", 12, "LS");
    await continueWorld();
    await start(); // from the save
    expect(room.lineage).toBe("LS");
    playDay();
    await dayEnd(true);
    // That world is over, and no other one can be opened: the lobby has nothing to go on with.
    store.open = async () => ({ ok: false, code: "unavailable", message: "No worlds today" });
    await click("board-lobby");
    await start(); // without a save: a new world that cannot be opened
    await wait(150);
    expect(text()).toContain("The world could not be saved.");
    expect(localStorage.getItem(WORLD_KEY)).not.toBe("w-old");
    expect(button("Leave without saving")).toBeTruthy();
  });
});

// -- the invariants ------------------------------------------------------------------------

const TOLD = [
  "The world could not be saved.",
  "was not found on this device",
  "This tab no longer saves.",
];

/**
 * I1: a stored row is never replaced by another run's state or by an older state of its own run.
 * Per world, in write order: one lineage (the world the rows hold), rising revisions, and tick and
 * day that never go back.
 */
function expectI1() {
  const byWorld = new Map<string, Written[]>();
  for (const w of writes) byWorld.set(w.worldId, [...(byWorld.get(w.worldId) ?? []), w]);
  for (const [worldId, rows] of byWorld) {
    const first = rows[0] as Written;
    for (const [i, row] of rows.entries()) {
      const label = `${worldId} write ${i}`;
      expect(row.lineage, label).toBe(first.lineage);
      if (i === 0) continue;
      const before = rows[i - 1] as Written;
      expect(row.revision, label).toBeGreaterThan(before.revision);
      expect(row.tick, label).toBeGreaterThanOrEqual(before.tick);
      expect(row.day, label).toBeGreaterThanOrEqual(before.day);
    }
  }
}

/**
 * I2: while a run of the world plays on the owner's page, saving does not stop silently: a day
 * end now either writes this run's state, or the page tells the owner why not.
 */
async function expectI2(i?: number) {
  expect(room.phase).toBe("playing");
  playDay();
  const count = writes.length;
  await dayEnd();
  const saved = writes.slice(count).some((w) => w.lineage === room.lineage && w.tick === room.tick);
  const told = TOLD.some((t) => text(i).includes(t));
  expect(saved || told, `saved or told (page: ${text(i).slice(0, 80)})`).toBe(true);
}

/** A world playing on day 2 with one save, on the owner's page. */
async function playing() {
  await newWorld();
  await start();
  playDay();
  await dayEnd();
  playDay();
}

interface CloseCase {
  name: string;
  closed: { reason: string; why?: string; code?: string } | null;
  /** The seat is kept: the world key stays and a reload resumes the room. */
  kept: boolean;
}

const closeCases: CloseCase[] = [
  { name: "left", closed: { reason: "left" }, kept: false },
  { name: "kicked", closed: { reason: "kicked" }, kept: false },
  { name: "room-closed (update)", closed: { reason: "room-closed", why: "update" }, kept: false },
  {
    name: "room-closed (owner-gone)",
    closed: { reason: "room-closed", why: "owner-gone" },
    kept: false,
  },
  {
    name: "room-closed (owner-left)",
    closed: { reason: "room-closed", why: "owner-left" },
    kept: false,
  },
  { name: "room-closed", closed: { reason: "room-closed" }, kept: false },
  {
    name: "resume-failed (room-not-found)",
    closed: { reason: "resume-failed", code: "room-not-found" },
    kept: false,
  },
  {
    name: "resume-failed (bad-token)",
    closed: { reason: "resume-failed", code: "bad-token" },
    kept: false,
  },
  { name: "replaced", closed: { reason: "replaced" }, kept: true },
  { name: "outdated", closed: { reason: "outdated" }, kept: true },
  { name: "game-mismatch", closed: { reason: "game-mismatch" }, kept: true },
  { name: "error", closed: { reason: "error" }, kept: true },
  { name: "local (the page goes, no close)", closed: null, kept: true },
];

describe("invariants over every closed reason", () => {
  test.each(closeCases)("$name", async ({ closed, kept }) => {
    await playing();
    await expectI2();
    const worldId = localStorage.getItem(WORLD_KEY);
    expect(worldId).toBeTruthy();
    if (closed) {
      await act(async () => last().close(closed));
      await wait(150);
      expect(localStorage.getItem(WORLD_KEY) !== null, "world key kept").toBe(kept);
      if (!kept) room.exists = false;
    }
    await closeTab();
    expect(localStorage.getItem(WORLD_KEY) !== null, "world key after the tab").toBe(kept);
    if (kept) {
      // The page comes back: it resumes the seat and recovers its world from the row.
      await openTab();
      expect(localStorage.getItem(WORLD_KEY)).toBe(worldId);
      await expectI2();
    }
    expectI1();
  });
});

describe("invariants over every moment", () => {
  test("unmount mid-day", async () => {
    await playing();
    await expectI2();
    playDay();
    await closeTab();
    expect(writes.at(-1)).toMatchObject({ lineage: room.lineage, tick: room.tick });
    expectI1();
  });

  test("reload mid-day", async () => {
    await playing();
    await closeTab();
    await openTab();
    await expectI2();
    expectI1();
  });

  test("reload in lobby, then Start", async () => {
    await newWorld();
    await closeTab();
    await openTab();
    await untilLobby();
    await start();
    await expectI2();
    expectI1();
  });

  test("Start from save", async () => {
    await seedRow("w-old", 12, "LS");
    await continueWorld();
    await start();
    expect(room.lineage).toBe("LS");
    await expectI2();
    expect(writes.at(-1)?.worldId).toBe("w-old");
    expectI1();
  });

  test("Back to lobby, then Start: on with the same world", async () => {
    await seedRow("w-old", 12, "LS");
    await continueWorld();
    await start();
    playDay();
    await click("board-lobby");
    await wait(100);
    await start();
    expect(room.lineage).toBe("LS");
    await expectI2();
    expect(new Set(writes.map((w) => w.worldId))).toEqual(new Set(["w-old"]));
    expectI1();
  });

  test("Back to lobby, New world, then Start: a world of its own, and the old one stays", async () => {
    await seedRow("w-old", 12, "LS");
    await continueWorld();
    await start();
    playDay();
    await click("board-lobby");
    await wait(100);
    const old = await store.get("toy", "w-old");
    await click("New world");
    await wait(100);
    await start();
    expect(room.lineage).not.toBe("LS");
    await expectI2();
    expect(writes.at(-1)?.worldId).not.toBe("w-old");
    expect((await store.get("toy", "w-old"))?.revision).toBe(old?.revision);
    expectI1();
  });

  test("Back to lobby after game over, then Start", async () => {
    await playing();
    await dayEnd(true);
    await click("board-lobby");
    await start();
    await expectI2();
    expectI1();
    const ended = (await store.list("toy")).filter((row) => row.ended);
    expect(ended).toHaveLength(1);
  });

  test("Continue, Back to lobby, Start, unmount at once", async () => {
    await seedRow("w-old", 12, "LS");
    await continueWorld();
    await start();
    playDay();
    await dayEnd();
    await click("board-lobby");
    const f = last();
    const r = tab();
    await act(async () => {
      f.start();
      r.root.unmount();
    });
    r.host.remove();
    roots.pop();
    await wait(400);
    const old = await store.get("toy", "w-old");
    expect(old?.meta.day).toBe(13);
    expectI1();
  });

  test("two tabs of one world", async () => {
    await playing();
    const worldId = localStorage.getItem(WORLD_KEY);
    const a = last();
    // Tab B resumes the seat and recovers the world; A hears `replaced` afterwards.
    await openTab();
    // A live tab A never lets go of the world's lock: B waits in its line (600 ms), then steals.
    await wait(700);
    await act(async () => a.close({ reason: "replaced" }));
    await wait(150);
    await expectI2(1);
    await closeTab(0);
    expect(localStorage.getItem(WORLD_KEY)).toBe(worldId);
    // B reloads: the world is still found.
    await closeTab();
    await openTab();
    await expectI2();
    expect(writes.at(-1)?.worldId).toBe(worldId);
    expectI1();
  });
});
