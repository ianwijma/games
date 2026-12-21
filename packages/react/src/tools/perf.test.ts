import { expect, test } from "vitest";
import {
  BASE_COLUMNS,
  buildReport,
  encodeReport,
  type PerfEnv,
  PerfRecorder,
  percentile,
  Ring,
  reportName,
  saveFile,
  summarize,
} from "./perf";

const cols = [{ name: "drawMs" }, { name: "zoom" }, { name: "snaps", cumulative: true }];

/** A ring of frames at `fps`, `seconds` long; drawMs = 1 + frame % 5, snaps grows by 1 a frame. */
function frames(fps: number, seconds: number, capacity = 100_000): Ring {
  const ring = new Ring(BASE_COLUMNS.length + cols.length, capacity);
  const n = fps * seconds;
  for (let i = 0; i < n; i++) {
    ring.push([i * (1000 / fps), 1000 / fps, i === 0 ? 40 : 0, -1, 1 + (i % 5), 0.5, i]);
  }
  return ring;
}

test("ring: keeps the newest rows in order and never grows", () => {
  const ring = new Ring(2, 3);
  for (let i = 1; i <= 5; i++) ring.push([i, i * 10]);
  expect(ring.size).toBe(3);
  expect(ring.total).toBe(5);
  expect(ring.column(0)).toEqual([3, 4, 5]);
  expect(ring.column(1)).toEqual([30, 40, 50]);
  const before = ring.column(0).length;
  ring.push([6, 60]);
  expect(ring.column(0).length).toBe(before);
  expect(ring.at(0, 0)).toBe(4);
});

test("percentile: interpolates, handles the ends and an empty list", () => {
  expect(percentile([], 50)).toBe(0);
  expect(percentile([7], 99)).toBe(7);
  expect(percentile([1, 2, 3, 4, 5], 50)).toBe(3);
  expect(percentile([1, 2, 3, 4], 50)).toBe(2.5);
  expect(percentile([10, 20], 95)).toBeCloseTo(19.5);
  const hundred = Array.from({ length: 101 }, (_, i) => i);
  expect(percentile(hundred, 95)).toBe(95);
  expect(percentile(hundred, 99)).toBe(99);
  expect(percentile(hundred, 100)).toBe(100);
});

test("summary: one bucket per second with fps, frame time percentiles and counters", () => {
  const s = summarize(frames(50, 3), cols);
  expect(s.seconds.map((x) => x.s)).toEqual([0, 1, 2]);
  const one = s.seconds[1];
  expect(one?.frames).toBe(50);
  expect(one?.fpsMean).toBeCloseTo(50, 0);
  expect(one?.fpsMin).toBeCloseTo(50, 0);
  expect(one?.dt).toEqual({ p50: 20, p95: 20, p99: 20, max: 20 });
  // drawMs cycles 1..5: median 3, p95 close to 5.
  expect(one?.draw?.p50).toBe(3);
  expect(one?.draw?.p95).toBeGreaterThan(4.5);
  expect(one?.counters.zoom).toEqual({ mean: 0.5, max: 0.5 });
  expect(one?.counters.drawMs?.max).toBe(5);
  // The cumulative counter grows 1 a frame at 50 frames a second.
  expect(one?.counters.snaps?.perSec).toBeCloseTo(50, 0);
  // The long task was in the first frame only.
  expect(s.seconds[0]?.longMs).toBe(40);
  expect(one?.longMs).toBe(0);
  expect(s.total.frames).toBe(150);
});

test("summary: a slow frame shows in the min fps and the max", () => {
  const ring = new Ring(BASE_COLUMNS.length, 10);
  const dts = [16, 16, 16, 250, 16];
  let t = 0;
  for (const dt of dts) {
    t += dt;
    ring.push([t, dt, 0, -1]);
  }
  const s = summarize(ring, []);
  expect(s.total.dt.max).toBe(250);
  expect(s.total.fpsMin).toBe(4);
  expect(s.total.dt.p50).toBe(16);
});

