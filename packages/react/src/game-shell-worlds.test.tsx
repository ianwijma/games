// @vitest-environment jsdom
/// <reference types="node" />
import "fake-indexeddb/auto";
import { createEnvelope, type SaveKind } from "@games/game";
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
import type { MoveResult } from "./move";
import { createSaveStore, type SaveStore } from "./save-store";
import {
  createFakeLocks,
  type Faults,
  flakyFactory,
  toyEnvelope,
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

// -- a session that stands in for the real-time one ----------------------------------------

interface Fake {
  options: Record<string, unknown>;
  snap: Record<string, unknown>;
  create: ReturnType<typeof vi.fn>;
  join: ReturnType<typeof vi.fn>;
  leaveConfirmed: ReturnType<typeof vi.fn>;
  destroy: ReturnType<typeof vi.fn>;
  setRoomMeta: ReturnType<typeof vi.fn>;
  capture: ReturnType<typeof vi.fn>;
  calls: CaptureOptions[];
  fenceHandle: {
    release: ReturnType<typeof vi.fn>;
    cancel: ReturnType<typeof vi.fn>;
    setError: ReturnType<typeof vi.fn>;
  };
  set(patch: Record<string, unknown>): void;
  order: string[];
}

const fakes: Fake[] = [];
let captureTick = 100;
let running = true;
/** Whether a seat token is "stored" for the room (a reload resumes it). */
let hasSeat = false;
/** The code the next created or joined fake room gets. */
let nextCode = "ABC234";

function makeFake(options: Record<string, unknown>): Fake {
  const listeners = new Set<() => void>();
  const order: string[] = [];
  const fenceHandle = { release: vi.fn(), cancel: vi.fn(), setError: vi.fn() };
  const f = {
    options,
    order,
    calls: [] as CaptureOptions[],
    fenceHandle,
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
  } as unknown as Fake;
  const notify = () => {
    f.snap = { ...f.snap };
    for (const l of [...listeners]) l();
  };
  f.set = (patch) => {
    Object.assign(f.snap, patch);
    notify();
  };
  const enter = () =>
    f.set({
      code: nextCode,
      phase: "lobby",
      players: [
        { id: "p1", name: "Ann", ready: true, connected: true, isOwner: true, isYou: true },
      ],
    });
  f.create = vi.fn(async () => {
    enter();
    return "ABC234";
  });
  f.join = vi.fn(async () => {
    enter();
    f.set({ isOwner: false, isHost: false });
  });
  f.leaveConfirmed = vi.fn(async () => {
    order.push("leaveConfirmed");
  });
  f.destroy = vi.fn();
  f.setRoomMeta = vi.fn((meta: Json) => {
    f.set({ roomMeta: meta });
  });
  f.capture = vi.fn(async (o: CaptureOptions = {}) => {
    f.calls.push(o);
    order.push(`capture:${o.kind ?? "leave"}`);
    if (!running) return null;
    captureTick += 10;
    const tick = captureTick;
    const kind: SaveKind = o.kind ?? "leave";
    const ended = o.ended ?? false;
    return {
      kind,
      tick,
      round: 1,
      state: toyState(),
      run: toyRun({ tick }),
      ended,
      toEnvelope: (world: Parameters<RealtimeCapture["toEnvelope"]>[0]) =>
        createEnvelope(toyGame, {
          ...world,
          kind,
          ended,
          run: toyRun({ tick }),
          state: toyState(),
        }),
    } as RealtimeCapture;
  });
  const session = {
    create: f.create,
    join: f.join,
    resume: vi.fn(async () => {}),
    hasSeat: () => hasSeat,
    leave: vi.fn(),
    leaveConfirmed: f.leaveConfirmed,
    destroy: f.destroy,
    getSnapshot: () => f.snap,
    subscribe: (l: () => void) => {
      listeners.add(l);
      return () => void listeners.delete(l);
    },
    act: vi.fn(async () => {}),
    setReady: vi.fn(async () => {}),
    configure: vi.fn(async () => {}),
    start: vi.fn(async () => {}),
    backToLobby: vi.fn(async () => {
      order.push("backToLobby");
    }),
    setRoomMeta: f.setRoomMeta,
    serverNow: () => Date.now(),
    rtt: () => null,
    chat: {},
    attach: () => ({ detach() {}, setControls() {}, frame: () => ({}) }),
    capture: f.capture,
    resumeCapture: vi.fn(),
    fence: vi.fn(() => {
      order.push("fence");
      return fenceHandle;
    }),
    retryLoad: vi.fn(),
    kept: { get: () => ({ state: "missing" }), keys: () => [] },
    approveJoiners: () => false,
    joiners: () => [],
    letIn: () => false,
    refuse: () => false,
  };
  fakes.push(f);
  return Object.assign(f, { session }) as Fake & { session: typeof session };
}

vi.mocked(createRealtimeSession).mockImplementation(
  ((_definition: unknown, options: Record<string, unknown>) =>
    (makeFake(options) as unknown as { session: never }).session) as never,
);

// -- the game ---------------------------------------------------------------------------

const definition = {
  id: "toy",
  version: 2,
  minPlayers: 1,
  maxPlayers: 4,
  defaultConfig: {},
  owner: "fixed",
  saves: toyGame.saves,
};
let api: ReturnType<typeof useWorldSave> = null;
const Board = ({
  leave,
  backToLobby,
}: {
  leave(): Promise<void>;
  backToLobby(): Promise<void>;
}) => {
  api = useWorldSave();
  return (
    <div>
      <button type="button" onClick={() => void leave().catch(() => {})}>
        board-leave
      </button>
      <button type="button" onClick={() => void backToLobby().catch(() => {})}>
        board-lobby
      </button>
      <button type="button" onClick={() => void api?.saveDayEnd()}>
        board-dayend
      </button>
      <button type="button" onClick={() => void api?.newRoomFromLastSave()}>
        board-move
      </button>
    </div>
  );
};
const savesModule = {
  kind: "realtime",
  definition,
  title: "Toy",
  description: "",
  Board,
  createWorker: () => {
    throw new Error("no worker");
  },
} as unknown as AnyGameModule;
const plainModule = {
  kind: "realtime",
  definition: { ...definition, id: "plain", saves: undefined },
  title: "Plain",
  description: "",
  Board,
  createWorker: () => {
    throw new Error("no worker");
  },
} as unknown as AnyGameModule;

// -- harness ----------------------------------------------------------------------------

let host: HTMLElement;
let root: Root;
let store: SaveStore;
let faults: Faults;
let idb: IDBFactory;

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  localStorage.setItem("games:name", "Ann");
  fakes.length = 0;
  captureTick = 100;
  running = true;
  hasSeat = false;
  api = null;
  faults = { failTx: 0, hangTx: false, blockedOpen: false };
  // jsdom's Blob cannot stream: rows are plain JSON here (the store tests cover gzip, in node).
  vi.stubGlobal("CompressionStream", undefined);
  idb = new IDBFactory();
  store = createSaveStore({
    idb: flakyFactory(idb, faults),
    locks: createFakeLocks(),
    storage: null,
    retryDelayMs: 1,
  });
  vi.mocked(createRealtimeSession).mockClear();
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});

