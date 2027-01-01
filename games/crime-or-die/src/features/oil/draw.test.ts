/**
 * What is drawn of oil on the sea, box by box: the oil, its flames and its light. On a sea of paper: nothing is drawn, it only says what
 * would be. `draw.json` has every box of a few small moments.
 */
import { beforeEach, describe, expect, test } from "vitest";
import { setBreeze } from "../../draw/breeze";
import { NAMED } from "../../draw/drawers";
import type { Life } from "../../draw/life";
import { oilLight } from "../../draw/oillight";
import type { Street } from "../../draw/part";
import { pinsIn } from "../../map/testpins";
import type { Patch } from "../../play/slick";
import type { World } from "../../play/world";
import { MOST_PATCHES } from "./rules";
import { paperSea } from "./testoil";

const pinned = pinsIn(new URL("./draw.json", import.meta.url));
beforeEach(() => setBreeze([3, -1.5]));

type Some = Partial<Patch> & { x: number; y: number; wide: number };
const VIEW = { x0: -50, y0: -50, x1: 50, y1: 50 };
/** Every call of the drawer, one on a line, to a tenth of a millimetre. */
function drawn(patches: readonly Some[], { clock = 2.3, dark = 0.5, view = VIEW } = {}) {
  const { oil, town } = paperSea();
  for (const { x, y, wide, ...more } of patches) oil.spill(x, y, wide, { old: 18, ...more });
  const said: string[] = [];
  const text = (v: unknown): string =>
    Array.isArray(v) ? v.map(text).join(",") : String(Math.round(Number(v) * 1e4) / 1e4);
  const says =
    (what: string) =>
    (...given: unknown[]) => {
      said.push([what, ...given.map(text)].join(" "));
      return solids;
    };
  const solids = { at: says("at"), box: says("box") };
  const life = { solids, glow: says("glow"), dark } as unknown as Life;
  NAMED.oil.street({ life, world: { town } as unknown as World, view, clock } as unknown as Street);
  return said;
}
const count = (all: readonly string[], what: string) =>
  all.filter((l) => l.startsWith(what)).length;
const LIT = { lit: 5, burns: 50 };

describe("the oil and its flames", () => {
  test("cold oil is one flat thing on the water, each at a height and with a shine of its own", () => {
    pinned(
      "cold oil",
      drawn([
        { x: 3, y: -4, wide: 5 },
        { x: 8, y: -4, wide: 2, old: 0 },
      ]),
    );
    // Ids 14 and on are as high as the first ones again.
    const all = drawn(Array.from({ length: 15 }, (_, k) => ({ x: k, y: 0, wide: 1 })));
    const boxes = all.filter((l) => l.startsWith("box")).map((l) => l.split(" "));
    const high = boxes.map((l) => l[3]);
    expect(high.slice(11)).toEqual(["0.13,0.14", "0.01,0.02", "0.02,0.03", "0.03,0.04"]);
    expect(boxes.slice(4, 6).map((l) => l[4])).toEqual(["0,0,235", "0,0,31"]);
  });

  test("its two clouds are half a way up from each other, from the first moment on", () => {
    const all = drawn([{ x: 0, y: 0, wide: 5, ...LIT }], { clock: 0 });
    const smoke = all.filter((l) => l.endsWith(",22.95 13")).map((l) => l.split(" ")[3]);
    expect(smoke).toEqual(["6.33,6.38", "10.83,10.88"]);
  });

  describe("burning oil has flames, two clouds of smoke and a glow on top of that", () => {
    const at = { x: 3, y: -4, wide: 5, ...LIT };
    test("by day", () => pinned("fire", drawn([at])));
    test("a moment later, at night", () => {
      pinned("a moment later, at night", drawn([at], { clock: 4.9, dark: 1 }));
    });
    test("when it comes up, of the second patch", () => {
      const all = drawn([
        { ...at, lit: -1 },
        { ...at, wide: 3, lit: 0.4 },
      ]);
      pinned("it comes up", all.slice(4));
    });
    test("in a storm from the other side", () => {
      setBreeze([-8, 6]);
      pinned("in a storm", drawn([at]));
    });
  });

  test("first all of the oil, and then all of the fire", () => {
    const all = drawn([
      { x: 0, y: 0, wide: 5, ...LIT },
      { x: 9, y: 0, wide: 5 },
      { x: 20, y: 0, wide: 5, ...LIT },
    ]);
    expect(all.filter((l) => l.startsWith("at"))).toEqual(
      [0, 9, 20, 0, 20].map((x) => `at ${x} 0 1 0`),
    );
    expect(count(all, "glow")).toBe(2);
  });

  test("more puffs for a bigger one, from five up to 22, and a few less when there is a lot of fire", () => {
    /** Of each patch. The last number of its colour says that it is a flame, and not smoke or the oil itself. */
    const flames = (wide: number, many = 1) => {
      const all = Array.from({ length: many }, (_, k) => ({ x: k % 9, y: 0, wide, ...LIT }));
      return drawn(all).filter((l) => l.endsWith(",12.75 13")).length / many;
    };
    expect([2, 5, 7, 9, 10, 30].map((w) => flames(w))).toEqual([5, 6, 12, 19, 22, 22]);
    // All together at most 420, and never less than four of each.
    expect([flames(10, 19), flames(10, 20), flames(10, 40)]).toEqual([22, 21, 10]);
    expect(flames(2, MOST_PATCHES)).toBe(5);
    expect(flames(10, MOST_PATCHES)).toBe(7);
  });

  test("even a whole sea of fire stays light to draw", () => {
    const sea = Array.from({ length: MOST_PATCHES }, (_, k) => {
      const [x, y] = [(k % 8) * 12, Math.floor(k / 8) * 12];
      return { x, y, wide: 9, old: 60, lit: 10, burns: 300 };
    });
    const view = { x0: -50, y0: -50, x1: 200, y1: 200 };
    expect(count(drawn(sea, { clock: 3, dark: 1, view }), "box")).toBeLessThan(700);
  });

  test("what is just on the screen is drawn, and what is just outside of it is not", () => {
    const seen = (x: number, y: number, more = {}) => {
      const all = drawn([{ x, y, wide: 5, ...more }]);
      return [count(all, "box") > 0, count(all, "glow") > 0];
    };
    for (const [x, y] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      const at = (off: number, more = {}) => seen(x * (50 + off), y * (50 + off), more);
      expect([at(4.99), at(5.01)]).toEqual([
        [true, false],
        [false, false],
      ]);
      // Flames and smoke stick out further.
      expect([at(10.99, LIT), at(11.01, LIT)]).toEqual([
        [true, true],
        [false, false],
      ]);
    }
  });
});

