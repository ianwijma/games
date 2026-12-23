/**
 * Audit of what the board draws and labels from the area (2C review): the real rules run, a chunk
 * is encoded and sent over the real wire (JSON, pieces) into a seat's cache, the pictures are read
 * out of the cache as the board does (`readChunkPictures`), and the renderer is asked what it draws.
 * Each test is one thing 1A to 1C draws, on the owner's page (seat 0) and a guest's (seat 1).
 */
import { describe, expect, it } from "vitest";
import { encodeContent } from "../area/chunk";
import { armsOf, cacheView, chestsFullOf } from "../area/guest";
import { link, rigOf as rigOfSide, SMALL_SIDE } from "../area/link";
import { type Json, pieceBytes } from "../area/wire";
import { ARM_FRAMES } from "../art/arm";
import type { Sprite, Sprites } from "../art/sprites";
import { pitCentre } from "../gen";
import { ITEM_IDS, type ItemId } from "../items";
import type { Rig } from "../testing";
import { TICK_RATE, TUNING } from "../tuning";
import type { Building, BuildingKind, MachineState } from "../types";
import { buildingAt, deltaOf, locate } from "../world";
import { BeltRuns } from "./beltruns";
import { caretsOf } from "./carets";
import { type PictureMaps, readChunkPictures } from "./pictures";
import { createRenderer, type Extras, NO_EXTRAS, type ScenePlayer } from "./render";
import { createTileReader } from "./terrain";

/** A small map: the overview of a 512 map cost about 0.6 s in every test (see `SMALL_SIDE`). */
const rigOf = (players: number, side = SMALL_SIDE): Rig => rigOfSide(players, side);

const C = pitCentre(SMALL_SIDE);
const X = C + 5;
const Y = C + 6;
const SEATS = [0, 1] as const;

interface Frame {
  calls: { name: string; args: unknown[] }[];
  texts: string[];
}

/** What the renderer draws of a seat's cache, with the arms' clock at `tick`. */
function frameOf(
  rig: Rig,
  l: ReturnType<typeof link>,
  tick: number,
  rate = 1,
  at: { x: number; y: number } = { x: X, y: Y },
  players: ScenePlayer[] = [],
): Frame {
  const pics: PictureMaps = {
    mines: new Map(),
    ores: new Map(),
    chests: new Map(),
    arms: new Map(),
    machines: new Map(),
  };
  for (const key of l.cache.chunks.keys()) readChunkPictures(l.cache, key, pics);
  const world = cacheView(l.cache, rig.head.seed, rig.head.settings);
  const calls: Frame["calls"] = [];
  const texts: string[] = [];
  const made = new Map<string, Sprite>();
  const fake = new Proxy({} as Sprites, {
    get: (_t, name) => {
      const n = String(name);
      return (...args: unknown[]) => {
        calls.push({ name: n, args });
        const key = `${n}:${args.join(":")}`;
        let s = made.get(key);
        if (!s) {
          s = {
            canvas: {} as HTMLCanvasElement,
            w: 10,
            h: 10,
            ax: 0,
            ay: 0,
            scale: 1,
            solid: () => false,
          } as Sprite;
          made.set(key, s);
        }
        return s;
      };
    },
  });
  const ctx = new Proxy(
    {},
    {
      get: (_t, name) => {
        if (name === "fillText") return (text: string) => texts.push(text);
        if (name === "measureText") return () => ({ width: 10 });
        return () => undefined;
      },
      set: () => true,
    },
  );
  const canvas = { getContext: () => ctx } as unknown as HTMLCanvasElement;
  const extras: Extras = {
    ...NO_EXTRAS,
    pictures: { ...pics, belts: new BeltRuns() },
    clock: { tick, rate },
  };
  createRenderer(canvas, fake).draw(
    world,
    { x: at.x, y: at.y, zoom: 1, w: 390, h: 700 },
    players,
    1000,
    extras,
  );
  return { calls, texts };
}

