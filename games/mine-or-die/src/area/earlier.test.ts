/// <reference types="node" />
/**
 * 2C "Earlier reports" (d154) at a real table (`createRealtimeTable`), named by interleaving: a guest
 * opens an earlier day from Reports; and the save's growth over 30 days.
 */
import { gzipSync } from "node:zlib";
import type { RealtimeCapture } from "@games/realtime";
import { AREA_PIECE_BYTES, AREA_WINDOW_BYTES } from "@games/realtime";
import { delayedWorkerByDefault } from "@games/realtime/testing";
import { describe, expect, it } from "vitest";
import { endDay as endTheDay } from "../day";
import { toSave } from "../saves";
import { createRig } from "../testing";
import type { Head } from "../types";
import { reportsOf, wantReport } from "./guest";
import { continueDay, endDay, openTable, type TableRig } from "./harness";
import { seatAreaOf } from "./host";
import { link } from "./link";
import { reportOfWorld, until, wideSamples } from "./scene";
import { maxInFlight, trace } from "./trace";

const NAMES = Array.from({ length: 20 }, (_, i) => String.fromCodePoint(0x4e00 + i).repeat(32));

/** A table that has played `days` short days with every seat, each report kept as pushed. */
async function played(seats: number, days: number, wide = false) {
  const r = await openTable(seats, { dayMinutes: 1 });
  const pushed: string[] = [];
  for (let d = 1; d <= days; d++) {
    if (wide) wideSamples(r, 200, 1);
    await endDay(r);
    pushed.push(r.world().reports[String(d)] as string);
    expect(JSON.stringify(r.head())).not.toContain('"rows"'); // the head never holds a report
    await continueDay(r);
  }
  return { r, pushed };
}

const asks = (r: TableRig, seat: number, id: number | null) =>
  r.t.act(seat, { type: "openReport", id });

const repIds = (tr: ReturnType<typeof trace>, id: string) =>
  tr.pieces(id).filter((p) => p.kind === "rep");

