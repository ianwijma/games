// @vitest-environment node
import "fake-indexeddb/auto";
import { createFakeClock } from "@games/relay-core";
import { IDBFactory } from "fake-indexeddb";
import { describe, expect, test, vi } from "vitest";
import { gunzipBytes, gzipBytes } from "./gzip";
import {
  exportEnvelope,
  exportFileName,
  exportWorld,
  importWorld,
  parseImportFile,
} from "./save-file";
import { createSaveStore, type SaveStore } from "./save-store";
import { createFakeLocks, type Faults, flakyFactory, toyEnvelope, toyGame } from "./save-test-util";

const enc = (s: string) => new TextEncoder().encode(s);
const dec = (b: Uint8Array) => new TextDecoder().decode(b);

function setup() {
  const idb = new IDBFactory();
  const locks = createFakeLocks();
  const make = () => createSaveStore({ idb, locks, storage: null });
  return { idb, locks, make, store: make() };
}

async function stored(
  store: SaveStore,
  worldId: string,
  over: Parameters<typeof toyEnvelope>[1] = {},
) {
  const opened = await store.open(toyGame, worldId);
  if (!opened.ok) throw new Error(opened.message);
  const { writer } = opened;
  await writer.save(toyEnvelope(writer, { worldId, ...over }));
  return writer;
}

const fileOf = async (over: Parameters<typeof toyEnvelope>[1] = {}) =>
  (await exportEnvelope(toyEnvelope(null, over))).bytes;

describe("export", () => {
  test("the file is the gzip of the whole envelope, named <world name>.<game>.json.gz", async () => {
    const { store } = setup();
    await stored(store, "w1", { name: "Ann's world", kept: { "day:1": { a: 1 } } });
    const file = await exportWorld(store, "toy", "w1");
    if (!file.ok) throw new Error(file.message);
    expect(file.fileName).toBe("Ann's world.toy.json.gz");
    expect(file.bytes[0]).toBe(0x1f);
    expect(file.bytes[1]).toBe(0x8b);
    const envelope = JSON.parse(dec(await gunzipBytes(file.bytes, 1e6)));
    expect(envelope).toMatchObject({
      format: 1,
      gameId: "toy",
      worldId: "w1",
      name: "Ann's world",
      revision: 1,
      kept: { "day:1": { a: 1 } },
    });
    expect(envelope.run.rng).toBe(12345);
    expect(envelope.data.day).toBe(3);
  });

  test("without gzip the file is plain .json", async () => {
    const file = await exportEnvelope(toyEnvelope(null), { gzip: false });
    expect(file.fileName).toBe("My world.toy.json");
    expect(JSON.parse(dec(file.bytes)).worldId).toBe("world-1");
  });

  test("file names are safe", () => {
    expect(exportFileName("a/b\\c:d*e?", "toy")).toBe("a b c d e.toy.json.gz");
    expect(exportFileName("  ..hidden  ", "toy")).toBe("hidden.toy.json.gz");
    expect(exportFileName("///", "toy")).toBe("world.toy.json.gz");
  });

  test("the file says of which game it is", () => {
    expect(exportFileName("Ravenport", "mine-or-die")).toBe("Ravenport.mod.json.gz");
    expect(exportFileName("Ravenport", "crime-or-die")).toBe("Ravenport.cod.json.gz");
  });

  test("after a crash the file holds the newest recovery copy, not the full save of minutes ago", async () => {
    const { store } = setup();
    const writer = await stored(store, "w1", { state: { money: 10 } });
    // A copy of the world as it was 3 s ago, on top of the stored full save.
    const copy = await writer.saveRecovery(
      toyEnvelope(writer, {
        revision: writer.currentRevision(),
        kind: "background",
        state: { money: 777 },
        savedAt: 9000,
      }),
    );
    expect(copy.status).toBe("written");
    const file = await exportWorld(store, "toy", "w1");
    if (!file.ok) throw new Error(file.message);
    const envelope = JSON.parse(dec(await gunzipBytes(file.bytes, 1e6)));
    expect(envelope.data.money).toBe(777);
    expect(envelope.worldId).toBe("w1");
    expect(envelope.revision).toBe(1);
  });

  test("a copy that builds on an older full save is not exported", async () => {
    const { store } = setup();
    const writer = await stored(store, "w1", { state: { money: 10 } });
    await writer.saveRecovery(
      toyEnvelope(writer, { revision: 1, kind: "background", state: { money: 777 } }),
    );
    await writer.save(toyEnvelope(writer, { state: { money: 20 } }));
    await writer.settled();
    const file = await exportWorld(store, "toy", "w1");
    if (!file.ok) throw new Error(file.message);
    const envelope = JSON.parse(dec(await gunzipBytes(file.bytes, 1e6)));
    expect(envelope.data.money).toBe(20);
  });

  test("a copy the game refuses is not exported: the file is the full save, and it imports", async () => {
    const { store } = setup();
    const writer = await stored(store, "w1", { state: { money: 10 } });
    // A copy of a valid shape whose state the game's `fromSave` refuses (a note over its limit).
    const copy = await writer.saveRecovery(
      toyEnvelope(writer, {
        revision: writer.currentRevision(),
        kind: "background",
        state: { money: 777, note: "x".repeat(100_001) },
      }),
    );
    expect(copy.status).toBe("written");
    const file = await exportWorld(store, "toy", "w1", { game: toyGame });
    if (!file.ok) throw new Error(file.message);
    const envelope = JSON.parse(dec(await gunzipBytes(file.bytes, 1e6)));
    expect(envelope.data.money).toBe(10);
    const imported = await importWorld(store, toyGame, file.bytes);
    if (!imported.ok) throw new Error(`the exported file does not import: ${imported.message}`);
    expect((imported.loaded.state as { money: number }).money).toBe(10);
  });

  test("a missing world has no file", async () => {
    const { store } = setup();
    expect(await exportWorld(store, "toy", "nope")).toMatchObject({ ok: false, code: "missing" });
  });
});

