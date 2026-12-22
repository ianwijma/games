/**
 * 2C "Area transport" with the real game at a real table: items bigger than the window pass it, and
 * one guest that never acknowledges stalls only itself.
 */
import { AREA_PIECE_BYTES, AREA_WINDOW_BYTES } from "@games/realtime";
import { describe, expect, it } from "vitest";
import { chunkInstalled, reportsOf } from "./guest";
import { endDay, openTable } from "./harness";
import { chunkOf, denseChunk, reportBytes, wideSamples } from "./scene";
import { kindOf, maxInFlight, trace } from "./trace";

describe("area transport with the real game", () => {
  it("a chunk of 30 KB and a report of 20 KB each pass a 16 KB window: credit returns on receipt, before the install", async () => {
    const r = await openTable(3);
    const { t } = r;
    await t.advance(1_500);
    const tr = trace(r);
    const at = chunkOf(r, 1);
    denseChunk(r, at.cx + 1, at.cy);
    await t.advance(3_000);
    const key = `${at.cx + 1},${at.cy}`;
    const chunk = tr.pieces(r.idOf(1)).filter((p) => p.kind === "ch" && p.key === key);
    const chunkBytes = chunk.reduce((sum, p) => sum + p.bytes, 0);
    expect(chunkBytes).toBeGreaterThan(AREA_WINDOW_BYTES);
    expect(chunk.length).toBeLessThanOrEqual(8);
    for (const p of chunk) expect(p.bytes).toBeLessThanOrEqual(AREA_PIECE_BYTES);
    expect(chunkInstalled(r.cacheOf(1), key)).toBe(true);

    wideSamples(r, 45);
    await endDay(r);
    await t.advance(3_000);
    expect(reportBytes(r.world(), 1)).toBeGreaterThan(20_000);
    const report = tr.pieces(r.idOf(1)).filter((p) => p.kind === "rep" && p.id === 1);
    const reportSent = report.reduce((sum, p) => sum + p.bytes, 0);
    expect(reportSent).toBeGreaterThan(AREA_WINDOW_BYTES);
    for (const p of report) expect(p.bytes).toBeLessThanOrEqual(AREA_PIECE_BYTES);
    const got = reportsOf(r.cacheOf(1)).newest;
    expect(got?.rows).toHaveLength(48);
    // Never more than the window in flight, though each item is bigger than it.
    expect(maxInFlight(tr, r.idOf(1), 1)).toBeLessThanOrEqual(AREA_WINDOW_BYTES);
    expect(maxInFlight(tr, r.idOf(2), 2)).toBeLessThanOrEqual(AREA_WINDOW_BYTES);
    tr.off();
  });

  it("a slow guest (never acks, link delayed 2 s) gets at most 16 KB in flight; another guest's pieces and snapshots arrive on time", async () => {
    const r = await openTable(4);
    const { t } = r;
    await t.advance(1_500);
    const tr = trace(r);
    t.block(1, "up", (m) => kindOf(m.data) === "aa");
    t.delay(1, "down", 2_000);
    const at = chunkOf(r, 1);
    // Far more than a window for the slow guest, and the same chunks for the others.
    denseChunk(r, at.cx + 1, at.cy);
    denseChunk(r, at.cx - 1, at.cy);
    const from = t.clock.now();
    await t.advance(6_000);
    const slow = tr.pieces(r.idOf(1));
    expect(slow.length).toBeGreaterThan(0);
    expect(maxInFlight(tr, r.idOf(1), 1)).toBeLessThanOrEqual(AREA_WINDOW_BYTES);
    expect(slow.reduce((sum, p) => sum + p.bytes, 0)).toBeLessThanOrEqual(AREA_WINDOW_BYTES);
    // The others get the dense chunks (a chunk each, more than the window) and every snapshot.
    for (const seat of [2, 3]) {
      const mine = tr.pieces(r.idOf(seat));
      expect(mine.filter((p) => p.kind === "ch").length, `seat ${seat}`).toBeGreaterThan(4);
      const first = mine[0];
      expect((first?.at ?? Number.POSITIVE_INFINITY) - from, `seat ${seat}`).toBeLessThan(2_000);
      expect(tr.snapshots(seat, from, from + 5_000), `seat ${seat}`).toBeGreaterThanOrEqual(70);
      expect(maxInFlight(tr, r.idOf(seat), seat)).toBeLessThanOrEqual(AREA_WINDOW_BYTES);
    }
    // The slow guest's own snapshots go on (delayed, not stopped).
    expect(tr.snapshots(1, from, from + 5_000)).toBeGreaterThanOrEqual(70);
    tr.off();
  });
});
