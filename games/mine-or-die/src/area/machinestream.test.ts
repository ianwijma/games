/**
 * 3A "Sync", the opened machine: a piece `{k: "mc", id, x, y, s}` to the opener only. The first
 * groups run the host's hook and a guest cache (`link`, JSON between); the last group runs over the
 * real session (`openTable`), which `npm run test:async` runs again behind a delayed worker port.
 */
import { describe, expect, it } from "vitest";
import { pitCentre } from "../gen";
import { M } from "../messages";
import { type Rig, rigFrom } from "../testing";
import { SMELTER_COAL_TICKS } from "../tuning";
import type { BuildingKind, MachineState } from "../types";
import { buildingAt, deltaOf, locate } from "../world";
import { applyArea, createAreaCache, openedMachine, resetArea, wantMachine } from "./guest";
import { openTable, type TableRig } from "./harness";
import { machineSlots, seatAreaOf } from "./host";
import { link, rigOf } from "./link";
import { digest, factory, runTo } from "./scene";
import { trace } from "./trace";
import type { Json, MachinePiece } from "./wire";

const SIDE = 512;
const C = pitCentre(SIDE);
const X = C + 5;
const Y = C + 6;
const KEY = `${Math.floor(X / 16)},${Math.floor(Y / 16)}`;

/** A smelter or crafter at (x, y) with the fields of `patch` set. */
function station(
  rig: Rig,
  kind: BuildingKind,
  x: number,
  y: number,
  patch: Partial<MachineState> = {},
) {
  const b = rig.put(kind, x, y, 0);
  const m = rig.machineAt(x, y) as MachineState;
  // A copy: a craft changes `in` in place, and a patch is shared between tables.
  Object.assign(m, structuredClone(patch));
  return { b, m };
}

/** A rig of 3 seats with a working, partly filled smelter, and seat 1 standing next to it. */
function opening() {
  const rig = rigOf(3, SIDE);
  const made = station(rig, "smelter", X, Y, {
    r: "iron-plate",
    in: [3],
    f: 2,
    b: 5,
    out: 4,
    w: 1,
    t: 10,
  });
  for (let seat = 0; seat < 3; seat++) rig.place(seat, X - 1.5, Y + 0.5);
  const links = [link(rig, 0), link(rig, 1), link(rig, 2)];
  return { rig, ...made, links };
}

const mcOf = (pieces: readonly Json[]): MachinePiece[] =>
  pieces.filter((p) => (p as { k: string }).k === "mc") as unknown as MachinePiece[];

/** The seat opens the machine at (x, y), meaning the building that stands there now. */
const open = (rig: Rig, seat: number, x = X, y = Y): void => {
  rig.act(seat, { type: "openMachine", x, y, id: buildingAt(rig.world, x, y)?.id ?? 0 });
};

describe("an opened machine goes to the opener only", () => {
  it("the opener gets the exact slots, nobody else gets any", () => {
    const { rig, b, links } = opening();
    const [l0, l1, l2] = links as [
      ReturnType<typeof link>,
      ReturnType<typeof link>,
      ReturnType<typeof link>,
    ];
    wantMachine(l1.cache, { id: b.id, x: X, y: Y });
    wantMachine(l2.cache, { id: b.id, x: X, y: Y });
    for (const l of links) l.step();
    open(rig, 1);
    const got = mcOf(l1.step());
    // By hand: 3 inputs, 2 coal, 5 ticks of burning left, 4 plates, 10 ticks into the craft; at
    // work (a craft in hand, coal burning).
    expect(got).toEqual([
      {
        k: "mc",
        id: b.id,
        x: X,
        y: Y,
        s: { r: "iron-plate", in: [3], f: 2, b: 5, out: 4, t: 10, st: "working" },
      },
    ]);
    expect(openedMachine(l1.cache)?.s?.out).toBe(4);
    for (let i = 0; i < 20; i++) {
      rig.run(4);
      expect(mcOf(l0.step())).toEqual([]);
      expect(mcOf(l2.step())).toEqual([]);
      l1.step();
    }
    expect(openedMachine(l0.cache)).toBeNull();
    expect(openedMachine(l2.cache)).toBeNull();
    // Nothing about a machine is in the head, and the chunk carries only the picture.
    expect(JSON.stringify(rig.head)).not.toContain('"machine":');
    const chunk = JSON.stringify(l0.cache.chunks.get(KEY)?.content);
    expect(chunk).toContain('"mc"');
    expect(chunk).not.toContain('"out":4');
  });

  it("follows the machine at most 4 times a second", () => {
    const { rig, links } = opening();
    const l = links[1] as ReturnType<typeof link>;
    const m = rig.machineAt(X, Y) as MachineState;
    // A machine that stands still: only its output changes, by hand.
    Object.assign(m, { in: [1], f: undefined, b: undefined, w: undefined, t: 0, out: 0 });
    open(rig, 1);
    let sent = 0;
    for (let i = 0; i < 40; i++) {
      rig.step();
      rig.world.area.stamp += 3; // actions raise the stamp too: it must not count
      m.out = 1 + (i % 15);
      sent += mcOf(l.step()).length;
    }
    // The first at once (tick 1), then every 8 ticks at the earliest: at ticks 1, 9, 17, 25 and 33.
    expect(sent).toBe(5);
  });

  it("sends nothing while nothing changed", () => {
    const { rig, m, links } = opening();
    const l = links[1] as ReturnType<typeof link>;
    Object.assign(m, { w: undefined, t: 0, b: undefined, f: undefined });
    open(rig, 1);
    expect(mcOf(l.step())).toHaveLength(1);
    for (let i = 0; i < 10; i++) {
      rig.run(10);
      expect(mcOf(l.step())).toEqual([]);
    }
  });
});

