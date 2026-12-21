/** The arm (spec 1C, "Arm and inventory intake", d207 to d209): what it takes, what it puts, its swing. */
import { afterEach, describe, expect, it } from "vitest";
import { PICTURE_REFRESH_TICKS } from "./factory";
import { pitCentre } from "./gen";
import type { ItemId, Slot } from "./items";
import { DIRS } from "./kinds";
import { type Add, bound, setWorldLimit, utf8Length } from "./limit";
import { applyEventTo, predictFrom, snapshotOf, withoutHostTruth } from "./sync";
import { createRig, type Rig } from "./testing";
import { TUNING } from "./tuning";
import type { Event, Rot } from "./types";
import { isBlocked, locate } from "./world";

afterEach(() => setWorldLimit(null));

const C = pitCentre(128);
const X0 = C + 4;
const Y = C + 5;
const SWING = TUNING.armSwingTicks;

function must<T>(v: T | undefined | null): T {
  if (v === undefined || v === null) throw new Error("missing");
  return v;
}

const stack = (item: ItemId, n: number = TUNING.stackSize): Slot => ({ item, n });
const sizeOf = (rig: Rig): number =>
  utf8Length(
    JSON.stringify({
      f: 1,
      round: 1,
      tick: rig.tick,
      rng: -2147483648,
      seats: rig.ids,
      game: rig.state,
      batch: 1,
      acts: Object.fromEntries(rig.ids.map((id) => [id, { n: 1, ok: true }])),
    }),
  );
const d = (r: number): readonly [number, number] =>
  DIRS[((r % 4) + 4) % 4] as readonly [number, number];
const chestItems = (rig: Rig, x: number, y: number): [ItemId, number][] =>
  must(rig.chestAt(x, y)).flatMap((s) => (s ? [[s.item, s.n] as [ItemId, number]] : []));
const beltItems = (rig: Rig, x: number, y: number): ItemId[] =>
  (rig.beltAt(x, y) ?? rig.splitAt(x, y))?.q.map((e) => e[0]) ?? [];

/** An arm at (X0 + 3, Y) turned `rot`, with its back and front tiles. */
function armAt(rig: Rig, rot: Rot = 0) {
  const A = { x: X0 + 3, y: Y };
  rig.put("arm", A.x, A.y, rot);
  const back = { x: A.x - d(rot)[0], y: A.y - d(rot)[1] };
  const front = { x: A.x + d(rot)[0], y: A.y + d(rot)[1] };
  return { A, back, front };
}