/** Sends the chunks around the seats to both pages. */
function linked(rig: Rig): ReturnType<typeof link>[] {
  const links = SEATS.map((s) => link(rig, s));
  // A page that loads afresh: its stream starts over, whatever the owner sent this seat before.
  for (const l of links) {
    l.reload();
    l.step();
  }
  return links;
}

const armFrames = (f: Frame): number[] =>
  f.calls.filter((c) => c.name === "arm").map((c) => c.args[1] as number);

const filled = (rig: Rig, x: number, y: number, item: "iron-ore" | "stone"): void => {
  const slots = rig.chestAt(x, y);
  if (!slots) throw new Error("no chest");
  for (let i = 0; i < slots.length; i++) slots[i] = { item, n: TUNING.stackSize };
};

describe("arms on the owner's page and a guest's", () => {
  it("an arm with nothing to grab is idle, facing its grab side", () => {
    const rig = rigOf(2);
    rig.put("arm", X, Y, 0);
    for (const l of linked(rig)) {
      const f = frameOf(rig, l, 40);
      expect(armFrames(f)).toEqual([0]);
      expect(f.calls.some((c) => c.name === "heldItem")).toBe(false);
    }
  });

  it("an arm that keeps moving an item swings (a loop on the clock) with its item in the hand", () => {
    const rig = rigOf(2);
    rig.put("chest", X - 1, Y, 0);
    rig.put("arm", X, Y, 0);
    rig.put("chest", X + 1, Y, 0);
    filled(rig, X - 1, Y, "iron-ore");
    rig.run(7);
    const links = linked(rig);
    for (const l of links) {
      const seen = new Set<number>();
      for (let tick = 0; tick < 30; tick++) {
        const f = frameOf(rig, l, tick);
        for (const n of armFrames(f)) seen.add(n);
        // The item rides out only: none in the hand on the return half of the loop.
        const out = (armFrames(f)[0] as number) <= ARM_FRAMES / 2;
        expect(f.calls.some((c) => c.name === "heldItem" && c.args[0] === "iron-ore")).toBe(out);
      }
      expect(seen.size).toBeGreaterThan(10);
      expect(Math.max(...seen)).toBeGreaterThan(ARM_FRAMES / 2);
      expect(Math.max(...seen)).toBeLessThanOrEqual(ARM_FRAMES);
    }
  });

  it("an arm waiting at the front shows its item and stands halfway through the swing", () => {
    const rig = rigOf(2);
    rig.put("chest", X - 1, Y, 0);
    rig.put("arm", X, Y, 0);
    rig.put("chest", X + 1, Y, 0);
    filled(rig, X - 1, Y, "iron-ore");
    filled(rig, X + 1, Y, "stone");
    rig.run(60);
    expect(rig.armAt(X, Y)?.p).toBe(2);
    for (const l of linked(rig)) {
      for (const tick of [0, 11]) {
        const f = frameOf(rig, l, tick);
        expect(armFrames(f)).toEqual([ARM_FRAMES / 2]);
        expect(f.calls.some((c) => c.name === "heldItem" && c.args[0] === "iron-ore")).toBe(true);
      }
    }
  });
});

