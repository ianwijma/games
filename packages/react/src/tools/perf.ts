/**
 * The performance recorder of the test tools: per animation frame it logs timings and the game's
 * counters into preallocated typed arrays, and turns them into one JSON file (header, per-second
 * summary, raw rows) the tester can save and send. Test builds only (the panel chunk holds it).
 * No React in here, so the maths and the file shape are tested on their own.
 */

/** One counter a game reports each frame. `cumulative` ones only grow (a snapshot count). */
export interface PerfColumn {
  name: string;
  cumulative?: boolean;
}

/**
 * What a game registers (`PageTools.perf`). `read` fills `out[i]` for `columns[i]`, from integers the
 * game already keeps; it must not allocate. A column named `drawMs` also feeds the draw percentiles
 * of the summary. `info` is called once at the start for the header.
 */
export interface PerfSource<World = unknown> {
  columns: PerfColumn[];
  read(out: Float64Array): void;
  info?(world: World): Record<string, unknown>;
}

/** The columns every recording has, before the game's. */
export const BASE_COLUMNS = ["t", "dt", "long", "heap"] as const;
/** The longest a recording runs; then it stops itself. */
export const MAX_RECORD_MS = 120_000;
/** Rows kept: 120 s at 250 frames a second. Above that the oldest rows are dropped. */
export const RING_ROWS = 30_000;
/** A file over this many bytes is gzipped where the browser can. */
export const GZIP_OVER_BYTES = 5_000_000;

/** A fixed-size ring of rows, one `Float64Array` per column. Pushing never allocates. */
export class Ring {
  readonly cols: number;
  readonly capacity: number;
  private readonly data: Float64Array[];
  private head = 0;
  private filled = 0;
  /** Rows ever pushed (more than `size` once it wrapped). */
  total = 0;

  constructor(cols: number, capacity: number) {
    this.cols = cols;
    this.capacity = capacity;
    this.data = Array.from({ length: cols }, () => new Float64Array(capacity));
  }

  get size(): number {
    return this.filled;
  }

  /** Writes the next row from `row` (length `cols`); the oldest row goes when it is full. */
  push(row: ArrayLike<number>): void {
    for (let c = 0; c < this.cols; c++)
      (this.data[c] as Float64Array)[this.head] = row[c] as number;
    this.head = (this.head + 1) % this.capacity;
    if (this.filled < this.capacity) this.filled++;
    this.total++;
  }

  /** Row `i` (0 is the oldest kept) of column `c`. */
  at(i: number, c: number): number {
    const start = this.filled < this.capacity ? 0 : this.head;
    return (this.data[c] as Float64Array)[(start + i) % this.capacity] as number;
  }

  /** One column, oldest first (a copy). */
  column(c: number): number[] {
    const out = new Array<number>(this.filled);
    for (let i = 0; i < this.filled; i++) out[i] = this.at(i, c);
    return out;
  }
}

/** The p-th percentile (0 to 100) of an ascending list, interpolated. 0 for an empty list. */
export function percentile(sorted: readonly number[], p: number): number {
  const n = sorted.length;
  if (n === 0) return 0;
  if (n === 1) return sorted[0] as number;
  const at = (Math.min(100, Math.max(0, p)) / 100) * (n - 1);
  const lo = Math.floor(at);
  const hi = Math.min(n - 1, lo + 1);
  return (sorted[lo] as number) + ((sorted[hi] as number) - (sorted[lo] as number)) * (at - lo);
}

const r2 = (n: number): number => Math.round(n * 100) / 100;
const asc = (a: number, b: number) => a - b;

export interface CounterStat {
  mean: number;
  max: number;
  /** Cumulative counters: how much it grew per second (or in the whole run). */
  perSec?: number;
}

