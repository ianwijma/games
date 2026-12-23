/// <reference types="node" />
/**
 * Saves with machines and price modes (spec 3A, "Saves and versions"): the step 3 fixture is what
 * `buildStep3` makes, a save in the middle of a craft, an arm's swing and a demand recovery gives the
 * same run as no save, the older fixtures load and sell the new items, and bad machine records are
 * refused.
 */
import { readFileSync } from "node:fs";
import { createEnvelope, createRandom, loadSave } from "@games/game";
import type { WorldSave } from "@games/realtime";
import { describe, expect, it } from "vitest";
import { game } from "./game";
import { GENERATOR_VERSION, pitCentre } from "./gen";
import { countItem } from "./inventory";
import type { ItemId } from "./items";
import { saves } from "./saves";
import {
  buildStep3,
  buildTools,
  captureOf,
  finishDay,
  STEP3B_TREES,
  saveGame,
  step3Rig,
} from "./saves.fixtures";
import { createRig, type Rig, rigFrom } from "./testing";
import type { ChunkDelta, Head, WorldData } from "./types";
import { locate, youngStage } from "./world";
import { invOf } from "./worldstate";

const dir = new URL("../test/saves/", import.meta.url);
// biome-ignore lint/suspicious/noExplicitAny: the tests edit plain JSON by hand
type Doc = any;
const fixture = (file: string): Doc => JSON.parse(readFileSync(new URL(file, dir), "utf8"));
const json = <T>(v: T): T => JSON.parse(JSON.stringify(v));

function must<T>(v: T | undefined | null): T {
  if (v === undefined || v === null) throw new Error("missing");
  return v;
}

/** A loaded save as a rig that can run on (the waiting slip is down). */
function rigOfSave(loaded: WorldSave<Head>): Rig {
  const head = structuredClone(loaded.head);
  delete head.waiting;
  const world = must(game.world).create({ config: {}, seed: 0, save: loaded.world });
  return rigFrom(head, world, { random: createRandom(head.seed + 1) });
}

function loaded(envelope: Doc): WorldSave<Head> {
  const result = loadSave(saveGame, envelope);
  if (!result.ok) throw new Error(`load failed: ${result.code}`);
  return result.state;
}

describe("the step 3 fixture", () => {
  it("is what buildStep3 makes", () => {
    // Version 18 changed nothing in a save that has no young tree: the same world, only the number.
    expect({ ...json(buildStep3()), gameVersion: 17 }).toEqual(fixture("step3.json"));
  });

  it("is a version 17 save with a smelter and a crafter mid-craft, an arm mid-swing and demand mid-recovery", () => {
    const e = fixture("step3.json");
    expect(e.gameVersion).toBe(17);
    const state = loaded(e);
    const world = state.world as unknown as WorldData;
    const delta = must(world.chunks["4,3"]);
    expect(Object.values(must(delta.machine)).every((m) => m.w === 1)).toBe(true);
    expect(Object.values(must(delta.arm)).some((a) => a.p === 1)).toBe(true);
    expect(state.head.settings.priceMode).toBe("demand");
    expect(world.market).toEqual({ sold: { "copper-ore": 2 }, stage: { stone: 1 } });
    // stone is in stage 1 of its recovery: floor((100 x 4 + 3) / 6) = 67
    expect(state.head.prices.stone).toBe(67);
  });
});

