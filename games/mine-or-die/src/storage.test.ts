/// <reference types="node" />
/**
 * Chests and mines by hand (d324 to d327): the same `machinePut` and `machineTake` as a machine's
 * slots, with their refusals, reach, two players at once, nothing lost or made, and saves of every
 * version that has one.
 */
import { readFileSync } from "node:fs";
import { createEnvelope, createRandom, GameError, loadSave } from "@games/game";
import { describe, expect, it } from "vitest";
import { slotDrop, slotTap, type UiState } from "./client/slots";
import { contentsOf } from "./contents";
import { game } from "./game";
import { GENERATOR_VERSION, pitCentre } from "./gen";
import { countItem } from "./inventory";
import type { ItemId, Slot } from "./items";
import { M } from "./messages";
import { captureOf, saveGame } from "./saves.fixtures";
import { createRig, type Rig, rigFrom } from "./testing";
import type { BuildingKind, Head, World } from "./types";
import { locate } from "./world";
import { invOf } from "./worldstate";

const C = pitCentre(128);
const X = C + 4;
const Y = C + 5;

function must<T>(v: T | undefined | null): T {
  if (v === undefined || v === null) throw new Error("missing");
  return v;
}

function setup(kind: BuildingKind, players = 1): Rig {
  const rig = createRig(players);
  rig.put(kind, X, Y, 0);
  for (let i = 0; i < players; i++) rig.place(i, X + 0.5 + i, Y + 3.5);
  return rig;
}

const inv = (rig: Rig, seat = 0): Slot[] => invOf(rig.world, rig.ids[seat] as string);
const have = (rig: Rig, item: ItemId, seat = 0): number => countItem(inv(rig, seat), item);
const chest = (rig: Rig): Slot[] => must(rig.chestAt(X, Y));
const inChest = (rig: Rig, item: ItemId): number => countItem(chest(rig), item);

const put = (rig: Rig, from: number, slot: number, seat = 0) =>
  rig.act(seat, {
    type: "machinePut",
    x: X,
    y: Y,
    from,
    item: must(inv(rig, seat)[from]).item,
    slot,
  });
const take = (rig: Rig, slot: number, seat = 0) =>
  rig.act(seat, { type: "machineTake", x: X, y: Y, slot });

