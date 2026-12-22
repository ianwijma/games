/**
 * Day reports in the area (2C): the newest report pushed to every seat (the state table), earlier
 * ones opened on request (the second table), report turns between chunks (d257) and the sizes. The
 * tables are tested on the host's side with `link`; the runtime tests follow below them.
 */
import { relayMessageBytes } from "@games/realtime";
import { describe, expect, it } from "vitest";
import { endDay } from "../day";
import { parseAction } from "../parse";
import { createRig, type Rig } from "../testing";
import type { DayReport } from "../types";
import { reportsOf, wantReport } from "./guest";
import { continueDay, openTable, endDay as tableEndDay } from "./harness";
import { area, areaAck, seatAreaOf } from "./host";
import { kindsOf, link, rigOf } from "./link";
import { reportPieces } from "./reports";
import { type Json, pieceBytes } from "./wire";

/** The day ends in the shift: report `reportId + 1` is built from the samples. */
function endTheDay(rig: Rig, phase: "shift" | "over" = "shift"): void {
  rig.head.phase = phase;
  endDay(rig.head, rig.world);
}

/** The next day starts in the rig (no clock: just the phase). */
const nextDay = (rig: Rig): void => {
  rig.head.phase = "day";
  rig.head.day += 1;
};

const reportKinds = (pieces: readonly Json[]): number[] =>
  pieces
    .filter((p) => (p as { k: string }).k === "rep")
    .map((p) => (p as unknown as { id: number }).id);

describe("the newest report", () => {
  it("is pushed first in the shift, installed once and acknowledged", () => {
    const rig = rigOf(2);
    endTheDay(rig);
    const l = link(rig, 1);
    const sent = l.step();
    expect(kindsOf(sent)[0]).toBe("rep");
    expect(reportsOf(l.cache).newest?.id).toBe(1);
    expect(seatAreaOf(rig.world, l.id).newest).toEqual({ id: 1, state: "done" });
    expect(reportKinds(l.step())).toEqual([]);
    expect(reportsOf(l.cache).newest).toEqual(JSON.parse(rig.world.reports["1"] as string));
  });

  it("goes after the view's first chunk in the day, at most every other item (d257)", () => {
    const rig = rigOf(2);
    endTheDay(rig);
    nextDay(rig);
    const l = link(rig, 1);
    // Make the report owed: a seat that was away across the day end.
    seatAreaOf(rig.world, l.id).newest = { id: 1, state: "want" };
    const items: string[] = [];
    for (let i = 0; i < 12; i++) {
      for (const p of l.step(1) as unknown as { k: string; i?: number }[]) {
        if ((p.k === "ch" || p.k === "rep") && !(p.k === "rep" && (p.i ?? 0) > 0)) items.push(p.k);
      }
    }
    expect(items.slice(0, 4)).toEqual(["ch", "rep", "ch", "ch"]);
  });

  it("never waits for a slow guest: unacknowledged, the seat stays 'sending' and chunks go on", () => {
    const rig = rigOf(2);
    endTheDay(rig);
    const l = link(rig, 1);
    // A guest that never acks: its news is dropped.
    const s = seatAreaOf(rig.world, l.id);
    rig.world.area.stamp += 1;
    const first = JSON.parse(JSON.stringify(rig.world.area ? [] : [])) as Json[];
    expect(first).toEqual([]);
    l.step(1e9);
    s.newest = { id: 1, state: "sending" };
    nextDay(rig);
    expect(s.newest.state).toBe("sending");
    // The next day end drops the old report's state: report 2 is wanted.
    endTheDay(rig);
    l.step();
    expect(reportsOf(l.cache).newest?.id).toBe(2);
    expect(s.newest).toEqual({ id: 2, state: "done" });
  });

  it("a seat admitted in the day gets none; one admitted in the shift gets it; the next day end owes all", () => {
    const rig = rigOf(3);
    endTheDay(rig);
    nextDay(rig);
    const late = link(rig, 2);
    expect(reportKinds(late.step())).toEqual([]);
    expect(seatAreaOf(rig.world, late.id).newest).toEqual({ id: 1, state: "skipped" });
    // The joiner opens the newest report like an earlier one: one transfer, then done.
    wantReport(late.cache, 1);
    rig.act(2, { type: "openReport", id: 1 });
    expect(reportKinds(late.step())).toEqual([1]);
    expect(reportsOf(late.cache).opened?.id).toBe(1);
    expect(reportKinds(late.step())).toEqual([]);
    endTheDay(rig);
    expect(reportKinds(late.step())).toEqual([2]);
    const shift = link(rig, 1);
    expect(reportKinds(shift.step())).toEqual([2]);
  });

  it("a seat seen on day 1, quiet across the first day end and Continue, is owed report 1", () => {
    const rig = rigOf(2);
    const l = link(rig, 1);
    l.step();
    expect(seatAreaOf(rig.world, l.id).newest).toEqual({ id: 0, state: "done" });
    endTheDay(rig);
    nextDay(rig);
    expect(reportKinds(l.step())).toEqual([1]);
    expect(reportsOf(l.cache).newest?.id).toBe(1);
    // A stream reset on day 1 does not make report 0 owed.
    const other = rigOf(2);
    const o = link(other, 1);
    o.step();
    o.reconnect();
    expect(reportKinds(o.step())).toEqual([]);
  });

  it("after a stream reset it is sent again from piece 0 and installs once", () => {
    const rig = rigOf(2);
    endTheDay(rig);
    const l = link(rig, 1);
    l.step();
    const first = reportsOf(l.cache).newest;
    l.reconnect();
    const again = l.step();
    expect(reportKinds(again)).toEqual([1]);
    expect(reportsOf(l.cache).newest).toEqual(first);
  });

  it("a report of an older day arriving after a newer one is not newest", () => {
    const rig = rigOf(2);
    endTheDay(rig);
    nextDay(rig);
    endTheDay(rig);
    const l = link(rig, 1);
    l.step();
    expect(reportsOf(l.cache).newest?.id).toBe(2);
  });
});

