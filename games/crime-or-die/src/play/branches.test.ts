/** The list of the kinds of police: its order, and what the police make of it. What each of them does is in the tests of its own file. */
import { expect, test } from "vitest";
import type { Branch } from "./branch";
import { BRANCHES, policeOf } from "./branches";
import type { Town } from "./town";

/** Nothing is asked of a town when its police are made. */
const made = () => policeOf({} as Town);

test("this is the order of their turns, and who is asked first whose car it is", () => {
  expect(BRANCHES).toEqual(["blocks", "beats", "patrols", "cutters", "chopper", "army"]);
  const police = made();
  /** Who of them has which method of `Branch`. All of its names stand here, so a new one is a line more. */
  const have: Record<keyof Branch, readonly string[]> = {
    tick: ["blocks", "beats", "patrols", "cutters"],
    fly: ["chopper"],
    // Who walks a beat is one of the patrols, so those go home with them.
    rest: ["blocks", "patrols", "cutters", "chopper"],
    unitOf: ["patrols", "cutters"],
    has: ["patrols", "cutters"],
    eyes: ["patrols", "cutters"],
    sees: ["chopper"],
    grips: ["cutters"],
  };
  for (const [what, names] of Object.entries(have)) {
    expect(
      BRANCHES.filter((name) => what in police[name]),
      what,
    ).toEqual(names);
  }
});

test("the police of every town have their own, in a field with the name of the line", () => {
  const [one, other] = [made(), made()];
  for (const name of BRANCHES) {
    expect(one[name], name).toBeTypeOf("object");
    expect(one[name], name).not.toBe(other[name]);
  }
});