describe("a chest by hand", () => {
  it("takes a stack in an empty slot and gives it back, not counted as an action", () => {
    const rig = setup("chest");
    rig.give(0, "stone", 12);
    put(rig, 0, 2);
    expect(chest(rig)).toEqual([null, null, { item: "stone", n: 12 }]);
    expect(have(rig, "stone")).toBe(0);
    take(rig, 2);
    expect(chest(rig)).toEqual([null, null, null]);
    expect(have(rig, "stone")).toBe(12);
    expect(must(rig.world.samples.cur.p0).act).toBe(0);
  });

  it("merges the same item up to a full stack and leaves the rest", () => {
    const rig = setup("chest");
    chest(rig)[0] = { item: "stone", n: 15 };
    rig.give(0, "stone", 9);
    put(rig, 0, 0);
    expect(chest(rig)[0]).toEqual({ item: "stone", n: 20 });
    expect(inv(rig)[0]).toEqual({ item: "stone", n: 4 });
    expect(() => put(rig, 0, 0)).toThrow(new GameError(M.slotFull));
  });

  it("swaps another item", () => {
    const rig = setup("chest");
    chest(rig)[0] = { item: "coal", n: 3 };
    rig.give(0, "stone", 9);
    put(rig, 0, 0);
    expect(chest(rig)[0]).toEqual({ item: "stone", n: 9 });
    expect(inv(rig)[0]).toEqual({ item: "coal", n: 3 });
  });

  it("takes what fits, and nothing into a full inventory", () => {
    const rig = setup("chest");
    chest(rig)[0] = { item: "stone", n: 10 };
    rig.give(0, "wood", 14 * 20);
    rig.give(0, "stone", 17);
    take(rig, 0);
    expect(chest(rig)[0]).toEqual({ item: "stone", n: 7 });
    expect(have(rig, "stone")).toBe(20);
    expect(() => take(rig, 0)).toThrow(new GameError(M.inventoryFull));
    expect(chest(rig)[0]).toEqual({ item: "stone", n: 7 });
  });

  it("refuses a slot it has not, an empty one, a changed source and a recipe", () => {
    const rig = setup("chest");
    rig.give(0, "stone", 1);
    expect(() => put(rig, 0, 3)).toThrow(new GameError(M.notASlot));
    expect(() => take(rig, 0)).toThrow(new GameError(M.nothingToTake));
    expect(() =>
      rig.act(0, { type: "machinePut", x: X, y: Y, from: 0, item: "coal", slot: 0 }),
    ).toThrow(new GameError(M.slotChanged));
    expect(() => rig.act(0, { type: "machineRecipe", x: X, y: Y, recipe: "gear" })).toThrow(
      new GameError(M.notAMachine),
    );
    expect(have(rig, "stone")).toBe(1);
  });

  it("refuses out of reach", () => {
    const rig = setup("chest");
    chest(rig)[0] = { item: "stone", n: 1 };
    rig.place(0, X + 9.5, Y + 0.5);
    expect(() => take(rig, 0)).toThrow(new GameError(M.tooFar));
  });

  it("two players on one chest: the second take finds it empty, a second put meets the first", () => {
    const rig = setup("chest", 2);
    chest(rig)[0] = { item: "stone", n: 5 };
    take(rig, 0, 0);
    expect(() => take(rig, 0, 1)).toThrow(new GameError(M.nothingToTake));
    rig.give(0, "coal", 2);
    rig.give(1, "wood", 4);
    put(rig, 1, 1, 0);
    put(rig, 0, 1, 1); // meant for an empty slot: it swaps, nothing is lost
    expect(chest(rig)[1]).toEqual({ item: "wood", n: 4 });
    expect(have(rig, "coal", 1)).toBe(2);
    expect(have(rig, "stone", 0)).toBe(5);
  });

  it("never loses or makes an item over a random run of two players", () => {
    const rig = setup("chest", 2);
    rig.give(0, "stone", 70);
    rig.give(0, "coal", 33);
    rig.give(1, "stone", 41);
    rig.give(1, "wood", 200);
    const total = (item: ItemId) => have(rig, item, 0) + have(rig, item, 1) + inChest(rig, item);
    const before = [total("stone"), total("coal"), total("wood")];
    const random = createRandom(7);
    for (let i = 0; i < 400; i++) {
      const seat = random.int(2);
      try {
        if (random.int(2) === 0) take(rig, random.int(3), seat);
        else put(rig, random.int(15), random.int(3), seat);
      } catch (error) {
        // A refusal, or `put` picked an empty slot: neither changes anything.
        if (!(error instanceof GameError) && !(error as Error).message.includes("missing")) {
          throw error;
        }
      }
    }
    expect([total("stone"), total("coal"), total("wood")]).toEqual(before);
  });
});

describe("a mine by hand", () => {
  const mine = (rig: Rig) => must(rig.mineAt(X, Y));

  it("gives the ore it holds, from any of its tiles, and takes nothing", () => {
    const rig = setup("mine");
    mine(rig).held = "iron-ore";
    rig.act(0, { type: "machineTake", x: X + 1, y: Y + 1, slot: 0 });
    expect(mine(rig).held).toBeNull();
    expect(have(rig, "iron-ore")).toBe(1);
    expect(() => take(rig, 0)).toThrow(new GameError(M.nothingToTake));
    expect(() => put(rig, 0, 0)).toThrow(new GameError(M.takeOnly));
    expect(have(rig, "iron-ore")).toBe(1);
  });

  it("keeps the ore when the inventory is full", () => {
    const rig = setup("mine");
    mine(rig).held = "iron-ore";
    rig.give(0, "wood", 15 * 20);
    expect(() => take(rig, 0)).toThrow(new GameError(M.inventoryFull));
    expect(mine(rig).held).toBe("iron-ore");
  });
});

describe("the other buildings", () => {
  it("a belt, a splitter and an arm have no panel", () => {
    for (const kind of ["belt", "splitter", "arm"] as const) {
      const rig = setup(kind);
      expect(() => take(rig, 0)).toThrow(new GameError(M.notAMachine));
    }
  });
});

