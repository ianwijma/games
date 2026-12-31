/** The eight groups of the weapon wheel: what a slice gives, and what comes after it. */
import { describe, expect, test } from "vitest";
import { ARMS, type ArmId, type Gear, NONE, numberOfArm, START, sharesWith } from "../people/arms";
import { GROUPS, groupOf, nextOf, ownIn, pickOf } from "./groups";

/** Fists, a bat and these. */
const having = (...ids: ArmId[]): Gear =>
  ARMS.map((a, n) => (ids.includes(a.id) ? 10 : (START[n] ?? NONE)));
const slice = (id: (typeof GROUPS)[number]["id"]) => GROUPS.findIndex((g) => g.id === id);
const [HANDS, PISTOLS, HEAVY, SNIPER] = [
  ...[slice("hands"), slice("pistols"), slice("heavy"), slice("sniper")],
] as [number, number, number, number];
const of = numberOfArm;

test("every weapon is in exactly one group, and there are as many groups as keys for them", () => {
  const all = GROUPS.flatMap((g) => g.arms);
  // But not the cannon of a tank: nobody carries that.
  const carried = ARMS.filter((a) => !a.mounted).map((a) => a.id);
  expect([...all].sort()).toEqual(carried.sort());
  expect(groupOf(of("cannon"))).toBe(-1);
  expect(GROUPS).toHaveLength(8);
  expect(groupOf(of("revolver"))).toBe(PISTOLS);
  expect(groupOf(of("fireworks"))).toBe(HEAVY);
});

describe("a slice", () => {
  test("gives what they used last of it, and otherwise the first one that is theirs", () => {
    const gear = having("rocket", "flamer", "launcher");
    expect(pickOf(HEAVY, gear, [])).toBe(of("rocket"));
    const last: number[] = [];
    last[HEAVY] = of("flamer");
    expect(pickOf(HEAVY, gear, last)).toBe(of("flamer"));
    // They do not have that one any more.
    expect(pickOf(HEAVY, having("launcher"), last)).toBe(of("launcher"));
    expect(pickOf(SNIPER, gear, last)).toBeNull();
    expect(pickOf(9, gear, last)).toBeNull();
  });

  test("only has what they can use there", () => {
    const gear = having("pistol");
    expect(ownIn(HANDS, gear)).toEqual([of("fists"), of("bat")]);
    expect(ownIn(HANDS, gear, "guns")).toEqual([]);
    expect(ownIn(PISTOLS, gear, "guns")).toEqual([of("pistol")]);
    expect(ownIn(HANDS, gear, "fists")).toEqual([of("fists")]);
    expect(pickOf(PISTOLS, gear, [], "fists")).toBeNull();
  });
});

test("the next one goes round, both ways, and skips what is not theirs", () => {
  const gear = having("minigun", "flamer", "fireworks");
  const [a, b, c] = [of("minigun"), of("flamer"), of("fireworks")];
  expect([a, b, c].map((n) => nextOf(n, gear))).toEqual([b, c, a]);
  expect([a, b, c].map((n) => nextOf(n, gear, null, -1))).toEqual([c, a, b]);
  // With only one there is no other.
  expect(nextOf(of("smg"), having("smg"))).toBe(of("smg"));
});

test("the pistol and the revolver share their bullets, and nothing else does", () => {
  expect(sharesWith(of("pistol"))).toEqual([of("pistol"), of("revolver")]);
  expect(sharesWith(of("revolver"))).toEqual([of("pistol"), of("revolver")]);
  const alone = ARMS.map((_, n) => n).filter((n) => sharesWith(n).length === 1);
  expect(alone).toHaveLength(ARMS.length - 2);
});