describe("chests, mines and labels on the owner's page and a guest's", () => {
  it("a full chest says Full and another does not", () => {
    const rig = rigOf(2);
    rig.put("chest", X, Y, 0);
    rig.put("chest", X + 3, Y, 0);
    filled(rig, X, Y, "stone");
    for (const l of linked(rig)) {
      expect(frameOf(rig, l, 0).texts.filter((t) => t === "Full")).toHaveLength(1);
    }
  });

  it("a chest that is no longer full stops saying Full at once, and one that fills again says it at once", () => {
    const rig = rigOf(2);
    rig.put("chest", X, Y, 0);
    const key = `${Math.floor(X / 16)},${Math.floor(Y / 16)}`;
    const [cx, cy] = key.split(",").map(Number) as [number, number];
    const index = String(locate(X, Y).index);
    const streak: Record<string, number> = {};
    const full = (): boolean => encodeContent(rig.world, cx, cy, streak).cf[index] === 1;
    filled(rig, X, Y, "stone");
    expect(full()).toBe(true);
    const slots = rig.chestAt(X, Y) as NonNullable<ReturnType<Rig["chestAt"]>>;
    slots[0] = null;
    rig.run(4);
    expect(full(), "freed: no waiting for the hold").toBe(false);
    slots[0] = { item: "stone", n: TUNING.stackSize };
    rig.run(4);
    expect(full(), "full again").toBe(true);
  });

  it("a mine that outputs into nothing says No valid output", () => {
    const rig = rigOf(2);
    const spot = rig.mineSpot("iron-ore");
    if (!spot) throw new Error("no spot");
    rig.put("mine", spot.x, spot.y, 0);
    for (const l of linked(rig)) {
      expect(frameOf(rig, l, 0, 1, spot).texts).toContain("No valid output");
    }
    // With a chest at its output the label goes.
    const tile = { x: spot.x, y: spot.y };
    rig.put("chest", tile.x + 2, tile.y, 0);
    for (const l of linked(rig)) {
      expect(frameOf(rig, l, 0, 1, spot).texts).not.toContain("No valid output");
    }
  });

  it("an arm that outputs into nothing says No valid output; one in front of a chest does not", () => {
    const rig = rigOf(2);
    rig.put("arm", X, Y, 0);
    rig.put("arm", X, Y + 4, 0);
    rig.put("chest", X + 1, Y + 4, 0);
    for (const l of linked(rig)) {
      expect(frameOf(rig, l, 0).texts.filter((t) => t === "No valid output")).toHaveLength(1);
    }
  });

  it("a mine holding ore it cannot hand on says Full", () => {
    const rig = rigOf(2);
    const spot = rig.mineSpot("iron-ore");
    if (!spot) throw new Error("no spot");
    rig.put("mine", spot.x, spot.y, 0);
    rig.run(400);
    expect(rig.mineAt(spot.x, spot.y)?.held).not.toBeNull();
    for (const l of linked(rig)) {
      expect(frameOf(rig, l, 0, 1, spot).texts).toContain("Full");
    }
  });
});

describe("machines on the owner's page and a guest's", () => {
  const station = (
    kind: BuildingKind,
    x: number,
    y: number,
    patch: Partial<MachineState>,
  ): { kind: BuildingKind; x: number; y: number; patch: Partial<MachineState> } => ({
    kind,
    x,
    y,
    patch,
  });
  const world = (...machines: ReturnType<typeof station>[]): Rig => {
    const rig = rigOf(2);
    for (const m of machines) {
      rig.put(m.kind, m.x, m.y, 0);
      Object.assign(rig.machineAt(m.x, m.y) as MachineState, m.patch);
    }
    return rig;
  };
  const called = (f: Frame, name: string): boolean => f.calls.some((c) => c.name === name);

  it("a smelter with no recipe says No recipe and has no fire; one at work has fire and no label", () => {
    const rig = world(station("smelter", X, Y, {}));
    for (const l of linked(rig)) {
      const f = frameOf(rig, l, 0);
      expect(f.texts).toContain("No recipe");
      expect(called(f, "smelterFire")).toBe(false);
    }
    const m = rig.machineAt(X, Y) as MachineState;
    Object.assign(m, { r: "iron-plate", in: [1], f: 1 });
    for (const l of linked(rig)) {
      const f = frameOf(rig, l, 0);
      expect(f.texts).not.toContain("No recipe");
      expect(called(f, "smelterFire")).toBe(true);
    }
  });

  it("No coal and Full, and a crafter at work moves its gantries and lights its beacon", () => {
    const rig = world(
      station("smelter", X, Y, { r: "iron-plate", in: [1] }),
      station("crafter-1", X + 6, Y, { r: "gear", in: [1] }),
    );
    for (const l of linked(rig)) {
      const f = frameOf(rig, l, 0);
      expect(f.texts).toContain("No coal");
      expect(f.calls.some((c) => c.name === "beacon" && c.args[0] === true)).toBe(true);
      expect(f.calls.some((c) => c.name === "gantry" && c.args[1] === true)).toBe(true);
    }
    Object.assign(rig.machineAt(X, Y) as MachineState, { f: 1, out: TUNING.stackSize });
    for (const l of linked(rig)) expect(frameOf(rig, l, 0).texts).toContain("Full");
  });

  it("both pages read the same maps from the same chunk", () => {
    const rig = world(
      station("smelter", X, Y, { r: "iron-plate", in: [1], f: 1 }),
      station("crafter-1", X + 6, Y, {}),
    );
    const [owner, guest] = linked(rig);
    const read = (l: ReturnType<typeof link>) => {
      const pics: PictureMaps = {
        mines: new Map(),
        ores: new Map(),
        chests: new Map(),
        arms: new Map(),
        machines: new Map(),
      };
      for (const key of l.cache.chunks.keys()) readChunkPictures(l.cache, key, pics);
      return [...pics.machines];
    };
    const at = (x: number, y: number) =>
      `${Math.floor(x / 16)},${Math.floor(y / 16)}:${locate(x, y).index}`;
    expect(read(owner as ReturnType<typeof link>)).toEqual([
      [at(X, Y), "working"],
      [at(X + 6, Y), "norecipe"],
    ]);
    expect(read(guest as ReturnType<typeof link>)).toEqual(read(owner as ReturnType<typeof link>));
  });
});