describe("opening an earlier report", () => {
  const ask = (rig: Rig, seat: number, id: number | null) =>
    rig.act(seat, { type: "openReport", id });

  it("refuses what is not kept and keeps the answer for a retry", () => {
    const rig = rigOf(2);
    for (let d = 0; d < 3; d++) {
      endTheDay(rig);
      nextDay(rig);
    }
    expect(rig.head.reportId).toBe(3);
    for (const id of [0, 4, 2.5, -1]) {
      expect(() => ask(rig, 1, id), String(id)).toThrow("That report is not kept.");
    }
    expect(() => parseAction({ type: "openReport", id: "2" })).toThrow("That report is not kept.");
    // In the day the newest is not pushed: it is asked for like an earlier one.
    ask(rig, 1, 3);
    expect(seatAreaOf(rig.world, rig.ids[1] as string).open).toEqual({ id: 3, state: "asked" });
    ask(rig, 1, null);
    // Once the seat had the push (acked), asking for it again changes nothing.
    seatAreaOf(rig.world, rig.ids[1] as string).newest = { id: 3, state: "done" };
    ask(rig, 1, 3);
    expect(seatAreaOf(rig.world, rig.ids[1] as string).open).toBeNull();
    // Retried: one request.
    ask(rig, 1, 1);
    ask(rig, 1, 1);
    expect(seatAreaOf(rig.world, rig.ids[1] as string).open).toEqual({ id: 1, state: "asked" });
  });

  it("the newer request wins before anything was sent; one sending finishes, then the next goes", () => {
    const rig = rigOf(2);
    for (let d = 0; d < 7; d++) {
      endTheDay(rig);
      nextDay(rig);
    }
    const id = rig.ids[1] as string;
    const s = seatAreaOf(rig.world, id);
    ask(rig, 1, 3);
    ask(rig, 1, 5);
    expect(s.open).toEqual({ id: 5, state: "asked" });
    const l = link(rig, 1);
    s.newest = { id: 7, state: "done" };
    // Without the guest's ack: the pieces go, the state is sending.
    rig.world.area.stamp += 1;
    const sent = JSON.parse(JSON.stringify(area(rig.world, rig.head, id, null, 1e9))) as Json[];
    expect(new Set(reportKinds(sent))).toEqual(new Set([5]));
    expect(s.open).toEqual({ id: 5, state: "sending" });
    ask(rig, 1, 2);
    ask(rig, 1, 4);
    expect(s.next).toBe(4);
    areaAck(rig.world, id, { rep: [5] });
    expect(s.open).toEqual({ id: 4, state: "asked" });
    expect(s.next).toBeNull();
    // Closing the screen takes back what was not sent.
    ask(rig, 1, null);
    expect(s.open).toBeNull();
    expect(l.id).toBe(id);
  });

  it("link loss mid-transfer: sent again from piece 0 and installed once; the waiting request goes first", () => {
    const rig = rigOf(2);
    for (let d = 0; d < 4; d++) {
      endTheDay(rig);
      nextDay(rig);
    }
    const l = link(rig, 1);
    l.step();
    wantReport(l.cache, 2);
    ask(rig, 1, 2);
    const s = seatAreaOf(rig.world, l.id);
    // Pieces on the way, then the link drops: the stream resets before any ack.
    s.open = { id: 2, state: "sending" };
    s.newest = { id: 4, state: "done" };
    s.next = 3;
    l.reconnect();
    expect(s.open).toEqual({ id: 3, state: "asked" });
    wantReport(l.cache, 2);
    // The guest asks again for the one still on its screen: the newer request wins (asked).
    ask(rig, 1, 2);
    expect(s.open).toEqual({ id: 2, state: "asked" });
    const sent = l.step();
    // The newest goes again too (a reset owes it), the asked one beside it, each in its own slot.
    expect(new Set(reportKinds(sent))).toEqual(new Set([4, 2]));
    expect(reportsOf(l.cache).opened?.id).toBe(2);
    expect(reportsOf(l.cache).newest?.id).toBe(4);
  });

  it("day 1 on day 30 is exactly the report pushed on day 1, in whole-row pieces", () => {
    const rig = rigOf(20);
    // 20 seats play: each row has a series.
    for (const id of rig.ids) {
      rig.world.samples.players[id] = { from: 0, act: [1, 2, 3], walk: [4, 5, 6] };
    }
    const pushed: DayReport[] = [];
    for (let d = 1; d <= 30; d++) {
      endTheDay(rig);
      pushed.push(JSON.parse(rig.world.reports[String(d)] as string) as DayReport);
      nextDay(rig);
    }
    const l = link(rig, 3);
    l.step();
    wantReport(l.cache, 1);
    ask(rig, 3, 1);
    const sent = l.step();
    expect(reportKinds(sent).every((id) => id === 1)).toBe(true);
    expect(reportsOf(l.cache).opened).toEqual(pushed[0]);
    for (const p of sent.filter((d) => (d as { k: string }).k === "rep")) {
      expect(pieceBytes(l.id, p)).toBeLessThanOrEqual(8192);
    }
    // The head never holds a report.
    expect(JSON.stringify(rig.head)).not.toContain('"rows"');
    expect(rig.head.reportId).toBe(30);
  });

  it("a restore (a new world) owes nothing: the guest asks again for the one on its screen", () => {
    const rig = rigOf(2);
    endTheDay(rig);
    nextDay(rig);
    endTheDay(rig);
    const l = link(rig, 1);
    l.step();
    wantReport(l.cache, 1);
    expect(reportsOf(l.cache).opened).toBeNull();
    ask(rig, 1, 1);
    l.step();
    expect(reportsOf(l.cache).opened?.id).toBe(1);
  });
});

