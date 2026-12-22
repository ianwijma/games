/** The arm (spec 1C, "Arm and inventory intake", d207 to d209): what it takes, what it puts, its swing. */
import { describe, expect, it } from "vitest";
import { pitCentre } from "./gen";
import type { ItemId, Slot } from "./items";
import { DIRS } from "./kinds";
import { createRig, type Rig } from "./testing";
import { TUNING } from "./tuning";
import type { Rot } from "./types";

const C = pitCentre(128);
const X0 = C + 4;
const Y = C + 5;
const SWING = TUNING.armSwingTicks;

function must<T>(v: T | undefined | null): T {
  if (v === undefined || v === null) throw new Error("missing");
  return v;
}

const stack = (item: ItemId, n: number = TUNING.stackSize): Slot => ({ item, n });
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

describe("arm: the swing clock", () => {
  it("no event carries an arm's picture: it reaches a seat only in its area (2C)", () => {
    const rig = createRig(1);
    const { back, front } = armAt(rig);
    rig.put("chest", back.x, back.y, 0);
    rig.put("chest", front.x, front.y, 0);
    must(rig.chestAt(back.x, back.y))[0] = stack("coal", 1);
    const events = rig.run(2 * SWING + 1);
    expect(events.map((e) => e.t)).toEqual([]);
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
  // `predict` against the arm waits for the area cache (the next step of 2C): the head holds no building.
  it("a player cannot walk through it", () => {
    const rig = createRig(1);
    rig.put("arm", X0 + 1, Y, 0);
    rig.place(0, X0 + 0.5, Y + 0.5);
    const go = { x: 1, y: 0 };
    for (let i = 0; i < 20; i++) rig.step([go]);
    const p = must(rig.head.players.p0);
    expect(p.x).toBeLessThan(X0 + 1 - TUNING.playerHalf + 0.01);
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
    rig.head.bots = {
      "bot-1": {
        x: X0 + 0.5,
        y: Y + 0.5,
        face: 0,
        controls: { x: 0, y: 0 },
        job: null,
        target: null,
        wander: null,
        think: 0,
      },
    };
    expect(() => rig.act(0, { type: "place", slot: 0, item: "arm", x: X0, y: Y, rot: 0 })).toThrow(
      "Someone is standing there.",
    );
    delete rig.head.bots;
    rig.act(0, { type: "place", slot: 0, item: "arm", x: X0, y: Y, rot: 0 });
    expect(rig.armAt(X0, Y)).toEqual({ p: 0, t: 0 });
  });
});

describe("arm: no size limit (2C)", () => {
  it("an arm holds an item at any phase and the head stays the head", () => {
    const rig = createRig(1);
    rig.give(0, "arm", 1);
    rig.place(0, X0 + 0.5, Y + 2.5);
    rig.act(0, { type: "place", slot: 0, item: "arm", x: X0, y: Y, rot: 0 });
    rig.put("chest", X0 - 1, Y, 0);
    must(rig.chestAt(X0 - 1, Y))[0] = stack("copper-ore", 4);
    for (let i = 0; i < 200; i++) rig.step();
    expect(must(rig.armAt(X0, Y)).i).toBe("copper-ore"); // holding it: nothing in front takes it
    expect(Object.keys(rig.head)).not.toContain("chunks"); // the world's data is not the head's
  });
});