export interface SecondSummary {
  /** Second since the start. */
  s: number;
  frames: number;
  fpsMean: number;
  fpsMin: number;
  dt: { p50: number; p95: number; p99: number; max: number };
  draw?: { p50: number; p95: number };
  longMs: number;
  counters: Record<string, CounterStat>;
}

export interface Summary {
  seconds: SecondSummary[];
  total: Omit<SecondSummary, "s">;
}

/** Statistics of the rows `from` to `to` (exclusive) of the ring; `ms` is the span they cover. */
function stats(
  ring: Ring,
  names: readonly string[],
  cumulative: readonly boolean[],
  from: number,
  to: number,
  spanMs: number,
): Omit<SecondSummary, "s"> {
  const n = to - from;
  const dts: number[] = [];
  let longMs = 0;
  for (let i = from; i < to; i++) {
    dts.push(ring.at(i, 1));
    longMs += ring.at(i, 2);
  }
  dts.sort(asc);
  const worst = dts[n - 1] ?? 0;
  const counters: Record<string, CounterStat> = {};
  let draw: SecondSummary["draw"];
  const base = BASE_COLUMNS.length;
  for (let k = 0; k < names.length; k++) {
    const name = names[k] as string;
    const c = base + k;
    let sum = 0;
    let max = Number.NEGATIVE_INFINITY;
    const vals: number[] = [];
    for (let i = from; i < to; i++) {
      const v = ring.at(i, c);
      sum += v;
      if (v > max) max = v;
      if (name === "drawMs") vals.push(v);
    }
    const stat: CounterStat = { mean: n > 0 ? r2(sum / n) : 0, max: n > 0 ? r2(max) : 0 };
    const framesMs = n > 1 ? ring.at(to - 1, 0) - ring.at(from, 0) : 0;
    if (cumulative[k] && framesMs > 0) {
      stat.perSec = r2(((ring.at(to - 1, c) - ring.at(from, c)) * 1000) / framesMs);
    }
    counters[name] = stat;
    if (name === "drawMs" && n > 0) {
      vals.sort(asc);
      draw = { p50: r2(percentile(vals, 50)), p95: r2(percentile(vals, 95)) };
    }
  }
  return {
    frames: n,
    fpsMean: spanMs > 0 ? r2((n * 1000) / spanMs) : 0,
    fpsMin: worst > 0 ? r2(1000 / worst) : 0,
    dt: {
      p50: r2(percentile(dts, 50)),
      p95: r2(percentile(dts, 95)),
      p99: r2(percentile(dts, 99)),
      max: r2(worst),
    },
    ...(draw ? { draw } : {}),
    longMs: r2(longMs),
    counters,
  };
}

/** The per-second summary (frames grouped by `floor(t / 1000)`) and one for the whole run. */
export function summarize(ring: Ring, columns: readonly PerfColumn[]): Summary {
  const names = columns.map((c) => c.name);
  const cumulative = columns.map((c) => c.cumulative === true);
  const seconds: SecondSummary[] = [];
  const n = ring.size;
  let from = 0;
  while (from < n) {
    const s = Math.floor(ring.at(from, 0) / 1000);
    let to = from;
    while (to < n && Math.floor(ring.at(to, 0) / 1000) === s) to++;
    // A bucket spans from its first frame to the first frame of the next (or its own last).
    const endT = to < n ? ring.at(to, 0) : ring.at(to - 1, 0);
    seconds.push({ s, ...stats(ring, names, cumulative, from, to, endT - ring.at(from, 0)) });
    from = to;
  }
  const spanMs = n > 1 ? ring.at(n - 1, 0) - ring.at(0, 0) : 0;
  return { seconds, total: stats(ring, names, cumulative, 0, n, spanMs) };
}

export interface PerfReport {
  format: "mod-perf-1";
  header: Record<string, unknown>;
  summary: Summary;
  /** Column names once; each row of `rows` follows this order. */
  columns: string[];
  rows: number[][];
}