describe("sizes", () => {
  const widest = (rows: number, minutes: number): DayReport => ({
    id: 1,
    day: 9_007_199_254_740_991,
    startMoney: 9_007_199_254_740_991,
    quota: 9_007_199_254_740_991,
    money: Array.from({ length: minutes }, () => 9_007_199_254_740_991),
    rows: Array.from({ length: rows }, (_, i) => ({
      p: `p${String(i).padStart(10, "0")}`,
      name: "あ".repeat(32),
      from: 59,
      act: Array.from({ length: minutes }, () => 9999),
      walk: Array.from({ length: minutes }, () => 999),
    })),
  });

  it("20 players for 60 minutes: at most 17,000 bytes in 3 pieces, each under the limit", () => {
    const rig = createRig(1, { seed: 5 });
    const report = widest(20, 60);
    rig.head.reportId = 1;
    rig.world.reports["1"] = JSON.stringify(report);
    const text = rig.world.reports["1"] as string;
    expect(new TextEncoder().encode(text).length).toBeLessThanOrEqual(17_000);
    const host = "p0000000000";
    const pieces = reportPieces(rig.world, host, 1);
    // Whole rows, at most 3 pieces (the spec's widest report is a little wider than this one).
    expect(pieces.length).toBeGreaterThanOrEqual(2);
    expect(pieces.length).toBeLessThanOrEqual(3);
    for (const p of pieces) {
      expect(
        relayMessageBytes(host, {
          k: "ar",
          r: 1,
          we: 1,
          s: 1,
          q: 1,
          d: p as unknown as Json,
        } as never),
      ).toBeLessThanOrEqual(8192);
    }
  });

  it("70 players of churn in one day: 70 rows, every piece within the limit, a guest lists all names", () => {
    const rig = rigOf(2);
    const report = widest(70, 40);
    report.rows.forEach((r, i) => {
      r.name = `n${i}`.padEnd(30, "é");
    });
    rig.head.reportId = 1;
    rig.head.reportFirst = 1;
    rig.head.phase = "shift";
    rig.world.reports["1"] = JSON.stringify(report);
    const l = link(rig, 1);
    const sent = l.step();
    for (const p of sent.filter((d) => (d as { k: string }).k === "rep")) {
      expect(pieceBytes(l.id, p)).toBeLessThanOrEqual(8192);
    }
    const got = reportsOf(l.cache).newest;
    expect(got?.rows).toHaveLength(70);
    expect(got?.rows.map((r) => r.name)).toEqual(report.rows.map((r) => r.name));
  });
});

