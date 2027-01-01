/**
 * What the owner's device believes of somebody with a crane or a forklift: which one they work, and what hangs on it. Two players out at
 * sea and a crane on paper. The same with both pages and a real crane: `lifts.test.ts`.
 */
import { afterEach, describe, expect, test, vi } from "vitest";
import { quiet } from "../../room/testnear";
import { inner, must, open, SEA } from "../../room/testreports";
import type { Visitor } from "../../room/visitor";
import { type Controls, packNear, readNear } from "../../room/wire";
import type { Machine } from "../../traffic/atwork";
import type { Rig } from "./types";

afterEach(() => {
  vi.restoreAllMocks();
});

const [CRANE, OTHER] = ["spot:0:1", "spot:0:2"];
const LOAD = { ref: "c:1", x: 3010, y: 2011, h: 9, dir: 0.5, vx: 3, vy: 4 };
const rig = (crane: string, more: Partial<Rig> = {}): Rig => ({
  ...{ crane, turn: 1.5, out: 20, high: 12, x: 3011, y: 2012, load: null },
  ...more,
});
const hook = ({ turn, out, high }: Rig) => ({ turn, out, high, load: null });

/** Ann and Bo stand beside two cranes. `says`: what the page of one of them tells about what they work. */
function room() {
  const own = open();
  const { live, ann, bo } = own;
  const { works } = live.flow;
  const cranes = [CRANE, OTHER].map((key) => ({ key }) as Machine);
  const near = vi.spyOn(works, "near").mockReturnValue({ machines: cranes, crew: [] });
  let n = 1;
  const says = (k: Rig | null, v: Visitor = ann) => {
    const own = { p: must(v.pose), w: null, k, g: null, want: false };
    const c: Controls = { ...own, see: [60, 40], n: n++, r: [] };
    near.mockClear();
    inner(live).take(v, c);
    return v.rig;
  };
  return { ...own, ann, bo, says, near, cranes, mine: works.mine };
}

describe("which crane somebody works", () => {
  test("one within 25 metres, and its hook hangs there for everybody", () => {
    const { ann, says, near, mine } = room();
    const own = rig(CRANE);
    expect(says(own)).toBe(own);
    const { x, y } = SEA;
    expect(near.mock.calls).toEqual([[x - 25, y - 25, x + 25, y + 25]]);
    expect([...mine]).toEqual([[CRANE, { hook: hook(own), left: null }]]);
    // It is theirs now, so nobody looks again. Their hook goes on.
    near.mockReturnValue({ machines: [], crew: [] });
    const next = rig(CRANE, { turn: 2, out: 21, high: 13 });
    expect(says(next)).toBe(next);
    expect(near).not.toHaveBeenCalled();
    expect(mine.get(CRANE)).toEqual({ hook: hook(next), left: null });
    expect(ann.load).toBeNull();
  });

  test("there is none with that name: then nothing hangs on it either", () => {
    const { ann, says, mine, own } = room();
    const was = { ...own(1) };
    expect(says(rig("spot:0:9", { load: LOAD }))).toBeNull();
    expect([mine.size, ann.load]).toEqual([0, null]);
    expect(own(1)).toEqual(was);
  });

  test("whoever is first has it, until they climb down", () => {
    const { live, ann, bo, says, mine } = room();
    says(rig(CRANE));
    expect(says(rig(CRANE, { turn: 3, load: LOAD }), bo)).toBeNull();
    expect([mine.get(CRANE)?.hook.turn, bo.load]).toEqual([1.5, null]);
    expect(says(null)).toBeNull();
    expect(mine.get(CRANE)).toEqual({ hook: hook(rig(CRANE)), left: live.flow.time });
    const own = rig(CRANE, { turn: 3 });
    expect(says(own, bo)).toBe(own);
    expect(mine.get(CRANE)).toEqual({ hook: hook(own), left: null });
    expect(ann.rig).toBeNull();
  });

  test("out of one and into another: the first is free", () => {
    const { live, says, mine } = room();
    says(rig(CRANE));
    const own = rig(OTHER, { turn: 3 });
    expect(says(own)).toBe(own);
    expect(mine.get(CRANE)?.left).toBe(live.flow.time);
    expect(mine.get(OTHER)).toEqual({ hook: hook(own), left: null });
    // Into one that somebody has: they are out of the other all the same.
    const { mine: theirs, ...more } = room();
    more.says(rig(OTHER), more.bo);
    more.says(rig(CRANE));
    expect(more.says(rig(OTHER))).toBeNull();
    expect(theirs.get(CRANE)?.left).toBe(more.live.flow.time);
    expect(theirs.get(OTHER)?.left).toBeNull();
  });

  test("one that the city forgot about stays forgotten", () => {
    const { says, mine } = room();
    says(rig(CRANE));
    mine.clear();
    expect(says(null)).toBeNull();
    expect(mine.size).toBe(0);
  });
});

test("a message says whose crane it is, on whichever island that stands", () => {
  const cranes = [0, 1, 38, 127].flatMap((island) =>
    [true, false].map((mine) => ({
      ...{ key: `spot:${island}:70000`, mine, turn: 0, out: -12, high: 17.25 },
    })),
  );
  expect(readNear(packNear(quiet({ cranes })).text)?.cranes).toEqual(cranes);
});

describe("what hangs on it", () => {
  test("is where their page says, and what comes of it is their doing", () => {
    const { ann, says, own, near } = room();
    const car = own(1);
    Object.assign(car, { vh: 7, spin: 7, idle: 7, trailer: {}, by: null });
    // A forklift is no crane, so nobody looks for one.
    const forks = rig("", { load: LOAD });
    expect(says(forks)).toBe(forks);
    expect(near).not.toHaveBeenCalled();
    expect(ann.load).toBe(car);
    const { ref: _, ...at } = LOAD;
    expect(car).toMatchObject({ ...at, vh: 0, spin: 0, idle: 0, trailer: null });
    expect(car.by).toBe(ann);
    // It is on there already, and goes along.
    says(rig(CRANE, { load: { ...LOAD, h: 11 } }));
    expect([ann.load === car, car.h]).toEqual([true, 11]);
  });

  test("they let go: it is nobody's, and falls from where it was", () => {
    const { live, ann, says, own } = room();
    for (const next of [rig(CRANE), null]) {
      says(rig(CRANE, { load: LOAD }));
      expect(live.town.isHeld(own(1))).toBe(true);
      says(next);
      expect(ann.load).toBeNull();
      expect(live.town.isHeld(own(1))).toBe(false);
      expect(own(1)).toMatchObject({ x: LOAD.x, y: LOAD.y, h: LOAD.h, vx: 3, vy: 4 });
    }
  });

  test("not what somebody drives, has on a hook of their own, or what is not there", () => {
    const { ann, bo, says, own } = room();
    const was = { ...own(2) };
    says(rig(CRANE, { load: { ...LOAD, ref: "c:2" } }));
    expect([ann.load, own(2)]).toEqual([null, was]);
    says(rig(OTHER, { load: LOAD }), bo);
    says(rig(CRANE, { load: { ...LOAD, h: 30 } }));
    expect([ann.load, bo.load === own(1), own(1).h]).toEqual([null, true, LOAD.h]);
    says(rig(CRANE, { load: { ...LOAD, ref: "c:99" } }));
    expect(ann.load).toBeNull();
    // The crane itself is still theirs.
    expect(ann.rig?.crane).toBe(CRANE);
  });
});