/** Real time: the fake IndexedDB answers on timers, so a store call takes a few milliseconds. */
const wait = (ms = 60) => act(async () => void (await new Promise((r) => setTimeout(r, ms))));
const text = () => host.textContent ?? "";
const button = (label: string | RegExp) =>
  [...host.querySelectorAll("button")].find((b) =>
    typeof label === "string" ? b.textContent === label : label.test(b.textContent ?? ""),
  ) as HTMLButtonElement;
const click = async (el: HTMLElement | undefined) => {
  expect(el).toBeTruthy();
  await act(async () => el?.click());
  await wait();
};
const last = () => fakes[fakes.length - 1] as Fake;

interface ShellExtra {
  moveSite?: () => Promise<MoveResult>;
  siteVersion?: string;
}
async function mount(game: AnyGameModule, extra: ShellExtra = {}) {
  await act(async () =>
    root.render(<GameShell game={game} relayUrl="ws://relay.test" saveStore={store} {...extra} />),
  );
  await wait();
}

/** New world -> lobby. */
async function newWorld(game = savesModule, extra: ShellExtra = {}) {
  await mount(game, extra);
  await click(button("New world"));
  await click(button("Create world"));
  await wait(100);
}

/** Plays: the lobby becomes a round whose board is the test board. */
async function startPlaying() {
  await act(async () =>
    last().set({
      phase: "playing",
      view: { seat: 0, game: null, result: null, joiners: [], inputEnabled: true },
    }),
  );
  await wait();
}

/** The owner's page reloads mid-room: a stored seat, the last room and the world key are on file. */
async function reloadOfRoom(worldId: string) {
  hasSeat = true;
  localStorage.setItem("games:last:toy", "ABC234");
  localStorage.setItem("games:seat:toy:ABC234", "token");
  localStorage.setItem("games:world:toy:ABC234", worldId);
  await mount(savesModule);
}

const seedRow = async (worldId = "w-old", over: Parameters<typeof toyEnvelope>[1] = {}) => {
  const opened = await store.open(toyGame, worldId);
  if (!opened.ok) throw new Error(opened.message);
  const written = await opened.writer.save(
    toyEnvelope(opened.writer, { worldId, name: "Old world", ...over }),
  );
  opened.writer.release();
  return written;
};

