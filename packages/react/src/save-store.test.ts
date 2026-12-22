// @vitest-environment node
import "fake-indexeddb/auto";
import { createFakeClock } from "@games/relay-core";
import { IDBFactory } from "fake-indexeddb";
import { describe, expect, test, vi } from "vitest";
import { gunzipBytes } from "./gzip";
import {
  createSaveStore,
  DB_NAME,
  type OpenedWorld,
  type SaveStore,
  type SaveStoreOptions,
  type StoreFailure,
  type WorldWriter,
} from "./save-store";
import {
  createFakeLocks,
  type Faults,
  flakyFactory,
  toyEnvelope,
  toyGame,
  toyState,
} from "./save-test-util";

const W = "world-1";

function setup(options: SaveStoreOptions = {}) {
  const idb = new IDBFactory();
  const clock = createFakeClock(1_000_000);
  const stores: SaveStore[] = [];
  const make = (extra: SaveStoreOptions = {}) => {
    const store = createSaveStore({ idb, locks: null, clock, storage: null, ...options, ...extra });
    stores.push(store);
    return store;
  };
  return { idb, clock, make, store: make() };
}

async function open(store: SaveStore, worldId = W, steal = false): Promise<OpenedWorld> {
  const opened = await store.open(toyGame, worldId, { steal });
  if (!opened.ok) throw new Error(`open failed: ${opened.message}`);
  return opened;
}

async function writer(store: SaveStore, worldId = W): Promise<WorldWriter> {
  return (await open(store, worldId)).writer;
}

const rowOf = async (store: SaveStore, worldId = W) => store.get("toy", worldId);

