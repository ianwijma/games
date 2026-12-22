/**
 * The owner's CPU per save tick and per second (2C, measure only). Skipped unless `MEASURE_CPU=1`;
 * it takes minutes, so run it alone:
 *
 *   MEASURE_CPU=1 MEASURE_OUT=/tmp/cpu.json MEASURE_SET=dense:20,normal:20,demo:20 \
 *     npx vitest run src/cpu.measure.test.ts        (in games/mine-or-die)
 *
 * `MEASURE_OUT=<file>` writes the rows as JSON, `MEASURE_SET=<world>:<seats>:<spread>[:desktop],...`
 * picks the configurations (world: normal, dense or demo; spread: overlap or apart). Real code paths: `createRig` ticks (30 a second), `area` and `areaAck`
 * at a save tick every 7 ticks (4.3 a second), the capture and the envelope of a save. The time of
 * the inner calls is taken by wrapping them (`vi.mock`), so no source is changed.
 */
import { writeFileSync } from "node:fs";
import { describe, it, vi } from "vitest";

const T = vi.hoisted(() => ({
  belts: 0,
  chunks: 0,
  arms: 0,
  machines: 0,
  beltSim: 0,
  factory: 0,
  link: 0,
}));

function timed<A extends unknown[], R>(slot: keyof typeof T, fn: (...a: A) => R) {
  return (...a: A): R => {
    const t = performance.now();
    try {
      return fn(...a);
    } finally {
      T[slot] += performance.now() - t;
    }
  };
}

vi.mock("./area/beltsend", async (orig) => {
  const a = await orig<typeof import("./area/beltsend")>();
  return {
    ...a,
    beltNews: timed("belts", a.beltNews),
    packBelts: timed("belts", a.packBelts),
  };
});
vi.mock("./area/chunk", async (orig) => {
  const a = await orig<typeof import("./area/chunk")>();
  return {
    ...a,
    encodeContent: timed("chunks", a.encodeContent),
    diffContent: timed("chunks", a.diffContent),
    fullPart: timed("chunks", a.fullPart),
    packChunk: timed("chunks", a.packChunk),
  };
});
vi.mock("./arm", async (orig) => {
  const a = await orig<typeof import("./arm")>();
  return { ...a, stepArm: timed("arms", a.stepArm) };
});
vi.mock("./machine", async (orig) => {
  const a = await orig<typeof import("./machine")>();
  return { ...a, stepMachine: timed("machines", a.stepMachine) };
});
vi.mock("./beltflow", async (orig) => {
  const a = await orig<typeof import("./beltflow")>();
  return { ...a, stepBelts: timed("beltSim", a.stepBelts), linkBelts: timed("link", a.linkBelts) };
});
vi.mock("./factory", async (orig) => {
  const a = await orig<typeof import("./factory")>();
  return { ...a, stepFactory: timed("factory", a.stepFactory) };
});

import { createEnvelope } from "@games/game";
import { area, areaAck } from "./area/host";
import { VIEW_DESKTOP, VIEW_PHONE } from "./area/link";
import type { Json } from "./area/wire";
import { build, mulberry32 } from "./client/beltfactory";
import { captureOf, demoRig, saveGame } from "./saves.fixtures";
import { joinPlayer } from "./seats";
import { createRig, type Rig, rigFrom } from "./testing";

const ON = process.env.MEASURE_CPU === "1";
const SAVE_EVERY = 7;
const WINDOW_SAVES = 10; // a window is 70 ticks (2.33 s)
const WINDOWS = 10; // 23 s simulated
const WARM_TICKS = 420; // 14 s
const med = (xs: number[]): number => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)] ?? 0;

type WorldName = "normal" | "dense" | "demo";
interface Cfg {
  world: WorldName;
  seats: number;
  spread: "overlap" | "apart";
  view: "phone" | "desktop";
}

function denseFactory(rig: Rig): void {
  build(rig, mulberry32(3));
  for (let y = 30; y <= 100; y += 2) {
    if (y >= 66 && y <= 76) continue;
    for (let x = 20; x <= 100; x++) {
      rig.put("belt", x, y, y % 4 === 0 ? 0 : 2);
      rig.fill(x, y, [
        ["iron-ore", 1],
        ["coal", 1],
        ["copper-ore", 1],
        ["coal", 1],
      ]);
    }
  }
}