test("summary: an empty recording is all zeros", () => {
  const s = summarize(new Ring(BASE_COLUMNS.length, 5), []);
  expect(s.seconds).toEqual([]);
  expect(s.total.frames).toBe(0);
  expect(s.total.fpsMean).toBe(0);
});

test("report: columns once, rows as compact arrays, header with the counts", () => {
  const ring = frames(10, 2);
  const report = buildReport(ring, cols, { siteVersion: "pr-9", seed: 5 });
  expect(report.format).toBe("mod-perf-1");
  expect(report.columns).toEqual(["t", "dt", "long", "heap", "drawMs", "zoom", "snaps"]);
  expect(report.rows).toHaveLength(20);
  expect(report.rows[0]).toHaveLength(report.columns.length);
  expect(Array.isArray(report.rows[3])).toBe(true);
  expect(report.header).toMatchObject({
    siteVersion: "pr-9",
    seed: 5,
    frames: 20,
    framesDropped: 0,
  });
  expect(report.summary.seconds).toHaveLength(2);
  // Rows are plain numbers rounded to 2 decimals.
  expect(report.rows[1]?.[0]).toBe(100);
});

test("report: a wrapped ring says how many rows it dropped", () => {
  const ring = frames(10, 2, 8);
  const report = buildReport(ring, cols, {});
  expect(report.rows).toHaveLength(8);
  expect(report.header.framesDropped).toBe(12);
});

test("file name: site version and a local date-time", () => {
  const at = new Date(2026, 11, 21, 9, 5, 7);
  expect(reportName("pr-28", at)).toBe("mod-perf-pr-28-20261221-090507.json");
  expect(reportName("pr-28", at, true)).toBe("mod-perf-pr-28-20261221-090507.json.gz");
  expect(reportName("a/b c", at)).toBe("mod-perf-a_b_c-20261221-090507.json");
  expect(reportName("", at)).toBe("mod-perf-dev-20261221-090507.json");
});

test("encoding: plain JSON under the limit, gzip over it when a compressor exists", async () => {
  const report = buildReport(frames(10, 2), cols, {});
  const calls: number[] = [];
  const compress = async (b: Uint8Array) => {
    calls.push(b.length);
    return b.slice(0, 10);
  };
  const small = await encodeReport(report, compress, 10_000_000);
  expect(small.gz).toBe(false);
  expect(calls).toEqual([]);
  expect(JSON.parse(await small.blob.text()).format).toBe("mod-perf-1");

  const big = await encodeReport(report, compress, 100);
  expect(big.gz).toBe(true);
  expect(big.bytes).toBe(10);
  expect(calls).toHaveLength(1);

  // No compressor, or one that fails: the plain file.
  expect((await encodeReport(report, null, 100)).gz).toBe(false);
  const failing = await encodeReport(report, () => Promise.reject(new Error("no")), 100);
  expect(failing.gz).toBe(false);
});

test("encoding: the real gzip round-trips where the runtime has it", async () => {
  if (typeof CompressionStream === "undefined") return;
  const report = buildReport(frames(30, 4), cols, {});
  const enc = await encodeReport(report, undefined, 100);
  expect(enc.gz).toBe(true);
  const text = await new Response(
    enc.blob.stream().pipeThrough(new DecompressionStream("gzip")),
  ).text();
  expect(JSON.parse(text).rows).toHaveLength(120);
});

test("save: a download link first, the share sheet when it cannot download", async () => {
  const blob = new Blob(["{}"], { type: "application/json" });
  const log: string[] = [];
  const env = (canDownload: boolean, share: boolean) => ({
    canDownload: () => canDownload,
    download: (_b: Blob, name: string) => void log.push(`download ${name}`),
    canShare: () => share,
    share: async (f: File) => void log.push(`share ${f.name}`),
  });
  expect(await saveFile(blob, "a.json", env(true, true))).toBe("download");
  expect(await saveFile(blob, "b.json", env(false, true))).toBe("share");
  expect(await saveFile(blob, "c.json", env(false, false))).toBe("failed");
  expect(log).toEqual(["download a.json", "share b.json"]);
  // A download that throws falls back to share.
  const throwing = {
    ...env(true, true),
    download: () => {
      throw new Error("blocked");
    },
  };
  expect(await saveFile(blob, "d.json", throwing)).toBe("share");
});