describe("a game without saves is as today", () => {
  test("no save options for the session, no device meta, Create game", async () => {
    await mount(plainModule);
    expect(button("New world")).toBeUndefined();
    await click(button("Create game"));
    const options = vi.mocked(createRealtimeSession).mock.calls[0]?.[1] as unknown as Record<
      string,
      unknown
    >;
    for (const key of ["onCapture", "restore", "fromSave", "visibility"]) {
      expect(options).not.toHaveProperty(key);
    }
    expect(last().create).toHaveBeenCalledWith({ name: "Ann" });
    expect(text()).not.toContain("Save size");
    expect(text()).not.toContain("Save and leave");
  });

  const joinWithCode = async () => {
    const input = host.querySelector("#games-code") as HTMLInputElement;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(
        input,
        "ABC234",
      );
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await click(button("Join"));
  };

  test("a guest joining sends no device meta", async () => {
    await mount(plainModule);
    await joinWithCode();
    expect(last().join).toHaveBeenCalledWith("ABC234", { name: "Ann" });
  });

  test("a guest joining a game with saves sends its device id", async () => {
    await mount(savesModule);
    await joinWithCode();
    expect(last().join).toHaveBeenCalledWith("ABC234", {
      name: "Ann",
      meta: { device: localStorage.getItem("games:device") },
    });
    // A guest has no world: no save hooks beyond the runtime's own, no world controls.
    expect(text()).not.toContain("Save and leave");
  });
});

describe("New world", () => {
  test("creates a room with the save hooks, the device id, and no save size yet", async () => {
    await newWorld();
    const options = last().options;
    expect(options).toHaveProperty("onCapture");
    expect(options).toHaveProperty("restore");
    expect(options).toHaveProperty("visibility");
    expect(options).not.toHaveProperty("fromSave");
    const deviceId = localStorage.getItem("games:device");
    expect(deviceId).toMatch(/^[0-9a-f-]{36}$/);
    expect(last().create).toHaveBeenCalledWith({ name: "Ann", meta: { device: deviceId } });
    // The lobby says the size is unavailable (null), never 0.
    const told = { saveBytes: null, name: expect.stringMatching(/^World of Ann, /) };
    expect(last().setRoomMeta).toHaveBeenCalledWith(told);
    expect(host.querySelector("[data-testid=world-save-size]")?.textContent).toBe(
      "Save size: unavailable",
    );
    expect(button("Save and leave")).toBeTruthy();
    expect(button("New room from last save")?.disabled).toBe(true);
  });

  test("the room's marks name the world so a reload finds it", async () => {
    await newWorld();
    expect(localStorage.getItem("games:active:toy:ABC234")).toMatch(/^\d+$/);
    expect(localStorage.getItem("games:world:toy:ABC234")).toMatch(/^[0-9a-f-]{36}$/);
  });

  test("the world id is the one the saves go to: a day end writes the row and the lobby size", async () => {
    await newWorld();
    await startPlaying();
    await click(button("board-dayend"));
    const rows = await store.list("toy");
    expect(rows).toHaveLength(1);
    expect(rows[0]?.kind).toBe("dayEnd");
    expect(rows[0]?.name).toMatch(/^World of Ann, /);
    const told = { saveBytes: rows[0]?.sizeBytes, name: rows[0]?.name };
    expect(last().setRoomMeta).toHaveBeenLastCalledWith(told);
  });
});

describe("Continue", () => {
  test("starts the room from the stored save and shows its size in the lobby", async () => {
    await seedRow();
    const row = (await store.list("toy"))[0];
    await mount(savesModule);
    await click(button("Continue"));
    await click(host.querySelector(".world-open") as HTMLElement);
    await wait(150);
    expect(last().options.fromSave).toMatchObject({ worldId: "w-old", name: "Old world" });
    const told = { saveBytes: row?.sizeBytes, name: "Old world" };
    expect(last().setRoomMeta).toHaveBeenCalledWith(told);
    expect(host.querySelector("[data-testid=world-save-size]")?.textContent).toMatch(
      /^Save size: [\d.]+ [KB]/,
    );
  });

  test("a world another tab holds is refused with the message and nothing is claimed", async () => {
    await seedRow();
    const other = await store.open(toyGame, "w-old");
    expect(other.ok).toBe(true);
    await mount(savesModule);
    await click(button("Continue"));
    await click(host.querySelector(".world-open") as HTMLElement);
    expect(text()).toContain("This world is open in another tab.");
    expect(fakes).toHaveLength(0);
  });

  test("an ended world cannot be opened", async () => {
    await seedRow("w-ended", { ended: true, name: "Gone" });
    await mount(savesModule);
    await click(button("Continue"));
    expect(host.querySelector(".world-open")).toBeNull();
    expect(text()).toContain("Ended");
  });
});