describe("earlier reports at a real table", () => {
  it("day 1 on day 30 (20 seats): exactly report 1, in whole-row pieces within the limit, equal to the one pushed on day 1", async () => {
    const { r, pushed } = await played(20, 30);
    const { t } = r;
    expect(r.head().day).toBe(31);
    expect(r.head().reportId).toBe(30);
    await t.advance(1_000);
    const tr = trace(r);
    const cache = r.cacheOf(3);
    wantReport(cache, 1);
    expect(await asks(r, 3, 1)).toMatchObject({ outcome: "accepted" });
    await t.advance(2_000);
    const sent = repIds(tr, r.idOf(3));
    expect(sent.length).toBeGreaterThan(0);
    expect(new Set(sent.map((p) => p.id))).toEqual(new Set([1]));
    const received = tr.received.filter(
      (x) => x.player === 3 && (x.ar.d as { k?: string }).k === "rep",
    );
    expect(received.length).toBe(sent.length);
    for (const x of received) expect(x.bytes).toBeLessThanOrEqual(AREA_PIECE_BYTES);
    expect(reportsOf(cache).opened).toEqual(JSON.parse(pushed[0] as string));
    expect(r.world().reports["1"]).toBe(pushed[0]);
    tr.off();
  }, 120_000);

  // The premise is two requests the host hears in one turn: the page sends the second when the
  // first is answered, which a synchronous worker port does at once. A delayed one lets the first
  // start sending, which is the next case of this test anyway.
  it("a request is replaced before anything was sent; one that is sending finishes, then the last request goes", async (ctx) => {
    if (delayedWorkerByDefault) ctx.skip();
    const { r } = await played(3, 8, true);
    const { t } = r;
    await t.advance(1_500);
    const tr = trace(r);
    const id = r.idOf(1);
    // Two requests in one turn: only the second is sent.
    const first = t.sessions[1]?.attach().act({ type: "openReport", id: 3 });
    const second = t.sessions[1]?.attach().act({ type: "openReport", id: 5 });
    await t.advance(2_000);
    await Promise.all([first, second]);
    expect(new Set(repIds(tr, id).map((p) => p.id))).toEqual(new Set([5]));
    // 2 is sending (the link is slow, so its ack is late); 7 asks, 6 replaces it.
    const undo = t.delay(1, "down", 1_500);
    void t.sessions[1]?.attach().act({ type: "openReport", id: 2 });
    await t.advance(700);
    expect(seatAreaOf(r.world(), id).open).toEqual({ id: 2, state: "sending" });
    // The page sends one action at a time; two requests in flight at once are put on the wire by hand.
    const raw = (n: number, report: number) =>
      t.sendRaw(1, "host", {
        k: "a",
        r: r.round().round,
        e: t.epoch() as number,
        n,
        a: { type: "openReport", id: report },
      });
    raw(1001, 7);
    raw(1002, 6);
    wantReport(r.cacheOf(1), 6); // the screen shows the last one asked for
    await t.advance(300);
    expect(seatAreaOf(r.world(), id)).toMatchObject({ open: { id: 2, state: "sending" }, next: 6 });
    undo();
    await t.advance(5_000);
    const order = repIds(tr, id)
      .map((p) => p.id)
      .filter((v, i, all) => v !== all[i - 1]);
    expect(order).toEqual([5, 2, 6]);
    await until(r, () => reportsOf(r.cacheOf(1)).opened?.id === 6);
    expect(reportsOf(r.cacheOf(1)).opened).toEqual(reportOfWorld(r.world(), 6));
    tr.off();
  }, 120_000);

  it("link loss mid-transfer: the report comes again from piece 0 and installs once; a restore while the screen waits: the guest asks again and gets it", async () => {
    const { r } = await played(3, 4, true);
    const { t } = r;
    await t.advance(1_500);
    const tr = trace(r);
    const id = r.idOf(1);
    const cache = r.cacheOf(1);
    wantReport(cache, 2);
    expect(await asks(r, 1, 2)).toMatchObject({ outcome: "accepted" });
    await until(r, () => repIds(tr, id).filter((p) => p.id === 2).length >= 1);
    await t.disconnect(1);
    await t.advance(300);
    await t.reconnect(1);
    await until(r, () => reportsOf(r.cacheOf(1)).opened !== null);
    await t.advance(500);
    const starts = repIds(tr, id).filter((p) => p.id === 2 && p.i === 0);
    expect(starts.length).toBeGreaterThanOrEqual(2);
    expect(seatAreaOf(r.world(), id).open).toBeNull();
    expect(reportsOf(r.cacheOf(1)).opened).toEqual(reportOfWorld(r.world(), 2));
    const installs = tr.acks.filter(
      (a) => a.player === 1 && ((a.ack as { g?: { rep?: number[] } }).g?.rep ?? []).includes(2),
    );
    expect(installs).toHaveLength(1);
    tr.off();
  }, 120_000);

  it("a restore while the screen waits: the guest asks again after the reset and gets the report", async () => {
    let envelope: unknown = null;
    const r = await openTable(3, { dayMinutes: 1 }, 21, {
      sessionOptions: (i) =>
        i === 0
          ? { restore: { load: () => Promise.resolve({ status: "save", envelope } as never) } }
          : {},
    });
    const { t } = r;
    for (let d = 0; d < 3; d++) {
      await endDay(r);
      await continueDay(r);
    }
    await t.advance(1_500);
    const cache = r.cacheOf(1);
    wantReport(cache, 1);
    const undo = t.delay(1, "down", 3_000); // the report is still on its way when the owner restores
    expect(await asks(r, 1, 1)).toMatchObject({ outcome: "accepted" });
    const cap = (await t.run(
      t.sessions[0]?.capture({ pause: false, kind: "linkLost" }) as Promise<RealtimeCapture<Head>>,
    )) as RealtimeCapture<Head>;
    envelope = cap.toEnvelope({ worldId: "w", name: "W", createdAt: 1, savedAt: 2, revision: 1 });
    await t.reload(0);
    undo();
    await t.advance(4_000);
    // The screen is still waiting; the page asks again (what its Reports screen does after a reset).
    const again = r.cacheOf(1);
    wantReport(again, 1);
    if (reportsOf(again).opened === null) {
      expect(await asks(r, 1, 1)).toMatchObject({ outcome: "accepted" });
      await until(r, () => reportsOf(r.cacheOf(1)).opened !== null);
    }
    expect(reportsOf(r.cacheOf(1)).opened).toEqual(reportOfWorld(r.world(), 1));
  }, 120_000);

  it("duplicate and retried openReport: one transfer; 0, reportId + 1 and 2.5 are refused; reportId is answered by the push", async () => {
    const { r } = await played(3, 3, true);
    const { t } = r;
    await t.advance(1_500);
    const tr = trace(r);
    const id = r.idOf(1);
    wantReport(r.cacheOf(1), 1);
    const a = t.sessions[1]?.attach().act({ type: "openReport", id: 1 });
    const b = t.sessions[1]?.attach().act({ type: "openReport", id: 1 });
    await t.advance(1_500);
    await Promise.all([a, b]);
    expect(await asks(r, 1, 1)).toMatchObject({ outcome: "accepted" }); // a retry after the install
    await t.advance(1_500);
    const one = repIds(tr, id).filter((p) => p.id === 1);
    const n = one[0]?.n ?? 0;
    expect(n).toBeGreaterThan(0);
    expect(one.filter((p) => p.i === 0).length).toBeLessThanOrEqual(2);
    for (const bad of [0, r.head().reportId + 1, 2.5]) {
      expect(await asks(r, 1, bad), String(bad)).toMatchObject({
        outcome: "refused",
        message: "That report is not kept.",
      });
    }
    const before = repIds(tr, id).length;
    expect(await asks(r, 1, r.head().reportId)).toMatchObject({ outcome: "accepted" });
    await t.advance(1_500);
    expect(repIds(tr, id).length).toBe(before); // the newest comes by the push only
    tr.off();
  }, 120_000);

  it("a day ends while an earlier report is sending: the new report's push and the earlier one both arrive, each in its own slot", async () => {
    const { r } = await played(3, 4, true);
    const { t } = r;
    await t.advance(1_500);
    const id = r.idOf(1);
    const undo = t.delay(1, "down", 1_500);
    wantReport(r.cacheOf(1), 2);
    void t.sessions[1]?.attach().act({ type: "openReport", id: 2 });
    await t.advance(1_700);
    wideSamples(r, 200, 1);
    await endDay(r);
    await t.advance(600);
    undo();
    await t.advance(5_000);
    const cache = r.cacheOf(1);
    expect(reportsOf(cache).newest).toEqual(reportOfWorld(r.world(), 5));
    expect(reportsOf(cache).opened).toEqual(reportOfWorld(r.world(), 2));
    expect(id).toBeDefined();
  }, 120_000);

  it("a guest that opens reports nonstop gets at most 16 KB in flight; other seats' snapshots and chunks arrive on time", async () => {
    const { r } = await played(4, 8, true);
    const { t } = r;
    await t.advance(1_500);
    const tr = trace(r);
    const from = t.clock.now();
    for (let i = 0; i < 40; i++) {
      void t.sessions[1]?.attach().act({ type: "openReport", id: 1 + (i % 7) });
      await t.advance(100);
    }
    await t.advance(2_000);
    expect(repIds(tr, r.idOf(1)).length).toBeGreaterThan(3);
    expect(maxInFlight(tr, r.idOf(1), 1)).toBeLessThanOrEqual(AREA_WINDOW_BYTES);
    for (const seat of [2, 3]) {
      expect(tr.snapshots(seat, from, from + 6_000), `seat ${seat}`).toBeGreaterThanOrEqual(80);
      expect(maxInFlight(tr, r.idOf(seat), seat)).toBeLessThanOrEqual(AREA_WINDOW_BYTES);
    }
    tr.off();
  }, 120_000);
});

