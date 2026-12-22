/**
 * What packing (deflate-raw + base64) does to Mine or Die's biggest saves, measured in Node (0C).
 * The numbers are for the spec's measurement table; the assertions are loose facts only.
 */
import { GameError, pack, unpack } from "@games/game";
import { describe, expect, it } from "vitest";
import { pitCentre } from "./gen";
import { utf8Length, widest } from "./limit";
import { createRig, type Rig } from "./testing";
import type { Config } from "./types";
import { locate } from "./world";

const C = pitCentre(128);
const FULL = "The world is full for this version.";
const SHORT: Config = { dayMinutes: 10 };
const RUNS = 20;

type Packable = Parameters<typeof pack>[0];

async function deflateLength(text: string): Promise<number> {
  const stream = new Blob([text]).stream().pipeThrough(new CompressionStream("deflate-raw"));
  return (await new Response(stream).arrayBuffer()).byteLength;
}

async function measure(value: unknown) {
  const raw = utf8Length(JSON.stringify(value));
  const deflated = await deflateLength(JSON.stringify(value));
  const packed = await pack(value as Packable);
  const wire = utf8Length(JSON.stringify(packed));
  let t = performance.now();
  for (let i = 0; i < RUNS; i++) await pack(value as Packable);
  const packMs = (performance.now() - t) / RUNS;
  t = performance.now();
  for (let i = 0; i < RUNS; i++) await unpack(packed);
  const unpackMs = (performance.now() - t) / RUNS;
  return { raw, deflated, wire, packMs, unpackMs, packed, value };
}

function* freeTiles(rig: Rig): Generator<{ x: number; y: number }> {
  for (let y = C - 11; y <= C + 11; y++) {
    for (let x = C - 11; x <= C + 11; x++) {
      if ((x - C) ** 2 + (y - C) ** 2 > 121) continue;
      if (Math.abs(x - C) <= 1 && Math.abs(y - C) <= 1) continue;
      const { key, index } = locate(x, y);
      if (rig.state.chunks[key]?.b?.[index]) continue;
      yield { x, y };
    }
  }
}

/** Belts until the world is full (the 1B limit): the biggest round the rules allow. */
function fillWithBelts(rig: Rig): number {
  let n = 0;
  for (const t of freeTiles(rig)) {
    rig.place(0, t.x + 0.5, t.y + 0.5);
    const p = rig.state.players[rig.ids[0] as string];
    if (!p) throw new Error("missing");
    p.inv[0] = { item: "belt", n: 1 };
    try {
      rig.act(0, { type: "place", slot: 0, item: "belt", x: t.x, y: t.y, rot: 0 });
      n++;
    } catch (e) {
      if (e instanceof GameError && e.message === FULL) return n;
      throw e;
    }
  }
  throw new Error("the start area is full before the limit");
}

/** `PACK_MEASURE=1 npm test -w @games/mine-or-die -- pack.measure` prints the numbers. */
const SHOW = Boolean(
  (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env
    ?.PACK_MEASURE,
);
const show = (text: string) => {
  if (SHOW) console.log(text);
};
const report = (name: string, m: Awaited<ReturnType<typeof measure>>) =>
  `${name}: raw ${m.raw} B, deflate ${m.deflated} B, packed ${m.wire} B, pack ${m.packMs.toFixed(2)} ms, unpack ${m.unpackMs.toFixed(2)} ms`;

describe("packing Mine or Die's biggest saves", () => {
  it("a world at the 1B limit packs smaller, and unpacks to the same round", {
    timeout: 60_000,
  }, async () => {
    const rig = createRig(4, { config: SHORT });
    fillWithBelts(rig);
    const round = {
      f: 1,
      round: 1,
      tick: rig.tick,
      rng: -2147483648,
      seats: rig.ids,
      game: rig.state,
      batch: 1,
      acts: Object.fromEntries(rig.ids.map((id) => [id, { n: 1, ok: true }])),
    };
    const m = await measure(round);
    show(report("MoD world at the limit", m));
    expect(m.wire).toBeLessThan(m.raw);
    expect(await unpack(m.packed)).toEqual(JSON.parse(JSON.stringify(round)));
  });

  it("the widest form of that round (the bound) packs smaller", { timeout: 60_000 }, async () => {
    const rig = createRig(4, { config: SHORT });
    fillWithBelts(rig);
    const m = await measure(widest(rig.state, rig.ids));
    show(report("MoD widest(round) at the limit", m));
    expect(m.wire).toBeLessThan(m.raw);
  });
});