describe("arm: what it moves", () => {
  it("belt to chest: grabs the front item, swings out, drops it, swings back", () => {
    const rig = createRig(1);
    const { A, back, front } = armAt(rig);
    rig.put("belt", back.x, back.y, 0);
    rig.put("chest", front.x, front.y, 0);
    rig.fill(back.x, back.y, [["coal", 1]]);
    rig.run(1);
    expect(must(rig.armAt(A.x, A.y))).toEqual({ i: "coal", p: 1, t: 0 });
    expect(beltItems(rig, back.x, back.y)).toEqual([]);
    rig.run(SWING - 1);
    expect(chestItems(rig, front.x, front.y)).toEqual([]);
    rig.run(1);
    expect(chestItems(rig, front.x, front.y)).toEqual([["coal", 1]]);
    expect(must(rig.armAt(A.x, A.y))).toEqual({ p: 3, t: 0 });
    rig.run(SWING);
    expect(must(rig.armAt(A.x, A.y))).toEqual({ p: 0, t: 0 });
  });

  it("one item per 2 x armSwingTicks at best", () => {
    const rig = createRig(1);
    const { back, front } = armAt(rig);
    rig.put("chest", back.x, back.y, 0);
    rig.put("chest", front.x, front.y, 0);
    must(rig.chestAt(back.x, back.y))[0] = stack("coal");
    rig.run(2 * SWING * 5);
    expect(chestItems(rig, front.x, front.y)).toEqual([["coal", 5]]);
    expect(chestItems(rig, back.x, back.y)).toEqual([["coal", 15]]);
  });

  it("chest to belt: the arm is at the back of the belt, which takes it", () => {
    const rig = createRig(1);
    const { back, front } = armAt(rig);
    rig.put("chest", back.x, back.y, 0);
    rig.put("belt", front.x, front.y, 0);
    must(rig.chestAt(back.x, back.y))[0] = stack("coal", 3);
    rig.run(SWING + 1);
    expect(beltItems(rig, front.x, front.y)).toEqual(["coal"]);
    expect(chestItems(rig, back.x, back.y)).toEqual([["coal", 2]]);
  });

  it("chest to chest", () => {
    const rig = createRig(1);
    const { back, front } = armAt(rig);
    rig.put("chest", back.x, back.y, 0);
    rig.put("chest", front.x, front.y, 0);
    must(rig.chestAt(back.x, back.y))[1] = stack("stone", 2);
    rig.run(SWING + 1);
    expect(chestItems(rig, front.x, front.y)).toEqual([["stone", 1]]);
  });

  it("into a splitter's input, and out of a splitter at any time", () => {
    const rig = createRig(1);
    const { back, front } = armAt(rig);
    rig.put("chest", back.x, back.y, 0);
    rig.put("splitter", front.x, front.y, 0); // its back is the arm
    must(rig.chestAt(back.x, back.y))[0] = stack("coal", 1);
    rig.run(SWING + 1);
    expect(must(rig.splitAt(front.x, front.y)).q).toEqual([["coal", 0]]);

    const out = createRig(1);
    const o = armAt(out);
    out.put("splitter", o.back.x, o.back.y, 0);
    out.put("chest", o.front.x, o.front.y, 0);
    out.fill(o.back.x, o.back.y, [["stone", 1]], 0); // just arrived: not ready for a belt, but an arm takes it
    out.run(SWING + 1);
    expect(chestItems(out, o.front.x, o.front.y)).toEqual([["stone", 1]]);
  });

  it("a blocked target: it holds the item and waits, and drops it when there is room", () => {
    const rig = createRig(1);
    const { A, back, front } = armAt(rig);
    rig.put("chest", back.x, back.y, 0);
    rig.put("chest", front.x, front.y, 0);
    must(rig.chestAt(back.x, back.y))[0] = stack("coal", 2);
    must(rig.chestAt(front.x, front.y)).splice(0, 3, stack("wood"), stack("wood"), stack("wood"));
    rig.run(100);
    expect(must(rig.armAt(A.x, A.y))).toMatchObject({ i: "coal", p: 2 });
    expect(chestItems(rig, back.x, back.y)).toEqual([["coal", 1]]);
    must(rig.chestAt(front.x, front.y))[2] = null;
    rig.run(1);
    expect(chestItems(rig, front.x, front.y).at(-1)).toEqual(["coal", 1]);
    expect(must(rig.armAt(A.x, A.y)).p).toBe(3);
  });

  it("an empty source: it idles at the back", () => {
    const rig = createRig(1);
    const { A, back, front } = armAt(rig);
    rig.put("chest", back.x, back.y, 0);
    rig.put("chest", front.x, front.y, 0);
    rig.run(60);
    expect(must(rig.armAt(A.x, A.y))).toEqual({ p: 0, t: 0 });
    // A mine, another arm or open ground behind it is no source.
    const other = createRig(1);
    const o = armAt(other);
    other.put("arm", o.back.x, o.back.y, 0);
    other.put("chest", o.front.x, o.front.y, 0);
    other.run(60);
    expect(must(other.armAt(o.A.x, o.A.y))).toEqual({ p: 0, t: 0 });
  });

  it.each([0, 1, 2, 3] as Rot[])("turned %i: grabs behind and drops in front", (rot) => {
    const rig = createRig(1);
    const { back, front } = armAt(rig, rot);
    rig.put("chest", back.x, back.y, 0);
    rig.put("chest", front.x, front.y, 0);
    must(rig.chestAt(back.x, back.y))[0] = stack("coal", 1);
    rig.run(40);
    expect(chestItems(rig, front.x, front.y)).toEqual([["coal", 1]]);
    expect(chestItems(rig, back.x, back.y)).toEqual([]);
  });

  it("facing the pit it grabs one item and holds it: the pit is no target", () => {
    const rig = createRig(1);
    rig.put("arm", C - 2, C, 0); // its front is a pit tile
    rig.put("chest", C - 3, C, 0);
    must(rig.chestAt(C - 3, C))[0] = stack("coal", 3);
    rig.run(120);
    expect(must(rig.armAt(C - 2, C))).toMatchObject({ i: "coal", p: 2 });
    expect(rig.state.money).toBe(0);
    expect(chestItems(rig, C - 3, C)).toEqual([["coal", 2]]);
  });

  it("a belt into a chest with no arm no longer transfers; a mine still drops on a belt, a belt still sells", () => {
    const rig = createRig(1);
    rig.put("belt", X0, Y, 0);
    rig.put("chest", X0 + 1, Y, 0);
    rig.fill(X0, Y, [["coal", 1]]);
    rig.run(60);
    expect(chestItems(rig, X0 + 1, Y)).toEqual([]);
    const sell = createRig(1);
    sell.put("belt", C - 2, C, 0); // points into the pit
    sell.fill(C - 2, C, [["coal", 1]]);
    sell.run(2);
    expect(sell.state.money).toBe(100);
  });
});

