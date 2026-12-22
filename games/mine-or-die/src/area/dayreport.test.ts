/**
 * 2C "Day report" at a real table (`createRealtimeTable`, the guest's link delayed or cut where
 * named): the interleavings of the spec's list, one test each. The rows of the tables with no relay
 * are in `reports.test.ts`.
 */
import type { RealtimeCapture } from "@games/realtime";
import { AREA_PIECE_BYTES } from "@games/realtime";
import { describe, expect, it } from "vitest";
import type { Head } from "../types";
import { reportsOf, wantReport } from "./guest";
import { continueDay, endDay, openTable, type TableRig } from "./harness";
import { seatAreaOf } from "./host";
import { meOf, reportOfWorld, until, wideSamples } from "./scene";
import { kindOf, trace } from "./trace";

/** The report pieces of report `id` placed for a seat. */
const repPieces = (tr: ReturnType<typeof trace>, id: string, report?: number) =>
  tr.pieces(id).filter((p) => p.kind === "rep" && (report === undefined || p.id === report));

/** The newest report a page holds, or null (a page just reloaded has no cache yet). */
const newestOf = (r: TableRig, seat: number) => {
  try {
    return reportsOf(r.cacheOf(seat)).newest;
  } catch {
    return null;
  }
};

/** Acks of a seat that name report `id` as installed. */
const reportAcks = (tr: ReturnType<typeof trace>, seat: number, id: number) =>
  tr.acks.filter(
    (a) => a.player === seat && ((a.ack as { g?: { rep?: number[] } }).g?.rep ?? []).includes(id),
  );

