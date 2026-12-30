import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { type Engine, loadEngine } from "../engine";
import type { Three } from "../turn";
import { CAN_VOICES, heardOfCans } from "./sound";
import { createStall, type Hit, type Layout, type Stall } from "./stall";
import { GUNS } from "./things";

let engine: Engine;
beforeAll(async () => {
  engine = await loadEngine(
    new Uint8Array(readFileSync(new URL("../engine.wasm", import.meta.url))),
  );
});
const SHELF = { x: 0, y: 0, wide: 92, deep: 28 };
const EYE: Three = [0, 25, 220];
/** Three cans beside each other, one on top, and a full one far to the right. */
const LAYOUT: Layout = {
  shelves: [SHELF],
  things: [
    ...[-7, 0, 7].map((x) => ({ what: "drink", x, y: 0 }) as const),
    { what: "drink", x: 0, y: 11.5 },
    { what: "full", x: 36, y: 0 },
  ],
};
const steps = (stall: Stall, many: number) => {
  const hits: Hit[] = [];
  for (let i = 0; i < many; i++) hits.push(...stall.step());
  return hits;
};

describe("a stall", () => {
  it("counts the cans that stand, and one that fell stays down", () => {
    const stall = createStall(engine, LAYOUT);
    expect(stall.left).toBe(5);
    steps(stall, 60);
    expect([stall.left, stall.calm]).toEqual([5, true]);
    stall.throwBall("leather", [0, 6, 3]);
    expect(stall.calm).toBe(false);
    const hits = steps(stall, 240);
    expect(stall.left).toBe(1);
    expect(hits.some((h) => h.items.length === 2)).toBe(true);
    expect(stall.items.filter((i) => i.ball)).toHaveLength(1);
  });

  it("throws over the edge of a shelf when you aim at it, and not into it", () => {
    for (const y of [-3, 0, 2]) {
      const stall = createStall(engine, LAYOUT);
      stall.throwBall("leather", [0, y, 3]);
      steps(stall, 90);
      expect([y, stall.left < 5]).toEqual([y, true]);
    }
    // Well below it is below it.
    const stall = createStall(engine, LAYOUT);
    stall.throwBall("leather", [0, -20, 3]);
    steps(stall, 90);
    expect(stall.left).toBe(5);
  });

  it("finds what a line comes to first, and never a ball", () => {
    const stall = createStall(engine, LAYOUT);
    stall.throwBall("beach", [0, 20, 3]);
    const hit = stall.first([0, 17, 220], [0, 0, -1]);
    expect(hit?.item).toBe(3);
    expect(hit?.at[2]).toBeCloseTo(3.3, 1);
    expect(stall.first([0, 60, 220], [0, 0, -1])).toBeNull();
  });

  it("takes one can with a cork, and moves a full one hardly at all", () => {
    const alone = { what: "drink", x: -36, y: 0 } as const;
    const stall = createStall(engine, { ...LAYOUT, things: [...LAYOUT.things, alone] });
    expect(stall.shoot(GUNS.cork, EYE, [-36, 9, 0]).map((h) => h.item)).toEqual([5]);
    expect(stall.shoot(GUNS.cork, EYE, [36, 6, 0]).map((h) => h.item)).toEqual([4]);
    steps(stall, 150);
    expect(stall.items.map((i) => i.down)).toEqual([false, false, false, false, false, true]);
    // Seven pieces of a shotgun hit more than one.
    const other = createStall(engine, LAYOUT);
    expect(new Set(other.shoot(GUNS.shot, EYE, [0, 8, 0]).map((h) => h.item)).size).toBeGreaterThan(
      2,
    );
  });

  it("keeps cans between its sides, and never in them", () => {
    const stall = createStall(engine, { ...LAYOUT, sides: 50 });
    stall.throwBall("golf", [4, 8, 3]);
    let furthest = 0;
    for (let i = 0; i < 200; i++) {
      stall.step();
      const p = stall.poses();
      for (let k = 0; k < 5; k++) {
        // The sides end behind you: a can that flew that far is out of the stall.
        if ((p[k * 13 + 2] ?? 0) < 390) furthest = Math.max(furthest, Math.abs(p[k * 13] ?? 0));
      }
    }
    // One came against it, and its middle is never closer than the radius of a can: 3.3.
    expect(furthest).toBeGreaterThan(46);
    expect(furthest).toBeLessThan(46.8);
  });
});

describe("the sound of tin", () => {
  const items = createItems();
  function createItems() {
    const can = (what: "fair" | "drink" | "full") => ({
      ...{ what, can: true, ball: false, down: false, from: [0, 0, 0] as Three },
    });
    const ball = { what: "iron", can: false, ball: true, down: false } as const;
    return [can("fair"), can("drink"), can("full"), { ...ball, from: [0, 0, 0] as Three }];
  }
  const hit = (speed: number, ...who: number[]): Hit => ({ speed, at: [5, 5, 0], items: who });

  it("rings both cans, harder is louder, and the loudest comes first", () => {
    const [soft] = heardOfCans([hit(60, 0)], items);
    const loud = heardOfCans([hit(60, 0), hit(900, 1, 0)], items);
    expect(loud.slice(0, 2).map((h) => h.what)).toEqual(["drink2", "fair"]);
    expect(loud[0]?.loud).toBeGreaterThan((soft?.loud ?? 1) * 2);
    expect(heardOfCans([hit(5, 0)], items)).toEqual([]);
  });

  it("is dull for a full can, and lower in slow motion", () => {
    const [full] = heardOfCans([hit(500, 2, 3)], items);
    expect(full?.what).toBe("full");
    const [now, slow] = [1, 0.35].map((time) => heardOfCans([hit(500, 0)], items, time)[0]);
    expect(slow?.pitch).toBeLessThan(now?.pitch ?? 0);
  });

  it("has a voice for everything that it names", () => {
    const all = [0, 1, 2].flatMap((i) => heardOfCans([hit(500, i, 3), hit(500, i)], items));
    for (const { what } of all) expect(CAN_VOICES[what]).toBeDefined();
  });
});