describe("arm: pictures and the swing clock", () => {
  const armEvents = (events: Event[]) => events.filter((e) => e.t === "arm");

  it("says every phase change with its tick, and the item", () => {
    const rig = createRig(1);
    const { A, back, front } = armAt(rig);
    rig.put("chest", back.x, back.y, 0);
    rig.put("chest", front.x, front.y, 0);
    must(rig.chestAt(back.x, back.y))[0] = stack("coal", 1);
    const at = locate(A.x, A.y);
    const events = rig.run(2 * SWING + 1);
    expect(armEvents(events)).toEqual([
      { t: "arm", k: at.key, i: at.index, p: 1, at: 1, item: "coal" },
      { t: "arm", k: at.key, i: at.index, p: 3, at: SWING + 1 },
      { t: "arm", k: at.key, i: at.index, p: 0, at: 2 * SWING + 1 },
    ]);
  });

  it("says an idle arm again now and then, so a reloaded page catches up", () => {
    const rig = createRig(1);
    armAt(rig);
    const events = rig.run(PICTURE_REFRESH_TICKS + 2);
    expect(armEvents(events).length).toBeGreaterThanOrEqual(1);
    expect(armEvents(events)[0]).toMatchObject({ p: 0 });
  });

  it("at a rate above 1 a picture's tick is in host ticks, so the page's clock matches the host's", () => {
    const rig = createRig(1);
    const { A, back, front } = armAt(rig);
    rig.put("chest", back.x, back.y, 0);
    rig.put("chest", front.x, front.y, 0);
    must(rig.chestAt(back.x, back.y))[0] = stack("coal", 5);
    rig.state.rate = 3;
    const events = rig.run(1); // the grab is the first of the three game ticks
    const grab = armEvents(events).at(-1);
    expect(grab).toMatchObject({ p: 1, item: "coal" });
    expect(grab && "at" in grab ? grab.at : NaN).toBeCloseTo(1 / 3, 9);
    // One host tick later the page counts (now - at) * rate game ticks: the arm's own count.
    rig.run(1);
    const at = (grab && "at" in grab ? grab.at : 0) as number;
    expect((rig.tick - at) * 3).toBeCloseTo(must(rig.armAt(A.x, A.y)).t, 9);
  });

  it("a refresh is sent once a host tick, not once for every repeat of a high rate", () => {
    const rig = createRig(1);
    armAt(rig);
    rig.state.rate = 10;
    const events = rig.run(PICTURE_REFRESH_TICKS + 1);
    expect(armEvents(events)).toHaveLength(1);
  });

  it("at rate 10 it moves ten times as fast", () => {
    const rig = createRig(1);
    const { back, front } = armAt(rig);
    rig.put("chest", back.x, back.y, 0);
    rig.put("chest", front.x, front.y, 0);
    must(rig.chestAt(back.x, back.y))[0] = stack("coal", 5);
    rig.state.rate = 10;
    rig.run(3); // 30 game ticks: one whole cycle
    expect(chestItems(rig, front.x, front.y)).toEqual([["coal", 1]]);
    rig.run(3);
    expect(chestItems(rig, front.x, front.y)).toEqual([["coal", 2]]);
  });
});