describe("Leave (Final capture)", () => {
  test("fence, capture, write, and only then leaveConfirmed", async () => {
    await newWorld();
    await startPlaying();
    const f = last();
    await click(button("board-leave"));
    await wait(200);
    expect(f.order).toEqual(["fence", "capture:leave", "leaveConfirmed"]);
    const rows = await store.list("toy");
    expect(rows[0]?.kind).toBe("leave");
    expect(f.fenceHandle.release).toHaveBeenCalledTimes(1);
    expect(text()).toContain("You left the game.");
  });

  test("a failed write shows the save error; Leave without saving goes on", async () => {
    await newWorld();
    await startPlaying();
    faults.failTx = 4;
    await click(button("board-leave"));
    await wait(200);
    expect(text()).toContain("The world could not be saved.");
    expect(button("Retry")).toBeTruthy();
    expect(button("Export backup")).toBeTruthy();
    expect(last().leaveConfirmed).not.toHaveBeenCalled();
    await click(button("Leave without saving"));
    await wait(200);
    expect(last().leaveConfirmed).toHaveBeenCalledTimes(1);
    expect(text()).toContain("You left the game.");
  });

  test("a failed write, then Retry works and the leave goes on", async () => {
    await newWorld();
    await startPlaying();
    faults.failTx = 2;
    await click(button("board-leave"));
    await wait(200);
    expect(text()).toContain("The world could not be saved.");
    await click(button("Retry"));
    await wait(200);
    expect(last().leaveConfirmed).toHaveBeenCalledTimes(1);
    expect((await store.list("toy"))[0]?.kind).toBe("leave");
  });

  test("Save and leave in the lobby leaves without freezing anything", async () => {
    await newWorld();
    await click(button("Save and leave"));
    await wait(200);
    expect(last().leaveConfirmed).toHaveBeenCalledTimes(1);
    expect(last().fenceHandle.release).not.toHaveBeenCalled();
  });

  test("Back to lobby captures and writes first, then goes back", async () => {
    await newWorld();
    await startPlaying();
    await click(button("board-lobby"));
    await wait(200);
    expect(last().order).toEqual(["fence", "capture:leave", "backToLobby"]);
    expect((await store.list("toy"))[0]?.kind).toBe("leave");
  });
});

describe("owner page rules", () => {
  test("beforeunload is set while the world runs and removed after", async () => {
    const add = vi.spyOn(window, "addEventListener");
    const remove = vi.spyOn(window, "removeEventListener");
    await newWorld();
    expect(add.mock.calls.some(([type]) => type === "beforeunload")).toBe(false);
    await startPlaying();
    expect(add.mock.calls.some(([type]) => type === "beforeunload")).toBe(true);
    await act(async () => last().set({ phase: "lobby", view: null }));
    expect(remove.mock.calls.some(([type]) => type === "beforeunload")).toBe(true);
    add.mockRestore();
    remove.mockRestore();
  });

  const setsBeforeUnload = (add: { mock: { calls: unknown[][] } }) =>
    add.mock.calls.some((call) => call[0] === "beforeunload");
  const joinGame = async (game: AnyGameModule) => {
    await mount(game);
    const input = host.querySelector("#games-code") as HTMLInputElement;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(
        input,
        "ABC234",
      );
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await click(button("Join"));
  };

  test("a guest's page never sets beforeunload", async () => {
    const add = vi.spyOn(window, "addEventListener");
    await joinGame(savesModule);
    expect(last().snap.isOwner).toBe(false);
    await startPlaying();
    expect(setsBeforeUnload(add)).toBe(false);
    add.mockRestore();
  });

  test("a game without saves never sets beforeunload, owner or guest", async () => {
    const add = vi.spyOn(window, "addEventListener");
    await mount(plainModule);
    await click(button("Create game"));
    await startPlaying();
    expect(last().snap.isOwner).toBe(true);
    expect(setsBeforeUnload(add)).toBe(false);
    await act(async () => root.render(null));
    await joinGame(plainModule);
    await startPlaying();
    expect(setsBeforeUnload(add)).toBe(false);
    add.mockRestore();
  });

  test("a drain captures once without pausing", async () => {
    await newWorld();
    await startPlaying();
    await act(async () => last().set({ drainAt: Date.now() + 600_000 }));
    await wait();
    expect(last().calls).toContainEqual({ pause: false, kind: "release", ended: false });
    const count = last().calls.length;
    await act(async () => last().set({ drainAt: Date.now() + 500_000 }));
    await wait();
    expect(last().calls).toHaveLength(count);
  });

  test("the page's visibility hides: the background save is asked before the run stops", async () => {
    await newWorld();
    await startPlaying();
    const visibility = last().options.visibility as {
      subscribe(l: () => void): () => void;
    };
    const order: string[] = [];
    const off = visibility.subscribe(() => order.push("runtime"));
    last().capture.mockImplementationOnce(async () => {
      order.push("capture");
      return null;
    });
    Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true });
    document.dispatchEvent(new Event("visibilitychange"));
    expect(order).toEqual(["capture", "runtime"]);
    off();
    Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true });
  });

  test("an owner of a real room finds its world for same-room recovery only with the key and the fixed owner", async () => {
    await seedRow("w-recover", { state: { day: 6 } });
    await reloadOfRoom("w-recover");
    const f = last();
    const restore = f.options.restore as {
      load(): Promise<RestoreOutcome> | null;
      loadForStart(): Promise<RestoreOutcome> | null;
    };
    const { load } = restore;
    // Not yet in a room: nothing to bind to.
    expect(load()).toBeNull();
    f.set({
      code: "ABC234",
      me: "p1",
      fixedOwner: { creator: "p2", deadline: null, loading: false },
    });
    // The lobby's load reads the snapshot: not the fixed owner, no world. (The runtime asks `load`
    // only of the fixed owner of a running round, before its snapshot knows the phase.)
    expect(restore.loadForStart()).toBeNull();
    f.set({ fixedOwner: { creator: "p1", deadline: null, loading: false } });
    const outcome = await load();
    expect(outcome?.status).toBe("save");
    expect((outcome as { envelope: { worldId: string } }).envelope.worldId).toBe("w-recover");
    // A page that already holds a world loads nothing a second time.
    expect(load()).toBeNull();
  });

  test("a recovery with no row says missing and keeps the writer for the next save", async () => {
    await reloadOfRoom("w-none");
    const f = last();
    f.set({
      code: "ABC234",
      me: "p1",
      fixedOwner: { creator: "p1", deadline: null, loading: false },
    });
    const load = (f.options.restore as { load(): Promise<RestoreOutcome> | null }).load;
    expect(await load()).toEqual({ status: "missing" });
    // The writer is kept: the next save of the page writes the world's row.
    await startPlaying();
    await click(button("board-dayend"));
    await wait(100);
    const rows = await store.list("toy");
    expect(rows).toHaveLength(1);
    expect(rows[0]?.worldId).toBe("w-none");
  });
});