describe("the step 3b fixture", () => {
  const { grown, cut, stageTwo, stageOne } = STEP3B_TREES;
  const at = (t: { x: number; y: number }) => locate(t.x, t.y);

  it("is a version 18 save with a young tree in each stage, a grown one, a cut one and both tools", () => {
    const e = fixture("step3b.json");
    expect(e.gameVersion).toBe(18);
    const state = loaded(e);
    const world = state.world as unknown as WorldData;
    const delta = must(world.chunks[at(grown).key]);
    expect(delta.trees?.[at(grown).index]).toBe(1);
    expect(delta.trees?.[at(cut).index]).toBe(0);
    expect(delta.trees?.[at(stageTwo).index]).toBe(2);
    expect(delta.trees?.[at(stageOne).index]).toBe(2);
    // `grow` comes through the load as it was written
    expect(delta.grow).toEqual({ [at(stageTwo).index]: 2550, [at(stageOne).index]: 5350 });
    expect(youngStage(delta, at(stageTwo).index)).toBe(2);
    expect(youngStage(delta, at(stageOne).index)).toBe(1);
    // 18 to 19: the tools in the slots are upgrades now, and their slots are free
    expect(state.head.players.p0).toMatchObject({ axe: true, pickaxe: true });
    const before = must(e.data.world.inv.p0 as ({ item: string } | null)[]);
    const items = must(world.inv.p0);
    for (const [i, slot] of before.entries()) {
      const tool = slot?.item === "axe" || slot?.item === "pickaxe";
      expect(items[i], `slot ${i}`).toEqual(tool ? null : slot);
    }
  });

  it("goes on for a minute: the young trees grow, the stage-two one is full first", () => {
    const rig = rigOfSave(loaded(fixture("step3b.json")));
    const delta = (): ChunkDelta => must(rig.world.chunks[at(grown).key]);
    rig.run(1800);
    expect(delta().grow?.[at(stageTwo).index]).toBe(750);
    expect(delta().grow?.[at(stageOne).index]).toBe(3550);
    rig.run(750);
    expect(delta().trees?.[at(stageTwo).index]).toBe(1);
    expect(delta().grow?.[at(stageTwo).index]).toBeUndefined();
    expect(delta().trees?.[at(stageOne).index]).toBe(2);
  });
});

describe("the tools fixture", () => {
  it("is what buildTools makes", () => {
    expect(json(buildTools())).toEqual(fixture("tools.json"));
  });

  it("loads with the upgrades, the character's too, and the queued pickaxe gets made", () => {
    const e = fixture("tools.json");
    expect(e.gameVersion).toBe(game.version);
    const state = loaded(e);
    expect(state.head.players.p0).toMatchObject({ axe: true });
    expect(state.head.players.p0?.pickaxe).toBeUndefined();
    expect(state.head.characters.c2).toMatchObject({ pickaxe: true });
    const world = state.world as unknown as WorldData;
    expect(must(world.inv.p0).filter((s) => s?.item === "axe")).toHaveLength(1);
    const rig = rigOfSave(state);
    rig.run(60);
    expect(rig.head.players.p0?.pickaxe).toBe(true);
    expect(rig.chestAt(77, 71)?.[0]).toEqual({ item: "axe", n: 1 });
  });

  it("refuses an upgrade that is anything but true", () => {
    for (const bad of [false, 1, "yes", null]) {
      const e = fixture("tools.json");
      e.data.head.players.p0.axe = bad;
      expect(loadSave(saveGame, e).ok, `${bad}`).toBe(false);
    }
  });
});

describe("18 to 19: tools become upgrades", () => {
  /** The step 3b save with Bo's bag and queue replaced, brought to version 19. */
  function migrated(inv: unknown[], craft: unknown[] = []) {
    const e = fixture("step3b.json");
    e.data.world.inv.p0 = [...inv, ...Array(15 - inv.length).fill(null)];
    e.data.head.players.p0.craft = craft;
    const state = loaded(e);
    const world = state.world as unknown as WorldData;
    return { p: must(state.head.players.p0), inv: must(world.inv.p0) };
  }
  const axe = { item: "axe", n: 1 };
  const full = Array.from({ length: 12 }, () => ({ item: "stone", n: 20 }));

  it("a spare gives back its ingredients, also in a full pack: two slots come free", () => {
    const room = migrated([axe, axe]);
    expect(room.p.axe).toBe(true);
    expect(room.inv.slice(0, 2)).toEqual([
      { item: "plank", n: 2 },
      { item: "iron-plate", n: 1 },
    ]);
    const tight = migrated([axe, ...full, axe, axe]);
    expect(countItem(tight.inv, "axe")).toBe(0);
    expect(countItem(tight.inv, "plank")).toBe(4);
    expect(countItem(tight.inv, "iron-plate")).toBe(2);
    expect(countItem(tight.inv, "stone")).toBe(240);
  });

  it("a queued tool that is owned gives its ingredients back; queued twice, one stays", () => {
    const owned = migrated([axe], [{ recipe: "axe", n: 3, left: 5, held: [6, 3] }]);
    expect(owned.p.craft).toEqual([]);
    expect(countItem(owned.inv, "plank")).toBe(6);
    expect(countItem(owned.inv, "iron-plate")).toBe(3);
    const lacking = migrated([], [{ recipe: "axe", n: 3, left: 5, held: [6, 3] }]);
    expect(lacking.p.axe).toBeUndefined();
    expect(lacking.p.craft).toEqual([{ recipe: "axe", n: 1, left: 5, held: [2, 1] }]);
    expect(countItem(lacking.inv, "plank")).toBe(4);
  });

  it("a queue whose ingredients do not fit keeps them and makes spares", () => {
    const stuck = migrated(
      [axe, ...full, { item: "gear", n: 20 }, { item: "gear", n: 20 }],
      [{ recipe: "axe", n: 9, left: 5, held: [18, 9] }],
    );
    expect(stuck.p.craft).toMatchObject([{ recipe: "axe", n: 9, held: [18, 9] }]);
  });
});