describe("arm: owning", () => {
  it("removal gives the arm and the item in its hand, all or nothing", () => {
    const rig = createRig(1);
    const { A, back, front } = armAt(rig);
    rig.put("chest", back.x, back.y, 0);
    rig.put("chest", front.x, front.y, 0);
    must(rig.chestAt(back.x, back.y))[0] = stack("coal", 1);
    must(rig.chestAt(front.x, front.y)).splice(0, 3, stack("wood"), stack("wood"), stack("wood"));
    rig.run(60); // holding the coal at the front
    expect(must(rig.armAt(A.x, A.y)).i).toBe("coal");
    rig.place(0, A.x + 0.5, A.y + 2.5);
    const p = must(rig.state.players.p0);
    p.inv = p.inv.map((_, i): Slot => (i === 0 ? null : stack("wood")));
    expect(() => rig.act(0, { type: "remove", x: A.x, y: A.y })).toThrow("Make room first.");
    expect(must(rig.armAt(A.x, A.y)).i).toBe("coal");
    p.inv[1] = null;
    rig.act(0, { type: "remove", x: A.x, y: A.y });
    expect(rig.armAt(A.x, A.y)).toBeUndefined();
    expect(p.inv.slice(0, 2)).toEqual([
      { item: "arm", n: 1 },
      { item: "coal", n: 1 },
    ]);
  });

  it("'Grab all items' applies while it holds one", () => {
    const rig = createRig(1);
    const { A, back, front } = armAt(rig);
    rig.put("chest", back.x, back.y, 0);
    rig.put("chest", front.x, front.y, 0);
    must(rig.chestAt(back.x, back.y))[0] = stack("coal", 1);
    must(rig.chestAt(front.x, front.y)).splice(0, 3, stack("wood"), stack("wood"), stack("wood"));
    rig.run(60);
    rig.place(0, A.x + 0.5, A.y + 2.5);
    rig.act(0, { type: "grab", x: A.x, y: A.y });
    expect(must(rig.armAt(A.x, A.y)).i).toBeUndefined();
    expect(must(rig.state.players.p0).inv.some((s) => s?.item === "coal")).toBe(true);
    // Nothing in its hand any more: it goes back to idle by itself.
    rig.run(2);
    expect(must(rig.armAt(A.x, A.y))).toMatchObject({ p: 0 });
    expect(() => rig.act(0, { type: "grab", x: A.x, y: A.y })).toThrow("Nothing to grab.");
  });

  it("keeps every item over 2,000 ticks: none lost, none doubled", () => {
    const rig = createRig(1);
    rig.put("chest", X0, Y, 0);
    rig.put("arm", X0 + 1, Y, 0);
    for (let i = 0; i < 3; i++) rig.put("belt", X0 + 2 + i, Y, 0);
    rig.put("arm", X0 + 5, Y, 0);
    rig.put("chest", X0 + 6, Y, 0);
    must(rig.chestAt(X0, Y)).splice(0, 3, stack("coal"), stack("coal", 10), null);
    const total = (): number => {
      let n = 0;
      for (const x of [X0, X0 + 6]) for (const s of must(rig.chestAt(x, Y))) n += s?.n ?? 0;
      for (let i = 0; i < 3; i++) n += beltItems(rig, X0 + 2 + i, Y).length;
      for (const x of [X0 + 1, X0 + 5]) n += must(rig.armAt(x, Y)).i ? 1 : 0;
      return n;
    };
    for (let i = 0; i < 2000; i++) {
      rig.step();
      expect(total()).toBe(30);
    }
    // All of it arrived.
    expect(chestItems(rig, X0 + 6, Y).reduce((n, [, c]) => n + c, 0)).toBe(30);
    expect(chestItems(rig, X0, Y)).toEqual([]);
  });
});

describe("arm: it blocks walking, and is not put on someone", () => {
  it("a player cannot walk through it, and `predict` matches the host", () => {
    const rig = createRig(1);
    rig.put("arm", X0 + 1, Y, 0);
    rig.place(0, X0 + 0.5, Y + 0.5);
    const snap = snapshotOf(rig.state);
    const start = structuredClone(rig.state);
    const go = { x: 1, y: 0 };
    for (let i = 0; i < 20; i++) rig.step([go]);
    const p = must(rig.state.players.p0);
    expect(p.x).toBeLessThan(X0 + 1 - TUNING.playerHalf + 0.01);
    const predicted = must(
      predictFrom(
        snap,
        0,
        Array.from({ length: 20 }, () => go),
        start,
      ),
    );
    expect(predicted).toEqual({ x: p.x, y: p.y });
  });

  it("placing one where a player or a bot stands is refused", () => {
    const rig = createRig(2);
    rig.give(0, "arm", 2);
    rig.place(0, X0 + 0.5, Y + 2.5);
    rig.place(1, X0 + 0.5, Y + 0.5); // seat 1 stands on the tile
    expect(() => rig.act(0, { type: "place", slot: 0, item: "arm", x: X0, y: Y, rot: 0 })).toThrow(
      "Someone is standing there.",
    );
    rig.place(1, X0 + 8.5, Y + 8.5);
    rig.state.bots = {
      "bot-1": {
        x: X0 + 0.5,
        y: Y + 0.5,
        face: 0,
        controls: { x: 0, y: 0 },
        inv: [],
        job: null,
        target: null,
        wander: null,
        think: 0,
      },
    };
    expect(() => rig.act(0, { type: "place", slot: 0, item: "arm", x: X0, y: Y, rot: 0 })).toThrow(
      "Someone is standing there.",
    );
    delete rig.state.bots;
    rig.act(0, { type: "place", slot: 0, item: "arm", x: X0, y: Y, rot: 0 });
    expect(rig.armAt(X0, Y)).toEqual({ p: 0, t: 0 });
  });
});

