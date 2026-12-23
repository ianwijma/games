/**
 * The sound of a real session (spec 4, "Tests"): an owner and two guests on a started table, each
 * page with its own director, mixer, belt reader and area cache, and frames made from the real
 * handles (`handle.frame()`), as the board makes them. Own actions go through the page's own handle
 * and are told to its director the way `Board.tsx` tells it (`sent`, then `answered` the moment the
 * answer is in, before the next frame). Two logs per page: what the director wished (`raw`) and what
 * the mixer let through (`mixed`). Everything runs on the table's fake clock, so a run is the same
 * every time.
 */
import type { ActionAnswer } from "@games/realtime";
import { describe, expect, it as vitestIt } from "vitest";
import { type AreaCache, cacheView, chunkVersion, chunkWhole } from "../../area/guest";
import { openTable, type TableRig } from "../../area/harness";
import { jamLine } from "../../area/jamline";
import { GROUND } from "../../gen";
import { rigFrom } from "../../testing";
import type { Action, Rot } from "../../types";
import { buildingAt, deltaOf, isPit, locate, tileAt, type WorldView } from "../../world";
import { invOf } from "../../worldstate";
import { BeltRuns } from "../beltruns";
import { factoryRate } from "../clock";
import { readPlayers } from "../model";
import { createDirector, type UiSound } from "./director";
import { EFFECT_NAMES, LOOP_NAMES } from "./effects";
import { createMixer } from "./mixer";

const STEP = 50;
/** The fake seconds a page needs before it listens: the quiet time (3 s) and the listening (2 s). */
const SETTLE_MS = 6000;
/** Every sound the mixer let through since the last test cleared it (the last test compares). */
const HEARD = new Set<string>();
/** The sound the hook plays itself at the round's end, not the director. */
const HOOK_SOUND = "gameOver";

/**
 * Every session test, kept to be run again by the last one: that test fills `HEARD` itself, so it
 * does not depend on which other tests of the file ran, or in which order.
 */
const SCENARIOS: (() => Promise<void>)[] = [];
const it = (name: string, fn: () => Promise<void>, timeout?: number): void => {
  SCENARIOS.push(fn);
  vitestIt(name, fn, timeout);
};

interface Heard {
  name: string;
  own: boolean;
  at: number;
}
/** What the tests compare: a name, and "!" after it for your own. */
const label = (h: { name: string; own: boolean }): string => `${h.name}${h.own ? "!" : ""}`;

type Table = TableRig;
type Handle = ReturnType<Table["t"]["sessions"][number]["attach"]>;

function makePage(r: Table, seat: number) {
  const session = r.t.sessions[seat] as Table["t"]["sessions"][number];
  const handle: Handle = session.attach();
  handle.setControls({ x: 0, y: 0, vw: 32, vh: 32 });
  const page = {
    seat,
    handle,
    session,
    director: createDirector(),
    mixer: createMixer(),
    belts: new BeltRuns(),
    raw: [] as Heard[],
    mixed: [] as Heard[],
    loops: new Set<string>(),
    /** What the board would hold: how many things are open, the price slip, the stick. */
    open: 0,
    slip: false,
    push: { x: 0, y: 0 },
    frame(): void {
      const fr = handle.frame();
      const game = fr.game;
      if (!game) return;
      const head = game.game;
      const cache = session.area?.get() as AreaCache;
      const world = cacheView(cache, head.seed, head.settings);
      const scene = readPlayers(fr, seat);
      const me = scene.find((s) => s.seat === seat);
      const rate = factoryRate(
        head.phase === "day",
        head.waiting === true,
        fr.latest?.snapshot.rate,
      );
      page.belts.advance(fr.now, cache, world, rate);
      const out = page.director.frame({
        now: fr.now,
        // The board's animation time is another scale than the session's.
        drawAt: fr.now - 1_000_000 + 13,
        restored: fr.restored,
        head,
        latest: fr.latest,
        events: fr.events,
        scene,
        seat,
        drawn: me ? { x: me.x, y: me.y } : null,
        predicted: fr.predicted,
        camera: me ?? { x: 0, y: 0 },
        push: page.push,
        cache,
        world,
        belts: page.belts,
        rate,
        open: page.open,
        slip: page.slip,
      });
      for (const w of out.wishes) page.raw.push({ name: w.name, own: w.own, at: fr.now });
      for (const w of page.mixer.mix(out.wishes, fr.now)) {
        page.mixed.push({ name: w.name, own: w.own, at: fr.now });
        HEARD.add(w.name);
      }
      if (out.loops) {
        for (const l of out.loops) {
          page.loops.add(l.loop);
          HEARD.add(l.loop);
        }
      }
    },
  };
  // The chat, as the hook feeds it.
  const since = session.serverNow();
  const readChat = (): void => {
    const myId = session.getSnapshot().me ?? undefined;
    page.director.chat(session.chat.getSnapshot(), myId, since);
  };
  readChat();
  session.chat.subscribe(readChat);
  return page;
}
type Page = ReturnType<typeof makePage>;