describe("a queued tool and a full bag lose nothing", () => {
  const stone = { item: "stone", n: 20 };
  const full = Array.from({ length: 15 }, () => stone);
  const queued = (tool: "axe" | "pickaxe", left: number, n = 1) => {
    const plates = tool === "axe" ? 1 : 2;
    return { recipe: tool, n, left, held: [2 * n, plates * n] };
  };

  /** The step 3b save (version 18) with Bo's bag and queue replaced, loaded. */
  function opened(bag: unknown[], craft: unknown[]) {
    const e = fixture("step3b.json");
    e.data.world.inv.p0 = [...bag, ...Array(15 - bag.length).fill(null)];
    e.data.head.players.p0.craft = craft;
    return loaded(e);
  }
  /** Then Continue: the world's characters are taken up again in a new room. */
  function continued(state: WorldSave<Head>) {
    const out = must(
      saves.rejoin?.(state, structuredClone(state.head), {
        gameVersion: game.version,
        generatorVersion: GENERATOR_VERSION,
        mode: "continue",
        owner: "p0",
      }),
    ).state;
    const world = out.world as unknown as WorldData;
    return { p: must(out.head.players.p0), inv: must(world.inv.p0) };
  }

  it("a finished axe or pickaxe that waited for room is the upgrade on load", () => {
    for (const tool of ["axe", "pickaxe"] as const) {
      const state = opened(full, [queued(tool, 0)]);
      expect(state.head.players.p0?.[tool], tool).toBe(true);
      expect(state.head.players.p0?.craft).toEqual([]);
      const after = continued(state);
      expect(after.p[tool]).toBe(true);
      expect(after.inv).toEqual(full);
    }
  });

  it("a tool still queued becomes the upgrade when its ingredients do not fit", () => {
    const after = continued(opened(full, [queued("axe", 5), queued("pickaxe", 10)]));
    expect(after.p).toMatchObject({ axe: true, pickaxe: true });
    expect(after.inv).toEqual(full);
  });

  it("a tool still queued gives its ingredients back when they fit, and no upgrade", () => {
    const after = continued(opened([], [queued("axe", 5)]));
    expect(after.p.axe).toBeUndefined();
    expect(countItem(after.inv, "plank")).toBe(2);
    expect(countItem(after.inv, "iron-plate")).toBe(1);
  });

  it("a second tool of a queue is never both: one upgrade, the rest stays ingredients", () => {
    // one free slot: an owned axe's spare goes in it
    const after = continued(opened(full.slice(1), [queued("axe", 0, 2)]));
    expect(after.p.axe).toBe(true);
    expect(countItem(after.inv, "axe")).toBe(1);
    expect(countItem(after.inv, "plank") + countItem(after.inv, "iron-plate")).toBe(0);
  });
});

