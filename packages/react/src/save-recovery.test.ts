// @vitest-environment node
import "fake-indexeddb/auto";
import { createFakeClock } from "@games/relay-core";
import { IDBFactory } from "fake-indexeddb";
import { describe, expect, test, vi } from "vitest";
import { createSaveStore, type SaveStore, type WorldWriter } from "./save-store";
import { createFakeLocks, type Faults, flakyFactory, toyEnvelope, toyGame } from "./save-test-util";

/**
 * The recovery copy in the store (2C, decision 281): a row of its own on top of the stored full
 * save. It never replaces the full save, loads only while it builds on the stored revision, is
 * dropped by the next full save, and is ignored when it is damaged.
 */

const W = "world-1";

async function setup() {
  const faults: Faults = { failTx: 0, hangTx: false, blockedOpen: false };
  const idb = new IDBFactory();
  const store = createSaveStore({
    idb: flakyFactory(idb, faults),
    locks: createFakeLocks(),
    storage: null,
    retryDelayMs: 1,
    writeTimeoutMs: 2000,
  });
  const opened = await store.open(toyGame, W);
  if (!opened.ok) throw new Error(opened.message);
  return { store, writer: opened.writer, faults, idb };
}

/** A full save of money `money`, the next revision. */
const full = async (writer: WorldWriter, money: number) => {
  const result = await writer.save(toyEnvelope(writer, { state: { money } }));
  // The write queue is idle only after the result went out: a copy yields to a save in flight.
  await writer.settled();
  return result;
};

/** A copy of money `money` on top of the newest revision handed out so far. */
const copy = (writer: WorldWriter, money: number, over: { savedAt?: number } = {}) =>
  writer.saveRecovery(
    toyEnvelope(writer, {
      revision: writer.currentRevision(),
      kind: "background",
      state: { money },
      savedAt: over.savedAt ?? 9000,
    }),
  );

const moneyOf = async (store: SaveStore) => {
  const loaded = await store.load(toyGame, W);
  if (!loaded.ok) throw new Error(loaded.message);
  return loaded.state.money;
};

/** The stored value under `key`, read around the store (the raw database). */
function rawGet(
  idb: IDBFactory,
  key: [string, string],
): Promise<Record<string, unknown> | undefined> {
  return new Promise((resolve, reject) => {
    const open = idb.open("games-saves", 1);
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const request = db.transaction("saves").objectStore("saves").get(key);
      request.onsuccess = () => {
        db.close();
        resolve(request.result as Record<string, unknown> | undefined);
      };
      request.onerror = () => reject(request.error);
    };
  });
}

function rawPut(idb: IDBFactory, value: Record<string, unknown>): Promise<void> {
  return new Promise((resolve, reject) => {
    const open = idb.open("games-saves", 1);
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const tx = db.transaction("saves", "readwrite");
      tx.objectStore("saves").put(value);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => reject(tx.error);
    };
  });
}

const COPY_KEY: [string, string] = ["toy", `${W}#recovery`];

