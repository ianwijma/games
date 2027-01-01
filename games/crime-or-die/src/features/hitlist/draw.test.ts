/**
 * What is on somebody's own list, in the city, on paper: where each ring, glow and box is, how big and in which colour. It goes through the
 * list of the drawers, so it stays as it is when that code moves.
 */
import { expect, test } from "vitest";
import { NAMED } from "../../draw/drawers";
import { AIM } from "../../draw/minimap";
import type { Street } from "../../draw/part";
import { SEEN } from "../../draw/ring";
import { DOCKS } from "./rules";
import type { Hit, HitKind } from "./types";

/** To a thousandth, and without a minus before nothing. */
const short = (v: number) => Math.round(v * 1000) / 1000 + 0;
const FLOW = { city: "here" };
const LONG = 5;

/** A job ten metres to the east and five to the south of who plays. */
const hitOf = (kind: HitKind, more: Partial<Hit> = {}): Hit => ({
  ...{ kind, text: 0, pays: 600, x: 110, y: 205, state: "open", until: 0 },
  ...more,
});
const TO = [120, 190] as const;
const carOf = (more: object = {}) => ({
  ...{ from: "hit:1", damage: 0, x: 130, y: 210, h: 2, vehicle: { long: LONG } },
  ...more,
});

/** What is drawn for who stands at (100, 200). `dark`: how much night it is, from 0 to 1. */
function drawn(hits: readonly Hit[], { loose = [] as object[], h = 0, dark = 0, clock = 0 } = {}) {
  const all: string[] = [];
  const life = {
    dark,
    glow(x: number, y: number, r: number, colour: number[]) {
      all.push(`glow ${[x, y, short(r)].join(" ")}, ${colour.join("/")}`);
    },
    layer(flow: unknown, ...on: number[]) {
      expect(flow).toBe(FLOW);
      return {
        at(...at: number[]) {
          const name = `on ${on.join(" ")} at ${at.map(short).join(" ")}`;
          const boxes: { a: number[]; b: number[]; z: number[]; colour: number[] }[] = [];
          all.push(name);
          const own = all.length - 1;
          return {
            box(a: number[], b: number[], z: number[], colour: number[]) {
              boxes.push({ a, b, z, colour });
              const [first] = boxes;
              const middle = ((first?.a[0] ?? 0) + (first?.a[1] ?? 0)) / 2;
              // A ring is a lot of small boxes, and the first one is straight ahead: so far is it to the middle.
              all[own] =
                boxes.length > 2
                  ? `${name}: a ring of ${boxes.length}, ${short(middle)} wide, ${first?.colour.join("/")}`
                  : `${name}: ${boxes.map((o) => `${[o.a, o.b, o.z].join(" ")} ${o.colour.join("/")}`).join(", ")}`;
            },
          };
        },
      };
    },
  };
  const world = { hero: { x: 100, y: 200, h }, flow: FLOW, hits, loose };
  NAMED.hits.street({ life, world, clock } as unknown as Street);
  return all;
}
const RED = AIM.join("/");

test("a car has a ring as long as it is, where it stands now", () => {
  const wreck = hitOf("wreck", { key: "hit:1", name: "skarn" });
  const others = [carOf({ from: "hit:2" }), carOf({ damage: 100 }), carOf({ from: "" })];
  expect(drawn([wreck], { loose: [...others, carOf({ damage: 99 })] })).toEqual([
    `on 130 210 2 at 130 210 1 0: a ring of 23, 3.1 wide, ${RED}`,
    `glow 130 210 11, ${RED}/50`,
  ]);
  expect(drawn([wreck], { loose: [carOf()], dark: 0.5 })[1]).toBe(`glow 130 210 11, ${RED}/80`);
  // As far as anybody sees it, and one that is done has none.
  expect(drawn([wreck], { loose: [carOf({ x: 100 + SEEN - 1, y: 200 })] })).toHaveLength(2);
  expect(drawn([wreck], { loose: [carOf({ x: 100, y: 200 - SEEN })] })).toEqual([]);
  expect(drawn([hitOf("wreck", { key: "hit:3" })], { loose: [carOf()] })).toEqual([]);
});

test("what they have to pick up is a box with tape on it, in a ring", () => {
  for (const kind of ["parcel", "boat", "supply"] as const) {
    expect(drawn([hitOf(kind, { to: TO })], { dark: 1 }), kind).toEqual([
      `on 110 205 0 at 110 205 1 0: a ring of 14, 1.2 wide, ${RED}`,
      `glow 110 205 2.64, ${RED}/100`,
      "on 110 205 0 at 110 205 0.921 0.389: -0.42,0.42 -0.32,0.32 0.03,0.55 196/148/96, -0.43,0.43 -0.06,0.06 0.5,0.57 236/214/170",
    ]);
  }
});

test("where it goes is a wider ring without a box, and for a boat as wide as that is close enough", () => {
  const on = { to: TO, state: "on" } as const;
  for (const kind of ["parcel", "supply"] as const) {
    expect(drawn([hitOf(kind, on)]), kind).toEqual([
      `on 120 190 0 at 120 190 1 0: a ring of 24, 3.4 wide, ${RED}`,
      `glow 120 190 7.48, ${RED}/40`,
    ]);
  }
  expect(drawn([hitOf("boat", on)])).toEqual([
    `on 120 190 0 at 120 190 1 0: a ring of 81, ${DOCKS} wide, ${RED}`,
    `glow 120 190 12, ${RED}/40`,
  ]);
});

test("a shop has a small ring before its door", () => {
  expect(drawn([hitOf("store", { name: "Bean There" })])).toEqual([
    `on 110 205 0 at 110 205 1 0: a ring of 14, 1.1 wide, ${RED}`,
    `glow 110 205 2.42, ${RED}/40`,
  ]);
});

test("one that is done or has no place has none, and the others keep their order", () => {
  const all = [
    hitOf("escape"),
    hitOf("parcel", { to: TO, state: "done" }),
    hitOf("store", { x: 101 }),
    hitOf("parcel", { to: TO, state: "on" }),
  ];
  const glows = drawn(all).filter((line) => line.startsWith("glow"));
  expect(glows.map((line) => line.split(" ")[1])).toEqual(["101", "120"]);
});

test("they see it from four times as wide further away than a car", () => {
  const shop = (x: number, y = 200) => drawn([hitOf("store", { x, y })]).length > 0;
  const edge = SEEN + 1.1 * 4;
  expect([shop(100 + edge - 0.1), shop(100 + edge + 0.1)]).toEqual([true, false]);
  expect([shop(100, 200 - edge + 0.1), shop(100, 200 - edge - 0.1)]).toEqual([true, false]);
});

test("whoever is three floors up or down sees none of it", () => {
  const sees = (h: number) => drawn([hitOf("store")], { h }).length > 0;
  expect([4.5, 4.6, -4.5, -4.6].map(sees)).toEqual([true, false, true, false]);
});

test("the ring turns with the clock", () => {
  const [now, later] = [0, 0.5].map((clock) => drawn([hitOf("store")], { clock })[0]);
  expect(later).not.toBe(now);
  const car = { loose: [carOf()] };
  const wreck = [hitOf("wreck", { key: "hit:1" })];
  expect(drawn(wreck, { ...car, clock: 0.5 })[0]).not.toBe(drawn(wreck, car)[0]);
});