describe("the light of the fires", () => {
  const lights = (
    all: readonly Some[],
    { now = 4, calm = true, dark = 1, eye = { x: 0, y: 0 } } = {},
  ) => {
    const { oil } = paperSea();
    for (const { x, y, wide, ...more } of all) oil.spill(x, y, wide, { old: 18, ...more });
    return oilLight(oil.all, now, calm, dark, eye);
  };
  const at = (x: number, y = 0, more = {}) => ({ x, y, wide: 5, ...LIT, ...more });

  test("is that of the three closest ones, at least 22 metres from each other", () => {
    const where = (all: readonly Some[], eye?: { x: number; y: number }) =>
      lights(all, eye && { eye }).map(({ x, y }) => [x, y]);
    expect(where([at(90), at(60), at(30), at(1)])).toEqual([
      [1, 0],
      [30, 0],
      [60, 0],
    ]);
    expect(where([at(0), at(22), at(22.01)])).toEqual([
      [0, 0],
      [22.01, 0],
    ]);
    expect(where([at(0), at(0, 22), at(0, 22.01)])).toEqual([
      [0, 0],
      [0, 22.01],
    ]);
    expect(where([at(0, 50), at(0, -40)], { x: 0, y: 30 })).toEqual([
      [0, 50],
      [0, -40],
    ]);
    expect(where([at(50, 7), at(-40, 7)], { x: 30, y: 7 })).toEqual([
      [50, 7],
      [-40, 7],
    ]);
  });

  test("only from half a second on, and up to 120 metres away", () => {
    expect(lights([at(0, 0, { lit: 0.5 })])).toEqual([]);
    expect(lights([at(0, 0, { lit: 0.51 })])).toHaveLength(1);
    expect(lights([at(0, 120)])).toHaveLength(1);
    expect(lights([at(0, 120.01)])).toEqual([]);
  });

  test("is brighter at night, weaker when the fire is, and steady for who wants that", () => {
    const [day] = lights([at(3, 4)], { dark: 0 });
    expect(day).toMatchObject({ x: 3, y: 4, z: 3.5, reach: 34 });
    const hues = (more: object, of = at(3, 4)) =>
      lights([of], more)[0]?.hue.map((v) => Number(v.toFixed(5)));
    expect(hues({ dark: 0 })).toEqual([0.2, 0.096, 0.028]);
    expect(hues({ dark: 1 })).toEqual([1.3, 0.624, 0.182]);
    expect(hues({ dark: 1 }, at(3, 4, { lit: 44 }))).toEqual([0.65, 0.312, 0.091]);
    expect(hues({ dark: 1, now: 9 })).toEqual(hues({ dark: 1, now: 4 }));
    const flickers = (now: number) => 0.88 + 0.12 * Math.sin(now * 10 + 1) * Math.sin(now * 6.3);
    for (const now of [4, 4.1, 7.7]) {
      expect(hues({ dark: 1, now, calm: false })?.[0]).toBeCloseTo(1.3 * flickers(now), 4);
    }
  });
});
