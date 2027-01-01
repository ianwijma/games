/**
 * What you hear of a helicopter: from how far, that of the army as another one, and how it falls. Where it stands between the other sounds
 * is in `sound/order.test.ts`.
 */
import { expect, test } from "vitest";
import { hearFrom } from "../../sound/around";
import type { Keeps } from "../../sound/mixer";
import type { Humming } from "../../sound/part";
import { rotor } from "./sound";
import type { Flying } from "./types";

const HERE = { x: 10, y: 20, indoors: false };

/** All that sounds of one that is so many metres away. */
function heard(far: number, more: Partial<Flying> | null = {}) {
  const all = new Map<string, Keeps>();
  const flying = more && { x: HERE.x + far * 0.6, y: HERE.y - far * 0.8, ...more };
  const world = { town: { systems: { helicopters: { flying } } } };
  rotor().listen({ world, here: HERE, all } as unknown as Humming);
  return [...all];
}
/** How something sounds from there, when you hear it from 150 metres on. */
const from = (far: number) => hearFrom(HERE, { x: 10 + far * 0.6, y: 20 - far * 0.8 }, 150);

test("none, and one that is too far away, make no sound", () => {
  expect(heard(10, null)).toEqual([]);
  expect(heard(150.1)).toEqual([]);
  expect(heard(149.9)).toHaveLength(1);
});

test("that of the police and that of the army sound different", () => {
  expect(heard(60)).toEqual([["rotor", { ...from(60), name: "rotor", rate: 1 }]]);
  expect(heard(60, { army: true })).toEqual([["rotor", { ...from(60), name: "gunship", rate: 1 }]]);
});

test("one that comes down turns slower, and howls", () => {
  expect(heard(30, { falls: true })).toEqual([
    ["rotor", { ...from(30), name: "rotor", rate: 0.7 }],
    ["falls", { ...from(30), name: "nitro", rate: 0.6 }],
  ]);
});