describe("import is always a copy (d151)", () => {
  test("a world this device has: the import is a new row, the original is untouched", async () => {
    const { store, locks } = setup();
    const original = await stored(store, "w1", { state: { day: 5 } });
    const exported = await exportWorld(store, "toy", "w1");
    if (!exported.ok) throw new Error("export");
    const originalRow = await store.get("toy", "w1");
    const lockBefore = locks.held.get("games-world:toy:w1");

    const imported = await importWorld(store, toyGame, exported.bytes);
    if (!imported.ok) throw new Error(imported.message);
    expect(imported.write.status).toBe("written");
    expect(imported.envelope.worldId).not.toBe("w1");
    expect(imported.envelope.revision).toBe(1);
    expect(imported.writer.gen).toBe(1);
    expect(imported.writer.worldId).toBe(imported.envelope.worldId);

    // Both rows are there; the original's row, claim and lock did not change.
    const list = await store.list("toy");
    expect(list.map((r) => r.worldId).sort()).toEqual(["w1", imported.envelope.worldId].sort());
    expect(await store.get("toy", "w1")).toEqual(originalRow);
    expect(original.gen).toBe(1);
    expect(locks.held.get("games-world:toy:w1")).toBe(lockBefore);
    expect(locks.held.has(`games-world:toy:${imported.envelope.worldId}`)).toBe(true);
    // The tab that plays the original is not fenced.
    expect((await original.save(toyEnvelope(original, { worldId: "w1" }))).status).toBe("written");
    // Name, savedAt and data stay as in the file.
    const loaded = await store.load(toyGame, imported.envelope.worldId);
    if (!loaded.ok) throw new Error(loaded.message);
    expect(loaded.envelope).toMatchObject({ name: "My world", savedAt: 2000 });
    expect(loaded.state.day).toBe(5);
  });

  test("a capture of the original queued during the import is written to the original", async () => {
    const { store } = setup();
    const original = await stored(store, "w1");
    const bytes = await fileOf({ worldId: "w1" });
    const queued = original.save(toyEnvelope(original, { worldId: "w1", state: { day: 9 } }));
    const imported = await importWorld(store, toyGame, bytes);
    expect((await queued).status).toBe("written");
    expect((await store.get("toy", "w1"))?.meta.day).toBe(9);
    expect(imported.ok).toBe(true);
    expect((await store.list("toy")).length).toBe(2);
  });

  test("another tab plays the original: no refusal, that tab keeps writing its row", async () => {
    const { make } = setup();
    const tab = make();
    const original = await stored(tab, "w1");
    const importer = make();
    const imported = await importWorld(importer, toyGame, await fileOf({ worldId: "w1" }));
    expect(imported.ok).toBe(true);
    expect((await original.save(toyEnvelope(original, { worldId: "w1" }))).status).toBe("written");
    expect(original.fenced).toBe(false);
  });

  test("the same file imported twice gives two rows with two ids", async () => {
    const { store } = setup();
    const bytes = await fileOf();
    const one = await importWorld(store, toyGame, bytes);
    const two = await importWorld(store, toyGame, bytes);
    if (!one.ok || !two.ok) throw new Error("import");
    expect(one.envelope.worldId).not.toBe(two.envelope.worldId);
    expect((await store.list("toy")).length).toBe(2);
  });

  test("meta is recomputed from the state, never copied from the file", async () => {
    const { store } = setup();
    const envelope = {
      ...toyEnvelope(null, { state: { money: 5 } }),
      meta: { day: 99, money: 999_999, players: [{ id: "x", name: "Fake" }] },
    };
    const imported = await importWorld(store, toyGame, (await exportEnvelope(envelope)).bytes);
    if (!imported.ok) throw new Error(imported.message);
    const row = await store.get("toy", imported.envelope.worldId);
    expect(row?.meta).toEqual({ day: 3, money: 5, players: [{ id: "p1", name: "Ann" }] });
  });

  test("import is migrated through the game's hooks; an old file works", async () => {
    const { store } = setup();
    const old = { ...toyEnvelope(null), gameVersion: 1, data: { day: 4, cash: 31 } };
    const imported = await importWorld(store, toyGame, (await exportEnvelope(old)).bytes);
    if (!imported.ok) throw new Error(imported.message);
    expect(imported.loaded.state).toMatchObject({ day: 4, money: 31 });
  });

  test("a failed write: the save error with Retry; nothing else on the device changed", async () => {
    const faults: Faults = { failTx: 0, hangTx: false, blockedOpen: false };
    const clock = createFakeClock();
    const real = new IDBFactory();
    const store = createSaveStore({
      idb: flakyFactory(real, faults),
      locks: null,
      storage: null,
      clock,
    });
    await stored(store, "w1");
    const bytes = await fileOf();
    faults.passTx = 1; // the claim goes through
    faults.failTx = 2; // the write and its automatic retry fail
    const pending = importWorld(store, toyGame, bytes);
    await vi.waitFor(() => expect(clock.pendingTimers()).toBe(1));
    clock.advance(1000);
    const result = await pending;
    if (!result.ok) throw new Error(result.message);
    expect(result.write.status).toBe("failed");
    expect(await store.list("toy")).toHaveLength(1); // only the world that was there
    // Retry succeeds and the new row appears.
    expect((await result.writer.retry()).status).toBe("written");
    expect(await store.list("toy")).toHaveLength(2);
  });
});