/** The whole file as an object: header, summary and the raw rows (values to 2 decimals). */
export function buildReport(
  ring: Ring,
  columns: readonly PerfColumn[],
  header: Record<string, unknown>,
): PerfReport {
  const rows: number[][] = [];
  for (let i = 0; i < ring.size; i++) {
    const row = new Array<number>(ring.cols);
    for (let c = 0; c < ring.cols; c++) row[c] = r2(ring.at(i, c));
    rows.push(row);
  }
  return {
    format: "mod-perf-1",
    header: {
      ...header,
      frames: ring.size,
      framesDropped: ring.total - ring.size,
    },
    summary: summarize(ring, columns),
    columns: [...BASE_COLUMNS, ...columns.map((c) => c.name)],
    rows,
  };
}

/** `mod-perf-<site version>-<date-time>.json`, with the time as `YYYYMMDD-HHMMSS` (local time). */
export function reportName(siteVersion: string, at: Date, gz = false): string {
  const p = (n: number, w = 2) => String(n).padStart(w, "0");
  const stamp =
    `${at.getFullYear()}${p(at.getMonth() + 1)}${p(at.getDate())}-` +
    `${p(at.getHours())}${p(at.getMinutes())}${p(at.getSeconds())}`;
  const version = siteVersion.replace(/[^A-Za-z0-9._-]/g, "_") || "dev";
  return `mod-perf-${version}-${stamp}.json${gz ? ".gz" : ""}`;
}

export type Compress = (bytes: Uint8Array) => Promise<Uint8Array>;

/** Gzip through `CompressionStream`, or null where the browser has none. */
export function defaultCompress(): Compress | null {
  const CS = (globalThis as { CompressionStream?: new (f: "gzip") => unknown }).CompressionStream;
  if (!CS) return null;
  return async (bytes) => {
    const stream = new Blob([bytes as BlobPart]).stream().pipeThrough(new CS("gzip") as never);
    return new Uint8Array(await new Response(stream as ReadableStream).arrayBuffer());
  };
}

export interface Encoded {
  blob: Blob;
  gz: boolean;
  bytes: number;
}

/** The file's bytes: plain JSON, or gzipped when over `limit` bytes and a compressor exists. */
export async function encodeReport(
  report: PerfReport,
  compress: Compress | null = defaultCompress(),
  limit = GZIP_OVER_BYTES,
): Promise<Encoded> {
  const bytes = new TextEncoder().encode(JSON.stringify(report));
  if (bytes.length > limit && compress) {
    try {
      const zipped = await compress(bytes);
      return {
        blob: new Blob([zipped as BlobPart], { type: "application/gzip" }),
        gz: true,
        bytes: zipped.length,
      };
    } catch {
      // Fall through to the plain file.
    }
  }
  return {
    blob: new Blob([bytes as BlobPart], { type: "application/json" }),
    gz: false,
    bytes: bytes.length,
  };
}

/** What `saveFile` needs from the page; replaceable in tests. */
export interface SaveEnv {
  canDownload(): boolean;
  download(blob: Blob, name: string): void;
  share?(file: File): Promise<void>;
  canShare?(file: File): boolean;
}

export function browserSaveEnv(): SaveEnv {
  return {
    canDownload: () => typeof document !== "undefined" && "download" in document.createElement("a"),
    download(blob, name) {
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = name;
      a.rel = "noopener";
      a.style.display = "none";
      document.body.append(a);
      a.click();
      a.remove();
      // The browser may still be reading it: keep the URL a while.
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    },
    canShare: (file) =>
      typeof navigator !== "undefined" &&
      !!navigator.canShare &&
      navigator.canShare({ files: [file] }),
    share: (file) => navigator.share({ files: [file], title: file.name }),
  };
}

/**
 * Saves the file: a download link with a Blob URL; where a link cannot download (older iOS), the
 * share sheet. Returns how it went; never throws. Call it from a tap.
 */