describe("save store: rows", () => {
  test("put, list by game, latest only per world, size, delete", async () => {
    const { store } = setup();
    const a = await writer(store, "a");
    const b = await writer(store, "b");
    const other = await store.open({ ...toyGame, id: "other" }, "x");
    expect(other.ok).toBe(true);
    await a.save(toyEnvelope(a, { savedAt: 100, name: "A one" }));
    await a.save(toyEnvelope(a, { savedAt: 300, name: "A two", state: { day: 4 } }));
    await b.save(toyEnvelope(b, { savedAt: 200, name: "B" }));
    if (other.ok) {
      await other.writer.save(toyEnvelope(other.writer, { game: { ...toyGame, id: "other" } }));
    }

    const list = await store.list("toy");
    expect(list.map((r) => r.name)).toEqual(["A two", "B"]); // newest first, one row per world
    expect(list[0]?.meta.day).toBe(4);
    const row = await rowOf(store, "a");
    expect(list[0]?.sizeBytes).toBe(row?.body.byteLength);
    expect(row && "body" in (list[0] ?? {})).toBe(false);
    expect((await store.list("other")).length).toBe(1);
    expect(await store.list("nothing")).toEqual([]);

    await store.delete("toy", "a");
    expect((await store.list("toy")).map((r) => r.worldId)).toEqual(["b"]);
    expect(await rowOf(store, "a")).toBeNull();
    // Another game's rows are untouched.
    expect((await store.list("other")).length).toBe(1);
  });

  test("the row holds exactly the listed columns, gzip body and its length", async () => {
    const { store } = setup();
    const w = await writer(store);
    await w.save(toyEnvelope(w, { kept: { "day:1": { a: 1 } } }));
    const row = await rowOf(store);
    expect(Object.keys(row ?? {}).sort()).toEqual(
      [
        "body",
        "createdAt",
        "enc",
        "ended",
        "format",
        "gameId",
        "gameVersion",
        "kind",
        "meta",
        "name",
        "revision",
        "savedAt",
        "sizeBytes",
        "worldId",
      ].sort(),
    );
    expect(row?.enc).toBe("gzip");
    expect(row?.sizeBytes).toBe(row?.body.byteLength);
    const packed = JSON.parse(
      new TextDecoder().decode(await gunzipBytes(row?.body ?? new Uint8Array(), 1e6)),
    );
    expect(Object.keys(packed).sort()).toEqual(["data", "kept", "run"]);
  });

  test("without CompressionStream the row is plain json", async () => {
    const { store } = setup({ gzip: false });
    const w = await writer(store);
    await w.save(toyEnvelope(w));
    const row = await rowOf(store);
    expect(row?.enc).toBe("json");
    expect(JSON.parse(new TextDecoder().decode(row?.body))).toHaveProperty("data");
    const loaded = await store.load(toyGame, W);
    expect(loaded.ok).toBe(true);
  });

  test("load unpacks and validates; the state comes back whole", async () => {
    const { store } = setup();
    const w = await writer(store);
    await w.save(toyEnvelope(w, { state: { day: 7, money: 55 }, kept: { "day:1": 1 } }));
    const loaded = await store.load(toyGame, W);
    if (!loaded.ok) throw new Error(loaded.message);
    expect(loaded.state).toEqual(toyState({ day: 7, money: 55 }));
    expect(loaded.meta.day).toBe(7);
    expect(loaded.envelope.run.rng).toBe(12345);
    expect(loaded.envelope.kept).toEqual({ "day:1": 1 });
    expect(loaded.envelope.revision).toBe(1);
  });

  test("a missing world and an ended world on Continue", async () => {
    const { store } = setup();
    expect(await store.load(toyGame, "nope")).toMatchObject({ ok: false, code: "missing" });
    const w = await writer(store);
    await w.save(toyEnvelope(w, { ended: true }));
    expect(await store.load(toyGame, W, { refuseEnded: true })).toMatchObject({
      ok: false,
      code: "ended",
    });
    expect((await store.load(toyGame, W)).ok).toBe(true); // recovery loads it for the report
  });

  test("corrupt bodies are refused on load, not only on import; list still works", async () => {
    const { store, idb } = setup();
    const w = await writer(store);
    await w.save(toyEnvelope(w));
    const raw = await rowOf(store);
    // Not gzip, not json, wrong size, bad run, proto key.
    const tamper = async (patch: (row: Record<string, unknown>) => void) => {
      const db: IDBDatabase = await new Promise((resolve) => {
        const req = idb.open(DB_NAME, 1);
        req.onsuccess = () => resolve(req.result);
      });
      await new Promise<void>((resolve) => {
        const tx = db.transaction("saves", "readwrite");
        const row: Record<string, unknown> = { ...raw };
        patch(row);
        tx.objectStore("saves").put(row);
        tx.oncomplete = () => resolve();
      });
      db.close();
    };
    const bytes = (s: string) => new TextEncoder().encode(s);
    const cases: [string, Record<string, unknown>][] = [
      ["garbage gzip", { enc: "gzip", body: bytes("not gzip at all"), sizeBytes: 15 }],
      ["garbage json", { enc: "json", body: bytes("{nope"), sizeBytes: 5 }],
      ["size mismatch", { sizeBytes: 3 }],
      [
        "bad run",
        {
          enc: "json",
          body: bytes(JSON.stringify({ run: { rng: -1, tick: 0, round: 0, acts: {} }, data: {} })),
          sizeBytes: bytes(
            JSON.stringify({ run: { rng: -1, tick: 0, round: 0, acts: {} }, data: {} }),
          ).length,
        },
      ],
      [
        "proto key",
        (() => {
          const text =
            '{"run":{"rng":1,"tick":0,"round":0,"acts":{}},"data":{"day":1,"money":1,"players":[],"note":"","__proto__":{"x":1}}}';
          return { enc: "json", body: bytes(text), sizeBytes: bytes(text).length };
        })(),
      ],
    ];
    for (const [label, patch] of cases) {
      await tamper((row) => Object.assign(row, patch));
      const loaded = await store.load(toyGame, W);
      expect(loaded.ok, label).toBe(false);
      expect((await store.list("toy")).length, label).toBe(1); // the list never unpacks a body
    }
  });

  test("an old version save is migrated, a newer one refused, a failing migrate is incompatible", async () => {
    const { store } = setup();
    const w = await writer(store);
    // A version 1 game wrote `{ day, cash }`; the stored row keeps its own gameVersion.
    const saved = await w.save({ ...toyEnvelope(w), gameVersion: 1, data: { day: 2, cash: 77 } });
    expect(saved.status).toBe("written");
    const loaded = await store.load(toyGame, W);
    if (!loaded.ok) throw new Error(loaded.message);
    expect(loaded.state).toEqual({ day: 2, money: 77, players: [], note: "" });
    expect(loaded.envelope.gameVersion).toBe(1);

    // An older build meeting this row's newer data, and a migrate that throws.
    const w2 = await writer(store, "w2");
    await w2.save(toyEnvelope(w2, { worldId: "w2" }));
    expect(await store.load({ ...toyGame, version: 1 }, "w2")).toMatchObject({
      ok: false,
      code: "newer",
      message: "This world was saved by a newer version",
    });
    const throwing = {
      ...toyGame,
      version: 3,
      saves: {
        ...toyGame.saves,
        migrate: () => {
          throw new Error("no path");
        },
      },
    };
    expect(await store.load(throwing, "w2")).toMatchObject({
      ok: false,
      code: "incompatible",
      message: "This save is incompatible with this game version",
    });
  });
});

