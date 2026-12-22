/**
 * An owner reload while young trees grow (3B, "Growth"): the recovery copy (2C, decision 281) holds
 * each tree's `grow`, and the world goes on from the copy, so the time left never starts again and a
 * tree is full after exactly the ticks that were left. The real worker in process (`openTable`),
 * the real save hooks and the real save store on fake-indexeddb, as in `saves.recovery.machine.test.ts`.
 * A copy `chunkOf` refuses is skipped without an error and the older full save loads, so this test
 * is the one that sees a mistake there.
 */
import "fake-indexeddb/auto";
import { createRandom } from "@games/game";
import type { RealtimeCapture } from "@games/realtime";
import { IDBFactory } from "fake-indexeddb";
import { describe, expect, it } from "vitest";
import { createSaveStore } from "../../../packages/react/src/save-store";
import { must, openTable } from "./area/harness";
import { bodiesOf } from "./build";
import { game } from "./game";
import { plantProblem } from "./plant";
import { saveGame } from "./saves.fixtures";
import { rigFrom } from "./testing";
import { GROW_TICKS } from "./tuning";
import type { Head, World } from "./types";
import { locate, youngStage } from "./world";
import { invOf } from "./worldstate";

type Point = { x: number; y: number };

/** What the world holds of the trees at `tiles`: the value in `trees`, its `grow` and the stage. */
const treesAt = (chunks: World["chunks"], tiles: readonly Point[]) =>
  tiles.map(({ x, y }) => {
    const { key, index } = locate(x, y);
    const delta = chunks[key];
    return {
      tree: delta?.trees?.[index],
      grow: delta?.grow?.[index],
      stage: youngStage(delta, index),
    };
  });

describe("an owner reload while trees grow", () => {
  it("the recovery copy has both young trees with their own grow, and they are full after the ticks that were left", async () => {
    const r = await openTable(2, { side: 512 });
    const seat = r.head().players[r.idOf(0)] as Point;
    const rig = rigFrom(r.head(), r.world());

    const store = createSaveStore({ idb: new IDBFactory(), locks: null, storage: null });
    const opened = await store.open(saveGame, "w-trees", { steal: true });
    if (!opened.ok) throw new Error(opened.message);
    const { writer } = opened;
    const take = async (recovery: boolean) =>
      (await r.t.run(
        r.t.sessions[0]?.capture({
          pause: false,
          kind: "background",
          ended: false,
          ...(recovery && { recovery }),
        }) as Promise<RealtimeCapture<Head>>,
      )) as RealtimeCapture<Head>;
    const header = (revision: number) => ({
      worldId: "w-trees",
      name: "trees",
      createdAt: 1,
      savedAt: 2,
      revision,
    });

    // The full save is from before anything was planted: only the copy can know of the trees.
    const full = await writer.save((await take(false)).toEnvelope(header(writer.nextRevision())));
    expect(full.status).toBe("written");
    await writer.settled();
    const fullDayTick = r.head().dayTick;

    // Two saplings go into the ground by the real action, on the first open tiles near the seat.
    rig.give(0, "sapling", 2);
    const plant = (): Point => {
      const slot = invOf(rig.world, r.idOf(0)).findIndex((s) => s?.item === "sapling");
      for (let dy = -4; dy <= 4; dy++) {
        for (let dx = -4; dx <= 4; dx++) {
          const at = { x: Math.floor(seat.x) + dx, y: Math.floor(seat.y) + dy };
          if (plantProblem(rig.world, seat, bodiesOf(rig.head), at.x, at.y) !== null) continue;
          rig.act(0, { type: "plant", slot, ...at });
          return at;
        }
      }
      throw new Error("no open tile near the seat");
    };
    const first = plant();
    // Past half of its time: stage two when the second one goes in as a sprout.
    await r.t.ticks(GROW_TICKS / 2 + 100);
    const second = plant();
    await r.t.ticks(40);
    const tiles = [first, second];
    expect(treesAt(r.world().chunks, tiles).map((t) => t.stage)).toEqual([2, 1]);

    const copy = await take(true);
    const envelope = copy.toEnvelope(header(writer.currentRevision()));
    const written = await writer.saveRecovery(envelope);
    expect(written.status).toBe("written");
    // What the copy itself says, not what the live world says.
    const data = envelope.data as unknown as { head: Head; world: { chunks: World["chunks"] } };
    const [one, two] = treesAt(data.world.chunks, tiles);
    expect(one).toMatchObject({ tree: 2, stage: 2 });
    expect(two).toMatchObject({ tree: 2, stage: 1 });
    const left = [one?.grow as number, two?.grow as number];
    expect(left[0]).toBeLessThan(left[1] as number);

    /** The trees by tick of the day, to compare the loaded world with. */
    const seen = new Map<number, ReturnType<typeof treesAt>>();
    for (let i = 0; i < 700; i++) {
      await r.t.ticks(1);
      seen.set(r.head().dayTick, structuredClone(treesAt(r.world().chunks, tiles)));
    }
    // The first page went on: its time left is lower than the copy's.
    for (const [i, t] of treesAt(r.world().chunks, tiles).entries()) {
      expect(t.grow as number).toBeLessThan(left[i] as number);
    }

    // The page dies here; the next one loads the world.
    const load = async () => {
      const loaded = await store.load(saveGame, "w-trees");
      if (!loaded.ok) throw new Error(loaded.message);
      const head = structuredClone(loaded.state.head);
      delete head.waiting;
      const world = must(game.world).create({ config: {}, seed: 0, save: loaded.state.world });
      return rigFrom(head, world, { random: createRandom(1) });
    };
    const next = await load();
    // The copy was chosen, not the older full save: its tick and both trees, with the copy's `grow`.
    expect(next.head.dayTick).toBe(data.head.dayTick);
    expect(next.head.dayTick).toBeGreaterThan(fullDayTick);
    expect(treesAt(next.world.chunks, tiles)).toEqual([one, two]);

    // Running on to the last tick the first page lived gives the first page's trees. (Behind the
    // delayed port the copy's own tick may not be one that was looked at.)
    const then = Math.max(...seen.keys());
    expect(then - next.head.dayTick).toBeGreaterThan(600);
    next.run(then - next.head.dayTick);
    expect(next.head.dayTick).toBe(then);
    expect(treesAt(next.world.chunks, tiles)).toEqual(seen.get(then));

    // Both trees are full after exactly the ticks that were left: the first one, then the second.
    const later = await load();
    const [a, b] = left as [number, number];
    later.run(a - 1);
    expect(treesAt(later.world.chunks, tiles).map((t) => [t.tree, t.grow])).toEqual([
      [2, 1],
      [2, b - a + 1],
    ]);
    later.run(1);
    expect(treesAt(later.world.chunks, tiles).map((t) => [t.tree, t.grow])).toEqual([
      [1, undefined],
      [2, b - a],
    ]);
    later.run(b - a - 1);
    expect(treesAt(later.world.chunks, tiles).map((t) => t.tree)).toEqual([1, 2]);
    later.run(1);
    expect(treesAt(later.world.chunks, tiles).map((t) => [t.tree, t.grow])).toEqual([
      [1, undefined],
      [1, undefined],
    ]);
    writer.release();
  }, 120_000);
});
