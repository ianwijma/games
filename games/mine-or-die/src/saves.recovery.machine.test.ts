/**
 * An owner reload in the middle of a craft (3A) neither loses nor doubles an item: the recovery copy
 * (2C, decision 281) holds the machines whole, with their inputs, running craft, output and fuel.
 * The real worker in process (`openTable`), the real save hooks and the real save store on
 * fake-indexeddb, as in `saves.recovery.test.ts`.
 *
 *   chest x0 -> arm + 1 -> smelter + 2 (2 x 2) -> arm + 4 -> crafter II + 5 (3 x 3) -> arm + 8 -> chest + 9
 */
import "fake-indexeddb/auto";
import { createRandom } from "@games/game";
import type { RealtimeCapture } from "@games/realtime";
import { IDBFactory } from "fake-indexeddb";
import { describe, expect, it } from "vitest";
import { createSaveStore } from "../../../packages/react/src/save-store";
import { must, openTable } from "./area/harness";
import { game } from "./game";
import { saveGame } from "./saves.fixtures";
import { type Rig, rigFrom } from "./testing";
import { SMELTER_COAL_TICKS } from "./tuning";
import type { Head } from "./types";
import { isPit } from "./world";

const ORE = 20;
const COAL = 5;
/** A craft of iron plate in a smelter: 96 ticks (spec 3A, "Recipes"). */
const PLATE_TICKS = 96;

interface Line {
  x0: number;
  y: number;
}

/** Every record of the line, as data. */
const line = (rig: Rig, { x0, y }: Line) =>
  structuredClone({
    from: rig.chestAt(x0, y),
    arms: [1, 4, 8].map((d) => rig.armAt(x0 + d, y)),
    smelter: must(rig.machineAt(x0 + 2, y)),
    crafter: must(rig.machineAt(x0 + 5, y)),
    to: rig.chestAt(x0 + 9, y),
  });

/**
 * The iron and the coal in the line. One ore makes one plate and one plate one gear, so the iron is
 * the count of all three, and of each craft in progress, whose input has left its slot. The coal is
 * what is left plus what burned: 96 ticks for each plate made, and `t` into the next one.
 */
function count(state: ReturnType<typeof line>): { iron: number; coal: number } {
  let iron = 0;
  let coal = 0;
  let gears = 0;
  let plates = 0;
  const add = (item: string | undefined, n: number): void => {
    if (item === "coal") coal += n;
    else if (item === "iron-ore" || item === "iron-plate" || item === "gear") iron += n;
    else if (item) throw new Error(`unexpected ${item}`);
    if (item === "gear") gears += n;
    if (item === "iron-plate") plates += n;
  };
  for (const s of [...(state.from ?? []), ...(state.to ?? [])]) if (s) add(s.item, s.n);
  for (const a of state.arms) add(a?.i, 1);
  const { smelter, crafter } = state;
  add("iron-ore", (smelter.in[0] ?? 0) + (smelter.w ?? 0));
  add("iron-plate", smelter.out + (crafter.in[0] ?? 0) + (crafter.w ?? 0));
  add("gear", crafter.out);
  add("coal", smelter.f ?? 0);
  const burned = (plates + gears) * PLATE_TICKS + smelter.t + (smelter.b ?? 0);
  expect(burned % SMELTER_COAL_TICKS).toBe(0);
  return { iron, coal: coal + burned / SMELTER_COAL_TICKS };
}

describe("an owner reload mid-craft", () => {
  it("the recovery copy has the machines whole, and the world goes on from it as if nothing happened", async () => {
    const r = await openTable(2, { side: 512 });
    const seat = r.head().players[r.idOf(0)] as { x: number; y: number };
    const at: Line = { x0: Math.floor(seat.x / 16) * 16, y: Math.floor(seat.y) + 2 };
    const { x0, y } = at;
    const rig = rigFrom(r.head(), r.world());
    for (let d = 0; d < 10; d++) {
      for (let e = 0; e < 3; e++) expect(isPit(rig.world, x0 + d, y + e)).toBe(false);
    }

    const store = createSaveStore({ idb: new IDBFactory(), locks: null, storage: null });
    const opened = await store.open(saveGame, "w-machines", { steal: true });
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
      worldId: "w-machines",
      name: "machines",
      createdAt: 1,
      savedAt: 2,
      revision,
    });

    // The full save is from before the line stood: only the copy can know of it.
    const full = await writer.save((await take(false)).toEnvelope(header(writer.nextRevision())));
    expect(full.status).toBe("written");
    await writer.settled();

    rig.put("chest", x0, y, 0);
    rig.put("arm", x0 + 1, y, 0);
    rig.put("smelter", x0 + 2, y, 0);
    rig.put("arm", x0 + 4, y, 0);
    rig.put("crafter-2", x0 + 5, y, 0);
    rig.put("arm", x0 + 8, y, 0);
    rig.put("chest", x0 + 9, y, 0);
    const source = must(rig.chestAt(x0, y));
    source[0] = { item: "iron-ore", n: ORE };
    source[1] = { item: "coal", n: COAL };
    Object.assign(must(rig.machineAt(x0 + 2, y)), { r: "iron-plate", in: [0] });
    Object.assign(must(rig.machineAt(x0 + 5, y)), { r: "gear", in: [0] });

    /** The line by tick of the day, to compare the loaded world with. */
    const seen = new Map<number, ReturnType<typeof line>>();
    const step = async (): Promise<ReturnType<typeof line>> => {
      await r.t.ticks(1);
      const now = line(rig, at);
      seen.set(r.head().dayTick, now);
      return now;
    };
    // Both machines early in a craft (96 and 20 ticks), so they still are when the copy is taken a
    // few ticks later; an arm carrying, coal in the slot.
    let now = await step();
    const busy = () =>
      now.smelter.w === 1 &&
      now.smelter.t > 10 &&
      now.smelter.t < 80 &&
      now.crafter.w === 1 &&
      now.crafter.t > 2 &&
      now.crafter.t < 10 &&
      (now.smelter.f ?? 0) > 0 &&
      now.arms.some((a) => a?.i !== undefined);
    for (let i = 0; i < 2_000 && !busy(); i++) now = await step();
    expect(busy()).toBe(true);
    const copy = await take(true);
    const written = await writer.saveRecovery(copy.toEnvelope(header(writer.currentRevision())));
    expect(written.status).toBe("written");
    for (let i = 0; i < 700; i++) await step();

    // The page dies here; the next one loads the world.
    const loaded = await store.load(saveGame, "w-machines");
    if (!loaded.ok) throw new Error(loaded.message);
    const head = structuredClone(loaded.state.head);
    delete head.waiting;
    const world = must(game.world).create({ config: {}, seed: 0, save: loaded.state.world });
    const next = rigFrom(head, world, { random: createRandom(1) });
    const back = line(next, at);

    // Both crafts are still running, and every item is there once.
    expect(back.smelter.w).toBe(1);
    expect(back.crafter.w).toBe(1);
    expect(count(back)).toEqual({ iron: ORE, coal: COAL });
    // At the last tick the first page lived it is what that page's world was: nothing lost, doubled
    // or done again. (Behind the delayed port the copy's own tick may not be one that was looked at.)
    const then = Math.max(...seen.keys());
    expect(then - head.dayTick).toBeGreaterThan(600);
    next.run(then - head.dayTick);
    expect(next.head.dayTick).toBe(then);
    expect(line(next, at)).toEqual(must(seen.get(then)));
    expect(count(line(next, at))).toEqual({ iron: ORE, coal: COAL });
    writer.release();
  }, 60_000);
});