export async function saveFile(
  blob: Blob,
  name: string,
  env: SaveEnv = browserSaveEnv(),
): Promise<"download" | "share" | "failed"> {
  if (env.canDownload()) {
    try {
      env.download(blob, name);
      return "download";
    } catch {
      // Try the share sheet.
    }
  }
  try {
    const file = new File([blob], name, { type: blob.type });
    if (env.share && (!env.canShare || env.canShare(file))) {
      await env.share(file);
      return "share";
    }
  } catch {
    // A cancelled share sheet or no support.
  }
  return "failed";
}

/** What the recorder reads from the page; replaceable in tests. */
export interface PerfEnv {
  now(): number;
  raf(cb: (t: number) => void): number;
  caf(id: number): void;
  /** Long task durations: calls `cb(ms)` for each; returns a stop function. */
  longTasks(cb: (ms: number) => void): () => void;
  /** JS heap in MB, or -1 when the browser does not say. */
  heapMB(): number;
}

export function browserPerfEnv(): PerfEnv {
  return {
    now: () => performance.now(),
    raf: (cb) => requestAnimationFrame(cb),
    caf: (id) => cancelAnimationFrame(id),
    longTasks(cb) {
      try {
        if (typeof PerformanceObserver === "undefined") return () => {};
        if (!PerformanceObserver.supportedEntryTypes?.includes("longtask")) return () => {};
        const o = new PerformanceObserver((list) => {
          for (const e of list.getEntries()) cb(e.duration);
        });
        o.observe({ entryTypes: ["longtask"] });
        return () => o.disconnect();
      } catch {
        return () => {};
      }
    },
    heapMB() {
      const m = (performance as { memory?: { usedJSHeapSize?: number } }).memory;
      return m?.usedJSHeapSize ? m.usedJSHeapSize / 1048576 : -1;
    },
  };
}

export type PerfPhase = "idle" | "recording" | "done";

export interface PerfSnapshot {
  phase: PerfPhase;
  /** Seconds recorded so far. */
  seconds: number;
  samples: number;
  /** The finished file, once stopped. */
  result: { blob: Blob; name: string; gz: boolean; bytes: number } | null;
  /** The result of the last save try. */
  saved: "download" | "share" | "failed" | null;
}

/**
 * One recording at a time. `start` begins a frame loop that logs a row per animation frame and stops
 * itself at `maxMs`. `stop` builds the file. Holds its state for the panel and the REC marker; the
 * `subscribe` callbacks run on every change of phase and result (the live timer is read with `read`).
 */
export class PerfRecorder {
  private ring: Ring | null = null;
  private columns: PerfColumn[] = [];
  private source: PerfSource | undefined;
  private header: Record<string, unknown> = {};
  private row = new Float64Array(0);
  private counters = new Float64Array(0);
  private raf = 0;
  private startAt = 0;
  private lastAt = 0;
  private lastHalf = -1;
  private pendingLong = 0;
  private stopLong: () => void = () => {};
  private phase: PerfPhase = "idle";
  private result: PerfSnapshot["result"] = null;
  private saved: PerfSnapshot["saved"] = null;
  private readonly listeners = new Set<() => void>();
  private cached: PerfSnapshot | null = null;

  constructor(
    private readonly env: PerfEnv = browserPerfEnv(),
    private readonly maxMs = MAX_RECORD_MS,
    private readonly rows = RING_ROWS,
    private readonly compress: Compress | null | undefined = undefined,
  ) {}

  subscribe = (cb: () => void): (() => void) => {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  };

  private emit(): void {
    this.cached = null;
    for (const cb of this.listeners) cb();
  }

  /**
   * The state as of the last change. The same object until `emit` runs (twice a second while
   * recording), which is what `useSyncExternalStore` needs.
   */
  read(): PerfSnapshot {
    this.cached ??= {
      phase: this.phase,
      seconds: this.phase === "recording" ? (this.env.now() - this.startAt) / 1000 : 0,
      samples: this.ring?.total ?? 0,
      result: this.result,
      saved: this.saved,
    };
    return this.cached;
  }