describe("what opens and closes it", () => {
  it("is refused out of reach, off a machine and outside the day", () => {
    const { rig } = opening();
    expect(() => open(rig, 1, X - 6, Y)).toThrow(M.notAMachine);
    const far = rig.head.players[rig.ids[1] as string];
    if (far) far.x += 20;
    expect(() => open(rig, 1)).toThrow(M.tooFar);
    if (far) far.x -= 20;
    rig.head.phase = "shift";
    expect(() => open(rig, 1)).toThrow(M.dayOver);
  });

  it("is refused when the building on the tile is not the one the page tapped", () => {
    const { rig, b } = opening();
    const act = (id: number) => () => rig.act(1, { type: "openMachine", x: X, y: Y, id });
    expect(act(b.id)).not.toThrow();
    rig.act(1, { type: "closeInv" });
    // Crafter II stands where Crafter I stood: another id on the same tile.
    expect(act(b.id + 1)).toThrow(M.machineReplaced);
    expect(seatAreaOf(rig.world, rig.ids[1] as string).mcOpen).toBeNull();
  });

  it("a seat has one thing open: a machine replaces an inventory and the other way round; closeInv closes either", () => {
    const { rig } = opening();
    const s = () => seatAreaOf(rig.world, rig.ids[1] as string);
    rig.act(1, { type: "openInv", player: rig.ids[0] as string });
    expect([s().invOpen, s().mcOpen]).toEqual([rig.ids[0], null]);
    open(rig, 1);
    expect(s().invOpen).toBeNull();
    expect(s().mcOpen).toMatchObject({ x: X, y: Y });
    rig.act(1, { type: "openInv", player: rig.ids[0] as string });
    expect([s().invOpen, s().mcOpen]).toEqual([rig.ids[0], null]);
    open(rig, 1);
    rig.act(1, { type: "closeInv" });
    expect([s().invOpen, s().mcOpen]).toEqual([null, null]);
    // A refused open changes nothing.
    rig.act(1, { type: "openInv", player: rig.ids[0] as string });
    expect(() => open(rig, 1, X + 20, Y)).toThrow();
    expect(s().invOpen).toBe(rig.ids[0]);
  });

  it("closes once when the opener walks out of reach, and then sends nothing", () => {
    const { rig, b, m, links } = opening();
    const l = links[1] as ReturnType<typeof link>;
    wantMachine(l.cache, { id: b.id, x: X, y: Y });
    open(rig, 1);
    expect(mcOf(l.step())).toHaveLength(1);
    const p = rig.head.players[l.id];
    if (p) p.x += 40;
    expect(mcOf(l.step())).toEqual([{ k: "mc", id: b.id, x: X, y: Y, s: null }]);
    expect(openedMachine(l.cache)?.s).toBeNull();
    expect(seatAreaOf(rig.world, l.id).mcOpen).toBeNull();
    m.out += 1;
    rig.run(20);
    expect(mcOf(l.step())).toEqual([]);
    // Back in reach it stays closed until it is asked for again.
    if (p) p.x -= 40;
    expect(mcOf(l.step())).toEqual([]);
  });

  it("closes when the building is removed, and when another stands on its tile", () => {
    const gone = (rig: Rig): void => {
      const { key, index } = locate(X, Y);
      const delta = deltaOf(rig.world, key);
      delete delta.b?.[index];
      delete delta.machine?.[index];
    };
    for (const next of [null, "smelter", "chest"] as const) {
      const { rig, b, links } = opening();
      const l = links[1] as ReturnType<typeof link>;
      open(rig, 1);
      expect(mcOf(l.step())).toHaveLength(1);
      gone(rig);
      let other = -1;
      if (next === "smelter")
        other = station(rig, "smelter", X, Y, { r: "iron-plate", in: [3] }).b.id;
      else if (next === "chest") other = rig.put("chest", X, Y, 0).id;
      expect(other).not.toBe(b.id);
      expect(mcOf(l.step()), String(next)).toEqual([{ k: "mc", id: b.id, x: X, y: Y, s: null }]);
      expect(seatAreaOf(rig.world, l.id).mcOpen).toBeNull();
      rig.run(10);
      expect(mcOf(l.step())).toEqual([]);
    }
  });

  it("closes at the day's end", () => {
    const { rig, b, links } = opening();
    const l = links[1] as ReturnType<typeof link>;
    open(rig, 1);
    l.step();
    rig.head.phase = "shift";
    expect(mcOf(l.step())).toEqual([{ k: "mc", id: b.id, x: X, y: Y, s: null }]);
    expect(mcOf(l.step())).toEqual([]);
  });
});