describe("the move", () => {
  const moveGame = async (moveSite: () => Promise<MoveResult>, siteVersion = "v1") => {
    await newWorld(savesModule, { moveSite, siteVersion });
    await startPlaying();
    // One save so the world exists.
    await click(button("board-dayend"));
  };

  test("current: the write settles, the old room closes, the new room opens from the world here", async () => {
    const moveSite = vi.fn(async (): Promise<MoveResult> => "current");
    await moveGame(moveSite);
    const first = last();
    await click(button("board-move"));
    await wait(200);
    expect(first.order.slice(-3)).toEqual(["fence", "capture:release", "leaveConfirmed"]);
    expect(moveSite).toHaveBeenCalledTimes(1);
    // The marks of the old room are gone before the site is asked.
    expect(fakes).toHaveLength(2);
    const second = last();
    expect(second.options.fromSave).toMatchObject({ kind: "release" });
    expect(second.create).toHaveBeenCalledTimes(1);
    // Deleted in the task in which create resolved.
    expect(sessionStorage.getItem("games:move:toy")).toBeNull();
  });

  test("switch: the handoff stays for the reload, the room is forgotten, no new room opens", async () => {
    const moveSite = vi.fn(async (): Promise<MoveResult> => "switch");
    await moveGame(moveSite, "v1");
    await click(button("board-move"));
    await wait(200);
    const handoff = JSON.parse(sessionStorage.getItem("games:move:toy") ?? "null");
    expect(handoff).toMatchObject({ from: "v1" });
    expect(handoff.worldId).toBe((await store.list("toy"))[0]?.worldId);
    expect(localStorage.getItem("games:last:toy")).toBeNull();
    expect(localStorage.getItem("games:active:toy:ABC234")).toBeNull();
    expect(localStorage.getItem("games:world:toy:ABC234")).toBeNull();
    expect(fakes).toHaveLength(1);
  });

  test("blocked: the entry shows the world on top with Still the old version and the handoff is gone", async () => {
    await moveGame(async () => "blocked");
    await click(button("board-move"));
    await wait(200);
    expect(sessionStorage.getItem("games:move:toy")).toBeNull();
    expect(text()).toContain("Still the old version");
    expect(fakes).toHaveLength(1);
  });

  test("tapped while reconnecting: no leave, the move goes on", async () => {
    await moveGame(async () => "switch");
    await act(async () => last().set({ status: "reconnecting" }));
    running = false;
    await click(button("board-move"));
    await wait(200);
    expect(last().leaveConfirmed).not.toHaveBeenCalled();
    expect(sessionStorage.getItem("games:move:toy")).not.toBeNull();
  });

  test("a failed write stops the move and keeps the offer: Retry, Export, Stay here", async () => {
    const moveSite = vi.fn(async (): Promise<MoveResult> => "switch");
    await moveGame(moveSite);
    faults.failTx = 4;
    await click(button("board-move"));
    await wait(200);
    expect(text()).toContain("The world could not be saved.");
    expect(button("Leave without saving")).toBeUndefined();
    expect(moveSite).not.toHaveBeenCalled();
    expect(last().leaveConfirmed).not.toHaveBeenCalled();
    await click(button("Stay here"));
    expect(last().fenceHandle.cancel).toHaveBeenCalledTimes(1);
    expect(sessionStorage.getItem("games:move:toy")).toBeNull();
  });

  test("a fenced writer (another tab took the world) stops the move", async () => {
    const moveSite = vi.fn(async (): Promise<MoveResult> => "switch");
    await moveGame(moveSite);
    const row = (await store.list("toy"))[0];
    await store.claim("toy", row?.worldId as string);
    await click(button("board-move"));
    await wait(200);
    expect(moveSite).not.toHaveBeenCalled();
    expect(text()).toContain("This world is now saved in another tab. This tab no longer saves.");
  });

  test("without moveSite the page reloads as an update does today", async () => {
    const reload = vi.fn();
    const original = window.location;
    Object.defineProperty(window, "location", {
      value: { ...original, reload },
      configurable: true,
    });
    try {
      await newWorld(savesModule, {});
      await startPlaying();
      await click(button("board-dayend"));
      await click(button("board-move"));
      await wait(200);
      expect(reload).toHaveBeenCalledTimes(1);
    } finally {
      Object.defineProperty(window, "location", { value: original, configurable: true });
    }
  });
});