describe("terrain, work highlight and carets on the owner's page and a guest's", () => {
  it("a cut tree leaves a stump, an uncut one is a tree", () => {
    const rig = rigOf(2);
    const t = rig.find((tile, x, y) => tile.tree && Math.abs(x - X) < 6 && Math.abs(y - Y) < 6);
    if (!t) throw new Error("no tree near");
    // What the renderer's tile reader says of the tile, from the page's copy of the world.
    const read = (l: ReturnType<typeof link>) => {
      const reader = createTileReader();
      reader.begin(cacheView(l.cache, rig.head.seed, rig.head.settings));
      return reader.tile(t.x, t.y, { ground: 0, ore: 0, tree: false, stump: false, young: 0 });
    };
    for (const l of linked(rig)) expect(read(l)).toMatchObject({ tree: true, stump: false });
    const at = locate(t.x, t.y);
    const delta = deltaOf(rig.world, at.key);
    delta.trees = { ...delta.trees, [at.index]: 0 };
    for (const l of linked(rig)) expect(read(l)).toMatchObject({ tree: false, stump: true });
  });

  it("the tile a player is mining is lit while ore is left in it, from the page's own terrain", () => {
    // The 512 map: the small test map has no ore beside its pit (this seed).
    const side = 512;
    const rig = rigOf(2, side);
    const near = pitCentre(side);
    const ore = rig.find(
      (tile, x, y) => tile.ore !== null && Math.abs(x - near - 5) < 8 && Math.abs(y - near - 6) < 8,
    );
    if (!ore) throw new Error("no ore near");
    const player: ScenePlayer = {
      seat: 0,
      x: ore.x - 0.5,
      y: ore.y + 0.5,
      face: 0,
      working: true,
      job: 1,
      progress: 0.5,
      colour: "#fff",
      target: { x: ore.x, y: ore.y },
    };
    for (const l of linked(rig)) {
      expect(frameOf(rig, l, 0, 1, ore, [player]).calls.some((c) => c.name === "workTile")).toBe(
        true,
      );
    }
  });

  it("the carets of a building read from the page's copy are the host's", () => {
    const rig = rigOf(2);
    const kinds = ["belt", "chest", "arm", "splitter", "mine"] as const;
    kinds.forEach((kind, i) => {
      rig.put(kind, X + i * 4, Y, i % 4 === 3 ? 1 : 0);
    });
    for (const l of linked(rig)) {
      const view = cacheView(l.cache, rig.head.seed, rig.head.settings);
      kinds.forEach((_, i) => {
        const here = buildingAt(view, X + i * 4, Y);
        const host = buildingAt(rig.world, X + i * 4, Y);
        expect(here).toBeDefined();
        expect(caretsOf(here as Building)).toEqual(caretsOf(host as Building));
      });
    }
  });
});

