/**
 * What a recovery copy would cost (2C, "Recovery copy": the choice between a delta record of the
 * changed chunks and a log of the inputs). Timed in real milliseconds on the machine that runs it;
 * a phone is 3 to 6 times slower. Runs with `MEASURE_RECOVERY=1` only; `MEASURE_OUT=<file>` writes
 * the numbers as JSON.
 *
 * Worlds: normal, large and huge, each full of closed belt rings so items move all the time (the
 * worst case for a delta: a flowing belt changes its chunk at every tick), 20 players standing.
 * Per world: the cost of one tick (what a replay of the inputs repeats 9,000 times for 5 minutes),
 * the cost of a full capture, and what a delta record of the changed chunks would be every 3 s.
 */
import { writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { describe, it } from "vitest";
import { buildRings } from "./recovery.rings";
import { createRig } from "./testing";
import { dataOf } from "./worldstate";

const ON = process.env.MEASURE_RECOVERY === "1";

const ms = (a: number, b: number) => Math.round((b - a) * 100) / 100;
const out: unknown[] = [];

async function measure(label: string, side: number, chunksPerSide: number) {
  const r = createRig(20, { config: { side }, seed: 21 });
  const centre = side / 32;
  const buildings = buildRings(r, centre, chunksPerSide);
  r.run(60); // settle
  const world = r.world;

  // tick cost
  const TICKS = 300;
  const t0 = performance.now();
  r.run(TICKS);
  const tickMs = ms(t0, performance.now()) / TICKS;

  // full capture, as `toSave` does it
  const c0 = performance.now();
  const data = dataOf(world);
  const captureMs = ms(c0, performance.now());
  const j0 = performance.now();
  const json = JSON.stringify(data);
  const jsonMs = ms(j0, performance.now());
  const g0 = performance.now();
  const gz = gzipSync(json).length;
  const gzMs = ms(g0, performance.now());

  // delta record every 3 s (90 ticks): per chunk string, compared with the last one
  const every = 90;
  let prev = new Map<string, string>();
  for (const [k, v] of Object.entries(data.chunks)) prev.set(k, JSON.stringify(v));
  const rounds = 5;
  let changedChunks = 0;
  let changedBytes = 0;
  let scanMs = 0;
  let cloneMs = 0;
  let gzDeltaMs = 0;
  let gzDeltaBytes = 0;
  for (let i = 0; i < rounds; i++) {
    r.run(every);
    const a = performance.now();
    const snap = dataOf(world);
    const b = performance.now();
    const next = new Map<string, string>();
    const changed: string[] = [];
    for (const [k, v] of Object.entries(snap.chunks)) {
      const s = JSON.stringify(v);
      next.set(k, s);
      if (prev.get(k) !== s) changed.push(`${k}:${s}`);
    }
    const c = performance.now();
    const body = changed.join("\n");
    const gd = gzipSync(body).length;
    const d = performance.now();
    cloneMs += ms(a, b);
    scanMs += ms(b, c);
    gzDeltaMs += ms(c, d);
    changedChunks += changed.length;
    changedBytes += body.length;
    gzDeltaBytes += gd;
    prev = next;
  }
  const row = {
    label,
    buildings,
    chunks: Object.keys(data.chunks).length,
    tickMs: Math.round(tickMs * 1000) / 1000,
    replay5minSec: Math.round((tickMs * 9000) / 10) / 100,
    fullJsonBytes: json.length,
    fullGzBytes: gz,
    captureMs,
    jsonMs,
    gzMs,
    delta: {
      everySec: 3,
      cloneMs: Math.round((cloneMs / rounds) * 10) / 10,
      scanMs: Math.round((scanMs / rounds) * 10) / 10,
      gzMs: Math.round((gzDeltaMs / rounds) * 10) / 10,
      changedChunks: Math.round(changedChunks / rounds),
      rawBytes: Math.round(changedBytes / rounds),
      gzBytes: Math.round(gzDeltaBytes / rounds),
      gzBytesPerSec: Math.round(gzDeltaBytes / rounds / 3),
    },
  };
  console.log(`RECOVERY ${JSON.stringify(row)}`);
  out.push(row);
  if (process.env.MEASURE_OUT) writeFileSync(process.env.MEASURE_OUT, JSON.stringify(out, null, 2));
}

describe.skipIf(!ON)("recovery copy cost", () => {
  it("normal", { timeout: 120_000 }, async () => {
    await measure("normal", 128, 3);
  });
  it("large", { timeout: 300_000 }, async () => {
    await measure("large", 65_536, 11);
  });
  it("huge", { timeout: 900_000 }, async () => {
    await measure("huge", 65_536, 45);
  });
});