describe("the load checks of a young tree", () => {
  const { stageTwo, stageOne, grown } = STEP3B_TREES;
  const chunk = (e: Doc) => e.data.world.chunks[locate(stageTwo.x, stageTwo.y).key];
  const index = (t: { x: number; y: number }) => String(locate(t.x, t.y).index);
  /** The fixture with one change, tried by the load. */
  const loads = (change: (e: Doc) => void): boolean => {
    const e = fixture("step3b.json");
    change(e);
    return loadSave(saveGame, e).ok;
  };

  it("takes the fixture as it is", () => {
    expect(loads(() => {})).toBe(true);
  });

  it("refuses a tree value of 3 (only a page's copy has it) or any other", () => {
    for (const v of [3, 4, -1, 1.5, "2", null]) {
      expect(
        loads((e) => (chunk(e).trees[index(stageOne)] = v)),
        `${v}`,
      ).toBe(false);
    }
  });

  it("refuses a time that is not a whole number from 1 to 1,000,000", () => {
    for (const v of [0, -5, 1_000_001, 12.5, "100", null]) {
      expect(
        loads((e) => (chunk(e).grow[index(stageOne)] = v)),
        `${v}`,
      ).toBe(false);
    }
    expect(loads((e) => (chunk(e).grow[index(stageOne)] = 1))).toBe(true);
    expect(loads((e) => (chunk(e).grow[index(stageOne)] = 1_000_000))).toBe(true);
  });

  it("refuses a young tree without its time, and a time without a young tree", () => {
    expect(loads((e) => delete chunk(e).grow[index(stageOne)])).toBe(false);
    expect(loads((e) => (chunk(e).grow[index(grown)] = 100))).toBe(false); // a full tree
    expect(loads((e) => (chunk(e).grow[String(index({ x: 1, y: 1 }))] = 100))).toBe(false); // none
    expect(loads((e) => (chunk(e).trees[index(grown)] = 2))).toBe(false); // young, no time
  });

  it("refuses a young tree on the origin tile of a building", () => {
    /** A chest on the tile of the sprout; `young` keeps the sprout, else the tile is a stump. */
    const chestOnIt = (young: boolean) => (e: Doc) => {
      const at = index(stageOne);
      const c = chunk(e);
      c.b = { [at]: { id: 1, kind: "chest", x: stageOne.x, y: stageOne.y, rot: 0, by: "p0" } };
      c.chest = { [at]: [null, null, null] };
      e.data.world.nextId = 2;
      if (!young) {
        c.trees[at] = 0;
        delete c.grow[at];
      }
    };
    expect(loads(chestOnIt(false))).toBe(true); // the same chest on a stump is a fine save
    expect(loads(chestOnIt(true))).toBe(false);
  });

  it("takes the time as the 3A save wrote it: a version 17 save has none", () => {
    const e = fixture("step3.json");
    expect(e.gameVersion).toBe(17);
    expect(JSON.stringify(e)).not.toContain('"grow"');
    expect(loadSave(saveGame, e).ok).toBe(true);
  });
});

describe("a save in the middle of everything gives the same run as no save", () => {
  it("the chain, the arms and the demand market go on exactly as they would have", () => {
    const control = step3Rig();
    const copy = rigOfSave(loaded(json(buildStep3())));
    for (const rig of [control, copy]) rig.run(2500);
    expect(json(captureOf(copy).world)).toEqual(json(captureOf(control).world));
    expect(copy.head.dayTick).toBe(control.head.dayTick);
    // 2500 ticks: both made gears, and the same number
    const gears = (rig: Rig): number =>
      rig.chestAt(79, 60)?.reduce((n, s) => n + (s?.n ?? 0), 0) ?? 0;
    expect(gears(control)).toBeGreaterThan(0);
    expect(gears(copy)).toBe(gears(control));
    // into the next day: the market moves the same way
    for (const rig of [control, copy]) {
      finishDay(rig);
      finishDay(rig);
    }
    expect(copy.head.prices).toEqual(control.head.prices);
    expect(copy.world.market).toEqual(control.world.market);
  });
});