function make(cfg: Cfg): Rig {
  const side = cfg.spread === "apart" ? 512 : 128;
  if (cfg.world === "demo") {
    const base = demoRig();
    for (let i = base.ids.length; i < cfg.seats; i++) {
      joinPlayer(base.head, base.world, { id: `p${i}`, name: `p${i}` }, base.ctx());
    }
    return rigFrom(base.head, base.world);
  }
  const rig = createRig(cfg.seats, { seed: 5, config: { side } });
  build(rig, mulberry32(3));
  if (cfg.world === "dense") denseFactory(rig);
  return rig;
}

function positions(cfg: Cfg, side: number, centre: [number, number]): [number, number][] {
  const step = cfg.spread === "overlap" ? 24 : 96;
  const cells: { x: number; y: number; d: number }[] = [];
  for (let i = -5; i <= 5; i++) {
    for (let j = -5; j <= 5; j++) {
      const x = Math.min(Math.max(centre[0] + i * step, 8), side - 8);
      const y = Math.min(Math.max(centre[1] + j * step, 8), side - 8);
      cells.push({ x, y, d: Math.hypot(i, j) });
    }
  }
  cells.sort((a, b) => a.d - b.d);
  const out: [number, number][] = [];
  for (const c of cells) {
    if (out.some(([x, y]) => x === c.x && y === c.y)) continue;
    out.push([c.x + 0.5, c.y + 0.5]);
    if (out.length === cfg.seats) break;
  }
  return out;
}