describe("what a busy picture costs the stream", () => {
  const swing = (rig: Rig): void => {
    rig.put("chest", X - 1, Y, 0);
    rig.put("arm", X, Y, 0);
    rig.put("chest", X + 1, Y, 0);
    filled(rig, X - 1, Y, "iron-ore");
  };
  const versionsOf = (pieces: { k: string; key?: string; ver?: number }[], key: string): number[] =>
    pieces.filter((p) => p.k === "ch" && p.key === key).map((p) => p.ver as number);

  it("an arm that never stops makes at most 5 versions of its chunk in 60 s", () => {
    const rig = rigOf(2);
    swing(rig);
    const l = link(rig, 0);
    const key = `${Math.floor(X / 16)},${Math.floor(Y / 16)}`;
    const seen = new Set<number>();
    for (let tick = 0; tick < 60 * TICK_RATE; tick += 4) {
      rig.run(4);
      for (const v of versionsOf(l.step() as never, key)) seen.add(v);
    }
    expect(seen.size).toBeGreaterThan(0);
    expect(seen.size).toBeLessThanOrEqual(5);
    expect(rig.chestAt(X + 1, Y)?.some((s) => s !== null)).toBe(true); // it did move items
    // The timeout: 60 s of play, 15 rules ticks and a save tick each second of it. About 1 s alone
    // and 5 s on a loaded CI runner; shortening the minute would weaken the "at most 5" claim.
  }, 30_000);

  it("an arm holding before a belt that cannot take its item makes at most 5 versions in 60 s", () => {
    const rig = rigOf(2);
    swing(rig);
    // The front chest becomes a belt that ends in nothing and is full, but for a gap now and then
    // (other feeders take the room): the arm holds for a few ticks before every item goes on.
    const l = link(rig, 0);
    const key = `${Math.floor(X / 16)},${Math.floor(Y / 16)}`;
    const at = locate(X + 1, Y);
    const delta = deltaOf(rig.world, at.key);
    delete delta.b?.[at.index];
    delete delta.chest?.[at.index];
    rig.put("belt", X + 1, Y, 0);
    const jam = (): void => rig.fill(X + 1, Y, [["stone", TUNING.beltCap]]);
    jam();
    // The belt's own items change the chunk too (this test moves them by hand); what is counted is
    // how often the arm's picture changes.
    const arm = (): string => JSON.stringify(armsOf(l.cache, key));
    let shown = arm();
    let changes = 0;
    let held = 0;
    for (let tick = 0; tick < 60 * TICK_RATE; tick += 4) {
      for (let i = 0; i < 4; i++) {
        // Room for one item once the arm has held 3 ticks; full again right after.
        held = rig.armAt(X, Y)?.p === 2 ? held + 1 : 0;
        if (held === 3) rig.fill(X + 1, Y, []);
        else jam();
        rig.run(1);
      }
      l.step();
      if (arm() !== shown) {
        shown = arm();
        changes += 1;
      }
    }
    expect(changes).toBeLessThanOrEqual(5);
  }, 30_000);

  it("a building replaced on the same tile keeps nothing of the one before in the stream's counters", () => {
    const rig = rigOf(2);
    swing(rig);
    rig.run(10);
    const streak: Record<string, number> = {};
    const key = `${Math.floor(X / 16)},${Math.floor(Y / 16)}`;
    const [cx, cy] = key.split(",").map(Number) as [number, number];
    encodeContent(rig.world, cx, cy, streak);
    expect(Object.keys(streak).some((k) => /^(am|ab)\d+$/.test(k))).toBe(true);
    const at = locate(X, Y);
    const delta = deltaOf(rig.world, at.key);
    delete delta.b?.[at.index];
    delete delta.arm?.[at.index];
    const gone = locate(X - 1, Y);
    delete delta.b?.[gone.index];
    delete delta.chest?.[gone.index];
    const there = locate(X + 1, Y);
    delete delta.b?.[there.index];
    delete delta.chest?.[there.index];
    rig.put("belt", X, Y, 0);
    encodeContent(rig.world, cx, cy, streak);
    expect(Object.keys(streak).filter((k) => /^(a[a-z]|cf)\d+$/.test(k))).toEqual([]);
  });

  it("an arm that stops shows idle within the hold, and not before it", () => {
    const rig = rigOf(2);
    swing(rig);
    const l = link(rig, 0);
    const key = `${Math.floor(X / 16)},${Math.floor(Y / 16)}`;
    const mode = (): number | undefined =>
      armsOf(l.cache, key).find((a) => a.index === locate(X, Y).index)?.mode;
    for (let i = 0; i < 20; i++) {
      rig.run(4);
      l.step();
    }
    expect(mode()).toBe(1);
    const slots = rig.chestAt(X - 1, Y) as NonNullable<ReturnType<Rig["chestAt"]>>;
    for (let i = 0; i < slots.length; i++) slots[i] = null;
    let idleAfter = -1;
    for (let tick = 0; tick < 3 * TUNING.pictureHoldTicks && idleAfter < 0; tick += 4) {
      rig.run(4);
      l.step();
      if (mode() === 0) idleAfter = tick + 4;
    }
    expect(idleAfter).toBeGreaterThanOrEqual(TUNING.pictureHoldTicks - 40);
    expect(idleAfter).toBeLessThanOrEqual(TUNING.pictureHoldTicks + 40);
  });

  it("a chest that stops being full says so at once", () => {
    const rig = rigOf(2);
    rig.put("chest", X, Y, 0);
    filled(rig, X, Y, "stone");
    const l = link(rig, 0);
    const key = `${Math.floor(X / 16)},${Math.floor(Y / 16)}`;
    l.step();
    expect(chestsFullOf(l.cache, key)).toEqual([locate(X, Y).index]);
    (rig.chestAt(X, Y) as NonNullable<ReturnType<Rig["chestAt"]>>)[0] = null;
    rig.run(8);
    l.step();
    expect(chestsFullOf(l.cache, key)).toHaveLength(0);
  });

  it("a densest chunk of arms and full chests arrives in at most 8 pieces of 8 KB", () => {
    const rig = rigOf(1);
    const cx = 3;
    const cy = 3;
    for (let ty = 0; ty < 16; ty++) {
      for (let tx = 0; tx < 16; tx++) {
        const x = cx * 16 + tx;
        const y = cy * 16 + ty;
        if ((tx + ty) % 2 === 0) {
          rig.put("arm", x, y, (((tx + ty) >> 1) % 4) as 0 | 1 | 2 | 3, "p000000000");
          const arm = rig.armAt(x, y) as NonNullable<ReturnType<Rig["armAt"]>>;
          arm.i = ITEM_IDS[(tx * 16 + ty) % ITEM_IDS.length] as ItemId;
          arm.p = (1 + (tx % 3)) as 1 | 2 | 3;
        } else {
          rig.put("chest", x, y, 0, "p000000000");
          filled(rig, x, y, "stone");
        }
      }
    }
    const p = rig.head.players[rig.ids[0] as string];
    if (p) {
      p.x = (cx + 0.5) * 16;
      p.y = (cy + 0.5) * 16;
    }
    const l = link(rig, 0);
    const sent = l.step() as { k: string; key: string }[];
    const mine = sent.filter((d) => d.k === "ch" && d.key === `${cx},${cy}`);
    expect(mine.length).toBeGreaterThan(0);
    expect(mine.length).toBeLessThanOrEqual(8);
    for (const d of mine) expect(pieceBytes(l.id, d as unknown as Json)).toBeLessThanOrEqual(8192);
    expect(armsOf(l.cache, `${cx},${cy}`)).toHaveLength(128);
    expect(chestsFullOf(l.cache, `${cx},${cy}`)).toHaveLength(128);
  });
});