describe("the handoff on load", () => {
  const handoff = (over: Record<string, unknown> = {}) =>
    sessionStorage.setItem(
      "games:move:toy",
      JSON.stringify({ worldId: "w-old", from: "v1", at: Date.now(), ...over }),
    );

  test("a newer site opens a new room from the world and deletes the handoff when create resolves", async () => {
    await seedRow();
    handoff();
    await mount(savesModule, { siteVersion: "v2" });
    await wait(200);
    expect(fakes).toHaveLength(1);
    expect(last().options.fromSave).toMatchObject({ worldId: "w-old" });
    expect(last().create).toHaveBeenCalledTimes(1);
    expect(sessionStorage.getItem("games:move:toy")).toBeNull();
  });

  test("the same version: the world on top with Still the old version, no room, handoff deleted", async () => {
    await seedRow();
    handoff();
    await mount(savesModule, { siteVersion: "v1" });
    expect(fakes).toHaveLength(0);
    expect(text()).toContain("Still the old version");
    expect(sessionStorage.getItem("games:move:toy")).toBeNull();
  });

  test("an unreadable, stale or empty handoff is ignored and deleted", async () => {
    for (const raw of ["junk", JSON.stringify({ worldId: "w", from: "v1", at: 1 })]) {
      sessionStorage.setItem("games:move:toy", raw);
      await mount(savesModule, { siteVersion: "v2" });
      expect(fakes).toHaveLength(0);
      expect(sessionStorage.getItem("games:move:toy")).toBeNull();
      act(() => root.unmount());
      root = createRoot(host);
    }
  });

  test("a world that cannot be opened clears the handoff and says why", async () => {
    handoff({ worldId: "w-missing" });
    await mount(savesModule, { siteVersion: "v2" });
    await wait(200);
    expect(sessionStorage.getItem("games:move:toy")).toBeNull();
    expect(text()).toContain("This world was not found on this device");
  });
});

