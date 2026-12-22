/**
 * The largest map saved and restored (2C, after 0C): side 65,536, 20 seats at the four corners,
 * changes in chunks (0,0) and (4095,4095) and next to the pit. The save is the real one (`toSave`
 * through a capture), the owner's page reloads, the real restore path loads it, and the world that
 * runs on equals one that never dropped: same chunk keys, same tiles, same positions. The commits
 * stay inside the limits as they go on the wire (packed): 48,000 without `out`, 64,000 whole.
 */
import { AREA_COMMIT_BYTES, MAX_SAVE_BYTES, type RealtimeCapture } from "@games/realtime";
import { describe, expect, it, vi } from "vitest";
import { openTable, type TableRig } from "./area/harness";
import { digest, factory, runTo } from "./area/scene";
import { trace } from "./area/trace";
import { rigFrom } from "./testing";
import type { Head, WorldData } from "./types";
import { isBlocked } from "./world";
import { invOf } from "./worldstate";

const SIDE = 65_536;
const LAST = SIDE - 1;
const SEATS = 20;
const SEED = 21;

/** Seat `i`'s tile at one of the four corners, five seats to a corner, a tile apart. */
function corner(i: number): { x: number; y: number } {
  const k = i % 4;
  const o = 1 + Math.floor(i / 4);
  return { x: k % 2 === 0 ? o : LAST - o, y: k < 2 ? o : LAST - o };
}

/** The first row of `n` free ground tiles in chunk (cx, cy): a save refuses a belt on water or a tree. */
function freeRun(r: TableRig, cx: number, cy: number, n: number): { x: number; y: number } {
  for (let ty = 0; ty < 16; ty++) {
    for (let tx = 0; tx + n <= 16; tx++) {
      const x = cx * 16 + tx;
      const y = cy * 16 + ty;
      if (Array.from({ length: n }, (_, i) => isBlocked(r.world(), x + i, y)).every((b) => !b)) {
        return { x, y };
      }
    }
  }
  throw new Error(`no free run of ${n} tiles in chunk ${cx},${cy}`);
}

/** The pit's factory, changes in the two far corner chunks, then every seat to a corner. */
async function scene(r: TableRig): Promise<void> {
  factory(r);
  // `factory` gives seat i 5 + i ore: with 20 seats that passes a stack, which a save refuses.
  r.head().seats.forEach((id, i) => {
    invOf(r.world(), id)[0] = { item: "iron-ore", n: 5 + (i % 10) };
  });
  const rig = rigFrom(r.head(), r.world());
  const by = r.idOf(0);
  for (const [cx, cy] of [
    [0, 0],
    [4095, 4095],
  ] as const) {
    const { x: x0, y: y0 } = freeRun(r, cx, cy, 6);
    for (let i = 0; i < 6; i++) rig.put("belt", x0 + i, y0, 0, by);
    rig.fill(x0 + 1, y0, [["iron-ore", 2]], 9);
    rig.fill(x0 + 3, y0, [["coal", 1]], 9);
  }
  const { t } = r;
  for (let i = 0; i < SEATS; i++) {
    expect((await t.tool(i, "ghost", { on: true })).outcome).toBe("accepted");
  }
  await t.advance(700);
  const pending = new Set<number>(Array.from({ length: SEATS }, (_, i) => i));
  for (let round = 0; round < 40 && pending.size > 0; round++) {
    for (const i of [...pending]) {
      // The cheat is rate limited: a refused call is asked again later.
      if ((await t.tool(i, "teleport", corner(i))).outcome === "accepted") pending.delete(i);
    }
    if (pending.size > 0) await t.advance(700);
  }
  expect([...pending]).toEqual([]);
  await t.advance(1_200);
}

/** JSON with the keys sorted: a loaded world and a played one may list the same keys in another order. */
function canon(value: unknown): string {
  return JSON.stringify(value, (_key, v) =>
    v !== null && typeof v === "object" && !Array.isArray(v)
      ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
      : v,
  );
}