/** A clock and a frame loop the test steps by hand. */
function fakeEnv() {
  let now = 1000;
  let pending: ((t: number) => void) | null = null;
  let stopped = 0;
  let longCb: ((ms: number) => void) | null = null;
  const env: PerfEnv = {
    now: () => now,
    raf: (cb) => {
      pending = cb;
      return 1;
    },
    caf: () => {
      pending = null;
    },
    longTasks: (cb) => {
      longCb = cb;
      return () => {
        stopped++;
        longCb = null;
      };
    },
    heapMB: () => 12.5,
  };
  return {
    env,
    step(ms: number) {
      now += ms;
      const cb = pending;
      pending = null;
      cb?.(now);
    },
    long: (ms: number) => longCb?.(ms),
    running: () => pending !== null,
    stopped: () => stopped,
  };
}

test("recorder: logs a row per frame with the game's counters, and stops at the cap", async () => {
  const f = fakeEnv();
  let frame = 0;
  const source = {
    columns: [{ name: "drawMs" }, { name: "zoom" }],
    read(out: Float64Array) {
      out[0] = 2;
      out[1] = 0.5 + frame++;
    },
    info: () => ({}),
  };
  const rec = new PerfRecorder(f.env, 1000, 50, null);
  rec.start(source, { siteVersion: "pr-1" });
  expect(rec.read().phase).toBe("recording");
  f.step(16);
  f.step(16);
  expect(rec.read().phase).toBe("recording");
  // Run to the 1 s cap, with a long task near the end (the early rows are dropped by the ring).
  for (let i = 0; i < 200 && f.running(); i++) {
    if (i === 44) f.long(60);
    f.step(20);
  }
  await new Promise((r) => setTimeout(r, 0));
  const snap = rec.read();
  expect(snap.phase).toBe("done");
  expect(f.stopped()).toBe(1);
  expect(snap.result?.name).toMatch(/^mod-perf-pr-1-\d{8}-\d{6}\.json$/);
  const file = JSON.parse((await snap.result?.blob.text()) ?? "{}");
  expect(file.header.hitCap).toBe(true);
  expect(file.header.siteVersion).toBe("pr-1");
  expect(file.columns).toEqual(["t", "dt", "long", "heap", "drawMs", "zoom"]);
  // Heap, the long task and the counters made it into the rows.
  expect(file.rows[0][3]).toBe(12.5);
  expect(file.rows.some((r: number[]) => r[2] === 60)).toBe(true);
  expect(file.rows[0][4]).toBe(2);
  // The ring held 50 rows: the oldest were dropped.
  expect(file.rows).toHaveLength(50);
  expect(file.header.framesDropped).toBeGreaterThan(0);
});

test("recorder: a frame stamped before the start is clamped to zero, not negative", async () => {
  const f = fakeEnv();
  const rec = new PerfRecorder(f.env, 120_000, 10, null);
  rec.start(undefined, {});
  // The browser's frame time can be older than the clock at `start` (1000 here).
  f.step(-6);
  f.step(16);
  const result = await rec.stop();
  const file = JSON.parse((await result?.blob.text()) ?? "{}");
  expect(file.rows[0][0]).toBe(0);
  expect(file.rows[0][1]).toBe(0);
  expect(file.summary.seconds[0].s).toBe(0);
});

test("recorder: stop builds the file early; discard goes back to idle", async () => {
  const f = fakeEnv();
  const rec = new PerfRecorder(f.env, 120_000, 100, null);
  rec.start(undefined, {});
  f.step(16);
  f.step(16);
  const result = await rec.stop();
  expect(result?.gz).toBe(false);
  expect(rec.read().phase).toBe("done");
  expect(f.running()).toBe(false);
  const saves: string[] = [];
  await rec.save({
    canDownload: () => true,
    download: (_b, name) => void saves.push(name),
  });
  expect(saves).toHaveLength(1);
  expect(rec.read().saved).toBe("download");
  rec.discard();
  expect(rec.read().phase).toBe("idle");
});
