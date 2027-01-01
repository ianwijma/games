/** The list of the kinds of police: its order, and what the police make of it. What each of them does is in the tests of its own file. */
import { expect, test } from "vitest";
import type { Branch } from "./branch";
import { BRANCHES, having } from "./branches";
import { Police } from "./police";
import type { Town } from "./town";

/** Nothing is asked of a town when its police are made. */
const made = () => new Police({} as Town);

test("this is the order of their turns, and who is asked first whose car it is", () => {
  expect(BRANCHES).toEqual(["blocks", "beats", "patrols", "cutters", "chopper", "army"]);
  expect(having("tick")).toEqual(["blocks", "beats", "patrols", "cutters"]);
  expect(having("fly")).toEqual(["chopper"]);
  // Who walks a beat is one of the patrols, so those go home with them.
  expect(having("rest")).toEqual(["blocks", "patrols", "cutters", "chopper"]);
  for (const what of ["unitOf", "has", "eyes"] as const) {
    expect(having(what), what).toEqual(["patrols", "cutters"]);
  }
  expect([having("sees"), having("grips")]).toEqual([["chopper"], ["cutters"]]);
});

test("the police of every town have their own, in a field with the name of the line", () => {
  const [one, other] = [made(), made()];
  for (const name of BRANCHES) {
    expect(one[name], name).toBeTypeOf("object");
    expect(one[name], name).not.toBe(other[name]);
  }
});

test("what one can do is a method of its class: a field is not seen by who asks only those that have it", () => {
  const all: Record<keyof Branch, true> = {
    ...{ tick: true, fly: true, rest: true, unitOf: true, has: true },
    ...{ eyes: true, sees: true, grips: true },
  };
  const police = made();
  for (const what of Object.keys(all) as (keyof Branch)[]) {
    expect(
      BRANCHES.filter((name) => what in police[name]),
      what,
    ).toEqual(having(what));
  }
});