/** A started table of three seats: `pages[0]` is the owner's. */
async function boot(seats = 3) {
  const r = await openTable(seats, { side: 128 });
  const rig = rigFrom(r.head(), r.world());
  const pages: Page[] = Array.from({ length: seats }, (_, s) => makePage(r, s));
  const w = {
    r,
    rig,
    pages,
    world: (): WorldView => r.world(),
    /** Time passes: every page draws a frame every 50 ms. */
    async run(ms: number): Promise<void> {
      for (let t = 0; t < ms; t += STEP) {
        await r.t.advance(STEP);
        for (const p of pages) p.frame();
      }
    },
    /** Past the quiet time and the listening time, then the logs start empty. */
    async settle(): Promise<void> {
      await w.run(SETTLE_MS);
      w.clear();
    },
    clear(): void {
      for (const p of pages) {
        p.raw.length = 0;
        p.mixed.length = 0;
      }
    },
    /** The answer of a pending call, with the frames going on meanwhile. */
    async answer(pending: Promise<ActionAnswer>): Promise<ActionAnswer> {
      let got = null as ActionAnswer | null;
      void pending.then((a) => {
        got = a;
      });
      for (let i = 0; i < 100 && got === null; i++) await w.run(STEP);
      if (got === null) throw new Error("no answer");
      return got;
    },
    /** An own action as the board sends it: `sent`, then `answered` as soon as the answer is in. */
    async act(seat: number, action: Action, how?: { turned?: boolean }): Promise<ActionAnswer> {
      const p = pages[seat] as Page;
      p.director.sent(action);
      const pending = p.handle.act(action);
      void pending.then((a) => p.director.answered(action, a.outcome, how));
      return w.answer(pending);
    },
    async tool(seat: number, id: string, args?: unknown): Promise<ActionAnswer> {
      const answer = await w.answer((pages[seat] as Page).session.tool(id, args));
      if (answer.outcome !== "accepted") throw new Error(`tool ${id}: ${answer.outcome}`);
      return answer;
    },
    async teleport(seat: number, x: number, y: number): Promise<void> {
      await w.tool(seat, "teleport", { x, y });
    },
    /** Holds the stick of one page toward a place along x until it is there (or it stands still). */
    async walkTo(seat: number, x: number, maxMs = 30000): Promise<void> {
      const p = pages[seat] as Page;
      let still = 0;
      let last = w.pos(seat).x;
      for (let t = 0; t < maxMs; t += STEP) {
        const dx = x - w.pos(seat).x;
        if (Math.abs(dx) < 0.5) break;
        p.handle.setControls({ x: Math.sign(dx), y: 0, vw: 32, vh: 32 });
        await w.run(STEP);
        still = Math.abs(w.pos(seat).x - last) < 0.01 ? still + 1 : 0;
        last = w.pos(seat).x;
        if (still > 20) throw new Error(`seat ${seat} cannot get to x ${x}, it stands at ${last}`);
      }
      p.handle.setControls({ x: 0, y: 0, vw: 32, vh: 32 });
      await w.run(STEP);
    },
    ui(seat: number, name: UiSound): void {
      (pages[seat] as Page).director.ui(name);
    },
    pos: (seat: number): { x: number; y: number } =>
      r.head().players[r.idOf(seat)] as { x: number; y: number },
  };
  return w;
}
type World = Awaited<ReturnType<typeof boot>>;

/** The sounds of a page's log that are one of `names`, as labels. */
const only = (log: readonly Heard[], ...names: string[]): string[] =>
  log.filter((h) => names.includes(h.name)).map(label);
const times = (n: number, text: string): string[] => Array.from({ length: n }, () => text);

const isFree = (w: WorldView, x: number, y: number): boolean => {
  const t = tileAt(w, x, y);
  return (
    t.ground === GROUND && !t.tree && t.ore === null && !isPit(w, x, y) && !buildingAt(w, x, y)
  );
};

/** The first free land tile at or after (x, y) going right. */
function freeFrom(w: WorldView, x: number, y: number): { x: number; y: number } {
  for (let dx = 0; dx < 40; dx++) if (isFree(w, x + dx, y)) return { x: x + dx, y };
  throw new Error("no free tile");
}

/** A row of `n` free tiles starting near (x, y): the first row below that has them. */
function freeRow(w: WorldView, x: number, y: number, n: number): { x: number; y: number } {
  for (let dy = 0; dy < 12; dy++) {
    let ok = true;
    for (let i = 0; i < n && ok; i++) ok = isFree(w, x + i, y + dy);
    if (ok) return { x, y: y + dy };
  }
  throw new Error("no free row");
}

/** Row `y` and its two neighbours are free ground from x0 to x1. */
function laneFree(w: WorldView, x0: number, x1: number, y: number): boolean {
  for (let x = x0; x <= x1; x++) {
    for (let dy = -1; dy <= 1; dy++) if (!isFree(w, x, y + dy)) return false;
  }
  return true;
}

const FAR = { x: 100, y: 40 };

/** Gives seat 0 `n` belts and says which slot they are in. */
function belts(w: World, n: number): number {
  w.rig.give(0, "belt", n);
  return invOf(w.r.world(), w.r.idOf(0)).findIndex((s) => s?.item === "belt");
}

const place = (slot: number, x: number, y: number, rot: Rot): Action => ({
  type: "place",
  slot,
  item: "belt",
  x,
  y,
  rot,
});

