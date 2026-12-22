/**
 * A save that is a minute old is restored into a room that played on (2C, "Missing save after a
 * reload"): the owner's page reloads, the page's newest save is older than the room's head, and the
 * save wins. The real session, the real game, the real restore path (`createRealtimeTable`).
 *
 * What is decided (and asserted): the head on the relay is replaced by the saved one, so the saved
 * day, money, `earned`, quota, `reportId` and the saved world come back as they were, and the
 * minute that was lost is lost whole. Nothing of it is counted twice: not money, not quota, not
 * an item on a belt or in a hand. A day end that came after the save is not "done": the day it
 * ended is the saved day again, it ends once more when it is over (a replay), builds its report
 * once, and `reportId` rises once. The reports stay one unbroken run, `reportFirst` to `reportId`.
 */
import type { RealtimeCapture } from "@games/realtime";
import { describe, expect, it } from "vitest";
import { continueDay, endDay, openTable, type TableRig } from "./area/harness";
import { digest, factory, runTo } from "./area/scene";
import { rigFrom } from "./testing";
import type { Head } from "./types";

const SEED = 21;

interface Box {
  envelope: unknown;
  loads: number;
}

/** A table whose owner page, when it reloads, restores `box.envelope`. */
async function table(box: Box, players = 2): Promise<TableRig> {
  return openTable(players, {}, SEED, {
    sessionOptions: (i) =>
      i === 0
        ? {
            restore: {
              load: () => {
                box.loads++;
                return Promise.resolve({ status: "save", envelope: box.envelope } as never);
              },
            },
          }
        : {},
  });
}

/** The D5-like factory, and both players sell what they hold into the pit: money and belts run. */
async function play(r: TableRig): Promise<void> {
  factory(r);
  for (let seat = 0; seat < 2; seat++) {
    const answer = await r.t.act(seat, { type: "sell", slot: 0 });
    expect(answer.outcome, `seat ${seat} sells`).toBe("accepted");
  }
  await r.t.advance(3_000);
}

async function save(r: TableRig, box: Box): Promise<RealtimeCapture<Head>> {
  const { t } = r;
  const cap = (await t.run(
    t.sessions[0]?.capture({ pause: false, kind: "background" }) as Promise<RealtimeCapture<Head>>,
  )) as RealtimeCapture<Head>;
  box.envelope = cap.toEnvelope({ worldId: "w", name: "W", createdAt: 1, savedAt: 2, revision: 1 });
  return cap;
}

/** JSON with the keys sorted: a loaded world and a played one may list the same keys in another order. */
function canon(text: string): string {
  return JSON.stringify(JSON.parse(text), (_key, v) =>
    v !== null && typeof v === "object" && !Array.isArray(v)
      ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
      : v,
  );
}

const headOf = (r: TableRig) => structuredClone(r.head());
const reportKeys = (r: TableRig) => Object.keys(r.world().reports).sort();