describe("a stream that restarts, and a piece in flight", () => {
  it("the open panel streams again after an area reset, with or without the owner remembering it", () => {
    const { rig, b, m, links } = opening();
    const l = links[1] as ReturnType<typeof link>;
    // A machine that stands still, so the slots are the same each time.
    Object.assign(m, { f: undefined, b: undefined, w: undefined, t: 0 });
    wantMachine(l.cache, { id: b.id, x: X, y: Y });
    open(rig, 1);
    const first = mcOf(l.step());
    expect(first).toHaveLength(1);
    expect(mcOf(l.step())).toEqual([]);
    // The stream restarts and the owner still has it open: the same slots go out again, whole,
    // once the rate limit allows (8 ticks since the last).
    l.reconnect();
    expect(l.cache.resets).toBe(1);
    rig.run(8);
    expect(mcOf(l.step())).toEqual(first);
    // The owner lost the seat's record (a reloaded world): nothing until the page asks again,
    // which it does as the cache's `resets` moves.
    rig.world.area.seats.delete(l.id);
    l.reconnect();
    expect(l.cache.resets).toBe(2);
    rig.run(8);
    expect(mcOf(l.step())).toEqual([]);
    open(rig, 1);
    expect(mcOf(l.step())).toEqual(first);
    expect(l.cache.wantMachine).toEqual({ id: b.id, x: X, y: Y });
  });

  it("a piece still on its way after Close opens nothing, and a piece for another machine neither", () => {
    const { rig, b, links } = opening();
    const l = links[1] as ReturnType<typeof link>;
    const other = station(rig, "smelter", X + 3, Y, { r: "brick", in: [1] });
    wantMachine(l.cache, { id: b.id, x: X, y: Y });
    open(rig, 1);
    const [late] = mcOf(l.step());
    expect(openedMachine(l.cache)?.id).toBe(b.id);
    // Close: the page stops wanting it and tells the owner; the piece sent just before arrives after.
    wantMachine(l.cache, null);
    rig.act(1, { type: "closeInv" });
    expect(openedMachine(l.cache)).toBeNull();
    applyArea(l.cache, JSON.parse(JSON.stringify(late)));
    expect(openedMachine(l.cache)).toBeNull();
    expect(mcOf(l.step())).toEqual([]);
    // The same for a machine the page switched away from.
    wantMachine(l.cache, { id: b.id, x: X, y: Y });
    wantMachine(l.cache, { id: other.b.id, x: X + 3, y: Y });
    applyArea(l.cache, JSON.parse(JSON.stringify(late)));
    expect(openedMachine(l.cache)).toBeNull();
    open(rig, 1, X + 3, Y);
    expect(mcOf(l.step())).toHaveLength(1);
    expect(openedMachine(l.cache)?.id).toBe(other.b.id);
  });
});