  /** Starts a recording; `header` is the once-only info (the game's and the page's). */
  start(source: PerfSource | undefined, header: Record<string, unknown>): void {
    if (this.phase === "recording") return;
    this.source = source;
    this.columns = source?.columns ?? [];
    const cols = BASE_COLUMNS.length + this.columns.length;
    this.ring = new Ring(cols, this.rows);
    this.row = new Float64Array(cols);
    this.counters = new Float64Array(this.columns.length);
    this.header = header;
    this.result = null;
    this.saved = null;
    this.pendingLong = 0;
    this.startAt = this.env.now();
    this.lastAt = this.startAt;
    this.lastHalf = -1;
    this.phase = "recording";
    this.stopLong = this.env.longTasks((ms) => {
      this.pendingLong += ms;
    });
    this.raf = this.env.raf(this.frame);
    this.emit();
  }

  private frame = (t: number): void => {
    const ring = this.ring;
    if (this.phase !== "recording" || !ring) return;
    // `t` is the frame's timestamp on the page clock; fall back to now() for a clock-less caller.
    const at = Number.isFinite(t) ? t : this.env.now();
    const row = this.row;
    // A frame's timestamp can be a little older than the moment `start` ran: never negative.
    row[0] = Math.max(0, at - this.startAt);
    row[1] = Math.max(0, at - this.lastAt);
    row[2] = this.pendingLong;
    row[3] = this.env.heapMB();
    this.pendingLong = 0;
    this.lastAt = Math.max(at, this.startAt);
    if (this.source) {
      this.source.read(this.counters);
      for (let k = 0; k < this.counters.length; k++) {
        row[BASE_COLUMNS.length + k] = this.counters[k] as number;
      }
    }
    ring.push(row);
    if (at - this.startAt >= this.maxMs) {
      void this.stop();
      return;
    }
    this.raf = this.env.raf(this.frame);
    const half = Math.floor((at - this.startAt) / 500);
    if (half !== this.lastHalf) {
      this.lastHalf = half;
      this.emit();
    }
  };

  /** Ends the recording and builds the file. Resolves with the result (or null when idle). */
  async stop(): Promise<PerfSnapshot["result"]> {
    if (this.phase !== "recording" || !this.ring) return this.result;
    this.env.caf(this.raf);
    this.stopLong();
    const ring = this.ring;
    const elapsed = this.env.now() - this.startAt;
    this.phase = "done";
    this.emit();
    const report = buildReport(ring, this.columns, {
      ...this.header,
      recordedMs: Math.round(Math.min(elapsed, this.maxMs)),
      hitCap: elapsed >= this.maxMs,
    });
    const encoded = await encodeReport(
      report,
      this.compress === undefined ? defaultCompress() : this.compress,
    );
    const site = String(this.header.siteVersion ?? "dev");
    this.result = {
      blob: encoded.blob,
      name: reportName(site, new Date(), encoded.gz),
      gz: encoded.gz,
      bytes: encoded.bytes,
    };
    this.emit();
    return this.result;
  }

  /** Saves the finished file (call from a tap). */
  async save(env?: SaveEnv): Promise<void> {
    const r = this.result;
    if (!r) return;
    this.saved = await saveFile(r.blob, r.name, env);
    this.emit();
  }

  /** Forgets the finished recording. */
  discard(): void {
    if (this.phase === "recording") return;
    this.phase = "idle";
    this.ring = null;
    this.result = null;
    this.saved = null;
    this.emit();
  }

  /** Stops the loop without building a file (the page is going away). */
  dispose(): void {
    if (this.phase === "recording") {
      this.env.caf(this.raf);
      this.stopLong();
      this.phase = "idle";
    }
    this.listeners.clear();
  }
}