describe("guests: the new kinds", () => {
  it("hear of an arm and a splitter by their build events, hold none of their state, and lose them with destroy", () => {
    const host = createRig(1);
    const guest = structuredClone(host.state);
    host.place(0, X0 + 0.5, Y + 2.5);
    // Facing south (rot 1) the splitter's second lane lies to the west: it covers X0 + 1 and X0 + 2.
    [
      { kind: "arm", x: X0 },
      { kind: "splitter", x: X0 + 2 },
    ].forEach(({ kind, x }) => {
      host.give(0, kind as "arm" | "splitter", 1);
      for (const e of host.act(0, {
        type: "place",
        slot: 0,
        item: kind as "arm" | "splitter",
        x,
        y: Y,
        rot: 1,
      })) {
        applyEventTo(guest, e);
      }
    });
    must(host.splitAt(X0 + 2, Y)).q.push(["coal", 3]);
    const chunk = (s: typeof guest) => s.chunks[`${Math.floor(X0 / 16)},${Math.floor(Y / 16)}`];
    expect(chunk(guest)?.arm).toBeUndefined();
    expect(chunk(guest)?.split).toBeUndefined();
    expect(Object.keys(chunk(guest)?.b ?? {})).toHaveLength(2);
    expect(withoutHostTruth(guest).chunks).toEqual(withoutHostTruth(host.state).chunks);
    // They stand where the host's rules say: the arm blocks walking on the guest's copy too, the
    // splitter does not on either of its tiles.
    expect(isBlocked(guest, X0, Y)).toBe(true);
    expect(isBlocked(guest, X0 + 1, Y)).toBe(false);
    expect(isBlocked(guest, X0 + 2, Y)).toBe(false);
    // The splitter is removed through its second tile.
    for (const x of [X0, X0 + 1]) {
      for (const e of host.act(0, { type: "remove", x, y: Y })) applyEventTo(guest, e);
    }
    expect(chunk(guest)).toBeUndefined();
    // An arm picture is for the board: the copy keeps nothing of it.
    const before = JSON.stringify(guest);
    applyEventTo(guest, { t: "arm", k: "4,4", i: 1, p: 2, at: 10, item: "coal" });
    expect(JSON.stringify(guest)).toBe(before);
  });
});

describe("arm: the world-full bound", () => {
  it("counts the arm at its widest from placement, so no tick can pass the limit", () => {
    const rig = createRig(1);
    rig.give(0, "arm", 1);
    rig.place(0, X0 + 0.5, Y + 2.5);
    const at = locate(X0, Y);
    const add: Add[] = [
      { key: at.key, map: "b", index: at.index, kind: "arm" },
      { key: at.key, map: "arm", index: at.index },
    ];
    // One byte too few: refused, nothing changes.
    setWorldLimit(bound(rig.state, rig.ids, add) - 1);
    const before = JSON.stringify(rig.state.chunks);
    expect(() => rig.act(0, { type: "place", slot: 0, item: "arm", x: X0, y: Y, rot: 0 })).toThrow(
      "The world is full for this version.",
    );
    expect(JSON.stringify(rig.state.chunks)).toBe(before);
    // Exactly enough: placed, and then it can hold an item at any phase without passing the bound.
    setWorldLimit(bound(rig.state, rig.ids, add));
    rig.act(0, { type: "place", slot: 0, item: "arm", x: X0, y: Y, rot: 0 });
    // A chest behind it and nothing in front: it grabs, swings and holds; the bound never moves
    // and the real size never passes it.
    rig.put("chest", X0 - 1, Y, 0);
    must(rig.chestAt(X0 - 1, Y))[0] = stack("copper-ore", 4);
    const limit = bound(rig.state, rig.ids);
    for (let i = 0; i < 200; i++) {
      rig.step();
      expect(bound(rig.state, rig.ids)).toBe(limit);
      expect(sizeOf(rig)).toBeLessThanOrEqual(limit);
    }
    expect(must(rig.armAt(X0, Y)).i).toBe("copper-ore"); // holding it: nothing in front takes it
  });
});
