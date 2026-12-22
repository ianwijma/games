/**
 * A young tree in the area (3B, "Chunk on the wire", "Growth"): what `tr` carries, what a guest's
 * page shows of it through its life, and, over the real session, a guest who plants and chops and
 * an owner whose page reloads in the middle of growing.
 */
import type { RealtimeCapture } from "@games/realtime";
import { describe, expect, it } from "vitest";
import { countItem } from "../inventory";
import { GROW_TICKS } from "../tuning";
import type { Head, World } from "../types";
import { locate } from "../world";
import { invOf } from "../worldstate";
import { applyPart } from "./chunk";
import { type AreaCache, cacheBlocked, cacheView } from "./guest";
import { openTable, type TableRig } from "./harness";
import { chunkKeys, link, rigOf } from "./link";
import { until } from "./scene";

const HALF = GROW_TICKS / 2;
/** The tile the rig tests plant on, in the cleared start area of a 128 map, two chunks or less from the pit. */
const T = { x: 70, y: 70 };
const NO_BLOCKS = "0".repeat(64);

function must<V>(v: V | undefined | null): V {
  if (v === undefined || v === null) throw new Error("missing");
  return v;
}

/** A tile with its chunk's key and its index in the chunk. */
interface Spot {
  x: number;
  y: number;
  key: string;
  index: number;
}
const spotAt = (x: number, y: number): Spot => ({ x, y, ...locate(x, y) });

/** What a page's copy of the chunk says of the tile: 0 cut, 1 full, 2 and 3 young, undefined nothing. */
const pageTree = (cache: AreaCache, head: Pick<Head, "seed" | "settings">, at: Spot) =>
  cacheView(cache, head.seed, head.settings).chunks[at.key]?.trees?.[at.index];

describe("tr and bl of a young tree", () => {
  const at = spotAt(T.x, T.y);

  it("tr takes 0 to 3, and nothing else", () => {
    for (const v of [0, 1, 2, 3]) {
      expect(applyPart(null, { set: { tr: { "5": v } }, bl: NO_BLOCKS })?.tr["5"]).toBe(v);
    }
    for (const v of [4, -1, 1.5, "2", null, true]) {
      expect(applyPart(null, { set: { tr: { "5": v } }, bl: NO_BLOCKS } as never)).toBeNull();
    }
  });

  it("goes 2, 3, 1 on a guest's page, and the chunk is sent three times in a tree's life", () => {
    const rig = rigOf(2);
    rig.give(0, "sapling", 1);
    rig.place(0, T.x + 0.5, T.y + 2.5);
    const guest = link(rig, 1);
    guest.step();
    expect(pageTree(guest.cache, rig.head, at)).toBeUndefined();
    rig.act(0, { type: "plant", slot: 0, x: T.x, y: T.y });
    const sent: number[] = [];
    const seen: (number | undefined)[] = [];
    const look = () => {
      sent.push(chunkKeys(guest.step()).filter((k) => k === at.key).length);
      seen.push(pageTree(guest.cache, rig.head, at));
    };
    look();
    for (let i = 0; i < GROW_TICKS / 30; i++) {
      rig.run(30);
      look();
    }
    expect(sent.reduce((n, c) => n + c, 0)).toBe(3); // planted, stage two, full
    expect(seen[0]).toBe(2);
    expect(seen.at(-1)).toBe(1);
    // the values in order: 2 for a while, then 3 for a while, then 1
    expect(seen.filter((v, i) => v !== seen[i - 1])).toEqual([2, 3, 1]);
    // stage two starts at half the time
    expect(seen[HALF / 30 - 1]).toBe(2);
    expect(seen[HALF / 30]).toBe(3);
  });

  it("a guest who was away sees the stage the tree is in when it comes back", () => {
    const rig = rigOf(3);
    rig.give(0, "sapling", 1);
    rig.place(0, T.x + 0.5, T.y + 2.5);
    const early = link(rig, 1); // away while it is young
    const late = link(rig, 2); // away for the whole life
    early.step();
    late.step();
    rig.act(0, { type: "plant", slot: 0, x: T.x, y: T.y });
    rig.run(HALF);
    early.step();
    expect(pageTree(early.cache, rig.head, at)).toBe(3); // never saw stage one
    rig.run(HALF);
    early.step();
    late.step();
    expect(pageTree(early.cache, rig.head, at)).toBe(1);
    expect(pageTree(late.cache, rig.head, at)).toBe(1); // never saw a young tree at all
    // a page that reloaded starts from the current state
    early.reload();
    early.step();
    expect(pageTree(early.cache, rig.head, at)).toBe(1);
  });

  it("a page that arrives while the tree is in stage two gets stage two", () => {
    const rig = rigOf(2);
    rig.give(0, "sapling", 1);
    rig.place(0, T.x + 0.5, T.y + 2.5);
    rig.act(0, { type: "plant", slot: 0, x: T.x, y: T.y });
    rig.run(HALF + 50);
    const guest = link(rig, 1);
    guest.step();
    expect(pageTree(guest.cache, rig.head, at)).toBe(3);
  });

  it("bl marks the young tree in both stages, and not the tile before", () => {
    const rig = rigOf(2);
    rig.give(0, "sapling", 1);
    rig.place(0, T.x + 0.5, T.y + 2.5);
    const guest = link(rig, 1);
    guest.step();
    expect(cacheBlocked(guest.cache, T.x, T.y)).toBe(false);
    rig.act(0, { type: "plant", slot: 0, x: T.x, y: T.y });
    guest.step();
    expect(cacheBlocked(guest.cache, T.x, T.y)).toBe(true);
    expect(cacheBlocked(guest.cache, T.x + 1, T.y)).toBe(false);
    rig.run(HALF);
    guest.step();
    expect(pageTree(guest.cache, rig.head, at)).toBe(3);
    expect(cacheBlocked(guest.cache, T.x, T.y)).toBe(true);
  });
});