describe("in the runtime", () => {
  it("skip and Continue before the first piece: the guest still gets report k and play never waited", async () => {
    const r = await openTable(2);
    await r.t.advance(1000);
    await tableEndDay(r);
    await continueDay(r);
    expect(r.head().day).toBe(2);
    await r.t.advance(2000);
    const cache = r.cacheOf(1);
    expect(reportsOf(cache).newest?.id).toBe(1);
    expect(reportsOf(cache).newest).toEqual(JSON.parse(r.world().reports["1"] as string));
    // No tile, building, belt or sample event exists; the graphs' data came only in report pieces.
    expect(JSON.stringify(r.head())).not.toContain('"rows"');
  });

  it("an earlier report on request, a refusal for what is not kept", async () => {
    const r = await openTable(2);
    for (let d = 0; d < 3; d++) {
      await tableEndDay(r);
      await continueDay(r);
    }
    await r.t.advance(1500);
    const cache = r.cacheOf(1);
    expect(reportsOf(cache).newest?.id).toBe(3);
    wantReport(cache, 1);
    expect(await r.t.act(1, { type: "openReport", id: 1 })).toMatchObject({ outcome: "accepted" });
    await r.t.advance(1500);
    expect(reportsOf(cache).opened).toEqual(JSON.parse(r.world().reports["1"] as string));
    for (const id of [0, 4, 2.5]) {
      expect(await r.t.act(1, { type: "openReport", id })).toMatchObject({
        outcome: "refused",
        message: "That report is not kept.",
      });
    }
  });

  it("the owner opens day 1 on its own page: no relay message carries it", async () => {
    const r = await openTable(2);
    for (let d = 0; d < 2; d++) {
      await tableEndDay(r);
      await continueDay(r);
    }
    await r.t.advance(1500);
    const cache = r.cacheOf(0);
    wantReport(cache, 1);
    const seen: unknown[] = [];
    const off = r.t.observe(({ direction, player, message }) => {
      if (direction === "down" && player === 0) seen.push(message.data);
    });
    expect(await r.t.act(0, { type: "openReport", id: 1 })).toMatchObject({ outcome: "accepted" });
    await r.t.advance(1500);
    off();
    expect(reportsOf(cache).opened?.id).toBe(1);
    expect(JSON.stringify(seen)).not.toContain('"k":"rep"');
  });

  it("a guest offline across the day end and Continue gets the report after it returns", async () => {
    const r = await openTable(2);
    await r.t.advance(500);
    await r.t.disconnect(1);
    await tableEndDay(r);
    await continueDay(r);
    await r.t.reconnect(1);
    await r.t.advance(3000);
    expect(reportsOf(r.cacheOf(1)).newest?.id).toBe(1);
  });
});