describe("day report at a real table", () => {
  it("skip and Continue before the first piece: the guest is cut to the new day, then gets every piece and acks it; its stream does not start again; play never waited", async () => {
    const r = await openTable(3);
    const { t } = r;
    await t.advance(1_500);
    const tr = trace(r);
    t.delay(1, "down", 1_500);
    wideSamples(r, 45);
    await endDay(r);
    await continueDay(r);
    const tick = r.round().tick;
    expect(r.head().day).toBe(2);
    // The pieces are still on the way to seat 1; the others have the report.
    expect(reportsOf(r.cacheOf(1)).newest).toBeNull();
    await t.advance(3_000);
    expect(reportsOf(r.cacheOf(2)).newest?.id).toBe(1);
    expect(r.round().tick).toBeGreaterThan(tick + 30); // play never waited
    // Two windows of 16 KB, each a round trip of 1.5 s and the ack's 250 ms.
    await until(r, () => newestOf(r, 1) !== null, 6_000);
    const got = reportsOf(r.cacheOf(1)).newest;
    expect(got).toEqual(reportOfWorld(r.world(), 1));
    expect(got?.rows).toHaveLength(48);
    // The ack follows the install by its own tick (a frame is unpacked before the page sees it, 0C).
    await t.advance(500);
    expect(reportAcks(tr, 1, 1)).toHaveLength(1);
    // One stream: its sequence did not start again.
    expect(new Set(tr.pieces(r.idOf(1)).map((p) => p.s)).size).toBe(1);
    expect(repPieces(tr, r.idOf(1), 1).length).toBeGreaterThanOrEqual(3);
    tr.off();
  });

  it("Continue mid-transfer: after piece 2 of 3 the transfer finishes in the background, report k stays in the world, the ack arrives", async () => {
    const r = await openTable(3);
    const { t } = r;
    await t.advance(1_500);
    const tr = trace(r);
    wideSamples(r, 45);
    await t.tool(0, "quota");
    await t.tool(0, "dayEnd");
    const id = r.idOf(1);
    await until(r, () => repPieces(tr, id, 1).length >= 2);
    const n = repPieces(tr, id, 1)[0]?.n ?? 0;
    expect(n).toBeGreaterThanOrEqual(3);
    expect(repPieces(tr, id, 1).length).toBeLessThan(n);
    await t.act(0, { type: "continueDay" });
    await t.advance(3_000);
    expect(r.head().day).toBe(2);
    expect(repPieces(tr, id, 1)).toHaveLength(n);
    expect(reportsOf(r.cacheOf(1)).newest).toEqual(reportOfWorld(r.world(), 1));
    expect(reportAcks(tr, 1, 1)).toHaveLength(1);
    expect(r.world().reports["1"]).toBeDefined();
    tr.off();
  });

  it("late reconnect: a guest offline across the day end and Continue gets report k after its view's chunks in day k+1; offline across the next day end too, it gets only k+1 pushed and k only when it opens it", async () => {
    const r = await openTable(3);
    const { t } = r;
    await t.advance(1_000);
    // The seat was seen on day 1 (owed report 1) whatever the timing of the disconnect.
    await until(r, () => seatAreaOf(r.world(), r.idOf(1)).newest !== null);
    await t.disconnect(1);
    await endDay(r);
    await continueDay(r);
    await t.advance(500);
    // Back after one day end: report 1, after its first chunk.
    await t.reconnect(1);
    const tr = trace(r);
    await t.advance(3_000);
    const mine = tr.pieces(r.idOf(1));
    const firstChunk = mine.findIndex((p) => p.kind === "ch");
    const firstReport = mine.findIndex((p) => p.kind === "rep");
    expect(firstChunk).toBeGreaterThanOrEqual(0);
    expect(firstReport).toBeGreaterThan(firstChunk);
    expect(reportsOf(r.cacheOf(1)).newest?.id).toBe(1);
    tr.off();

    // Offline across two day ends: only the newest is pushed.
    await t.disconnect(2);
    await endDay(r);
    await continueDay(r);
    await endDay(r);
    await continueDay(r);
    expect(r.head().reportId).toBe(3);
    await t.reconnect(2);
    const again = trace(r);
    await t.advance(3_000);
    const ids = new Set(repPieces(again, r.idOf(2)).map((p) => p.id));
    expect([...ids]).toEqual([3]);
    const cache = r.cacheOf(2);
    expect(reportsOf(cache).newest?.id).toBe(3);
    // Report 1 comes only when the guest opens it from Reports.
    wantReport(cache, 1);
    expect(await t.act(2, { type: "openReport", id: 1 })).toMatchObject({ outcome: "accepted" });
    await t.advance(2_000);
    expect(reportsOf(cache).opened).toEqual(reportOfWorld(r.world(), 1));
    expect(new Set(repPieces(again, r.idOf(2)).map((p) => p.id))).toEqual(new Set([3, 1]));
    again.off();
  });

  it("reload during the shift lands on the report step: the page has no report until the last piece lands", async () => {
    const r = await openTable(3);
    const { t } = r;
    await t.advance(1_000);
    wideSamples(r, 45);
    await endDay(r);
    await t.advance(1_000);
    expect(reportsOf(r.cacheOf(1)).newest?.id).toBe(1);
    await t.reload(1);
    // The new page: still in the shift, with no report yet.
    expect(r.head().phase).toBe("shift");
    expect(newestOf(r, 1)).toBeNull();
    await until(r, () => newestOf(r, 1) !== null);
    expect(newestOf(r, 1)).toEqual(reportOfWorld(r.world(), 1));
    expect(r.head().phase).toBe("shift");
  });

  it("slow guest: one that never acks keeps state 'sending'; Continue runs at once, the others get the report and the next day plays; at the next day end its record is dropped", async () => {
    const r = await openTable(3);
    const { t } = r;
    await t.advance(1_500);
    const id = r.idOf(1);
    t.block(1, "up", (m) => kindOf(m.data) === "aa");
    await endDay(r);
    await t.advance(1_000);
    expect(seatAreaOf(r.world(), id).newest).toEqual({ id: 1, state: "sending" });
    expect(reportsOf(r.cacheOf(2)).newest?.id).toBe(1);
    const tick = r.round().tick;
    await continueDay(r);
    await t.advance(2_000);
    expect(r.head().day).toBe(2);
    expect(r.round().tick).toBeGreaterThan(tick + 30);
    expect(seatAreaOf(r.world(), id).newest).toEqual({ id: 1, state: "sending" });
    await endDay(r);
    await t.advance(1_000);
    // Report 1 is dropped from the record: report 2 is the one owed now.
    expect(seatAreaOf(r.world(), id).newest?.id).toBe(2);
    expect(reportsOf(r.cacheOf(2)).newest?.id).toBe(2);
  });

  it("a link loss mid-transfer restarts from piece 0 and installs once", async () => {
    const r = await openTable(3);
    const { t } = r;
    await t.advance(1_500);
    const tr = trace(r);
    wideSamples(r, 45);
    await t.tool(0, "quota");
    await t.tool(0, "dayEnd");
    const id = r.idOf(1);
    await until(r, () => repPieces(tr, id, 1).length >= 2);
    await t.disconnect(1);
    await t.advance(300);
    await t.reconnect(1);
    await t.advance(3_000);
    const sent = repPieces(tr, id, 1);
    const starts = sent.filter((p) => p.i === 0);
    expect(starts.length).toBeGreaterThanOrEqual(2); // piece 0 again, in a new stream
    expect(new Set(sent.map((p) => p.s)).size).toBeGreaterThanOrEqual(2);
    expect(reportsOf(r.cacheOf(1)).newest).toEqual(reportOfWorld(r.world(), 1));
    expect(reportAcks(tr, 1, 1)).toHaveLength(1);
    tr.off();
  });

  it("a failed day: Finish before the last piece ends the round, every page shows the game-over screen, no piece is sent after the end and nothing throws", async () => {
    const r = await openTable(3);
    const { t } = r;
    await t.advance(1_500);
    const tr = trace(r);
    wideSamples(r, 45);
    expect((await t.tool(0, "dayEnd")).outcome).toBe("accepted"); // quota not met
    const id = r.idOf(1);
    await until(r, () => r.head().phase === "over" && repPieces(tr, id, 1).length >= 1);
    const n = repPieces(tr, id, 1)[0]?.n ?? 0;
    expect(repPieces(tr, id, 1).length).toBeLessThan(n);
    expect((await t.act(0, { type: "finish" })).outcome).toBe("accepted");
    await t.advance(500);
    for (let i = 0; i < 3; i++)
      expect(t.sessions[i]?.getSnapshot().phase, `seat ${i}`).toBe("ended");
    const after = tr.pieces().length;
    await t.advance(3_000);
    expect(tr.pieces().length).toBe(after);
    tr.off();
  });

  it("churn: 64 distinct players in one day (20 seats, players leaving and joining; 64 is the character cap): 64 rows, every piece within the limit, a guest lists all 64 names", async () => {
    const names = Array.from({ length: 20 }, (_, i) => `Player ${i}`);
    const r = await openTable(names, { dayMinutes: 10 });
    const { t } = r;
    await t.advance(1_000);
    const tr = trace(r);
    let live = Array.from({ length: 18 }, (_, i) => i + 2);
    let made = 20;
    // Each batch lives across a minute of the day (a row exists once a minute has been sampled).
    await t.advance(65_000);
    while (made < 64) {
      const batch = Math.min(live.length, 64 - made);
      for (const j of live.slice(0, batch)) {
        await t.run(t.sessions[j]?.leaveConfirmed() as Promise<void>);
      }
      await t.advance(300);
      const joined: number[] = [];
      for (let k = 0; k < batch; k++) {
        joined.push(await t.addPlayer(String.fromCodePoint(0x4e00 + made + k).repeat(30)));
      }
      await t.advance(300);
      for (const j of joined) t.sessions[0]?.letIn(meOf(r, j));
      await t.advance(65_000);
      live = [...live.slice(batch), ...joined];
      made += batch;
    }
    expect(Object.keys(r.world().samples.players)).toHaveLength(64);
    await endDay(r);
    await t.advance(3_000);
    const report = reportOfWorld(r.world(), 1);
    expect(report.rows).toHaveLength(64);
    for (const row of report.rows) expect(row.act.length).toBeGreaterThanOrEqual(0);
    expect(new Set(report.rows.map((row) => row.p)).size).toBe(64);
    const reportPieces = tr.received.filter((x) => (x.ar.d as { k?: string }).k === "rep");
    expect(reportPieces.length).toBeGreaterThan(0);
    for (const x of reportPieces) expect(x.bytes).toBeLessThanOrEqual(AREA_PIECE_BYTES);
    const seen = reportsOf(r.cacheOf(1)).newest;
    expect(seen?.rows.map((row) => row.name)).toEqual(report.rows.map((row) => row.name));
    tr.off();
  }, 120_000);

  it("a seat admitted in the shift gets report k; one admitted in day k+1 gets none", async () => {
    const r = await openTable(2);
    const { t } = r;
    await t.advance(1_000);
    const tr = trace(r);
    await endDay(r);
    const shifter = await t.addPlayer("Dana");
    await t.advance(300);
    expect(t.sessions[0]?.letIn(meOf(r, shifter))).toBe(true);
    await t.advance(1_500);
    expect(r.head().phase).toBe("shift");
    expect(reportsOf(r.cacheOf(shifter)).newest?.id).toBe(1);
    await continueDay(r);
    const day = await t.addPlayer("Eve");
    await t.advance(300);
    expect(t.sessions[0]?.letIn(meOf(r, day))).toBe(true);
    await t.advance(2_500);
    expect(r.head().seats).toContain(meOf(r, day));
    expect(reportsOf(r.cacheOf(day)).newest).toBeNull();
    expect(repPieces(tr, meOf(r, day))).toEqual([]);
    tr.off();
  });

  it("a restored day-end save re-delivers report k to every seat", async () => {
    let envelope: unknown = null;
    const r = await openTable(3, {}, 21, {
      sessionOptions: (i) =>
        i === 0
          ? { restore: { load: () => Promise.resolve({ status: "save", envelope } as never) } }
          : {},
    });
    const { t } = r;
    await t.advance(1_000);
    await endDay(r);
    await t.advance(1_000);
    const cap = (await t.run(
      t.sessions[0]?.capture({ pause: false, kind: "linkLost" }) as Promise<RealtimeCapture<Head>>,
    )) as RealtimeCapture<Head>;
    envelope = cap.toEnvelope({ worldId: "w", name: "W", createdAt: 1, savedAt: 2, revision: 1 });
    const tr = trace(r);
    await t.reload(0);
    await t.advance(4_000);
    expect(r.head().phase).toBe("shift");
    expect(r.head().reportId).toBe(1);
    for (const seat of [1, 2]) {
      const got = tr.received.filter(
        (x) => x.player === seat && (x.ar.d as { k?: string; id?: number }).k === "rep",
      );
      expect(got.length, `seat ${seat}`).toBeGreaterThan(0);
      expect(reportsOf(r.cacheOf(seat)).newest, `seat ${seat}`).toEqual(
        reportOfWorld(r.world(), 1),
      );
    }
    tr.off();
  });

  it("no `samples` event exists: the graphs' data reaches a guest only in report pieces", async () => {
    const r = await openTable(3);
    const { t } = r;
    await t.advance(500);
    const outside: string[] = [];
    const off = t.observe(({ direction, player, message }) => {
      if (direction !== "down" || player === 0) return;
      if (kindOf(message.data) === "ar") return;
      outside.push(JSON.stringify(message.data));
    });
    for (let d = 0; d < 2; d++) {
      await t.advance(60_000 * 1.5); // minutes of samples pile up
      await endDay(r);
      await continueDay(r);
    }
    await t.advance(1_000);
    off();
    expect(outside.length).toBeGreaterThan(100);
    const all = outside.join("\n");
    expect(all).not.toContain('"samples"');
    expect(all).not.toContain('"rows"');
    expect(all).not.toContain('"act":[');
    expect(reportsOf(r.cacheOf(1)).newest?.rows.length).toBeGreaterThan(0);
  });
});