describe("import checks (Security)", () => {
  test("a file over 4 MiB is refused unread, a gzip bomb stops at 16 MiB, nothing is stored", async () => {
    const { store } = setup();
    expect(await importWorld(store, toyGame, new Uint8Array(4 * 1024 * 1024 + 1))).toMatchObject({
      ok: false,
      code: "tooLarge",
    });
    const blob = new Blob([new Uint8Array(4 * 1024 * 1024 + 1)]);
    expect(await importWorld(store, toyGame, blob)).toMatchObject({ ok: false, code: "tooLarge" });
    // 17 MiB of zeros packs to a few KB.
    const bomb = await gzipBytes(new Uint8Array(17 * 1024 * 1024));
    expect(bomb.byteLength).toBeLessThan(100_000);
    expect(await importWorld(store, toyGame, bomb)).toMatchObject({ ok: false, code: "tooLarge" });
    expect(await store.list("toy")).toEqual([]);
  });

  test("the cap is on the output: 16 MiB exactly still unpacks", async () => {
    const ok = await gzipBytes(enc(`"${"a".repeat(16 * 1024 * 1024 - 2)}"`));
    expect(await parseImportFile(ok)).toMatchObject({ ok: true });
  });

  test("a file read as a Blob works like bytes", async () => {
    const { store } = setup();
    const bytes = await fileOf();
    const imported = await importWorld(
      store,
      toyGame,
      new Blob([bytes as Uint8Array<ArrayBuffer>]),
    );
    expect(imported.ok).toBe(true);
  });

  test("not gzip and not json, truncated gzip, empty file: invalid", async () => {
    const { store } = setup();
    const bytes = await fileOf();
    for (const input of [
      enc("hello"),
      enc(""),
      bytes.slice(0, bytes.length - 12),
      bytes.slice(0, 5),
    ]) {
      expect(await importWorld(store, toyGame, input)).toMatchObject({
        ok: false,
        code: "invalid",
      });
    }
    expect(await store.list("toy")).toEqual([]);
  });

  test("magic sniff: plain json is accepted (the .mod.json fallback), gzip by its two bytes", async () => {
    const { store } = setup();
    const plain = enc(JSON.stringify(toyEnvelope(null)));
    expect((await importWorld(store, toyGame, plain)).ok).toBe(true);
    expect((await importWorld(store, toyGame, await fileOf())).ok).toBe(true);
  });

  test("prototype keys anywhere in the tree are refused", async () => {
    const { store } = setup();
    const base = JSON.stringify(toyEnvelope(null));
    const inData = base.replace('"note":"hello"', '"note":"hello","__proto__":{"x":1}');
    const inRun = base.replace('"acts":{}', '"acts":{},"constructor":{"prototype":{}}');
    const inKept = base.replace(/\}$/, ',"kept":{"day:1":{"prototype":1}}}');
    for (const text of [inData, inRun, inKept]) {
      expect(text).not.toBe(base);
      const bytes = await gzipBytes(enc(text));
      expect(await importWorld(store, toyGame, bytes)).toMatchObject({
        ok: false,
        code: "invalid",
      });
    }
    expect(await store.list("toy")).toEqual([]);
  });

  test("wrong game, newer version, ended world, bad field types", async () => {
    const { store } = setup();
    const send = async (over: Record<string, unknown>) =>
      importWorld(
        store,
        toyGame,
        (await exportEnvelope({ ...toyEnvelope(null), ...over } as never)).bytes,
      );
    expect(await send({ gameId: "other" })).toMatchObject({ ok: false, code: "wrongGame" });
    expect(await send({ gameVersion: 3 })).toMatchObject({
      ok: false,
      code: "newer",
      message: "This world was saved by a newer version",
    });
    expect(await send({ ended: true })).toMatchObject({ ok: false, code: "ended" });
    expect(await send({ name: "   " })).toMatchObject({ ok: false, code: "invalid" });
    expect(await send({ name: "x".repeat(65) })).toMatchObject({ ok: false, code: "invalid" });
    expect(await send({ revision: 0 })).toMatchObject({ ok: false, code: "invalid" });
    expect(await send({ kind: "other" })).toMatchObject({ ok: false, code: "invalid" });
    expect(await send({ run: { rng: 1.5, tick: 0, round: 0, acts: {} } })).toMatchObject({
      ok: false,
      code: "invalid",
    });
    expect(await send({ data: { day: -1, money: 1, players: [], note: "" } })).toMatchObject({
      ok: false,
      code: "incompatible",
    });
    expect(await store.list("toy")).toEqual([]);
  });

  test("a file from another device: the importer is the owner, the file's worldId is not reused", async () => {
    const { store } = setup();
    const foreign = { ...toyEnvelope(null, { worldId: "their-world" }) };
    const imported = await importWorld(store, toyGame, (await exportEnvelope(foreign)).bytes);
    if (!imported.ok) throw new Error(imported.message);
    expect(imported.envelope.worldId).not.toBe("their-world");
    expect(imported.writer.gen).toBe(1); // this page holds the claim of the new key
  });
});

describe("two store instances on one database", () => {
  test("list sees what the other instance wrote", async () => {
    const { make } = setup();
    const a = make();
    const b = make();
    await stored(a, "w1");
    expect((await b.list("toy")).map((r) => r.worldId)).toEqual(["w1"]);
  });
});