// -- the real session ---------------------------------------------------------------------------

const worldTree = (w: World, at: Spot) => w.chunks[at.key]?.trees?.[at.index];
const worldGrow = (w: World, at: Spot) => w.chunks[at.key]?.grow?.[at.index];

/**
 * The tile two tiles south of where seat `seat` stands, and a pack with saplings and an axe for
 * them. The seats stand beside the pit, in the cleared start area: nobody needs to walk.
 */
function ready(r: TableRig, seat: number): Spot {
  const id = r.idOf(seat);
  const p = must(r.head().players[id]);
  const pack = invOf(r.world(), id);
  pack[0] = { item: "sapling", n: 3 };
  pack[1] = { item: "axe", n: 1 };
  return spotAt(Math.floor(p.x), Math.floor(p.y) + 2);
}

/** Time at x10 that a whole growing time takes on the fake clock: 5,400 ticks of 33 ms, a tenth of it. */
const GROWN_MS = (GROW_TICKS / 10) * 34;

const accepted = (answer: { outcome: string; message?: string }) =>
  expect(answer.outcome, answer.message).toBe("accepted");

describe("over the real session", () => {
  it("a guest plants, both pages see it grow, and the guest chops it with an axe", async () => {
    const r = await openTable(2, {}, 21);
    const { t } = r;
    const at = ready(r, 1);
    accepted(await t.act(1, { type: "plant", slot: 0, x: at.x, y: at.y }));
    await t.advance(300);
    const pages = [0, 1].map((seat) => () => pageTree(r.cacheOf(seat), r.head(), at));
    expect(worldTree(r.world(), at)).toBe(2);
    await until(r, () => pages.every((read) => read() === 2));
    expect(countItem(invOf(r.world(), r.idOf(1)), "sapling")).toBe(2);
    // The tree is a little over half grown; at ten times the speed it grows up in a few seconds.
    must(r.world().chunks[at.key]?.grow)[at.index] = HALF + 50;
    accepted(await t.tool(0, "rate", { rate: 10 }));
    await until(r, () => pages.every((read) => read() === 3));
    expect(worldTree(r.world(), at)).toBe(2);
    await until(r, () => pages.every((read) => read() === 1), GROWN_MS);
    expect(worldTree(r.world(), at)).toBe(1);
    expect(worldGrow(r.world(), at)).toBeUndefined();
    // chopping: the guest has an axe in the sheet
    accepted(await t.act(1, { type: "work", x: at.x, y: at.y }));
    await until(r, () => countItem(invOf(r.world(), r.idOf(1)), "wood") > 0);
    await until(r, () => pages.every((read) => read() === 0));
    expect(worldTree(r.world(), at)).toBe(0);
  }, 120_000);

  /**
   * The owner's page goes away without a goodbye: the world comes back from the newest copy the
   * test made in between (the way a recovery copy is written), not from the live world. The older
   * copy, from before the tree was planted, must not be the one that loads.
   */
  for (const stage of [1, 2] as const) {
    it(`a reload in the middle of growing, in stage ${stage === 1 ? "one" : "two"}: grow goes on from the copy, the guest sees the stage, the tree is full on time`, async () => {
      const copies: unknown[] = [];
      const r = await openTable(2, {}, 21, {
        sessionOptions: (i) =>
          i === 0
            ? {
                restore: {
                  load: () =>
                    Promise.resolve({
                      status: "save",
                      envelope: copies[copies.length - 1],
                    } as never),
                },
              }
            : {},
      });
      const { t } = r;
      const at = ready(r, 0);
      const copy = async (): Promise<void> => {
        const cap = (await t.run(
          t.sessions[0]?.capture({ pause: false, kind: "linkLost" }) as Promise<
            RealtimeCapture<Head>
          >,
        )) as RealtimeCapture<Head>;
        copies.push(
          cap.toEnvelope({
            worldId: "w",
            name: "W",
            createdAt: 1,
            savedAt: 2 + copies.length,
            revision: 1 + copies.length,
          }),
        );
      };
      const growIn = (envelope: unknown): number | undefined =>
        (
          envelope as {
            data: { world: { chunks: Record<string, { grow?: Record<string, number> }> } };
          }
        ).data.world.chunks[at.key]?.grow?.[at.index];

      await t.advance(300);
      await copy(); // the older copy: nothing is planted yet
      expect(growIn(copies[0])).toBeUndefined();
      accepted(await t.act(0, { type: "plant", slot: 0, x: at.x, y: at.y }));
      await t.advance(100);
      if (stage === 2) must(r.world().chunks[at.key]?.grow)[at.index] = HALF - 100;
      accepted(await t.tool(0, "rate", { rate: 10 }));
      await t.advance(100);
      await copy(); // the newer copy, with a young tree in it
      const saved = must(growIn(copies[1]));
      expect(saved <= HALF).toBe(stage === 2);
      // play on after the newer copy: the live tree is further grown than the copy says
      const gone = r.world();
      await t.advance(1_000);
      expect(must(worldGrow(gone, at))).toBeLessThan(saved);

      await t.reload(0);
      await t.advance(100);
      const back = r.world();
      expect(back).not.toBe(gone);
      // grow goes on from the copy: its value less what the new world has run since (10 a tick)
      expect(worldTree(back, at)).toBe(2);
      expect(must(worldGrow(back, at))).toBe(saved - 10 * back.area.ticks);
      // the guest's page shows the stage again, from the new world
      await until(r, () => pageTree(r.cacheOf(1), r.head(), at) === (stage === 1 ? 2 : 3));
      // and the tree is full after the ticks that were left, not later
      await until(r, () => worldTree(back, at) === 1, GROWN_MS);
      expect(back.area.ticks).toBe(Math.ceil(saved / 10));
      await until(r, () => pageTree(r.cacheOf(1), r.head(), at) === 1);
      expect(worldGrow(back, at)).toBeUndefined();
    }, 120_000);
  }
});