/** What must be equal after a drop: the world's data and every seat's position, by seat number. */
function stateOf(r: TableRig): string {
  const places = r.head().seats.map((id) => {
    const p = r.head().players[id];
    return [p?.x, p?.y];
  });
  return `${canon(JSON.parse(digest(r)))}\n${JSON.stringify(places)}`;
}

describe("the largest map, saved and restored", () => {
  it("20 seats at the corners, changes at both ends and at the pit: the save restores and runs on like an unbroken run", {
    timeout: 240_000,
  }, async () => {
    let envelope: unknown = null;
    let loads = 0;
    const r = await openTable(SEATS, { side: SIDE }, SEED, {
      sessionOptions: (i) =>
        i === 0
          ? {
              restore: {
                load: () => {
                  loads++;
                  return Promise.resolve({ status: "save", envelope } as never);
                },
              },
            }
          : {},
    });
    const tooBig = vi.spyOn(console, "error");
    const tr = trace(r);
    await scene(r);
    const { t } = r;
    const before = r.world();
    const cap = (await t.run(
      t.sessions[0]?.capture({ pause: false, kind: "linkLost" }) as Promise<RealtimeCapture<Head>>,
    )) as RealtimeCapture<Head>;
    envelope = cap.toEnvelope({ worldId: "w", name: "W", createdAt: 1, savedAt: 2, revision: 1 });

    // The real 2B save: the head and the world's data, with the changed chunks and nothing else.
    const data = (envelope as { data: { world: WorldData } }).data.world;
    const keys = Object.keys(data.chunks);
    expect(keys).toContain("0,0");
    expect(keys).toContain("4095,4095");
    const pit = SIDE / 32;
    expect(
      keys.some((k) => {
        const [cx, cy] = k.split(",").map(Number) as [number, number];
        return Math.abs(cx - pit) <= 3 && Math.abs(cy - pit) <= 3;
      }),
    ).toBe(true);
    expect(keys.length).toBeLessThan(60);

    // Reload the owner's page: the world is built from the save, through the real restore path.
    await t.reload(0);
    await t.advance(2_000);
    expect(loads).toBe(1);
    expect(r.world()).not.toBe(before);
    expect(r.round().tick).toBeGreaterThanOrEqual(cap.tick);
    const target = cap.tick + 150;
    await runTo(r, target);
    const restored = stateOf(r);
    const restoredKeys = Object.keys(r.world().chunks).sort();

    // An unbroken run of the same scene, at the same tick.
    const ref = await openTable(SEATS, { side: SIDE }, SEED);
    await scene(ref);
    expect(ref.round().tick).toBe(cap.tick);
    await runTo(ref, target);
    expect(Object.keys(ref.world().chunks).sort()).toEqual(restoredKeys);
    expect(stateOf(ref)).toBe(restored);

    // Every commit of the owner's page fit as it went on the wire. A frame dropped for size never
    // reaches the trace, so the check is that none was dropped: no "too big" report, no seq gap.
    expect(tooBig.mock.calls.filter((c) => String(c[0]).includes("over the limit"))).toEqual([]);
    expect(tr.commits.length).toBeGreaterThan(0);
    for (const c of tr.commits) {
      expect(c.bare, `commit ${c.seq} without out`).toBeLessThanOrEqual(MAX_SAVE_BYTES);
      expect(c.whole, `commit ${c.seq}`).toBeLessThanOrEqual(AREA_COMMIT_BYTES);
    }
    const seqs = tr.commits.map((c) => c.seq).sort((a, b) => a - b);
    for (let i = 1; i < seqs.length; i++) {
      const gap = (seqs[i] as number) - (seqs[i - 1] as number);
      expect(gap, `commits ${seqs[i - 1]} to ${seqs[i]}`).toBeLessThanOrEqual(1);
    }
    tooBig.mockRestore();
    tr.off();
  });
});