describe("review fixes (2B)", () => {
  type Load = () => Promise<RestoreOutcome> | null;
  const ownerLoad = (): Load => {
    const f = last();
    f.set({
      code: "ABC234",
      me: "p1",
      fixedOwner: { creator: "p1", deadline: null, loading: false },
    });
    return (f.options.restore as { load: Load }).load;
  };
  const rowsOf = async () => store.list("toy");
  /** Changes a stored row behind the store's back (the store refuses to write such rows). */
  const tamper = (worldId: string, patch: (row: Record<string, unknown>) => void) =>
    new Promise<void>((resolve, reject) => {
      const open = idb.open("games-saves", 1);
      open.onerror = () => reject(open.error);
      open.onsuccess = () => {
        const database = open.result;
        const tx = database.transaction("saves", "readwrite");
        const saves = tx.objectStore("saves");
        const read = saves.get(["toy", worldId]);
        read.onsuccess = () => {
          const row = read.result as Record<string, unknown>;
          patch(row);
          saves.put(row);
        };
        tx.oncomplete = () => {
          database.close();
          resolve();
        };
        tx.onerror = () => reject(tx.error);
      };
    });

  test("the owner leaves the page mid-day: the teardown capture is written after the unmount", async () => {
    await newWorld();
    await startPlaying();
    const f = last();
    const capture = (await (f.capture as (o: CaptureOptions) => Promise<unknown>)({
      kind: "release",
    })) as RealtimeCapture;
    // The worker answers a moment after destroy, when the shell's own refs are already cleared.
    // The runtime stamps it at the trigger (destroy) with the shell's run binding.
    f.destroy.mockImplementation(() => {
      capture.stamp = (f.options.stampCapture as () => RealtimeCapture["stamp"])();
      setTimeout(() => (f.options.onCapture as (c: RealtimeCapture) => void)(capture), 20);
    });
    await act(async () => root.render(null));
    await wait(300);
    expect((await rowsOf()).some((row) => row.kind === "release")).toBe(true);
  });

  test("close for now, then reopen: the world key stays and recovery loads the saved row", async () => {
    await newWorld();
    await startPlaying();
    await click(button("board-dayend"));
    const worldId = localStorage.getItem("games:world:toy:ABC234") as string;
    expect(worldId).toBeTruthy();
    // "Close for now" keeps the seat token and unmounts the room.
    localStorage.setItem("games:seat:toy:ABC234", "token");
    localStorage.setItem("games:last:toy", "ABC234");
    await act(async () => root.render(null));
    await wait();
    expect(localStorage.getItem("games:world:toy:ABC234")).toBe(worldId);
    expect(localStorage.getItem("games:active:toy:ABC234")).toBeNull();
    hasSeat = true;
    root = createRoot(host);
    await mount(savesModule);
    const outcome = await ownerLoad()();
    expect(outcome?.status).toBe("save");
    expect((outcome as { envelope: { worldId: string } }).envelope.worldId).toBe(worldId);
  });

  test("a room that is really over takes the world key with it (seat token gone)", async () => {
    await newWorld();
    expect(localStorage.getItem("games:world:toy:ABC234")).toBeTruthy();
    await act(async () => root.render(null));
    await wait();
    expect(localStorage.getItem("games:world:toy:ABC234")).toBeNull();
  });

  test("a row saved by a newer version is not played and not overwritten", async () => {
    await seedRow("w-new", { state: { day: 6 } });
    await tamper("w-new", (row) => {
      row.gameVersion = 99;
    });
    const before = (await rowsOf())[0];
    await reloadOfRoom("w-new");
    const outcome = (await ownerLoad()()) as unknown as {
      status: string;
      kind?: string;
      message?: string;
    };
    expect(outcome.status).toBe("error");
    expect(outcome.kind).toBe("newer");
    expect(outcome.message).toBe("This world was saved by a newer version. Update the page.");
    // The page took no writer: a later day end writes nothing.
    await startPlaying();
    await click(button("board-dayend"));
    await wait(100);
    expect(await rowsOf()).toEqual([before]);
  });

  test("a transient read failure is an error with Retry, not invalid; Retry reads the row", async () => {
    await seedRow("w-flaky", { state: { day: 6 } });
    await reloadOfRoom("w-flaky");
    const load = ownerLoad();
    faults.failTx = 100;
    const first = (await load()) as unknown as { status: string; kind?: string };
    expect(first.status).toBe("error");
    expect(first.kind).toBe("unreadable");
    faults.failTx = 0;
    const second = await load();
    expect(second?.status).toBe("save");
  });

  test("a damaged row is an error, never invalid", async () => {
    await seedRow("w-bad");
    await tamper("w-bad", (row) => {
      // Same size, not JSON: the row cannot be decoded.
      row.body = new Uint8Array((row.body as Uint8Array).byteLength).fill(120);
    });
    await reloadOfRoom("w-bad");
    const outcome = (await ownerLoad()()) as unknown as { status: string; kind?: string };
    expect(outcome.status).toBe("error");
    expect(outcome.kind).toBe("damaged");
    expect(await rowsOf()).toHaveLength(1);
  });

  test("room A closed for now, room B opened: A's world key survives B's sweep and A's restore finds the world", async () => {
    await newWorld();
    await startPlaying();
    await click(button("board-dayend"));
    const worldId = localStorage.getItem("games:world:toy:ABC234") as string;
    localStorage.setItem("games:seat:toy:ABC234", "token");
    await act(async () => root.render(null));
    await wait();
    // Room B is opened in the same browser: its mark sweeps the other rooms' keys.
    hasSeat = false;
    nextCode = "BBB234";
    root = createRoot(host);
    try {
      await newWorld();
    } finally {
      nextCode = "ABC234";
    }
    expect(localStorage.getItem("games:world:toy:BBB234")).toBeTruthy();
    expect(localStorage.getItem("games:world:toy:ABC234")).toBe(worldId);
    // Reopen A.
    await act(async () => root.render(null));
    await wait();
    hasSeat = true;
    localStorage.setItem("games:last:toy", "ABC234");
    root = createRoot(host);
    await mount(savesModule);
    const outcome = await ownerLoad()();
    expect(outcome?.status).toBe("save");
  });

  test("a Start from the room's copy gets a new world: the shell binds it and the world key follows", async () => {
    await newWorld();
    const f = last();
    const options = f.options as {
      onRunStart: (e: { usedSave: boolean }) => void;
      restore: { load: unknown; loadForStart: unknown };
    };
    // Two calls (the runtime shares one read between them): `load` is the running round's.
    expect(options.restore.loadForStart).toBeTypeOf("function");
    expect(options.restore.load).toBeTypeOf("function");
    const before = localStorage.getItem("games:world:toy:ABC234");
    options.onRunStart({ usedSave: false }); // first run of a brand-new world keeps its identity
    await wait();
    expect(localStorage.getItem("games:world:toy:ABC234")).toBe(before);
    options.onRunStart({ usedSave: false }); // a later fresh run: a new world
    await wait(100);
    const after = localStorage.getItem("games:world:toy:ABC234");
    expect(after).toBeTruthy();
    expect(after).not.toBe(before);
  });

  test("a corrupt row shows the load error with Retry and Leave only, and leaves the row alone", async () => {
    await seedRow("w-bad2");
    await tamper("w-bad2", (row) => {
      row.body = new Uint8Array((row.body as Uint8Array).byteLength).fill(120);
    });
    const before = (await rowsOf())[0];
    await reloadOfRoom("w-bad2");
    const outcome = (await ownerLoad()()) as unknown as { status: string };
    expect(outcome.status).toBe("error");
    expect(text()).not.toContain("room's copy");
    expect(await rowsOf()).toEqual([before]);
  });

  test("a failed load in the lobby, then Start: the fresh run gets a new world and the old row is left alone (re-review item 2)", async () => {
    await seedRow("w-bad3");
    await tamper("w-bad3", (row) => {
      row.body = new Uint8Array((row.body as Uint8Array).byteLength).fill(120);
    });
    const before = (await rowsOf())[0];
    await reloadOfRoom("w-bad3");
    const outcome = (await ownerLoad()()) as unknown as { status: string };
    expect(outcome.status).toBe("error");
    expect(localStorage.getItem("games:world:toy:ABC234")).toBe("w-bad3");
    (last().options as { onRunStart: (e: { usedSave: boolean }) => void }).onRunStart({
      usedSave: false,
    });
    await wait(150);
    const key = localStorage.getItem("games:world:toy:ABC234");
    expect(key).toBeTruthy();
    expect(key).not.toBe("w-bad3");
    await startPlaying();
    await click(button("board-dayend"));
    await wait(100);
    const rows = await rowsOf();
    expect(rows).toHaveLength(2);
    expect(rows.find((row) => row.worldId === "w-bad3")).toEqual(before);
    expect(rows.find((row) => row.worldId === key)?.kind).toBe("dayEnd");
  });

  test("a failed load, then Start, and the new world cannot be opened: the save error shows, Retry opens it", async () => {
    await seedRow("w-bad4");
    await tamper("w-bad4", (row) => {
      row.body = new Uint8Array((row.body as Uint8Array).byteLength).fill(120);
    });
    await reloadOfRoom("w-bad4");
    expect(((await ownerLoad()()) as unknown as { status: string }).status).toBe("error");
    faults.failTx = 100;
    (last().options as { onRunStart: (e: { usedSave: boolean }) => void }).onRunStart({
      usedSave: false,
    });
    await wait(150);
    expect(text()).toContain("The world could not be saved.");
    expect(text()).not.toMatch(/Saved/);
    expect(button("Export backup")).toBeUndefined();
    faults.failTx = 0;
    await click(button("Retry"));
    await wait(150);
    expect(text()).not.toContain("The world could not be saved.");
    const key = localStorage.getItem("games:world:toy:ABC234");
    expect(key).not.toBe("w-bad4");
    await startPlaying();
    await click(button("board-dayend"));
    await wait(100);
    expect((await rowsOf()).find((row) => row.worldId === key)?.kind).toBe("dayEnd");
  });

  test("a first resume refused as game-mismatch shows the new-version screen and keeps the seat", async () => {
    hasSeat = true;
    localStorage.setItem("games:last:toy", "ABC234");
    localStorage.setItem("games:seat:toy:ABC234", "token");
    vi.mocked(createRealtimeSession).mockImplementationOnce(((
      _definition: unknown,
      options: Record<string, unknown>,
    ) => {
      const made = makeFake(options) as unknown as {
        session: { resume: ReturnType<typeof vi.fn> };
      };
      made.session.resume.mockRejectedValueOnce(
        Object.assign(new Error("game-mismatch"), { code: "game-mismatch" }),
      );
      return made.session as never;
    }) as never);
    await mount(savesModule);
    await wait(100);
    expect(text()).toContain("A new version is out");
    expect(localStorage.getItem("games:seat:toy:ABC234")).toBe("token");
  });

  const mismatch = (message: string) =>
    Object.assign(new Error(message), { code: "game-mismatch" });

  test("a join of an older room refused as game-mismatch keeps the join error, not the new-version screen", async () => {
    await mount(savesModule);
    vi.mocked(createRealtimeSession).mockImplementationOnce(((
      _definition: unknown,
      options: Record<string, unknown>,
    ) => {
      const made = makeFake(options) as unknown as {
        session: { join: ReturnType<typeof vi.fn> };
      };
      made.session.join.mockRejectedValueOnce(
        mismatch("This room runs a different game or version."),
      );
      return made.session as never;
    }) as never);
    const input = host.querySelector("#games-code") as HTMLInputElement;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(
        input,
        "ABC234",
      );
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await click(button("Join"));
    await wait(100);
    expect(text()).not.toContain("A new version is out");
    expect(text()).toContain("different game or version");
  });

  test("a create refused as game-mismatch does not show the new-version screen either", async () => {
    await mount(savesModule);
    vi.mocked(createRealtimeSession).mockImplementationOnce(((
      _definition: unknown,
      options: Record<string, unknown>,
    ) => {
      const made = makeFake(options) as unknown as {
        session: { create: ReturnType<typeof vi.fn> };
      };
      made.session.create.mockRejectedValueOnce(mismatch("game not allowed on this relay"));
      return made.session as never;
    }) as never);
    await click(button("New world"));
    await click(button("Create world"));
    await wait(100);
    expect(text()).not.toContain("A new version is out");
  });
});