describe("saves", () => {
  const rigOf = (envelope: unknown): Rig => {
    const result = loadSave(saveGame, envelope as never);
    if (!result.ok) throw new Error(`load failed: ${result.code}`);
    const head = structuredClone(result.state.head) as Head;
    delete head.waiting;
    const world = must(game.world).create({ config: {}, seed: 0, save: result.state.world });
    return rigFrom(head, world);
  };

  /** Stands by the first chest of the save, moves a stack out and back: the chest is as it was. */
  function handleAChest(rig: Rig): void {
    const found = Object.values((rig.world as World).chunks)
      .flatMap((delta) =>
        Object.entries(delta.b ?? {}).map(([index, b]) => ({ delta, index: Number(index), b })),
      )
      .find((e) => e.b.kind === "chest");
    const { b, delta, index } = must(found);
    rig.place(0, b.x + 0.5, b.y + 1.5);
    const slots = must(delta.chest?.[index]);
    slots[0] ??= { item: "stone", n: 2 };
    const held = contentsOf(delta, "chest", index);
    const mine = invOf(rig.world, rig.ids[0] as string);
    mine.fill(null);
    rig.act(0, { type: "machineTake", x: b.x, y: b.y, slot: 0 });
    rig.act(0, { type: "machinePut", x: b.x, y: b.y, from: 0, item: must(mine[0]).item, slot: 0 });
    expect(contentsOf(delta, "chest", index)).toEqual(held);
  }

  // step2.json is version 16, the d4 files are version 15 and 16, step3.json is version 17.
  it.each(["d4.json", "d4-at-limit.json", "step2.json", "step3.json", "step3b.json"])(
    "a chest of %s opens to hands",
    (file) => {
      const url = new URL(`../test/saves/${file}`, import.meta.url);
      const rig = rigOf(JSON.parse(readFileSync(url, "utf8")));
      if (file === "step3b.json") rig.put("chest", 60, 60, 0);
      handleAChest(rig);
    },
  );

  it("a world saved after a stack went in by hand loads with it", () => {
    const rig = setup("chest");
    rig.give(0, "motor", 6);
    put(rig, 0, 1);
    const envelope = createEnvelope(saveGame, {
      worldId: "00000000-0000-4000-8000-000000000018",
      name: "Chest",
      createdAt: 1_700_000_000_000,
      savedAt: 1_700_000_100_000,
      kind: "background",
      ended: false,
      revision: 1,
      generatorVersion: GENERATOR_VERSION,
      run: { rng: 1, tick: rig.tick, round: 1, acts: {} },
      state: captureOf(rig),
    });
    const back = rigOf(JSON.parse(JSON.stringify(envelope)));
    const { key, index } = locate(X, Y);
    expect(back.world.chunks[key]?.chest?.[index]).toEqual([null, { item: "motor", n: 6 }, null]);
  });
});

describe("tap and drag", () => {
  const items: Slot[] = [{ item: "stone", n: 4 }, ...Array<Slot>(14).fill(null)];
  const picked: UiState = { open: true, tab: "items", held: null, picked: 0 };
  const idle: UiState = { ...picked, picked: null };
  const chestView = {
    x: 3,
    y: 4,
    kind: "chest" as const,
    store: [{ item: "coal", n: 1 } as Slot, null, { item: "stone", n: 20 } as Slot],
  };
  const mineView = { x: 3, y: 4, kind: "mine" as const, store: [{ item: "coal", n: 1 } as Slot] };

  it("puts and takes by tap and by drag; a full slot and a mine refuse a put", () => {
    const putIn = { type: "machinePut", x: 3, y: 4, from: 0, item: "stone", slot: 1 };
    const takeOut = { type: "machineTake", x: 3, y: 4, slot: 0 };
    expect(slotTap(picked, 101, items, chestView).send).toEqual(putIn);
    expect(slotDrop(idle, 0, 101, items, chestView).send).toEqual(putIn);
    expect(slotTap(idle, 100, items, chestView).send).toEqual(takeOut);
    expect(slotDrop(idle, 100, 7, items, chestView).send).toEqual(takeOut);
    expect(slotTap(picked, 102, items, chestView).send).toBeUndefined();
    expect(slotTap(picked, 100, items, mineView).send).toBeUndefined();
    expect(slotDrop(idle, 0, 100, items, mineView).send).toBeUndefined();
    expect(slotTap(idle, 100, items, mineView).send).toEqual(takeOut);
  });
});