describe("older fixtures", () => {
  /** Puts the player at the pit and sells one of an item; returns the money earned. */
  function sellOne(rig: Rig, item: ItemId): number {
    const seat = 0;
    const id = rig.ids[seat] as string;
    rig.place(seat, pitCentre(128) + 0.5, pitCentre(128) - 1.5);
    const before = rig.head.money;
    invOf(rig.world, id).fill(null);
    rig.give(seat, item, 1);
    rig.act(seat, { type: "sell", slot: 0 });
    return rig.head.money - before;
  }

  for (const file of ["step2.json", "d4.json", "d4-at-limit.json"]) {
    it(`${file}: becomes a fixed-price world that sells a motor for 4000`, () => {
      const e = fixture(file);
      const rig = rigOfSave(loaded(e));
      expect(rig.head.settings.priceMode).toBe("fixed");
      expect(rig.world.market).toEqual({ sold: {}, stage: {} });
      // the whole fixed list, not only the eight old items
      expect(Object.keys(rig.head.prices)).toHaveLength(14);
      expect(rig.head.prices["machine-kit"]).toBe(12000);
      expect(sellOne(rig, "motor")).toBe(4000);
      expect(sellOne(rig, "copper-plate")).toBe(400);
      expect(sellOne(rig, "wire")).toBe(1000);
      expect(rig.world.market.sold).toEqual({ motor: 1, "copper-plate": 1, wire: 1 });
      rig.run(60);
    });
  }

  it("migrate 16 to 17 leaves the input alone and fills in the mode, the list and the market", () => {
    const old = fixture("step2.json");
    const data = json(old.data);
    const out = saves.migrate(data, 16) as Doc;
    expect(data).toEqual(old.data);
    expect(out.head.settings.priceMode).toBe("fixed");
    expect(Object.keys(out.head.prices)).toHaveLength(14);
    expect(out.world.market).toEqual({ sold: {}, stage: {} });
  });
});

describe("a demand world", () => {
  it("goes from the lobby config through save and load with its mode, prices and market", () => {
    const rig = createRig(1, { seed: 77, config: { dayMinutes: 10, priceMode: "demand" } });
    rig.place(0, pitCentre(128) + 0.5, pitCentre(128) - 1.5);
    rig.give(0, "stone", 5);
    rig.act(0, { type: "sell", slot: 0 });
    finishDay(rig);
    const back = loaded(
      json(
        createEnvelope(saveGame, {
          worldId: "00000000-0000-4000-8000-000000000099",
          name: "Demand",
          createdAt: 1_700_000_000_000,
          savedAt: 1_700_000_100_000,
          kind: "background",
          ended: false,
          revision: 1,
          generatorVersion: GENERATOR_VERSION,
          run: { rng: 1, tick: rig.tick, round: 1, acts: {} },
          state: captureOf(rig),
        }),
      ),
    );
    expect(back.head.settings.priceMode).toBe("demand");
    expect(back.head.prices.stone).toBe(50);
    expect((back.world as unknown as WorldData).market.stage).toEqual({ stone: 0 });
    // Continue in a new room keeps the mode too
    const current = json(rig.head);
    const out = must(
      saves.rejoin?.(back, current, { gameVersion: game.version, mode: "continue" } as never),
    );
    expect(out.state.head.settings.priceMode).toBe("demand");
    // and the rig that loaded goes on through the recovery as the one that never saved
    const copy = rigOfSave(back);
    for (const r of [rig, copy]) {
      finishDay(r);
      finishDay(r);
    }
    expect(copy.head.prices.stone).toBe(83); // stage 2: floor((100 x 5 + 3) / 6)
    expect(copy.head.prices).toEqual(rig.head.prices);
  });

  it("a new world made from the config has the mode in its head", () => {
    const head = game.setup({
      players: [{ id: "a", name: "a" }],
      config: { priceMode: "demand" },
      random: createRandom(3),
      round: 1,
    });
    expect(head.settings.priceMode).toBe("demand");
  });
});