describe("building, near the owner", () => {
  it("a place, a turn and a remove: the one who acts hears each once, a guest near hears it once, a guest far hears none", async () => {
    const w = await boot();
    const slot = belts(w, 30);
    await w.teleport(2, FAR.x, FAR.y);
    await w.settle();
    const [owner, near, far] = w.pages as [Page, Page, Page];
    const me = w.pos(0);
    const at = freeFrom(w.world(), Math.floor(me.x) - 3, Math.floor(me.y) + 2);
    const names = ["place", "turn", "remove"];

    expect((await w.act(0, place(slot, at.x, at.y, 0))).outcome).toBe("accepted");
    await w.run(1500);
    expect(only(owner.raw, ...names)).toEqual(["place!"]);
    expect(only(owner.mixed, ...names)).toEqual(["place!"]);
    expect(only(near.raw, ...names)).toEqual(["place"]);
    expect(only(near.mixed, ...names)).toEqual(["place"]);
    expect(only(far.raw, ...names)).toEqual([]);
    w.clear();

    // The same tile, another way: the board says it turns a belt.
    expect((await w.act(0, place(slot, at.x, at.y, 1), { turned: true })).outcome).toBe("accepted");
    await w.run(1500);
    expect(only(owner.raw, ...names)).toEqual(["turn!"]);
    expect(only(near.raw, ...names)).toEqual(["turn"]);
    expect(only(near.mixed, ...names)).toEqual(["turn"]);
    expect(only(far.raw, ...names)).toEqual([]);
    w.clear();

    expect((await w.act(0, { type: "remove", x: at.x, y: at.y })).outcome).toBe("accepted");
    await w.run(1500);
    expect(only(owner.raw, ...names)).toEqual(["remove!"]);
    expect(only(near.raw, ...names)).toEqual(["remove"]);
    expect(only(near.mixed, ...names)).toEqual(["remove"]);
    expect(only(far.raw, ...names)).toEqual([]);
  }, 120_000);

  it("a guest who builds hears it once, and so do the owner and the other guest", async () => {
    const w = await boot();
    w.rig.give(1, "belt", 10);
    const slot = invOf(w.r.world(), w.r.idOf(1)).findIndex((s) => s?.item === "belt");
    await w.settle();
    const me = w.pos(1);
    const at = freeFrom(w.world(), Math.floor(me.x) + 1, Math.floor(me.y) + 2);
    const names = ["place", "turn", "remove"];

    expect((await w.act(1, place(slot, at.x, at.y, 0))).outcome).toBe("accepted");
    await w.run(1500);
    expect(only((w.pages[1] as Page).raw, ...names)).toEqual(["place!"]);
    expect(only((w.pages[0] as Page).raw, ...names)).toEqual(["place"]);
    expect(only((w.pages[2] as Page).raw, ...names)).toEqual(["place"]);
    w.clear();

    expect((await w.act(1, { type: "remove", x: at.x, y: at.y })).outcome).toBe("accepted");
    await w.run(1500);
    expect(only((w.pages[1] as Page).raw, ...names)).toEqual(["remove!"]);
    expect(only((w.pages[0] as Page).raw, ...names)).toEqual(["remove"]);
    expect(only((w.pages[2] as Page).raw, ...names)).toEqual(["remove"]);
  }, 120_000);

  it("a line of belts: one place for each accepted belt to the one who lays it, places to a watcher, never his own; then turning the line", async () => {
    const w = await boot(2);
    const slot = belts(w, 30);
    await w.settle();
    const [owner, watcher] = w.pages as [Page, Page];
    const me = w.pos(0);
    const N = 6;
    const row = freeRow(w.world(), Math.floor(me.x) - 3, Math.floor(me.y) + 2, N);
    const names = ["place", "turn", "remove"];

    for (let i = 0; i < N; i++) {
      expect((await w.act(0, place(slot, row.x + i, row.y, 0))).outcome).toBe("accepted");
    }
    await w.run(1500);
    // The director wished one place per belt, all of them his own; the chunk changes added none.
    expect(only(owner.raw, ...names)).toEqual(times(N, "place!"));
    const heardOwn = only(owner.mixed, ...names);
    expect(heardOwn.length).toBeGreaterThanOrEqual(1);
    expect(heardOwn.length).toBeLessThanOrEqual(N);
    expect(new Set(heardOwn)).toEqual(new Set(["place!"]));
    // The watcher hears each belt as a place that is not his own, and the mixer thins them.
    expect(only(watcher.raw, ...names)).toEqual(times(N, "place"));
    const heardOther = only(watcher.mixed, ...names);
    expect(heardOther.length).toBeGreaterThanOrEqual(1);
    expect(heardOther.length).toBeLessThan(N);
    expect(new Set(heardOther)).toEqual(new Set(["place"]));
    w.clear();

    // The same line again the other way: every belt turns.
    for (let i = 0; i < N; i++) {
      const done = await w.act(0, place(slot, row.x + i, row.y, 2), { turned: true });
      expect(done.outcome).toBe("accepted");
    }
    await w.run(1500);
    expect(only(owner.raw, ...names)).toEqual(times(N, "turn!"));
    expect(only(watcher.raw, ...names)).toEqual(times(N, "turn"));
    expect(only(watcher.mixed, ...names).length).toBeGreaterThanOrEqual(1);
  }, 120_000);
});

