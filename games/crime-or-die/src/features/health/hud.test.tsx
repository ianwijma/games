// @vitest-environment jsdom
/**
 * The parts of the screen for who is down, drawn again and again with everything new, as the game does eight times a second. What stands there
 * has to stay the same element, or it comes in anew at every picture: the bill would fade in all the time, and a button would lose its
 * focus. What they say: `designer/hud.test.tsx`.
 */
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, test } from "vitest";
import type { HudNow, HudPart } from "../../designer/part";
import type { Vitals } from "../../designer/vitals";
import { newLife } from "../../play/lives";
import { EYELIDS, HOSPITAL_BED, ON_THE_GROUND } from "./hud";

let root: Root;
let box: HTMLElement;
/** What was pressed, and on which player. */
let did: string[];
beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  did = [];
  box = document.createElement("div");
  document.body.append(box);
  root = createRoot(box);
});
afterEach(() => {
  act(() => root.unmount());
  box.remove();
  globalThis.IS_REACT_ACT_ENVIRONMENT = false;
});

const WELL: Vitals = {
  ...{ health: 100, armour: 0, condition: "up", left: 0, blows: 0, lost: 0, holds: null },
  ...{ helper: null, bed: null, gown: null, arrested: false, sentenced: false, kept: false },
  ...{ woke: 0, bill: null },
};
/** One picture: another player, other news of them, and all other objects new too. Gives the element that stands there. */
function draws({ Show }: HudPart, more: Partial<Vitals>, who: string, fingers = false) {
  const says = (what: string) => () => did.push(`${who} ${what}`) > 0;
  const world = {
    ...{ giveUp: says("gives up"), getOutOfBed: says("gets up"), discharge: says("goes out") },
  };
  const now = { seen: { vitals: { ...WELL, ...more } }, world, fingers };
  act(() => root.render(<Show {...(now as unknown as HudNow)} />));
  return box.firstElementChild;
}

const life = (damage: number) => ({ ...newLife(), damage, how: "fall" as const });
const WARD = "Saint Relapse";
const CASES: readonly [string, HudPart, string, Partial<Vitals>, Partial<Vitals>][] = [
  ["the eyes that close", EYELIDS, "cod-eyes", at(4.4), at(1)],
  ["the eyes that open", EYELIDS, "cod-eyes", { woke: 1 }, { woke: 1, health: 90 }],
  ["down", ON_THE_GROUND, "cod-down", lies(12), lies(11)],
  ["on the way", ON_THE_GROUND, "cod-down", at(5.4), at(4.9)],
  ["the bill", ON_THE_GROUND, "cod-bill", at(3, 5), at(2, 5)],
  ["awake in a bed", HOSPITAL_BED, "cod-bed", bed(null), bed(null)],
  ["patched up", HOSPITAL_BED, "cod-bed", bed(7), bed(6)],
];
function at(left: number, damage?: number): Partial<Vitals> {
  const bill = damage === undefined ? null : life(damage);
  return { condition: "gone", health: 0, left, lost: 9, bill };
}
function lies(left: number): Partial<Vitals> {
  return { condition: "down", health: 0, left, helper: left > 11 ? null : "Bo" };
}
function bed(left: number | null): Partial<Vitals> {
  return { bed: { of: WARD, left }, gown: left === null ? "gown" : null };
}

test.each(CASES)("%s is the same element in the next picture", (_, part, name, first, next) => {
  const was = draws(part, first, "ann");
  expect(was?.classList.contains(name)).toBe(true);
  const inside = [...(was?.querySelectorAll("*") ?? [])];
  const is = draws(part, next, "bo");
  expect(is).toBe(was);
  expect([...(is?.querySelectorAll("*") ?? [])]).toEqual(inside);
  for (const [k, el] of [...(is?.querySelectorAll("*") ?? [])].entries())
    expect(el).toBe(inside[k]);
});

test("whoever wakes up once more opens their eyes once more", () => {
  const was = draws(EYELIDS, { woke: 1 }, "ann");
  expect(draws(EYELIDS, { woke: 2 }, "ann")).not.toBe(was);
});

test("a button is for who plays in the last picture", () => {
  const press = (n: number) => act(() => box.querySelectorAll("button")[n]?.click());
  for (const who of ["ann", "bo"]) {
    draws(ON_THE_GROUND, lies(12), who);
    press(0);
  }
  for (const who of ["ann", "bo"]) {
    draws(HOSPITAL_BED, bed(null), who);
    press(0);
    press(1);
  }
  expect(did).toEqual([
    ...["ann gives up", "bo gives up"],
    ...["ann gets up", "ann goes out", "bo gets up", "bo goes out"],
  ]);
});