describe("save store: writers", () => {
  test("second tab claims the world: A is fenced, the row is B's even when A's revision is higher", async () => {
    const { make } = setup();
    const tabA = make();
    const tabB = make(); // two store instances on one database
    const a = await writer(tabA);
    const first = await a.save(toyEnvelope(a, { state: { day: 1 } }));
    expect(first.status).toBe("written");
    const b = await writer(tabB); // claims: gen 2, fences A
    expect(b.gen).toBe(a.gen + 1);
    const fromA = await a.save(toyEnvelope(a, { revision: 99, state: { day: 50 } }));
    expect(fromA.status).toBe("fenced");
    expect(a.fenced).toBe(true);
    const fromB = await b.save(toyEnvelope(b, { state: { day: 2 } }));
    expect(fromB.status).toBe("written");
    expect(fromB.revision).toBe(2); // the claim's revision (1) + 1
    const row = await tabB.get("toy", W);
    expect(row?.revision).toBe(2);
    expect(row?.meta.day).toBe(2);
    // A stays stopped: no more captures.
    expect((await a.save(toyEnvelope(a, { revision: 100 }))).status).toBe("fenced");
  });

  test("a pending capture of a fenced writer resolves fenced, and its lock is given back", async () => {
    const locks = createFakeLocks();
    const { make } = setup({ locks });
    const tabA = make();
    const a = await writer(tabA);
    const lockName = `games-world:toy:${W}`;
    expect(locks.held.has(lockName)).toBe(true);
    // B claims through a store without a lock manager, so A's lock stays until A is fenced.
    const b = await writer(make({ locks: null }));
    void b;
    const one = a.save(toyEnvelope(a));
    const two = a.save(toyEnvelope(a));
    expect((await one).status).toBe("fenced");
    expect((await two).status).toBe("fenced");
    await vi.waitFor(() => expect(locks.held.has(lockName)).toBe(false));
  });

  test("equal revisions from two writers: only the claim holder's row stays", async () => {
    const { make } = setup();
    const tabA = make();
    const tabB = make();
    const a = await writer(tabA);
    const b = await writer(tabB); // newest claim
    const stale = await a.save(toyEnvelope(a, { revision: 7, state: { day: 1 } }));
    const fresh = await b.save(toyEnvelope(b, { revision: 7, state: { day: 2 } }));
    expect(stale.status).toBe("fenced");
    expect(fresh.status).toBe("written");
    expect((await tabA.get("toy", W))?.meta.day).toBe(2);
    // Other order: B first, then A.
    const c = await writer(tabA, "w2");
    const d = await writer(tabB, "w2");
    expect((await d.save(toyEnvelope(d, { revision: 7, state: { day: 5 } }))).status).toBe(
      "written",
    );
    expect((await c.save(toyEnvelope(c, { revision: 7, state: { day: 6 } }))).status).toBe(
      "fenced",
    );
    expect((await tabA.get("toy", "w2"))?.meta.day).toBe(5);
  });

  test("Continue while another tab holds the lock is refused; recovery steals it", async () => {
    const locks = createFakeLocks();
    const { make } = setup({ locks });
    const tabA = make();
    const tabB = make();
    const a = await writer(tabA);
    await a.save(toyEnvelope(a));
    const refused = (await tabB.open(toyGame, W)) as StoreFailure;
    expect(refused).toMatchObject({
      ok: false,
      code: "locked",
      message: "This world is open in another tab.",
    });
    // A refused Continue fenced no one: the generation is untouched.
    expect((await a.save(toyEnvelope(a))).status).toBe("written");
    expect(a.fenced).toBe(false);
    const stolen = await open(tabB, W, true);
    expect(stolen.writer.gen).toBe(a.gen + 1);
    expect((await a.save(toyEnvelope(a))).status).toBe("fenced");
    expect(a.lockLost).toBe(true);
  });

  test("recovery with waitMs waits in the lock's line: the older document finishes its write and is not fenced; a holder that never lets go is stolen from after the wait", async () => {
    const locks = createFakeLocks();
    const { make, clock } = setup({ locks });
    const tabA = make();
    const tabB = make();
    const a = await writer(tabA);
    let opened: OpenedWorld | StoreFailure | null = null;
    void tabB.open(toyGame, W, { steal: true, waitMs: 500 }).then((o) => {
      opened = o;
    });
    await new Promise((r) => setTimeout(r, 20));
    expect(opened, "B waits for A's lock").toBeNull();
    // A's last write lands (A is not fenced: B has not claimed), then A lets go.
    expect((await a.save(toyEnvelope(a, { state: { day: 9 } }))).status).toBe("written");
    expect(a.fenced).toBe(false);
    a.release();
    await vi.waitFor(() => expect(opened).not.toBeNull());
    expect((opened as unknown as OpenedWorld).ok).toBe(true);
    expect((await tabB.get("toy", W))?.meta.day).toBe(9);
    // A holder that never lets go: after the wait B steals the lock, as before.
    const c = await writer(tabA, "w2");
    let second: OpenedWorld | StoreFailure | null = null;
    void tabB.open(toyGame, "w2", { steal: true, waitMs: 500 }).then((o) => {
      second = o;
    });
    await new Promise((r) => setTimeout(r, 20));
    expect(second).toBeNull();
    clock.advance(500);
    await vi.waitFor(() => expect(second).not.toBeNull());
    expect((second as unknown as OpenedWorld).ok).toBe(true);
    expect((await c.save(toyEnvelope(c))).status).toBe("fenced");
    expect(c.lockLost).toBe(true);
  });

  test("a world nobody has opened claims generation 1 with revision 0", async () => {
    const { store } = setup();
    expect(await store.claim("toy", "fresh")).toEqual({ gen: 1, revision: 0 });
    expect(await store.claim("toy", "fresh")).toEqual({ gen: 2, revision: 0 });
  });

  test("release stops the writer and gives the lock back", async () => {
    const locks = createFakeLocks();
    const { make } = setup({ locks });
    const a = await writer(make());
    a.release();
    await vi.waitFor(() => expect(locks.held.size).toBe(0));
    expect((await a.save(toyEnvelope(a))).status).toBe("fenced");
    // Free again for the next Continue.
    expect((await make().open(toyGame, W)).ok).toBe(true);
  });

  test("deleting a world fences its writer", async () => {
    const { store } = setup();
    const a = await writer(store);
    await a.save(toyEnvelope(a));
    await store.delete("toy", W);
    expect((await a.save(toyEnvelope(a))).status).toBe("fenced");
    expect(await rowOf(store)).toBeNull();
  });
});