describe("the recovery copy", () => {
  test("loads on top of the full save, and never touches the full save's row", async () => {
    const { store, writer } = await setup();
    expect((await full(writer, 100)).status).toBe("written");
    const before = await store.get("toy", W);
    const result = await copy(writer, 250);
    expect(result.status).toBe("written");
    expect(await moneyOf(store)).toBe(250);
    // The full save's row is exactly what it was.
    const after = await store.get("toy", W);
    expect(after?.revision).toBe(before?.revision);
    expect(after?.savedAt).toBe(before?.savedAt);
    expect(after?.sizeBytes).toBe(before?.sizeBytes);
    expect(Array.from(after?.body ?? [])).toEqual(Array.from(before?.body ?? []));
    // And the world list still shows one world, the full save's.
    const list = await store.list("toy");
    expect(list.map((e) => e.worldId)).toEqual([W]);
    expect(list[0]?.meta.money).toBe(100);
  });

  test("a newer copy replaces the older one: one row, the newest state", async () => {
    const { store, writer } = await setup();
    await full(writer, 100);
    await copy(writer, 200);
    await copy(writer, 300);
    expect(await moneyOf(store)).toBe(300);
  });

  test("the next full save that lands drops the copy", async () => {
    const { store, writer, idb } = await setup();
    await full(writer, 100);
    await copy(writer, 250);
    expect(await rawGet(idb, COPY_KEY)).toBeDefined();
    await full(writer, 400);
    expect(await rawGet(idb, COPY_KEY)).toBeUndefined();
    expect(await moneyOf(store)).toBe(400);
  });

  test("a copy that builds on an older full save than the stored one is ignored", async () => {
    const { store, writer, idb } = await setup();
    await full(writer, 100);
    await copy(writer, 250);
    const old = await rawGet(idb, COPY_KEY);
    await full(writer, 400);
    // An older tab's late write puts the old copy back after the newer full save.
    await rawPut(idb, old as Record<string, unknown>);
    expect(await rawGet(idb, COPY_KEY)).toBeDefined();
    expect(await moneyOf(store)).toBe(400);
  });

  test("a copy that waits for a full save in flight is not written", async () => {
    const { store, writer, idb } = await setup();
    await full(writer, 100);
    const running = writer.save(toyEnvelope(writer, { state: { money: 400 } }));
    // The full save is handed in (revision 2) but has not landed: a copy on revision 2 is refused
    // by the stored revision, and one taken while it runs is stale at once.
    const during = await copy(writer, 777);
    await running;
    expect(during.status).toBe("stale");
    expect(await rawGet(idb, COPY_KEY)).toBeUndefined();
    expect(await moneyOf(store)).toBe(400);
  });

  test("a copy taken after a full save was handed in, before it lands, never loads over it", async () => {
    const { store, writer, idb } = await setup();
    await full(writer, 100);
    await copy(writer, 250);
    const handedIn = writer.nextRevision(); // a full save is on its way (revision 2) and never lands
    expect(handedIn).toBe(2);
    // The copy of this moment builds on revision 2, the stored one is 1: it is not written.
    const result = await copy(writer, 999);
    expect(result.status).toBe("stale");
    // The older copy (revision 1) still stands: it is what a crash now would load.
    expect(await moneyOf(store)).toBe(250);
    expect(await rawGet(idb, COPY_KEY)).toBeDefined();
  });

  test("a crash in the middle of a copy's write leaves the full save, and the older copy", async () => {
    const { store, writer, faults } = await setup();
    await full(writer, 100);
    await copy(writer, 250);
    faults.failTx = 1; // the next transaction dies
    const crashed = await copy(writer, 888);
    expect(crashed.status).toBe("failed");
    // Nothing half-written: the older copy loads.
    expect(await moneyOf(store)).toBe(250);
    // The copy never queues an error for Retry: the writer has nothing to retry.
    expect(writer.failedCapture()).toBeNull();
    // A crash with no older copy: the full save.
    const next = await setup();
    await full(next.writer, 100);
    next.faults.failTx = 1;
    expect((await copy(next.writer, 888)).status).toBe("failed");
    expect(await moneyOf(next.store)).toBe(100);
  });

  test("a damaged copy is ignored: bytes that are no gzip, and a state the game refuses", async () => {
    const { store, writer, idb } = await setup();
    await full(writer, 100);
    await copy(writer, 250);
    const row = (await rawGet(idb, COPY_KEY)) as Record<string, unknown>;
    // The body cut in half (a write that was never finished by a disk that lied).
    const body = row.body as Uint8Array;
    await rawPut(idb, { ...row, body: body.slice(0, Math.floor(body.length / 2)) });
    expect(await moneyOf(store)).toBe(100);
    // A copy the game's `fromSave` refuses: money is not a number.
    const bad = toyEnvelope(writer, {
      revision: writer.currentRevision(),
      kind: "background",
      state: { money: Number.NaN },
    });
    expect((await writer.saveRecovery(bad)).status).toBe("written");
    expect(await moneyOf(store)).toBe(100);
  });

  test("nothing of an ended world is copied or loaded", async () => {
    const { store, writer, idb } = await setup();
    await writer.save(toyEnvelope(writer, { state: { money: 100 }, ended: true }));
    await writer.settled();
    const ended = toyEnvelope(writer, {
      revision: writer.currentRevision(),
      kind: "background",
      state: { money: 500 },
    });
    expect((await writer.saveRecovery(ended)).status).toBe("final");
    expect(await rawGet(idb, COPY_KEY)).toBeUndefined();
    expect(await moneyOf(store)).toBe(100);
  });

  test("no full save yet: a copy is not written", async () => {
    const { writer, idb } = await setup();
    expect((await copy(writer, 5)).status).toBe("stale");
    expect(await rawGet(idb, COPY_KEY)).toBeUndefined();
  });

  test("a fenced writer writes no copy", async () => {
    const { store, writer } = await setup();
    await full(writer, 100);
    const second = await store.open(toyGame, W, { steal: true });
    if (!second.ok) throw new Error(second.message);
    expect((await copy(writer, 300)).status).toBe("fenced");
    expect(await moneyOf(store)).toBe(100);
  });

  test("deleting the world deletes its copy", async () => {
    const { store, writer, idb } = await setup();
    await full(writer, 100);
    await copy(writer, 250);
    await store.delete("toy", W);
    expect(await rawGet(idb, COPY_KEY)).toBeUndefined();
  });

  test("a copy of another world is refused", async () => {
    const { writer } = await setup();
    await full(writer, 100);
    const other = toyEnvelope(writer, {
      worldId: "other",
      revision: writer.currentRevision(),
      kind: "background",
    });
    expect((await writer.saveRecovery(other)).status).toBe("failed");
  });
});