describe("what a guest takes of an mc piece", () => {
  const piece = (over: Record<string, unknown> = {}, s: Record<string, unknown> = {}) => ({
    k: "mc",
    id: 7,
    x: 300,
    y: 301,
    s: { r: "iron-plate", in: [2], f: 3, b: 100, out: 5, t: 20, st: "working", ...s },
    ...over,
  });
  const taken = (d: unknown): MachinePiece | null => {
    const cache = createAreaCache();
    wantMachine(cache, { id: 7, x: 300, y: 301 });
    applyArea(cache, d);
    return openedMachine(cache);
  };

  it("takes a whole piece, and a close", () => {
    expect(taken(piece())).toEqual(piece());
    expect(
      taken(piece({}, { r: null, in: [], f: 0, b: 0, out: 0, t: 0, st: "norecipe" }))?.s?.r,
    ).toBeNull();
    expect(taken(piece({ s: null }))).toEqual({ k: "mc", id: 7, x: 300, y: 301, s: null });
    // The most the rules allow: 20 of everything, the longest burn.
    expect(taken(piece({}, { in: [20], f: 20, out: 20, b: SMELTER_COAL_TICKS }))).not.toBeNull();
    expect(taken(piece({}, { r: "machine-kit", in: [1, 2, 3] }))?.s?.in).toEqual([1, 2, 3]);
  });

  it("drops what it did not ask for, as it is told it", () => {
    const loose = piece({}, { extra: 1 }) as { s: Record<string, unknown> };
    expect(Object.keys(taken(loose)?.s ?? {}).sort()).toEqual([
      "b",
      "f",
      "in",
      "out",
      "r",
      "st",
      "t",
    ]);
  });

  it("refuses a wrong shape, count, recipe or status", () => {
    const bad: [string, unknown][] = [
      ["no s", { k: "mc", id: 7, x: 300, y: 301 }],
      ["s an array", piece({ s: [] })],
      ["s a string", piece({ s: "x" })],
      ["id a string", piece({ id: "7" })],
      ["id negative", piece({ id: -7 })],
      ["x negative", piece({ x: -1 })],
      ["x off the map", piece({ x: 65_536 })],
      ["y fractional", piece({ y: 1.5 })],
      ["unknown recipe", piece({}, { r: "plutonium" })],
      ["inherited name", piece({}, { r: "toString" })],
      ["recipe a number", piece({}, { r: 0 })],
      ["too many inputs", piece({}, { in: [1, 2] })],
      ["too few inputs", piece({}, { r: "machine-kit", in: [1] })],
      ["inputs with no recipe", piece({}, { r: null, in: [0] })],
      ["input 21", piece({}, { in: [21] })],
      ["input -1", piece({}, { in: [-1] })],
      ["input 1.5", piece({}, { in: [1.5] })],
      ["input a string", piece({}, { in: ["1"] })],
      ["in not an array", piece({}, { in: 1 })],
      ["fuel 21", piece({}, { f: 21 })],
      ["fuel -1", piece({}, { f: -1 })],
      ["output 21", piece({}, { out: 21 })],
      ["burn too long", piece({}, { b: SMELTER_COAL_TICKS + 1 })],
      ["burn -1", piece({}, { b: -1 })],
      ["t -1", piece({}, { t: -1 })],
      ["t NaN", piece({}, { t: Number.NaN })],
      ["status unknown", piece({}, { st: "exploding" })],
      ["status a number", piece({}, { st: 0 })],
    ];
    for (const [name, d] of bad) expect(taken(d), name).toBeNull();
  });

  it("keeps what it had when a bad piece comes", () => {
    const cache = createAreaCache();
    wantMachine(cache, { id: 7, x: 300, y: 301 });
    applyArea(cache, piece());
    applyArea(cache, piece({}, { out: 99 }));
    expect(openedMachine(cache)?.s?.out).toBe(5);
    resetArea(cache);
    expect(openedMachine(cache)?.s?.out).toBe(5); // the page asks again; what it shows stays meanwhile
  });
});

// -- over the real session ---------------------------------------------------------------------------