/** The strokes of a log: no two closer than one swing (440 ms). */
function strokes(log: readonly Heard[], name: string): Heard[] {
  const hits = log.filter((h) => h.name === name);
  for (let i = 1; i < hits.length; i++) {
    expect((hits[i] as Heard).at - (hits[i - 1] as Heard).at).toBeGreaterThanOrEqual(400);
  }
  return hits;
}

describe("work, near the owner", () => {
  it("chopping: the strokes are heard by both, the fall once each, the wood only by the one who chops", async () => {
    const w = await boot();
    await w.teleport(2, FAR.x, FAR.y);
    const me = w.pos(0);
    const tree = freeFrom(w.world(), Math.floor(me.x) - 2, Math.floor(me.y));
    w.rig.plant(tree.x, tree.y);
    await w.settle();
    const [owner, near, far] = w.pages as [Page, Page, Page];
    expect(tileAt(w.world(), tree.x, tree.y).tree).toBe(true);

    expect((await w.act(0, { type: "work", x: tree.x, y: tree.y })).outcome).toBe("accepted");
    await w.run(3000);
    expect(tileAt(w.world(), tree.x, tree.y).tree).toBe(false);
    const hits = strokes(owner.mixed, "chopHit");
    expect(hits.length).toBeGreaterThanOrEqual(2);
    expect(new Set(hits.map(label))).toEqual(new Set(["chopHit!"]));
    // The watcher sees the same swing: the same strokes, at his own distance.
    const seen = strokes(near.mixed, "chopHit");
    expect(Math.abs(seen.length - hits.length)).toBeLessThanOrEqual(1);
    expect(new Set(seen.map(label))).toEqual(new Set(["chopHit"]));
    expect(only(owner.raw, "treeFall")).toEqual(["treeFall"]);
    expect(only(near.raw, "treeFall")).toEqual(["treeFall"]);
    expect(only(owner.raw, "pickUp", "craftDone")).toEqual(["pickUp!"]);
    expect(only(near.raw, "pickUp", "craftDone")).toEqual([]);
    // Far away the strokes are wished (the swing clock is shared) but too quiet to play.
    expect(only(far.mixed, "chopHit", "treeFall", "pickUp")).toEqual([]);
    expect(only(far.raw, "treeFall", "pickUp")).toEqual([]);
  }, 120_000);

  it("an ore tile dug out by hand: the strokes, the ore, and the tile running out once", async () => {
    const w = await boot();
    const ore = w.rig.find((t) => t.ore !== null) as { x: number; y: number };
    const stand = freeFrom(w.world(), ore.x + 1, ore.y);
    await w.teleport(0, stand.x, stand.y);
    await w.teleport(1, stand.x + 2, stand.y + 1);
    await w.teleport(2, FAR.x, FAR.y);
    // One ore left in the tile: this dig ends it.
    const at = locate(ore.x, ore.y);
    const delta = deltaOf(w.world(), at.key);
    const left = tileAt(w.world(), ore.x, ore.y).left;
    delta.taken = { ...delta.taken, [at.index]: (delta.taken?.[at.index] ?? 0) + left - 1 };
    await w.settle();
    const [owner, near, far] = w.pages as [Page, Page, Page];
    expect(tileAt(w.world(), ore.x, ore.y).left).toBe(1);

    expect((await w.act(0, { type: "work", x: ore.x, y: ore.y })).outcome).toBe("accepted");
    await w.run(4000);
    expect(tileAt(w.world(), ore.x, ore.y).ore).toBeNull();
    const hits = strokes(owner.mixed, "mineHit");
    expect(hits.length).toBeGreaterThanOrEqual(2);
    expect(new Set(hits.map(label))).toEqual(new Set(["mineHit!"]));
    expect(new Set(strokes(near.mixed, "mineHit").map(label))).toEqual(new Set(["mineHit"]));
    expect(only(owner.raw, "oreOut")).toEqual(["oreOut"]);
    expect(only(near.raw, "oreOut")).toEqual(["oreOut"]);
    expect(only(owner.raw, "pickUp", "craftDone")).toEqual(["pickUp!"]);
    expect(only(far.mixed, "mineHit", "oreOut", "pickUp")).toEqual([]);
    expect(only(far.raw, "oreOut", "pickUp")).toEqual([]);
  }, 120_000);
});

/** The average ms between the hits of a log, from the first to the last. */
function beat(log: readonly Heard[], label_: string): number {
  const hits = log.filter((h) => label(h) === label_);
  expect(hits.length).toBeGreaterThanOrEqual(4);
  return ((hits.at(-1) as Heard).at - (hits[0] as Heard).at) / (hits.length - 1);
}