describe("markEnded marks only the row of the run that asks", () => {
  test("a row the run never wrote (another run's, or none of its copies on it) is refused and left as it is", async () => {
    const { store, writer } = await setup();
    await writer.save(toyEnvelope(writer, { state: { money: 100 } }), { stamp: "page:1" });
    await writer.settled();
    const before = await store.get("toy", W);
    // Another run asks (it never wrote this row): refused.
    expect((await writer.markEnded({ worldId: W, stamp: "page:2" })).status).toBe("stale");
    expect(await store.get("toy", W)).toEqual(before);
    // Another world's id: refused.
    expect((await writer.markEnded({ worldId: "other", stamp: "page:1" })).status).toBe("stale");
    expect((await store.get("toy", W))?.ended).toBe(false);
    // The run that wrote it: marked.
    expect((await writer.markEnded({ worldId: W, stamp: "page:1" })).status).toBe("final");
    expect((await store.get("toy", W))?.ended).toBe(true);
  });

  test("a run whose only writes were copies on the row: marked", async () => {
    const { store, writer } = await setup();
    await writer.save(toyEnvelope(writer, { state: { money: 100 } }), { stamp: "page:1" });
    await writer.settled();
    const copy = toyEnvelope(writer, {
      revision: writer.currentRevision(),
      kind: "background",
      state: { money: 150 },
    });
    expect((await writer.saveRecovery(copy, { stamp: "page:2" })).status).toBe("written");
    expect((await writer.markEnded({ worldId: W, stamp: "page:2" })).status).toBe("final");
    expect((await store.get("toy", W))?.ended).toBe(true);
  });
});

describe("a copy whose write hangs", () => {
  /** A store on a fake clock: the write timeout (2 s) passes only when the test says so. */
  async function hanging() {
    const faults: Faults = { failTx: 0, hangTx: false, blockedOpen: false };
    const clock = createFakeClock();
    const store = createSaveStore({
      idb: flakyFactory(new IDBFactory(), faults),
      locks: createFakeLocks(),
      storage: null,
      retryDelayMs: 1,
      writeTimeoutMs: 2000,
      clock,
    });
    const opened = await store.open(toyGame, W);
    if (!opened.ok) throw new Error(opened.message);
    return { store, writer: opened.writer, faults, clock };
  }

  /** Whether `pending` has settled once the promise chains of this moment ran (no time passes). */
  const settledNow = async (pending: Promise<unknown>) => {
    let done = false;
    void pending.then(() => {
      done = true;
    });
    for (let i = 0; i < 20; i++) await Promise.resolve();
    return done;
  };

  test("no new copy starts while the transaction of an earlier one is still open, also after it timed out", async () => {
    const { store, writer, faults, clock } = await hanging();
    await full(writer, 100);
    faults.hangTx = true; // the transaction runs, but its end is never reported
    const first = copy(writer, 200);
    await vi.waitFor(() => expect(clock.pendingTimers()).toBeGreaterThan(0));
    clock.advance(2000);
    expect((await first).status, "the copy gave up").toBe("failed");
    // Its transaction is still open: the next copy does not queue another one behind it.
    faults.hangTx = false;
    const second = copy(writer, 300);
    expect(await settledNow(second), "answered at once, without a transaction").toBe(true);
    expect((await second).status).toBe("stale");
    // A full save keeps priority: it goes, and once it landed every earlier transaction of the
    // world has ended (IndexedDB runs them in order), so copies go again.
    expect((await full(writer, 400)).status).toBe("written");
    expect((await copy(writer, 500)).status).toBe("written");
    expect(await moneyOf(store)).toBe(500);
  });
});