describe("a save a minute old is restored into the room that played on", () => {
  it("mid-day: the save wins; no money, quota, belt item or hand item is counted twice or lost against the saved world", async () => {
    const box: Box = { envelope: null, loads: 0 };
    const r = await table(box);
    const { t } = r;
    await play(r);
    const cap = await save(r, box);
    const saved = headOf(r);
    const savedDigest = digest(r);
    expect(saved.money).toBeGreaterThan(0);
    expect(savedDigest).toContain("iron-ore");

    // A minute of play: both sell again, belts run, the clock moves.
    const rig = rigFrom(r.head(), r.world());
    rig.give(0, "plank", 12);
    rig.give(1, "gear", 3);
    for (const seat of [0, 1]) {
      expect((await t.act(seat, { type: "sell", slot: 0 })).outcome).toBe("accepted");
    }
    await t.advance(60_000);
    const lost = headOf(r);
    expect(lost.money).toBeGreaterThan(saved.money);
    expect(lost.earned).toBeGreaterThan(saved.earned);
    expect(lost.dayTick).toBeGreaterThan(saved.dayTick + 1_700);
    expect(digest(r)).not.toBe(savedDigest);
    const guests = [1].map((i) => t.sessions[i]?.getSnapshot().me);

    // The owner's page reloads: the newest save is the minute-old one.
    await t.reload(0);
    await t.advance(1_000);
    expect(box.loads).toBe(1);
    expect(t.hub.snapshot().rooms).toHaveLength(1);
    expect(t.sessions[1]?.getSnapshot().closed).toBeNull();
    expect(r.round().seats).toEqual(expect.arrayContaining(guests as string[]));
    // The save is the truth: day, quota and clock are the saved ones (a second of replay on).
    expect(r.head().day).toBe(saved.day);
    expect(r.head().quota).toBe(saved.quota);
    expect(r.head().reportId).toBe(saved.reportId);
    expect(r.head().dayTick).toBeLessThan(saved.dayTick + 100);
    expect(r.head().dayTick).toBeGreaterThanOrEqual(saved.dayTick);

    // An unbroken run that never lost anything, at the same tick: the same world, to the item.
    const target = cap.tick + 150;
    await runTo(r, target);
    const ref = await table({ envelope: null, loads: 0 });
    await play(ref);
    expect(ref.round().tick).toBe(cap.tick);
    expect(digest(ref)).toBe(savedDigest);
    await runTo(ref, target);
    expect(canon(digest(r))).toBe(canon(digest(ref)));
    expect(r.head().money).toBe(ref.head().money);
    expect(r.head().earned).toBe(ref.head().earned);
    expect(r.head().money).toBeLessThan(lost.money); // the minute's sales are not counted again
    expect(reportKeys(r)).toEqual(reportKeys(ref));
  });

  it("across a day end: the head on the relay is on day k + 1, the save is from day k: the save wins, the day ends once more, once", async () => {
    const box: Box = { envelope: null, loads: 0 };
    const r = await table(box);
    const { t } = r;
    await play(r);
    await save(r, box);
    const saved = headOf(r);
    expect(saved.phase).toBe("day");
    expect(reportKeys(r)).toEqual([]);
    const savedMoneyBeforeToday = saved.money - saved.earned;

    // The minute after the save crosses the day end: day k ends, the owner goes on, day k + 1 runs.
    await endDay(r);
    expect(r.head().phase).toBe("shift");
    expect(r.head().reportId).toBe(saved.day);
    await continueDay(r);
    await t.advance(5_000);
    expect(r.head().day).toBe(saved.day + 1);
    expect(reportKeys(r)).toEqual([String(saved.day)]);

    await t.reload(0);
    await t.advance(1_000);
    expect(box.loads).toBe(1);
    expect(t.hub.snapshot().rooms).toHaveLength(1);
    expect(t.sessions[1]?.getSnapshot().closed).toBeNull();

    // The save won: it is day k again, mid-day, and day k's day end is not "done".
    expect(r.head().day).toBe(saved.day);
    expect(r.head().phase).toBe("day");
    expect(r.head().reportId).toBe(saved.reportId);
    expect(r.head().reportFirst).toBe(saved.reportFirst);
    expect(reportKeys(r)).toEqual([]);
    expect(r.head().money - r.head().earned).toBe(savedMoneyBeforeToday);

    // Day k ends again, once: one report, `reportId` up by one, the money before today unchanged.
    await endDay(r);
    expect(r.head().phase).toBe("shift");
    expect(r.head().reportId).toBe(saved.day);
    expect(reportKeys(r)).toEqual([String(saved.day)]);
    expect(r.head().money - r.head().earned).toBe(savedMoneyBeforeToday);
    const report = JSON.parse(r.world().reports[String(saved.day)] as string) as { day: number };
    expect(report.day).toBe(saved.day);
    // The owner goes on: day k + 1 starts once, with its own quota; the reports are one run.
    await continueDay(r);
    expect(r.head().day).toBe(saved.day + 1);
    expect(r.head().reportId).toBe(saved.day);
    expect(reportKeys(r)).toEqual([String(saved.day)]);
    for (let id = r.head().reportFirst; id <= r.head().reportId; id++) {
      expect(r.world().reports[String(id)], `report ${id}`).toBeDefined();
    }
  });
});