/** Puts a smelter three tiles from seat 0 and returns where it stands. */
function machineNearSeat(r: TableRig, patch: Partial<MachineState>, dx = 3) {
  const rig = rigFrom(r.head(), r.world());
  const me = r.head().players[r.idOf(0)] as { x: number; y: number };
  const x = Math.floor(me.x) + dx;
  const y = Math.floor(me.y);
  return { ...station(rig, "smelter", x, y, patch), x, y };
}

/** A tool jump: a cheat that may be refused for a while (rate limit, blocked tile). */
async function jump(r: TableRig, seat: number, x: number, y: number): Promise<void> {
  let done = false;
  for (let d = 0; d < 20 && !done; d++) {
    const answer = await r.t.tool(seat, "teleport", { x: x + (d % 5), y: y + Math.floor(d / 5) });
    done = answer.outcome === "accepted";
    if (!done) await r.t.advance(700);
  }
  expect(done).toBe(true);
}

describe("an opened machine over the real session", () => {
  const STILL: Partial<MachineState> = { r: "iron-plate", in: [1], out: 4 };

  it("reaches the opener and nobody else, and closes on reach, removal and replacement", async () => {
    const r = await openTable(3, { side: 512 });
    const { b, m, x, y } = machineNearSeat(r, STILL);
    const caches = [0, 1, 2].map((s) => r.cacheOf(s));
    for (const cache of caches) wantMachine(cache, { id: b.id, x, y }); // seats 0 and 2 ask nothing of the host
    const tr = trace(r);
    const home = r.head().players[r.idOf(1)] as { x: number; y: number };
    const at = { x: Math.floor(home.x), y: Math.floor(home.y) };
    expect((await r.t.act(1, { type: "openMachine", x, y, id: b.id })).outcome).toBe("accepted");
    await r.t.advance(1_000);
    const opened = openedMachine(caches[1] as never);
    expect(opened?.s).toEqual(machineSlots(r.world(), b, m));
    expect(opened?.s).toEqual({ r: "iron-plate", in: [1], f: 0, b: 0, out: 4, t: 0, st: "nofuel" });
    for (const seat of [0, 2]) {
      expect(openedMachine(caches[seat] as never), `seat ${seat}`).toBeNull();
      expect(tr.pieces(r.idOf(seat)).filter((p) => p.kind === "mc")).toEqual([]);
    }
    // A change in the machine follows.
    m.out = 9;
    await r.t.advance(1_000);
    expect(openedMachine(caches[1] as never)?.s?.out).toBe(9);

    // Out of reach: closed, and nothing after.
    await jump(r, 1, at.x + 20, at.y);
    await r.t.advance(1_000);
    expect(openedMachine(caches[1] as never)?.s).toBeNull();
    const count = () => tr.pieces(r.idOf(1)).filter((p) => p.kind === "mc").length;
    const closed = count();
    m.out = 11;
    await r.t.advance(1_000);
    expect(count()).toBe(closed);

    // Back, asked again, then the building is removed.
    await jump(r, 1, at.x, at.y);
    expect((await r.t.act(1, { type: "openMachine", x, y, id: b.id })).outcome).toBe("accepted");
    await r.t.advance(1_000);
    expect(openedMachine(caches[1] as never)?.s?.out).toBe(11);
    const { key, index } = locate(x, y);
    const delta = deltaOf(r.world(), key);
    delete delta.b?.[index];
    delete delta.machine?.[index];
    await r.t.advance(1_000);
    expect(openedMachine(caches[1] as never)?.s).toBeNull();

    // A new machine on the same tile is another building: the old id stays closed.
    const next = machineNearSeat(r, STILL);
    expect(next.b.id).not.toBe(b.id);
    expect(
      (await r.t.act(1, { type: "openMachine", x: next.x, y: next.y, id: next.b.id })).outcome,
    ).toBe("accepted");
    wantMachine(caches[1] as never, { id: next.b.id, x: next.x, y: next.y });
    await r.t.advance(1_000);
    expect(openedMachine(caches[1] as never)?.id).toBe(next.b.id);
    expect(openedMachine(caches[1] as never)?.s?.out).toBe(4);
    const rig = rigFrom(r.head(), r.world());
    const again = locate(next.x, next.y);
    const gone = deltaOf(r.world(), again.key);
    delete gone.b?.[again.index];
    delete gone.machine?.[again.index];
    const swapped = station(rig, "smelter", next.x, next.y, STILL);
    await r.t.advance(1_000);
    expect(swapped.b.id).not.toBe(next.b.id);
    expect(openedMachine(caches[1] as never)).toMatchObject({ id: next.b.id, s: null });
    tr.off();
  }, 120_000);

  it("a piece in flight at Close opens nothing", async () => {
    const r = await openTable(2, { side: 512 });
    const { b, x, y } = machineNearSeat(r, { r: "iron-plate", in: [3], f: 2, b: 5, w: 1, t: 10 });
    const cache = r.cacheOf(1);
    wantMachine(cache, { id: b.id, x, y });
    expect((await r.t.act(1, { type: "openMachine", x, y, id: b.id })).outcome).toBe("accepted");
    await r.t.advance(1_000);
    expect(openedMachine(cache)?.id).toBe(b.id);
    // The machine works, so a piece goes out every 8 ticks (267 ms): in 600 ms at least two are
    // placed, and with 1,000 ms added to everything the seat receives, none has arrived yet.
    const undo = r.t.delay(1, "down", 1_000);
    await r.t.advance(600);
    wantMachine(cache, null);
    expect(openedMachine(cache)).toBeNull();
    expect((await r.t.act(1, { type: "closeInv" })).outcome).toBe("accepted");
    undo();
    await r.t.advance(3_000);
    // The pieces placed before Close have arrived by now, and opened nothing.
    expect(openedMachine(cache)).toBeNull();
    expect(seatAreaOf(r.world(), r.idOf(1)).mcOpen).toBeNull();
  }, 60_000);
});