describe("bad machine and market records are refused", () => {
  /** The fixture with one edit applied, loaded; true when it loads. */
  function loads(edit: (e: Doc) => void): boolean {
    const e = fixture("step3.json");
    edit(e);
    return loadSave(saveGame, e).ok;
  }
  const smelter = (e: Doc) => e.data.world.chunks["4,3"].machine["200"];
  const crafter = (e: Doc) => e.data.world.chunks["4,3"].machine["203"];

  it("the untouched fixture loads", () => {
    expect(loads(() => {})).toBe(true);
  });

  it("an unknown recipe, or one the kind does not make", () => {
    expect(loads((e) => (smelter(e).r = "plank"))).toBe(false); // a crafter's recipe
    expect(loads((e) => (smelter(e).r = "nothing"))).toBe(false);
    expect(loads((e) => (crafter(e).r = "iron-plate"))).toBe(false); // a smelter's recipe
    expect(loads((e) => (crafter(e).r = "machine-kit"))).toBe(false); // three inputs in a crafter II
    expect(loads((e) => (smelter(e).r = "brick"))).toBe(true); // brick has one input: fits
  });

  it("the wrong number of inputs", () => {
    expect(loads((e) => (smelter(e).in = [1, 1]))).toBe(false);
    expect(loads((e) => (smelter(e).in = []))).toBe(false);
    expect(loads((e) => (crafter(e).in = [0, 0]))).toBe(false);
    expect(
      loads((e) => {
        delete crafter(e).r;
      }),
    ).toBe(false); // no recipe but slots, a craft and time
  });

  it("counts out of range", () => {
    expect(loads((e) => (smelter(e).in = [21]))).toBe(false);
    expect(loads((e) => (smelter(e).in = [-1]))).toBe(false);
    expect(loads((e) => (smelter(e).in = [1.5]))).toBe(false);
    expect(loads((e) => (smelter(e).out = 21))).toBe(false);
    expect(loads((e) => (smelter(e).f = 21))).toBe(false);
    expect(loads((e) => (smelter(e).b = 1333))).toBe(false); // a coal burns 1332 ticks
    expect(loads((e) => (smelter(e).b = 1332))).toBe(true);
  });

  it("a running craft whose output has no room", () => {
    // A craft makes 1 plate (or gear) and a slot holds 20: a running craft needs out <= 19.
    expect(loads((e) => (smelter(e).out = 19))).toBe(true);
    expect(loads((e) => (smelter(e).out = 20))).toBe(false);
    expect(loads((e) => (crafter(e).out = 20))).toBe(false);
    // Standing still (no craft running), a full output slot is a valid, waiting machine.
    expect(
      loads((e) => {
        delete smelter(e).w;
        smelter(e).t = 0;
        smelter(e).out = 20;
      }),
    ).toBe(true);
  });

  it("a craft clock that cannot be", () => {
    expect(loads((e) => (smelter(e).t = 96))).toBe(false); // a smelter craft is 96 ticks: t is below it
    expect(loads((e) => (smelter(e).t = 95))).toBe(true);
    expect(loads((e) => (crafter(e).t = 20))).toBe(false); // a crafter II gear is 20 ticks
    expect(
      loads((e) => {
        delete smelter(e).w; // time without a craft
      }),
    ).toBe(false);
    expect(loads((e) => (smelter(e).w = 2))).toBe(false);
  });

  it("output and a craft with no recipe, fuel on a crafter", () => {
    expect(
      loads((e) => {
        const m = e.data.world.chunks["4,3"].machine;
        m["203"] = { in: [], out: 1, t: 0 };
      }),
    ).toBe(false);
    expect(
      loads((e) => {
        const m = e.data.world.chunks["4,3"].machine;
        m["203"] = { in: [], out: 0, t: 0, w: 1 };
      }),
    ).toBe(false);
    expect(loads((e) => (crafter(e).f = 1))).toBe(false);
    expect(loads((e) => (crafter(e).b = 1))).toBe(false);
  });

  it("a machine with no building, a building with no record", () => {
    expect(
      loads((e) => {
        delete e.data.world.chunks["4,3"].machine["203"];
      }),
    ).toBe(false);
    expect(
      loads((e) => {
        e.data.world.chunks["4,3"].machine["205"] = { in: [], out: 0, t: 0 };
      }),
    ).toBe(false);
  });

  it("a bad market or price mode", () => {
    const market = (e: Doc) => e.data.world.market;
    expect(loads((e) => (market(e).stage.sapling = 1))).toBe(false); // no price, no stage
    expect(loads((e) => (market(e).stage.stone = 3))).toBe(false); // 3 is "absent"
    expect(loads((e) => (market(e).stage.stone = -1))).toBe(false);
    expect(loads((e) => (market(e).sold.sapling = 1))).toBe(false);
    expect(loads((e) => (market(e).sold["copper-ore"] = -1))).toBe(false);
    expect(loads((e) => (market(e).sold.stone = 1.5))).toBe(false);
    expect(
      loads((e) => {
        delete e.data.world.market;
      }),
    ).toBe(false);
    expect(loads((e) => (e.data.head.settings.priceMode = "cheap"))).toBe(false);
    expect(
      loads((e) => {
        delete e.data.head.settings.priceMode;
      }),
    ).toBe(false);
  });
});
