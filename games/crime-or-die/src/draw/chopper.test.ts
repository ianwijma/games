/**
 * What is drawn of a helicopter, box by box: its light, its shadow, the one of the police and the one of the army, the gun of that one, and
 * the smoke. On a street of paper: nothing is drawn, it only says what would be. Each picture is one number, so red says that something in
 * there changed. What it is stands beside it.
 */
import { describe, expect, test } from "vitest";
import type { Flying } from "../play/chopper";
import { codeOf } from "../play/testair";
import type { World } from "../play/world";
import { NAMED } from "./drawers";
import type { Life } from "./life";

const OVER: Flying = {
  ...{ x: 40, y: 70, h: 9, dir: 0.7, lx: 44, ly: 61, sees: false, whole: 1, falls: false },
  ...{ army: false, gun: "off", gx: 47, gy: 58 },
};
const ARMY: Partial<Flying> = { army: true };

type Row = (number | string | boolean)[];
/** Every call of the drawer, in its order. */
function drawn(more: Partial<Flying> | null, { clock = 2.3, calm = false, away = false } = {}) {
  const rows: Row[] = [];
  const layer = (name: string) => {
    const says =
      (what: string) =>
      (...given: unknown[]) => {
        rows.push([name, what, ...(given.flat() as Row)]);
        return own;
      };
    const own = { at: says("at"), box: says("box"), beam: says("beam"), round: says("round") };
    return own;
  };
  const glow = (...given: unknown[]) => void rows.push(["glow", ...(given.flat() as Row)]);
  const life = { solids: layer("street"), above: layer("above"), glow, calm } as unknown as Life;
  const flying = more && { ...OVER, ...more };
  const world = { away, town: { flying, systems: { helicopters: { flying } } } };
  NAMED.chopper.street({ life, world: world as unknown as World, others: [], clock } as never);
  return rows;
}
const code = (...given: Parameters<typeof drawn>) => codeOf(drawn(...given));
const glows = (rows: Row[]) => rows.filter(([what]) => what === "glow");

test("nothing, when there is none, and for who is in a shop or on a train", () => {
  expect(drawn(null)).toEqual([]);
  expect(drawn({}, { away: true })).toEqual([]);
});

describe("the one of the police", () => {
  test("looks around with a white light, and has somebody in a yellow one that turns quicker", () => {
    expect(glows(drawn({}))).toEqual([["glow", 44, 61, 21, 255, 250, 214, 80]]);
    expect(glows(drawn({ sees: true }))).toEqual([["glow", 44, 61, 21, 255, 250, 214, 105]]);
    expect([code({}), code({ sees: true })]).toEqual(["60 rows lumx7w", "65 rows 1hts1z6"]);
  });
  test("has a red and a blue lamp in turn, and its blades go round", () => {
    expect([code({}, { clock: 2.6 }), code({ sees: true, dir: -2 }, { clock: 7.1 })]).toEqual([
      ...["60 rows 12arcky", "65 rows 1bmecme"],
    ]);
  });
});

describe("the one of the army", () => {
  test("is another one, and its gun says where it shoots before it does", () => {
    expect([code(ARMY), code({ ...ARMY, gun: "aims" })]).toEqual([
      ...["70 rows 1jg7tvm", "88 rows 1lkmwu4"],
    ]);
    expect(glows(drawn({ ...ARMY, gun: "aims" }))).toHaveLength(1);
  });
  test("has fire at its nose, but not for who wants a calm picture", () => {
    const fires = { ...ARMY, gun: "fires" } as const;
    expect([code(fires), code(fires, { clock: 5.17 }), code(fires, { calm: true })]).toEqual([
      ...["101 rows y5wn4a", "101 rows g4ujjv", "100 rows 11wsnkz"],
    ]);
    expect([glows(drawn(fires)).length, glows(drawn(fires, { calm: true })).length]).toEqual([
      2, 1,
    ]);
    // Right below it there is no way for a bullet to go.
    const { x, y, dir } = OVER;
    const nose = { gx: x + Math.cos(dir) * 2.9, gy: y + Math.sin(dir) * 2.9 };
    expect(code({ ...fires, ...nose })).toBe("101 rows 6czgwx");
  });
  test("only that one has a gun", () => {
    expect(code({ gun: "fires" })).toBe(code({}));
  });
});

describe("one that was hit", () => {
  test("smokes from 65 of its 100 on", () => {
    expect(code({ whole: 0.651 })).toBe(code({}));
    expect(code({ whole: 0.65 })).not.toBe(code({}));
    expect([code({ whole: 0.65 }), code({ whole: 0.2 }, { clock: 3.05 })]).toEqual([
      ...["70 rows 57u541", "70 rows 18joibb"],
    ]);
  });
  test("has no light on its way down, and burns", () => {
    const falls = { falls: true, whole: 0, h: 4 };
    expect(glows(drawn(falls))).toEqual([]);
    expect([code(falls), code({ ...falls, ...ARMY, gun: "fires" })]).toEqual([
      ...["37 rows r3i776", "47 rows 3mn5b4"],
    ]);
    expect(code({ ...falls, whole: 1 })).toBe(code(falls));
  });
});