describe("trees, machines and tools, near the owner", () => {
  it("a plant: the planter hears it once, a guest near once, a guest far none; the tree growing up is heard near, not far", async () => {
    const w = await boot();
    w.rig.give(0, "sapling", 2);
    await w.teleport(2, FAR.x, FAR.y);
    await w.settle();
    const [owner, near, far] = w.pages as [Page, Page, Page];
    const me = w.pos(0);
    // Within the hand's reach: it is chopped down at the end.
    const spot = freeFrom(w.world(), Math.floor(me.x) - 2, Math.floor(me.y));
    const slot = invOf(w.r.world(), w.r.idOf(0)).findIndex((s) => s?.item === "sapling");
    const names = ["plant", "treeGrown", "treeFall"];

    expect((await w.act(0, { type: "plant", slot, x: spot.x, y: spot.y })).outcome).toBe(
      "accepted",
    );
    await w.run(1500);
    expect(tileAt(w.world(), spot.x, spot.y).young).toBeGreaterThan(0);
    expect(only(owner.raw, ...names)).toEqual(["plant!"]);
    expect(only(owner.mixed, ...names)).toEqual(["plant!"]);
    expect(only(near.raw, ...names)).toEqual(["plant"]);
    expect(only(near.mixed, ...names)).toEqual(["plant"]);
    expect(only(far.raw, ...names)).toEqual([]);
    w.clear();

    // Three minutes of play at ten times the speed: stage two is silent, the full tree is heard once.
    await w.tool(0, "rate", { rate: 10 });
    await w.run(20000);
    expect(tileAt(w.world(), spot.x, spot.y)).toMatchObject({ tree: true, young: 0 });
    expect(only(owner.raw, ...names)).toEqual(["treeGrown"]);
    expect(only(near.raw, ...names)).toEqual(["treeGrown"]);
    expect(only(near.mixed, ...names)).toEqual(["treeGrown"]);
    expect(only(far.raw, ...names)).toEqual([]);
    w.clear();

    // Felled, it is a full tree that goes.
    await w.tool(0, "rate", { rate: 1 });
    expect((await w.act(0, { type: "work", x: spot.x, y: spot.y })).outcome).toBe("accepted");
    await w.run(3000);
    expect(only(owner.raw, ...names)).toEqual(["treeFall"]);
    expect(only(near.raw, ...names)).toEqual(["treeFall"]);
  }, 180_000);

  it("a jammed smelter: Too much coal is heard once near, not far", async () => {
    const w = await boot();
    await w.teleport(2, FAR.x, FAR.y);
    await w.settle();
    const [owner, near, far] = w.pages as [Page, Page, Page];
    const me = w.pos(0);
    // A smelter with its row of belts and arm, on free land a few tiles from the owner.
    let spot: { x: number; y: number } | null = null;
    for (let dy = -9; dy <= 9 && !spot; dy++) {
      for (let dx = 4; dx <= 10 && !spot; dx++) {
        const x = Math.floor(me.x) + dx;
        const y = Math.floor(me.y) + dy;
        // The belts, the arm and the smelter's top row; then its bottom row.
        let ok = true;
        for (let tx = x - 3; tx <= x + 1; tx++) ok = ok && isFree(w.world(), tx, y);
        for (let tx = x; tx <= x + 1; tx++) ok = ok && isFree(w.world(), tx, y + 1);
        if (ok) spot = { x, y };
      }
    }
    if (!spot) throw new Error("no room for a smelter");
    const COAL = ["coal", "iron-ore", "iron-ore", "iron-ore"] as const;
    jamLine(w.rig, spot.x, spot.y, { r: "iron-plate", in: [0], f: 20 }, [...COAL], "iron-ore");
    await w.run(10000);
    expect(only(owner.raw, "jam")).toEqual(["jam"]);
    expect(only(near.raw, "jam")).toEqual(["jam"]);
    expect(only(near.mixed, "jam")).toEqual(["jam"]);
    expect(only(far.raw, "jam")).toEqual([]);
    // It stays jammed: nothing more is heard.
    w.clear();
    await w.run(5000);
    expect(only(owner.raw, "jam")).toEqual([]);
    expect(only(near.raw, "jam")).toEqual([]);
  }, 120_000);

  it("a tool makes the strikes twice as fast, for the one who holds it and for who watches", async () => {
    const w = await boot();
    const ore = w.rig.find((t) => t.ore !== null && t.left >= 8) as { x: number; y: number };
    const stand = freeFrom(w.world(), ore.x + 1, ore.y);
    await w.teleport(0, stand.x, stand.y);
    // The guest stands on another side of the ore, in reach too.
    const side = [
      [-1, 0],
      [0, 1],
      [0, -1],
      [1, 1],
      [1, -1],
      [-1, 1],
      [-1, -1],
    ].find(([dx, dy]) => isFree(w.world(), ore.x + (dx as number), ore.y + (dy as number))) as [
      number,
      number,
    ];
    await w.teleport(1, ore.x + side[0], ore.y + side[1]);
    await w.teleport(2, FAR.x, FAR.y);
    // The owner makes the iron pickaxe; the guest keeps the starter one.
    w.rig.give(0, "plank", 2);
    w.rig.give(0, "iron-plate", 2);
    await w.act(0, { type: "craft", recipe: "pickaxe", n: 1 });
    await w.run(1500);
    await w.settle();
    const [owner, guest] = w.pages as [Page, Page];

    expect((await w.act(0, { type: "work", x: ore.x, y: ore.y })).outcome).toBe("accepted");
    expect((await w.act(1, { type: "work", x: ore.x, y: ore.y })).outcome).toBe("accepted");
    await w.run(5000);
    // On the owner's page: his own tooled strikes against the guest's plain ones; the guest's page
    // has the same two the other way round, and hears the owner's at the same beat.
    const tooled = beat(owner.raw, "mineHit!");
    const plain = beat(owner.raw, "mineHit");
    expect(plain / tooled).toBeGreaterThan(1.6);
    expect(plain / tooled).toBeLessThan(2.4);
    const watched = beat(guest.raw, "mineHit"); // the owner's, tooled
    expect(beat(guest.raw, "mineHit!") / watched).toBeGreaterThan(1.6);
    expect(Math.abs(watched - tooled)).toBeLessThan(60);
  }, 120_000);
});