describe("an owner drop with machines partly filled", () => {
  const PARTLY: Partial<MachineState> = {
    r: "iron-plate",
    in: [3],
    f: 2,
    b: 7,
    out: 4,
    w: 1,
    t: 10,
  };
  const STILL: Partial<MachineState> = { r: "copper-plate", in: [2], out: 6 };

  /** The D5-like world and two smelters: one at work, one standing with its slots part full. */
  async function table(): Promise<{ r: TableRig; open: { id: number; x: number; y: number } }> {
    const r = await openTable(3, { side: 512 }, 21);
    factory(r);
    machineNearSeat(r, PARTLY, 3);
    const still = machineNearSeat(r, STILL, 5);
    return { r, open: { id: still.b.id, x: still.x, y: still.y } };
  }

  it("loses nothing against a run that never dropped, and the open panel streams again after the new stream", async () => {
    const { r, open } = await table();
    const { t } = r;
    await t.advance(1_000);
    const cache = r.cacheOf(1);
    wantMachine(cache, open);
    expect(
      (await t.act(1, { type: "openMachine", x: open.x, y: open.y, id: open.id })).outcome,
    ).toBe("accepted");
    await t.advance(500);
    expect(openedMachine(cache)?.s).toMatchObject({ r: "copper-plate", in: [2], out: 6 });
    const tr = trace(r);
    const resets = cache.resets;
    const epoch0 = r.round().worldEpoch as number;
    const worker = r.world();
    const release = t.holdConfirmations();
    await t.advance(1_500);
    await t.disconnect(0);
    await t.advance(200);
    await t.reconnect(0);
    await release();
    await t.advance(3_000);
    expect(r.world()).toBe(worker);
    expect(r.round().worldEpoch).toBe(epoch0 + 1);
    // Every seat's stream started again. The owner still has the machine open for seat 1 and the
    // machine did not change, yet the slots go out once more with no new `openMachine`: the new
    // stream's page holds nothing of them.
    const later = r.cacheOf(1);
    expect(later.resets).toBeGreaterThan(resets);
    const sent = tr.pieces(r.idOf(1)).filter((p) => p.kind === "mc");
    tr.off();
    expect(sent.length).toBeGreaterThanOrEqual(1);
    expect(sent.at(-1)?.d).toMatchObject({
      id: open.id,
      s: { r: "copper-plate", in: [2], out: 6 },
    });
    // Two plates' worth of ore, no coal: it waits for fuel.
    expect(openedMachine(later)?.s).toMatchObject({
      r: "copper-plate",
      in: [2],
      out: 6,
      st: "nofuel",
    });
    // Nothing lost: the world is what a run that never dropped holds at this tick.
    const now = r.round().tick;
    const mine = digest(r);
    const ref = (await table()).r;
    await runTo(ref, now);
    expect(mine).toBe(digest(ref));
    expect(mine).toContain('"copper-plate"');
  }, 120_000);
});
