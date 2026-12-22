/**
 * What one save costs (2C, "Missing save after a reload"; docs/limitations.md, "What a save loses"):
 * a capture in the worker, the envelope, and the write through the real save store (validation with
 * the game's `fromSave`, JSON, gzip, IndexedDB on fake-indexeddb), timed in real milliseconds on the
 * machine that runs it. The normal world always runs, with a wide upper bound; the very large one
 * (side 65,536, thousands of buildings) runs with `MEASURE_SAVE=1`. `MEASURE_OUT=<file>` also writes
 * the numbers as JSON. A phone is several times slower than this; the numbers are for comparison.
 *
 * The store is imported from the react package's source: the measure needs the real write path,
 * which the package does not export (a test only, it is not part of the game).
 */
import "fake-indexeddb/auto";
import { writeFileSync } from "node:fs";
import type { RealtimeCapture } from "@games/realtime";
import { IDBFactory } from "fake-indexeddb";
import { describe, expect, it } from "vitest";
import { createSaveStore } from "../../../packages/react/src/save-store";
import { openTable, type TableRig } from "./area/harness";
import { factory } from "./area/scene";
import { saveGame } from "./saves.fixtures";
import { rigFrom } from "./testing";
import type { Head } from "./types";
import { isBlocked } from "./world";

const BIG = process.env.MEASURE_SAVE === "1";
const SEED = 21;

interface Cost {
  label: string;
  buildings: number;
  /** Worker: the capture, answered at a tick boundary, with the world serialised. */
  captureMs: number;
  /** The page: the envelope (the game's `toSave` shape check). */
  envelopeMs: number;
  /** The page: validation with `fromSave`, JSON, gzip and the IndexedDB write. */
  writeMs: number;
  /** Reading it back and validating: what a reload does first. */
  loadMs: number;
  jsonBytes: number;
  gzipBytes: number;
}

const ms = (a: number, b: number) => Math.round((b - a) * 10) / 10;

async function oneSave(r: TableRig, label: string, buildings: number): Promise<Cost> {
  const store = createSaveStore({ idb: new IDBFactory(), locks: null, storage: null });
  const opened = await store.open(saveGame, `w-${label}`, { steal: true });
  if (!opened.ok) throw new Error(opened.message);
  const { t } = r;
  const t0 = performance.now();
  const cap = (await t.run(
    t.sessions[0]?.capture({ pause: false, kind: "background" }) as Promise<RealtimeCapture<Head>>,
  )) as RealtimeCapture<Head>;
  const t1 = performance.now();
  const envelope = cap.toEnvelope({
    worldId: `w-${label}`,
    name: label,
    createdAt: 1,
    savedAt: 2,
    revision: opened.writer.nextRevision(),
  });
  const t2 = performance.now();
  const result = await opened.writer.save(envelope);
  const t3 = performance.now();
  expect(result.status).toBe("written");
  const loaded = await store.load(saveGame, `w-${label}`);
  const t4 = performance.now();
  expect(loaded.ok).toBe(true);
  const row = await store.get(saveGame.id, `w-${label}`);
  opened.writer.release();
  return {
    label,
    buildings,
    captureMs: ms(t0, t1),
    envelopeMs: ms(t1, t2),
    writeMs: ms(t2, t3),
    loadMs: ms(t3, t4),
    jsonBytes: JSON.stringify({ run: envelope.run, data: envelope.data }).length,
    gzipBytes: row?.sizeBytes ?? 0,
  };
}

/** The best of `n` saves: the first one pays for warming up, a phone's page pays that too. */
async function measure(r: TableRig, label: string, buildings: number, n = 3) {
  const runs: Cost[] = [];
  for (let i = 0; i < n; i++) runs.push(await oneSave(r, `${label}-${i}`, buildings));
  const cold = runs[0] as Cost;
  const warm = runs.slice(1).sort((a, b) => a.captureMs + a.writeMs - (b.captureMs + b.writeMs));
  return { cold, warm: warm[0] ?? cold };
}

/** The first row of `n` free ground tiles in chunk (cx, cy), or null. */
function freeRun(r: TableRig, cx: number, cy: number, n: number): { x: number; y: number } | null {
  for (let ty = 0; ty < 16; ty++) {
    for (let tx = 0; tx + n <= 16; tx++) {
      const x = cx * 16 + tx;
      const y = cy * 16 + ty;
      if (Array.from({ length: n }, (_, i) => isBlocked(r.world(), x + i, y)).every((b) => !b)) {
        return { x, y };
      }
    }
  }
  return null;
}

/** Belts (a third of them loaded) and chests in the chunks around chunk (pit, pit): `chunks` per side. */
function build(r: TableRig, centre: number, side: number, perChunk: number): number {
  const rig = rigFrom(r.head(), r.world());
  const by = r.idOf(0);
  let count = 0;
  const half = Math.floor(side / 2);
  for (let cx = centre - half; cx <= centre + half; cx++) {
    for (let cy = centre - half; cy <= centre + half; cy++) {
      const at = freeRun(r, cx, cy, perChunk);
      if (!at) continue;
      for (let i = 0; i < perChunk - 1; i++) {
        rig.put("belt", at.x + i, at.y, 0, by);
        count++;
        if (i % 3 === 0) rig.fill(at.x + i, at.y, [["iron-ore", 2]], 9);
      }
      rig.put("chest", at.x + perChunk - 1, at.y, 0, by);
      count++;
    }
  }
  return count;
}

const report: Cost[] = [];
function note(cost: { cold: Cost; warm: Cost }) {
  report.push(cost.cold, cost.warm);
  console.log(`SAVE COST ${JSON.stringify(cost)}`);
  if (process.env.MEASURE_OUT)
    writeFileSync(process.env.MEASURE_OUT, JSON.stringify(report, null, 2));
}

describe("what one save costs", () => {
  it("a normal built-up world (side 128, about 250 buildings, 4 seats)", async () => {
    const r = await openTable(4, {}, SEED);
    factory(r);
    const buildings = 15 + build(r, 4, 7, 12);
    await r.t.advance(1_000);
    const cost = await measure(r, "normal", buildings);
    note(cost);
    expect(cost.warm.gzipBytes).toBeGreaterThan(0);
    // A wide bound only: a save of a normal world is far inside a second on any machine.
    expect(cost.warm.captureMs + cost.warm.envelopeMs + cost.warm.writeMs).toBeLessThan(2_000);
  });

  it.skipIf(!BIG)(
    "a very large built-up world (side 65,536, thousands of buildings, 4 seats)",
    { timeout: 240_000 },
    async () => {
      const r = await openTable(4, { side: 65_536 }, SEED);
      factory(r);
      const centre = 65_536 / 32;
      // `MEASURE_CHUNKS`: chunks per side of the built square (21 gives about 3,400 buildings).
      const buildings = 15 + build(r, centre, Number(process.env.MEASURE_CHUNKS ?? 21), 13);
      expect(buildings).toBeGreaterThan(3_000);
      await r.t.advance(1_000);
      note(await measure(r, "large", buildings));
    },
  );
});