/** What changes in a world: the sounds a catch-up must never make. */
const WORLD_NEWS = ["place", "remove", "turn", "treeFall", "oreOut", "plant", "treeGrown", "jam"];

/** The page's own copy of the world has a building at (x, y). */
function pageHas(p: Page, w: World, x: number, y: number): boolean {
  const head = w.r.head();
  const cache = p.session.area?.get() as AreaCache;
  return buildingAt(cacheView(cache, head.seed, head.settings), x, y) !== undefined;
}

/** The page's copy of the chunk that holds (x, y): its version and which full install it is of. */
function pageChunk(p: Page, x: number, y: number): { ver?: number; whole?: number } {
  const cache = p.session.area?.get() as AreaCache;
  const { key } = locate(x, y);
  return { ver: chunkVersion(cache, key), whole: chunkWhole(cache, key) };
}

describe("a page that catches up is silent", () => {
  it("a chunk that comes in whole: a guest walks up to a built, planted corner", async () => {
    const w = await boot(2);
    // The guest stands out of the area its page is sent; the corner is 36 tiles east of it, along a
    // lane of free ground (rows of it three wide, so the walker's body is clear).
    let lane = 40;
    while (!laneFree(w.world(), 62, 92, lane)) lane++;
    await w.teleport(1, 62, lane);
    const row = freeRow(w.world(), 98, lane, 6);
    for (let i = 0; i < 6; i++) w.rig.put("belt", row.x + i, row.y, 0);
    const tree = freeFrom(w.world(), 98, row.y + 3);
    w.rig.plant(tree.x, tree.y);
    await w.settle();
    const guest = w.pages[1] as Page;
    expect(pageHas(guest, w, row.x, row.y)).toBe(false);

    await w.walkTo(1, 92);
    await w.run(6000);
    expect(pageHas(guest, w, row.x, row.y)).toBe(true);
    expect(only(guest.raw, ...WORLD_NEWS)).toEqual([]);

    // Now a chunk the guest listens to comes in whole again, with news in it: the owner lets go of
    // what it encoded (as when its cache is full), so it has no version left to build a diff on.
    const more = freeFrom(w.world(), tree.x + 1, tree.y);
    const before = pageChunk(guest, more.x, more.y);
    w.rig.put("belt", more.x, more.y, 0);
    w.r.world().area.chunks.delete(locate(more.x, more.y).key);
    await w.run(1500);
    expect(pageHas(guest, w, more.x, more.y)).toBe(true);
    expect(pageChunk(guest, more.x, more.y).whole).not.toBe(before.whole);
    expect(only(guest.raw, ...WORLD_NEWS)).toEqual([]);
  }, 120_000);

  it("a reconnect: what happened while the guest was away is not news", async () => {
    const w = await boot(2);
    const slot = belts(w, 20);
    await w.settle();
    const guest = w.pages[1] as Page;
    const me = w.pos(0);
    const at = freeFrom(w.world(), Math.floor(me.x) - 3, Math.floor(me.y) + 2);

    await w.r.t.disconnect(1);
    expect((await w.act(0, place(slot, at.x, at.y, 0))).outcome).toBe("accepted");
    await w.run(1500);
    expect(pageHas(guest, w, at.x, at.y)).toBe(false);
    w.clear();
    await w.r.t.reconnect(1);
    await w.run(8000);
    expect(pageHas(guest, w, at.x, at.y)).toBe(true);
    expect(only(guest.raw, ...WORLD_NEWS)).toEqual([]);
  }, 120_000);

  it("a restart of the owner's world: every page gets the world again and hears nothing", async () => {
    const w = await boot(2);
    const slot = belts(w, 20);
    await w.settle();
    const me = w.pos(0);
    const at = freeFrom(w.world(), Math.floor(me.x) - 3, Math.floor(me.y) + 2);
    expect((await w.act(0, place(slot, at.x, at.y, 0))).outcome).toBe("accepted");
    await w.run(1500);
    w.clear();
    // Built just as the restart begins: no page hears of it before the world comes again.
    const more = freeFrom(w.world(), at.x + 1, at.y);
    w.rig.put("belt", more.x, more.y, 0);
    for (const p of w.pages) expect(pageHas(p, w, more.x, more.y)).toBe(false);
    await w.r.t.restart();
    await w.run(10000);
    for (const p of w.pages) {
      expect(only(p.raw, ...WORLD_NEWS)).toEqual([]);
      expect(pageHas(p, w, at.x, at.y)).toBe(true);
      expect(pageHas(p, w, more.x, more.y)).toBe(true);
    }
  }, 120_000);

  it("a walk back to a chunk that changed while the guest was away", async () => {
    const w = await boot(2);
    const slot = belts(w, 20);
    await w.settle();
    const guest = w.pages[1] as Page;
    const me = w.pos(0);
    const row = freeRow(w.world(), Math.floor(me.x) - 3, Math.floor(me.y) + 2, 4);
    const end = { x: row.x + 3, y: row.y };
    // Away: out of hearing of the row's end, but near enough that its chunk is still sent.
    await w.teleport(1, (Math.floor(end.x / 16) + 2) * 16 + 4, 52);
    await w.run(SETTLE_MS);
    w.clear();
    const before = pageChunk(guest, end.x, end.y);

    for (let i = 0; i < 4; i++) {
      expect((await w.act(0, place(slot, row.x + i, row.y, 0))).outcome).toBe("accepted");
    }
    await w.run(1500);
    // The guest's page got it as a diff, while it was out of hearing.
    expect(pageHas(guest, w, end.x, end.y)).toBe(true);
    expect(pageChunk(guest, end.x, end.y).whole).toBe(before.whole);
    expect(pageChunk(guest, end.x, end.y).ver).not.toBe(before.ver);
    expect(only(guest.raw, ...WORLD_NEWS)).toEqual([]);
    w.clear();

    await w.walkTo(1, 68);
    await w.run(6000);
    expect(only(guest.raw, ...WORLD_NEWS)).toEqual([]);
    // The owner, who was here all the time, heard nothing of it either.
    expect(only((w.pages[0] as Page).raw, ...WORLD_NEWS)).toEqual([]);
  }, 180_000);
});