describe("save size growth over 30 days (20 seats, widest names)", () => {
  it("each day end grows the uncompressed save by the encoded report and nothing else from reports; a save of day 30 lists and opens all 30", () => {
    const rig = createRig(20, { seed: 5, config: { dayMinutes: 60 } });
    rig.ids.forEach((id, i) => {
      rig.head.names[id] = NAMES[i] as string;
    });
    const sizes: { day: number; raw: number; gzip: number; report: number }[] = [];
    const bytes = (v: unknown) => new TextEncoder().encode(JSON.stringify(v));
    for (let d = 1; d <= 30; d++) {
      for (const id of rig.ids) {
        rig.world.samples.players[id] = {
          from: 0,
          act: Array.from({ length: 60 }, () => 9999),
          walk: Array.from({ length: 60 }, () => 999),
        };
      }
      rig.world.samples.money = Array.from({ length: 60 }, () => 9_007_199_254_740_991);
      rig.head.phase = "shift";
      const before = bytes(toSave(rig.head, rig.world)).length;
      const withoutIds =
        bytes({ ...rig.head, reportId: rig.head.reportId + 1 }).length - bytes(rig.head).length;
      endTheDay(rig.head, rig.world);
      const text = rig.world.reports[String(d)] as string;
      const save = bytes(toSave(rig.head, rig.world));
      const encoded = bytes(text).length;
      expect(encoded).toBeLessThanOrEqual(17_000 + 400); // the widest report (the spec's) plus its header
      // The growth: the report as a JSON string in the world's `reports` (plus its key and comma).
      const stringOf = bytes(text).length;
      const keyed = `"${d}":`.length + (d > 1 ? 1 : 0);
      expect(save.length - before - withoutIds).toBe(stringOf + keyed);
      sizes.push({ day: d, raw: save.length, gzip: gzipSync(save).length, report: encoded });
      rig.head.phase = "day";
      rig.head.day += 1;
    }
    console.info(
      "save size per day (raw, gzip, report):",
      sizes.map((s) => `${s.day}:${s.raw}/${s.gzip}/${s.report}`).join(" "),
    );
    // A save of day 30, loaded: all 30 reports are listed and open.
    const l = link(rig, 0);
    l.step();
    expect(rig.head).toMatchObject({ reportFirst: 1, reportId: 30 });
    for (let d = 1; d <= 29; d++) {
      expect(() => rig.act(0, { type: "openReport", id: d }), `day ${d}`).not.toThrow();
      expect(rig.world.reports[String(d)]).toBeDefined();
    }
  });
});
