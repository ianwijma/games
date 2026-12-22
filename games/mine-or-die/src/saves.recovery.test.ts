/**
 * A reload after 30 s of play loses a few seconds, not the 30 (2C, "Recovery copy", decision 281),
 * with the real game: the real save hooks (`fromSave` validates the copy), the real worker in
 * process (`createRealtimeTable`) and the real save store on fake-indexeddb. A normal built-up world
 * always runs; the huge one (about 25,000 belts, 1,600 chunks) with `MEASURE_RECOVERY=1`.
 *
 * What the owner sees on the other side of a reload is what `store.load` finds: it must be the copy
 * (money, the buildings placed, the players' places, the belt items) and never older than the full
 * save. The store is imported from the react package's source, as in `saves.cost.test.ts`.
 */
import "fake-indexeddb/auto";
import { appendFileSync } from "node:fs";
import type { RealtimeCapture } from "@games/realtime";
import { IDBFactory } from "fake-indexeddb";
import { describe, expect, it } from "vitest";
import { createSaveStore } from "../../../packages/react/src/save-store";
import { openTable, type TableRig } from "./area/harness";
import { factory } from "./area/scene";
import { buildRings, freeSquare, ring } from "./recovery.rings";
import { saveGame } from "./saves.fixtures";
import { rigFrom } from "./testing";
import type { Head, WorldData } from "./types";
import { dataOf } from "./worldstate";

const HUGE = process.env.MEASURE_RECOVERY === "1";

const buildingsOf = (data: WorldData) =>
  Object.values(data.chunks).reduce((n, c) => n + Object.keys(c.b ?? {}).length, 0);
const beltItemsOf = (data: WorldData) =>
  Object.values(data.chunks).reduce(
    (n, c) => n + Object.values(c.belt ?? {}).reduce((m, tile) => m + tile.q.length, 0),
    0,
  );

async function scenario(r: TableRig, label: string, centre: number) {
  const id = `w-${label}`;
  const store = createSaveStore({ idb: new IDBFactory(), locks: null, storage: null });
  const opened = await store.open(saveGame, id, { steal: true });
  if (!opened.ok) throw new Error(opened.message);
  const { writer } = opened;
  const { t } = r;
  const take = async (options: { pause: boolean; kind: "background"; recovery?: boolean }) =>
    (await t.run(
      t.sessions[0]?.capture({ ...options, ended: false }) as Promise<RealtimeCapture<Head>>,
    )) as RealtimeCapture<Head>;
  const header = (revision: number) => ({
    worldId: id,
    name: label,
    createdAt: 1,
    savedAt: 2,
    revision,
  });

  // The full save, at the start.
  const cap0 = await take({ pause: false, kind: "background" });
  const full = await writer.save(cap0.toEnvelope(header(writer.nextRevision())));
  expect(full.status).toBe("written");
  await writer.settled();
  const money0 = r.head().money;
  const dayTick0 = r.head().dayTick;

  // 30 s of play: every 3 s something is built, earned or walked, and a copy is written.
  const rig = rigFrom(r.head(), r.world());
  const seat = r.idOf(0);
  let copyMs = 0;
  let copies = 0;
  let copyBytes = 0;
  let last: RealtimeCapture<Head> | null = null;
  for (let step = 1; step <= 10; step++) {
    await t.advance(3_000);
    // Money and the player's place change through the host tools, as the game's own rules would.
    expect((await t.tool(0, "money", { amount: 1_000 + step * 100 })).outcome).toBe("accepted");
    const here = r.head().players[seat] as { x: number; y: number };
    for (let k = 1; k < 12; k++) {
      const moved = await t.tool(0, "teleport", {
        x: Math.floor(here.x) + k,
        y: Math.floor(here.y),
      });
      if (moved.outcome === "accepted") break;
    }
    const at = freeSquare(rig, centre - 2 + (step % 4), centre + 2 + Math.floor(step / 4), 5);
    if (at) ring(rig, at);
    const started = performance.now();
    last = await take({ pause: false, kind: "background", recovery: true });
    const envelope = last.toEnvelope(header(writer.currentRevision()));
    const written = await writer.saveRecovery(envelope);
    copyMs += performance.now() - started;
    expect(written.status).toBe("written");
    copyBytes = written.sizeBytes ?? 0;
    copies++;
  }
  // The last second: play that no copy has seen.
  const atCopy = {
    money: r.head().money,
    x: (r.head().players[seat] as { x: number }).x,
    buildings: buildingsOf(dataOf(r.world())),
    items: beltItemsOf(dataOf(r.world())),
    dayTick: r.head().dayTick,
  };
  await t.advance(1_000);
  const lastTick = r.head().dayTick;

  // The page dies here, before any pagehide write. The next page loads the world.
  const started = performance.now();
  const loaded = await store.load(saveGame, id);
  const loadMs = performance.now() - started;
  if (!loaded.ok) throw new Error(loaded.message);
  const head = loaded.state.head as Head;
  const world = loaded.state.world as unknown as WorldData;

  // What the first full save would have given: 30 s back.
  expect(money0).toBeLessThan(atCopy.money);
  // What the copy gives: money, the buildings placed, the player's place and the belt items.
  expect(head.money).toBe(atCopy.money);
  expect((head.players[seat] as { x: number }).x).toBe(atCopy.x);
  expect(buildingsOf(world)).toBeGreaterThanOrEqual(atCopy.buildings);
  expect(beltItemsOf(world)).toBeGreaterThanOrEqual(atCopy.items);
  expect(world.nextId).toBeGreaterThan(1);
  // The clock: about the last second at most (30 ticks a second) is gone, not the 30 s.
  expect(lastTick - head.dayTick).toBeLessThanOrEqual(33 * 2);
  expect(head.dayTick - dayTick0).toBeGreaterThan(30 * 25);
  expect(head.money).toBeGreaterThan(money0);
  const numbers = {
    label,
    copies,
    perCopyMs: Math.round(copyMs / copies),
    loadMs: Math.round(loadMs),
    lostTicks: lastTick - head.dayTick,
    copyBytes,
  };
  console.log(`RECOVERY REAL ${JSON.stringify(numbers)}`);
  if (process.env.MEASURE_OUT)
    appendFileSync(process.env.MEASURE_OUT, `${JSON.stringify(numbers)}\n`);
  writer.release();
}

describe("a reload after 30 s of play (real game, real store)", () => {
  it("a normal built-up world: money, buildings, belt items and places are the copy's", async () => {
    const r = await openTable(4, {}, 21);
    factory(r);
    buildRings(rigFrom(r.head(), r.world()), 4, 3);
    await r.t.advance(1_000);
    await scenario(r, "normal", 4);
  });

  it.skipIf(!HUGE)(
    "the huge world (about 25,000 belts, 1,600 chunks)",
    { timeout: 900_000 },
    async () => {
      const r = await openTable(4, { side: 65_536 }, 21);
      factory(r);
      const centre = 65_536 / 32;
      const belts = buildRings(rigFrom(r.head(), r.world()), centre, 45);
      expect(belts).toBeGreaterThan(20_000);
      await r.t.advance(1_000);
      await scenario(r, "huge", centre);
    },
  );
});
