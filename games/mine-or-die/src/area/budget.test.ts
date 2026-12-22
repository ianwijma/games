/**
 * 2C "Upload budget" and "Commit sizes" with the real game at a real table (`createRealtimeTable`):
 * 20 seats, the worst legal roster (20 names of 32 three-byte characters), a refusal kept for each,
 * chat and actions running, everyone walking.
 */
import {
  AREA_COMMIT_BYTES,
  MAX_SAVE_BYTES,
  OWNER_UPLOAD_BURST_BYTES,
  OWNER_UPLOAD_BYTES_PER_S,
} from "@games/realtime";
import { describe, expect, it } from "vitest";
import { chunkInstalled } from "./guest";
import { endDay, openTable, type TableRig } from "./harness";
import { interestChunks } from "./interest";
import { chunkOf, denseChunk, reportBytes, wideSamples } from "./scene";
import { trace } from "./trace";

const NAMES = Array.from({ length: 20 }, (_, i) => String.fromCodePoint(0x4e00 + i).repeat(32));

/** The worst roster, started, with every seat's last action a refusal (it is kept in the save). */
async function worstTable(seats = 20): Promise<TableRig> {
  const r = await openTable(NAMES.slice(0, seats), {}, 21, {
    sessionOptions: (i) => (i === 0 ? { stats: true } : {}),
  });
  for (let i = 0; i < seats; i++) {
    const answer = await r.t.act(i, { type: "openReport", id: 0 });
    expect(answer).toMatchObject({ outcome: "refused" });
  }
  return r;
}

/** Everyone walks, each in its own direction. */
function walkAll(r: TableRig, seats = 20): void {
  for (let i = 0; i < seats; i++) {
    const a = (i / seats) * Math.PI * 2;
    r.t.setControls(i, { x: Math.cos(a), y: Math.sin(a), vw: 32, vh: 32 });
  }
}

describe("upload budget, 20 seats, the worst legal roster", () => {
  it("charges the bucket with every byte sent, keeps 15 snapshots a second for every guest and area flowing", async () => {
    const r = await worstTable();
    const { t } = r;
    const stats = () => t.sessions[0]?.stats()?.area?.charged as number;
    const tr = trace(r, stats);
    walkAll(r);
    const from = t.clock.now();
    // Chat and actions run all the time.
    for (let step = 0; step < 20; step++) {
      for (let i = 1; i < 20; i += 3) {
        t.sessions[i]?.chat.send(`hello ${step}`);
        void t.act(i, { type: "openReport", id: 0 }).catch(() => {});
      }
      await t.advance(250);
    }
    await t.advance(1_000);
    const span = t.clock.now() - from;
    expect(t.sessions[0]?.stats()?.area).toBeDefined();
    expect(tr.commits.length).toBeGreaterThan(20);
    // Everything the socket sent was charged to the bucket: between two commits the bucket's
    // charge grew by what the socket sent in between.
    for (let i = 2; i < tr.commits.length; i++) {
      const a = tr.commits[i - 1];
      const b = tr.commits[i];
      if (!a || !b) continue;
      expect(b.chargedAt - a.chargedAt, `commit ${b.seq}`).toBe(b.sentBefore - a.sentBefore);
    }
    expect(stats()).toBeGreaterThan(0);
    // The owner's upload: baseline plus area stays inside the bucket.
    expect(tr.upBytes()).toBeLessThanOrEqual(
      OWNER_UPLOAD_BYTES_PER_S * (span / 1000) + OWNER_UPLOAD_BURST_BYTES + 60_000,
    );
    // Snapshots: 15 a second for every guest.
    for (let i = 1; i < 20; i++) {
      expect(tr.snapshots(i, from, from + 5_000), `seat ${i}`).toBeGreaterThanOrEqual(70);
    }
    // Area keeps flowing: every seat with queued pieces got one within 5 s.
    // (A seat that was served in full before the trace began has nothing queued.)
    let served = 0;
    for (let i = 1; i < 20; i++) {
      const first = tr.pieces(r.idOf(i))[0];
      if (first) {
        served += 1;
        expect(first.at - from, `seat ${i}`).toBeLessThan(5_000);
      } else {
        const p = r.head().players[r.idOf(i)];
        const cache = r.cacheOf(i);
        for (const c of interestChunks(p?.x ?? 0, p?.y ?? 0, r.head().settings.side, 2)) {
          expect(chunkInstalled(cache, c.key), `seat ${i} ${c.key}`).toBe(true);
        }
      }
    }
    expect(served).toBeGreaterThanOrEqual(10);
    // The head at its largest test world, reported once.
    const bare = Math.max(...tr.commits.map((c) => c.bare));
    const whole = Math.max(...tr.commits.map((c) => c.whole));
    console.info(
      `2C head at the worst roster, 20 seats: commit without out ${bare} bytes, whole commit ${whole} bytes, head ${JSON.stringify(r.head()).length} bytes`,
    );
    expect(bare).toBeLessThanOrEqual(MAX_SAVE_BYTES);
    expect(whole).toBeLessThanOrEqual(AREA_COMMIT_BYTES);
    tr.off();
    // The timeout: this is 6 s of play for 20 seats, 1.2 s alone but 4 to 6 s on a loaded CI
    // runner, so the default 5 s is no margin. Cutting the seats or the time would cut what it proves.
  }, 30_000);

  it("with queuedBytes() above 64 KB no area piece is placed and snapshots go on; it resumes when the queue drains", async () => {
    const r = await worstTable(5);
    const { t } = r;
    const tr = trace(r);
    walkAll(r, 5);
    await t.advance(1_500);
    t.setQueuedBytes(0, 70_000);
    await t.advance(300); // the commit in flight lands
    const placed = tr.pieces().length;
    const held = t.clock.now();
    await t.advance(2_000);
    expect(tr.pieces().length).toBe(placed);
    expect(tr.snapshots(1, held, held + 2_000)).toBeGreaterThanOrEqual(25);
    t.setQueuedBytes(0, 0);
    await t.advance(3_000);
    expect(tr.pieces().length).toBeGreaterThan(placed);
    tr.off();
  });
});

describe("commit sizes", () => {
  it("the checkpoint without out stays under 48,000 and the whole commit under 64,000, with 20 recipients, a wide report and a dense chunk; the world is never counted", async () => {
    const r = await worstTable();
    const { t } = r;
    const tr = trace(r);
    walkAll(r);
    const at = chunkOf(r, 1);
    denseChunk(r, at.cx + 1, at.cy);
    wideSamples(r, 45);
    await t.advance(1_500);
    await endDay(r);
    await t.advance(6_000);
    expect(reportBytes(r.world(), 1)).toBeGreaterThan(17_000);
    // Pieces of the report and the dense chunk rode in commits.
    expect(tr.pieces().some((p) => p.kind === "rep")).toBe(true);
    expect(tr.pieces().filter((p) => p.kind === "ch").length).toBeGreaterThan(20);
    const bare = Math.max(...tr.commits.map((c) => c.bare));
    // As it goes on the wire: the head is packed (decision 243), so this is far under the raw size.
    expect(bare).toBeGreaterThan(1_500);
    expect(bare).toBeLessThanOrEqual(MAX_SAVE_BYTES);
    expect(Math.max(...tr.commits.map((c) => c.whole))).toBeLessThanOrEqual(AREA_COMMIT_BYTES);
    // The saved head holds neither the world nor a report.
    const head = JSON.stringify(t.savedGame());
    for (const forbidden of ['"chunks"', '"rows"', '"reports"', '"belt"']) {
      expect(head, forbidden).not.toContain(forbidden);
    }
    tr.off();
  });
});