describe("save store: write order", () => {
  test("two writes finish out of order and the newer revision stays", async () => {
    const { store } = setup();
    const a = await writer(store);
    const r1 = toyEnvelope(a, { state: { day: 1 } });
    const r2 = toyEnvelope(a, { state: { day: 2 } });
    expect((await a.save(r2)).status).toBe("written");
    const late = await a.save(r1);
    expect(late.status).toBe("stale");
    expect((await rowOf(store))?.meta.day).toBe(2);
  });

  test("one write runs, one waits, a newer capture replaces the waiting one", async () => {
    const { store } = setup();
    const a = await writer(store);
    const p1 = a.save(toyEnvelope(a, { state: { day: 1 } }));
    const p2 = a.save(toyEnvelope(a, { state: { day: 2 } })); // waits...
    const p3 = a.save(toyEnvelope(a, { state: { day: 3 } })); // ...and is replaced
    const [r1, r2, r3] = await Promise.all([p1, p2, p3]);
    expect(r1).toMatchObject({ status: "written", revision: 1 });
    expect(r3).toMatchObject({ status: "written", revision: 3 });
    expect(r2).toEqual(r3); // the replaced caller gets the newer capture's result
    expect((await rowOf(store))?.meta.day).toBe(3);
    await a.settled();
  });

  test("day end, background and a known update arrive together: one row, the highest revision", async () => {
    const { store } = setup();
    const a = await writer(store);
    const results = await Promise.all([
      a.save(toyEnvelope(a, { kind: "dayEnd", state: { day: 4 } })),
      a.save(toyEnvelope(a, { kind: "background", state: { day: 4, money: 1 } })),
      a.save(toyEnvelope(a, { kind: "release", state: { day: 4, money: 2 } })),
    ]);
    expect(results.every((r) => r.status === "written")).toBe(true);
    const list = await store.list("toy");
    expect(list.length).toBe(1);
    expect(list[0]).toMatchObject({ revision: 3, kind: "release" });
    expect(list[0]?.meta.money).toBe(2);
  });

  test("a write never replaces an ended row", async () => {
    const { store } = setup();
    const a = await writer(store);
    expect((await a.save(toyEnvelope(a, { ended: true, state: { day: 9 } }))).status).toBe(
      "written",
    );
    const later = await a.save(toyEnvelope(a, { state: { day: 10 } }));
    expect(later.status).toBe("final");
    const row = await rowOf(store);
    expect(row?.ended).toBe(true);
    expect(row?.meta.day).toBe(9);
  });

  test("an envelope with a missing or bad run field is refused and the old row stays", async () => {
    const { store } = setup();
    const a = await writer(store);
    await a.save(toyEnvelope(a, { state: { day: 1 } }));
    const bad = toyEnvelope(a, { state: { day: 2 } });
    const broken = [
      { ...bad, run: undefined },
      { ...bad, run: { ...bad.run, rng: 2 ** 32 } },
      { ...bad, run: { ...bad.run, tick: -1 } },
      { ...bad, run: { ...bad.run, acts: { p1: { n: 0, ok: true } } } },
      { ...bad, data: { day: "x" } },
    ];
    for (const envelope of broken) {
      const result = await a.save(envelope as never, { auto: false });
      expect(result.status).toBe("failed");
    }
    expect((await rowOf(store))?.meta.day).toBe(1);
  });

  test("persist() is asked once, on the first save", async () => {
    const persist = vi.fn(async () => true);
    const { store } = setup({ storage: { persist } });
    const a = await writer(store);
    expect(persist).not.toHaveBeenCalled();
    await a.save(toyEnvelope(a));
    await a.save(toyEnvelope(a));
    const b = await writer(store, "other");
    await b.save(toyEnvelope(b));
    expect(persist).toHaveBeenCalledTimes(1);
  });
});