function run(cfg: Cfg) {
  const rig = make(cfg);
  const side = rig.head.settings.side;
  const centre: [number, number] = cfg.world === "demo" ? [68, 64] : [65, 70];
  positions(cfg, side, centre).forEach(([x, y], i) => {
    rig.place(i, x, y);
  });
  const view = cfg.view === "phone" ? VIEW_PHONE : VIEW_DESKTOP;
  const w = rig.world;

  let tickMs = 0;
  let areaMs = 0;
  let ackMs = 0;
  let wireMs = 0;
  let bytes = 0;
  const reset = () => {
    for (const k of Object.keys(T)) (T as Record<string, number>)[k] = 0;
    tickMs = areaMs = ackMs = wireMs = bytes = 0;
  };
  const seatTick = () => {
    for (const id of rig.ids) {
      const a = performance.now();
      const sent = area(w, rig.head, id, view, 1e9) as Json[];
      const b = performance.now();
      const text = JSON.stringify(sent);
      const c = performance.now();
      const s = w.area.seats.get(id);
      const iv: Record<string, number> = {};
      if (s) for (const [k, v] of s.sent) if (s.installed.get(k) !== v) iv[k] = v;
      const d = performance.now();
      areaAck(w, id, { iv });
      const e = performance.now();
      areaMs += b - a;
      wireMs += c - b;
      ackMs += e - d;
      bytes += text.length;
      void d;
    }
  };
  const ticks = (n: number) => {
    for (let i = 0; i < n; i++) {
      const t = performance.now();
      rig.step();
      tickMs += performance.now() - t;
      if (rig.tick % SAVE_EVERY === 0) seatTick();
    }
  };

  ticks(WARM_TICKS);
  const rows: Record<string, number>[] = [];
  for (let k = 0; k < WINDOWS; k++) {
    reset();
    ticks(WINDOW_SAVES * SAVE_EVERY);
    const secs = (WINDOW_SAVES * SAVE_EVERY) / 30;
    const per = (v: number) => v / secs;
    const chunks = T.chunks;
    const belts = T.belts;
    rows.push({
      rules: per(tickMs),
      arms: per(T.arms),
      machines: per(T.machines),
      beltSim: per(T.beltSim),
      factory: per(T.factory),
      link: per(T.link),
      chunks: per(chunks),
      belts: per(belts),
      other: per(areaMs - chunks - belts + wireMs + ackMs),
      areaOther: per(areaMs - chunks - belts),
      wire: per(wireMs),
      ack: per(ackMs),
      bytes: per(bytes),
    });
  }
  const col = (k: string) => med(rows.map((r) => r[k] as number));

  // Saves: the worker's capture (+ the clone a postMessage makes), and the page's envelope.
  const caps: number[] = [];
  const posts: number[] = [];
  const envs: number[] = [];
  let json = 0;
  for (let i = 0; i < 7; i++) {
    const a = performance.now();
    const cap = captureOf(rig);
    const b = performance.now();
    structuredClone(cap);
    const c = performance.now();
    createEnvelope(saveGame, {
      worldId: "w",
      name: "m",
      createdAt: 1,
      savedAt: 2,
      kind: "background",
      ended: false,
      revision: 1,
      generatorVersion: 1,
      run: { rng: 1, tick: rig.tick, round: 1, acts: {} },
      state: cap,
    });
    const d = performance.now();
    caps.push(b - a);
    posts.push(c - b);
    envs.push(d - c);
    if (i === 0) json = JSON.stringify(cap).length;
  }
  const capMs = med(caps);
  const postMs = med(posts);
  const envMs = med(envs);
  const saveOnce = capMs + postMs + envMs;
  const saves = saveOnce / 3 + saveOnce / 300; // a copy every 3 s, a full save every 5 min
  const seatsSeen = new Set<string>();
  let total = 0;
  for (const id of rig.ids) {
    const s = w.area.seats.get(id);
    if (s) {
      total += s.sent.size;
      for (const k of s.sent.keys()) seatsSeen.add(k);
    }
  }
  const row = {
    cfg,
    side,
    belts: Object.values(w.chunks).reduce((n, c) => n + Object.keys(c.b ?? {}).length, 0),
    chunksHeldTotal: total,
    chunksUnion: seatsSeen.size,
    rules: col("rules"),
    arms: col("arms"),
    machines: col("machines"),
    beltSim: col("beltSim"),
    factory: col("factory"),
    link: col("link"),
    chunks: col("chunks"),
    beltsCol: col("belts"),
    saves,
    other: col("other"),
    areaOther: col("areaOther"),
    wire: col("wire"),
    ack: col("ack"),
    total: 0,
    captureMs: capMs,
    postMs,
    envMs,
    saveJsonBytes: json,
    bytesPerSec: col("bytes"),
    // the total is the median of the per-second totals plus the amortised saves
    totalMed:
      med(
        rows.map(
          (r) =>
            (r.rules as number) + (r.chunks as number) + (r.belts as number) + (r.other as number),
        ),
      ) + saves,
  };
  row.total = row.totalMed;
  return row;
}

describe.skipIf(!ON)("the owner's CPU", () => {
  it("measures", { timeout: 900_000 }, () => {
    // A fixed loop, to compare this machine with a phone that runs the same lines.
    const c0 = performance.now();
    let x = 123456789;
    for (let i = 0; i < 5e7; i++) {
      x ^= x << 13;
      x ^= x >>> 17;
      x ^= x << 5;
    }
    const calib = performance.now() - c0 + (x === 0 ? 1 : 0);
    console.log(`CALIB 5e7 xorshift: ${calib.toFixed(0)} ms`);

    const set = (process.env.MEASURE_SET ?? "")
      .split(",")
      .filter(Boolean)
      .map((s) => {
        const [world, seats, spread, view] = s.split(":");
        return {
          world: world as WorldName,
          seats: Number(seats),
          spread: (spread ?? "overlap") as Cfg["spread"],
          view: (view ?? "phone") as Cfg["view"],
        };
      });
    const out: unknown[] = [{ calibMs: calib }];
    for (const cfg of set) {
      const t0 = performance.now();
      const row = run(cfg);
      console.log(
        `CPU ${JSON.stringify(row)} (took ${((performance.now() - t0) / 1000).toFixed(1)} s)`,
      );
      out.push(row);
      if (process.env.MEASURE_OUT) {
        writeFileSync(process.env.MEASURE_OUT, JSON.stringify(out, null, 1));
      }
    }
  });
});