describe("the rest of the sounds, over the session", () => {
  it("the day: passed, new, failed, and the round's end (the page's sound, not the director's)", async () => {
    const w = await boot();
    await w.settle();
    const state = ["dayPassed", "dayFailed", "newDay", "gameOver", "prices"];
    await w.tool(0, "quota");
    await w.tool(0, "dayEnd");
    await w.run(1500);
    for (const p of w.pages) expect(only(p.raw, ...state)).toEqual(["dayPassed!"]);
    w.clear();
    expect((await w.act(0, { type: "continueDay" })).outcome).toBe("accepted");
    await w.run(1500);
    for (const p of w.pages) expect(only(p.raw, ...state)).toEqual(["newDay!"]);
    w.clear();
    // The price slip is the board's: when it opens, it sounds.
    (w.pages[1] as Page).slip = true;
    await w.run(500);
    expect(only((w.pages[1] as Page).raw, ...state)).toEqual(["prices!"]);
    w.clear();

    // A day that ends short of the quota fails the round.
    await w.tool(0, "dayEnd");
    await w.run(1500);
    for (const p of w.pages) expect(only(p.raw, ...state)).toEqual(["dayFailed!"]);
    w.clear();
    expect((await w.act(0, { type: "finish" })).outcome).toBe("accepted");
    await w.run(1500);
    // The end of the round is the page's, not the director's: the room's phase "ended" makes no
    // sound here, however the frames look.
    for (const p of w.pages) {
      expect(p.session.getSnapshot().phase).toBe("ended");
      expect(only(p.raw, ...state)).toEqual([]);
    }
  }, 120_000);

  it("people: a line of chat, someone sits down, someone leaves", async () => {
    const w = await boot(2);
    await w.settle();
    const [owner, guest] = w.pages as [Page, Page];

    expect(guest.session.chat.send("hello")).toBe("sent");
    await w.run(500);
    expect(only(owner.raw, "chat")).toEqual(["chat!"]);
    expect(only(guest.raw, "chat")).toEqual([]);
    w.clear();

    const seat = await w.r.t.addPlayer("Dee");
    await w.run(500);
    const id = w.r.t.sessions[seat]?.getSnapshot().me as string;
    owner.session.letIn(id);
    await w.run(1500);
    expect(only(owner.raw, "joined", "left")).toEqual(["joined!"]);
    expect(only(guest.raw, "joined", "left")).toEqual(["joined!"]);
    w.clear();

    w.r.t.sessions[seat]?.leave();
    await w.run(1500);
    expect(only(owner.raw, "joined", "left")).toEqual(["left!"]);
    expect(only(guest.raw, "joined", "left")).toEqual(["left!"]);
  }, 120_000);

  it("what the player does: select, move, sell, craft, refuse, open and close", async () => {
    const w = await boot(1);
    w.rig.give(0, "iron-ore", 3);
    w.rig.give(0, "plank", 1);
    w.rig.give(0, "gear", 1);
    await w.settle();
    const owner = w.pages[0] as Page;
    const own = [
      ...["select", "moveItem", "sell", "turn", "refused"],
      ...["craftDone", "pickUp", "open", "close"],
    ];
    const inv = () => invOf(w.r.world(), w.r.idOf(0));
    const slotOf = (item: string) => inv().findIndex((s) => s?.item === item);
    const heard = async (ms = 300): Promise<string[]> => {
      await w.run(ms);
      const out = only(owner.raw, ...own);
      w.clear();
      return out;
    };

    expect((await w.act(0, { type: "move", from: slotOf("iron-ore"), to: 9 })).outcome).toBe(
      "accepted",
    );
    expect(await heard()).toEqual(["moveItem!"]);
    expect((await w.act(0, { type: "sell", slot: 9 })).outcome).toBe("accepted");
    expect(await heard()).toEqual(["sell!"]);
    // A refusal sounds once: the answer's, not the page's own note.
    const far = place(slotOf("plank"), 5, 5, 0);
    expect((await w.act(0, far)).outcome).toBe("refused");
    expect(await heard()).toEqual(["refused!"]);
    // A craft queued is a select; the item that comes out of it, a craftDone.
    expect((await w.act(0, { type: "craft", recipe: "belt", n: 1 })).outcome).toBe("accepted");
    expect(await heard(100)).toEqual(["select!"]);
    expect(await heard(8000)).toEqual(["craftDone!"]);
    // The page's own sounds.
    w.ui(0, "select");
    w.ui(0, "turn");
    w.ui(0, "refused");
    owner.open = 2;
    await w.run(300);
    owner.open = 0;
    expect(await heard()).toEqual(["select!", "turn!", "refused!", "open!", "close!"]);
  }, 120_000);

  it("a bump into the water, once, and again only after a step", async () => {
    const w = await boot(1);
    const shore = { x: 0, y: 0 };
    for (let y = 70; y < 90 && shore.x === 0; y++) {
      for (let x = 25; x < 40; x++) {
        if (isFree(w.world(), x, y) && tileAt(w.world(), x - 1, y).ground !== GROUND) {
          shore.x = x;
          shore.y = y;
          break;
        }
      }
    }
    expect(shore.x).toBeGreaterThan(0);
    await w.teleport(0, shore.x, shore.y);
    await w.settle();
    const owner = w.pages[0] as Page;
    const push = async (x: number, ms: number): Promise<void> => {
      owner.push = { x, y: 0 };
      owner.handle.setControls({ x, y: 0, vw: 32, vh: 32 });
      await w.run(ms);
    };
    await push(-1, 3000);
    expect(only(owner.raw, "bump")).toEqual(["bump!"]);
    // Walking the other way and back to the shore: a second one.
    await push(1, 500);
    await push(-1, 3000);
    expect(only(owner.raw, "bump")).toEqual(["bump!", "bump!"]);
  }, 120_000);

  it("steps: every three tiles, for the walker and for a guest who sees him", async () => {
    const w = await boot(2);
    await w.settle();
    const [owner, guest] = w.pages as [Page, Page];
    const from = w.pos(1).x;
    await w.walkTo(1, from + 12);
    await w.run(500);
    const mine = only(guest.raw, "step");
    const theirs = only(owner.raw, "step");
    expect(new Set(mine)).toEqual(new Set(["step!"]));
    expect(new Set(theirs)).toEqual(new Set(["step"]));
    const walked = Math.abs(w.pos(1).x - from);
    expect(mine.length).toBe(Math.floor(walked / 3));
    expect(Math.abs(theirs.length - mine.length)).toBeLessThanOrEqual(1);
  }, 120_000);

  it("the machines hum: a mine, a smelter, a crafter, a line of belts and an arm", async () => {
    const w = await boot(1);
    const me = w.pos(0);
    const mine = w.rig.mineSpot("iron-ore", 2) as { x: number; y: number };
    w.rig.put("mine", mine.x, mine.y, 0);
    const smelter = freeFrom(w.world(), Math.floor(me.x) - 6, Math.floor(me.y) - 4);
    w.rig.put("smelter", smelter.x, smelter.y, 0);
    Object.assign(w.rig.machineAt(smelter.x, smelter.y) as object, {
      r: "iron-plate",
      in: [3],
      f: 3,
    });
    const crafter = freeFrom(w.world(), Math.floor(me.x) + 2, Math.floor(me.y) - 4);
    w.rig.put("crafter-1", crafter.x, crafter.y, 0);
    Object.assign(w.rig.machineAt(crafter.x, crafter.y) as object, { r: "gear", in: [3] });
    // A run of belts full of ore, an arm at its end and a chest: the arm moves, the belts carry.
    const row = freeRow(w.world(), Math.floor(me.x) - 4, Math.floor(me.y) + 2, 8);
    for (let i = 0; i < 6; i++) w.rig.put("belt", row.x + i, row.y, 0);
    w.rig.put("arm", row.x + 6, row.y, 0);
    w.rig.put("chest", row.x + 7, row.y, 0);
    for (let j = 0; j < 6; j++) {
      const q: ["iron-ore", number][] = [["iron-ore", 4]];
      w.rig.fill(row.x + 5 - j, row.y, q);
    }
    await w.run(6000);
    const owner = w.pages[0] as Page;
    expect([...owner.loops].sort()).toEqual([...LOOP_NAMES].sort());
  }, 120_000);
});

describe("the end of the file", () => {
  vitestIt(
    "every name in EFFECTS and LOOPS is heard when the session tests are run again here",
    async () => {
      HEARD.clear();
      expect(SCENARIOS.length).toBeGreaterThan(10);
      for (const scenario of SCENARIOS) await scenario();
      // `gameOver` is the one sound that is not the director's: `useSounds` plays it when the shell's
      // phase turns "ended" (`useSounds.test.tsx` hears it from the hook).
      const names = [...EFFECT_NAMES, ...LOOP_NAMES].filter((n) => n !== HOOK_SOUND);
      expect(names.filter((n) => !HEARD.has(n))).toEqual([]);
    },
    300_000,
  );
});