describe("save store: failures", () => {
  function flaky(options: SaveStoreOptions = {}) {
    const real = new IDBFactory();
    const faults: Faults = { failTx: 0, hangTx: false, blockedOpen: false };
    const clock = createFakeClock(1_000_000);
    const store = createSaveStore({
      idb: flakyFactory(real, faults),
      locks: null,
      clock,
      storage: null,
      ...options,
    });
    return { faults, clock, store, real };
  }
  const settleDelay = async (clock: ReturnType<typeof createFakeClock>) => {
    await vi.waitFor(() => expect(clock.pendingTimers()).toBe(1));
  };

  test("a failed write keeps the old row, retries once after 1 s and then succeeds", async () => {
    const { faults, clock, store } = flaky();
    const a = await writer(store);
    await a.save(toyEnvelope(a, { state: { day: 1 } }));
    faults.failTx = 1;
    const p = a.save(toyEnvelope(a, { state: { day: 2 } }));
    await settleDelay(clock);
    expect((await rowOf(store))?.meta.day).toBe(1);
    clock.advance(1000);
    const result = await p;
    expect(result.status).toBe("written");
    expect((await rowOf(store))?.meta.day).toBe(2);
  });

  test("two failures show the save error; Retry writes the newest capture", async () => {
    const { faults, clock, store } = flaky();
    const a = await writer(store);
    await a.save(toyEnvelope(a, { state: { day: 1 } }));
    faults.failTx = 2;
    const p = a.save(toyEnvelope(a, { state: { day: 2 } }));
    await settleDelay(clock);
    clock.advance(1000);
    const result = await p;
    expect(result.status).toBe("failed");
    expect(a.failedCapture()?.meta.day).toBe(2);
    expect((await rowOf(store))?.meta.day).toBe(1); // the old row stays
    const retried = await a.retry(); // one attempt, no automatic retry
    expect(retried.status).toBe("written");
    expect(a.failedCapture()).toBeNull();
    expect((await rowOf(store))?.meta.day).toBe(2);
    expect((await a.retry()).status).toBe("stale"); // nothing left to retry
  });

  test("Retry that fails again stays failed, with no second automatic attempt", async () => {
    const { faults, store } = flaky();
    const a = await writer(store);
    faults.failTx = 1;
    const result = await a.save(toyEnvelope(a), { auto: false });
    expect(result.status).toBe("failed");
    faults.failTx = 1;
    expect((await a.retry()).status).toBe("failed");
    expect(a.failedCapture()).not.toBeNull();
  });

  test("a newer capture during the retry delay is the one retried", async () => {
    const { faults, clock, store } = flaky();
    const a = await writer(store);
    faults.failTx = 1;
    const p1 = a.save(toyEnvelope(a, { state: { day: 1 } }));
    await settleDelay(clock);
    const p2 = a.save(toyEnvelope(a, { state: { day: 2 } }));
    clock.advance(1000);
    const [r1, r2] = await Promise.all([p1, p2]);
    expect(r1).toEqual(r2);
    expect(r2.status).toBe("written");
    expect((await rowOf(store))?.meta.day).toBe(2);
  });

  test("ended write fails: markEnded makes the old row ended, without growing it", async () => {
    const { faults, clock, store } = flaky();
    const a = await writer(store);
    await a.save(toyEnvelope(a, { state: { day: 1 } }));
    const before = await rowOf(store);
    faults.failTx = 2; // the write and its retry; markEnded goes through
    const p = a.save(toyEnvelope(a, { ended: true, state: { day: 2 } }));
    await settleDelay(clock);
    clock.advance(1000);
    const result = await p;
    expect(result).toMatchObject({ status: "final", markedEnded: true });
    const after = await rowOf(store);
    expect(after).toEqual({ ...before, ended: true });
    expect(a.failedCapture()).toBeNull();
    // The world is final: a later write is Final.
    expect((await a.save(toyEnvelope(a))).status).toBe("final");
  });

  test("ended write and markEnded both fail: the save error shows and the old row stays open", async () => {
    const { faults, clock, store } = flaky();
    const a = await writer(store);
    await a.save(toyEnvelope(a, { state: { day: 1 } }));
    faults.failTx = 3;
    const p = a.save(toyEnvelope(a, { ended: true }));
    await settleDelay(clock);
    clock.advance(1000);
    expect((await p).status).toBe("failed");
    expect((await rowOf(store))?.ended).toBe(false);
    // Retry: the write fails again but markEnded works now.
    faults.failTx = 1;
    expect(await a.retry()).toMatchObject({ status: "final", markedEnded: true });
    expect((await rowOf(store))?.ended).toBe(true);
  });

  test("markEnded checks the generation", async () => {
    const { faults, clock, store, real } = flaky();
    const a = await writer(store);
    await a.save(toyEnvelope(a));
    // Another page claims while A's write fails.
    const b = await writer(createSaveStore({ idb: real, locks: null, storage: null }));
    faults.failTx = 2;
    const p = a.save(toyEnvelope(a, { ended: true }));
    await settleDelay(clock);
    clock.advance(1000);
    expect((await p).status).toBe("fenced");
    expect((await rowOf(store))?.ended).toBe(false);
    void b;
  });

  test("a write that does not settle in 10 s counts as Failed", async () => {
    const { faults, clock, store } = flaky();
    const a = await writer(store);
    faults.hangTx = true;
    const p = a.save(toyEnvelope(a), { auto: false });
    await vi.waitFor(() => expect(clock.pendingTimers()).toBe(1));
    clock.advance(9_999);
    let settled = false;
    void p.then(() => {
      settled = true;
    });
    await new Promise((r) => setTimeout(r, 10));
    expect(settled).toBe(false);
    clock.advance(1);
    expect((await p).status).toBe("failed");
    expect(a.failedCapture()).not.toBeNull();
  });

  test("an open blocked by another tab for 10 s is a Failed write", async () => {
    const { faults, clock, store } = flaky();
    const a = await writer(store); // opened fine
    store.close();
    faults.blockedOpen = true;
    const p = a.save(toyEnvelope(a), { auto: false });
    await vi.waitFor(() => expect(clock.pendingTimers()).toBeGreaterThan(0));
    clock.advance(10_000);
    const result = await p;
    expect(result.status).toBe("failed");
  });

  test("Leave without saving empties the queue", async () => {
    const { faults, clock, store } = flaky();
    const a = await writer(store);
    faults.failTx = 1;
    const p1 = a.save(toyEnvelope(a, { state: { day: 1 } }));
    await settleDelay(clock);
    const p2 = a.save(toyEnvelope(a, { state: { day: 2 } })); // waiting
    a.discard();
    expect((await p2).status).toBe("stale");
    clock.advance(1000);
    await p1;
    await a.settled();
    expect(a.failedCapture() === null || a.failedCapture()?.meta.day === 1).toBe(true);
  });

  test("a schema upgrade elsewhere: the store closes its connection and does not block it", async () => {
    const idb = new IDBFactory();
    const store = createSaveStore({ idb, locks: null, storage: null });
    await store.list("toy"); // connection open
    const upgraded = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = idb.open(DB_NAME, 2);
      req.onupgradeneeded = () => req.result.createObjectStore("later");
      req.onblocked = () => reject(new Error("blocked"));
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    expect(upgraded.version).toBe(2);
    upgraded.close();
    // The newer schema is not this build's: the store reports a failure, it does not hang.
    await expect(store.list("toy")).rejects.toBeTruthy();
  });

  test("open on a database at a newer schema is refused as newer, not unavailable", async () => {
    const idb = new IDBFactory();
    await new Promise<void>((resolve, reject) => {
      const req = idb.open(DB_NAME, 99);
      req.onupgradeneeded = () => req.result.createObjectStore("later");
      req.onsuccess = () => {
        req.result.close();
        resolve();
      };
      req.onerror = () => reject(req.error);
    });
    const store = createSaveStore({ idb, locks: null, storage: null });
    const opened = await store.open(toyGame, W);
    expect(opened.ok).toBe(false);
    if (!opened.ok) expect(opened.code).toBe("newer");
  });
});
