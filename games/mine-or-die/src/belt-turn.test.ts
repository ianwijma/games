/** A belt placed onto a belt turns it (d219): rules, guests and the ghost (spec 1B "Place", 1C play test). */
import { describe, expect, it } from "vitest";
import { pitCentre } from "./gen";
import { countItem } from "./inventory";
import { applyEventTo, withoutHostTruth } from "./sync";
import { createRig, type Rig } from "./testing";
import type { Rot } from "./types";
import { buildingAt } from "./world";

const C = pitCentre(128);
/** A clear spot near the pit for a few belts. */
const X = C + 6;
const Y = C + 6;

function must<T>(v: T | undefined | null): T {
  if (v === undefined || v === null) throw new Error("missing");
  return v;
}

const belt = (rot: Rot, x = X, y = Y) => ({
  type: "place" as const,
  slot: 0,
  item: "belt" as const,
  x,
  y,
  rot,
});

/** A rig with the player standing close to the spot, holding `n` belts in slot 0. */
function rigWith(n = 3): Rig {
  const rig = createRig(1);
  if (n > 0) rig.give(0, "belt", n);
  rig.place(0, X + 0.5, Y + 2.5);
  return rig;
}

const mine = (rig: Rig) => must(rig.state.players[must(rig.ids[0])]);

describe("belt onto belt: the rules", () => {
  it("turns the belt, keeps its items, id and builder, and takes no belt from the inventory", () => {
    const rig = rigWith(3);
    const old = rig.put("belt", X, Y, 0, "someone-else");
    rig.fill(X, Y, [["iron-ore", 2]], 6);
    const before = structuredClone(must(rig.beltAt(X, Y)));
    const events = rig.act(0, belt(1));
    const b = must(buildingAt(rig.state, X, Y));
    expect(b).toMatchObject({ id: old.id, kind: "belt", rot: 1, by: "someone-else" });
    expect(must(rig.beltAt(X, Y))).toEqual(before); // every item, in its place
    expect(countItem(mine(rig).inv, "belt")).toBe(3);
    // One thing is told: the building as it is now. No inventory change.
    expect(events.map((e) => e.t)).toEqual(["build"]);
    expect(events[0]).toMatchObject({ b: { id: old.id, rot: 1, by: "someone-else" } });
  });

  it("counts as one placement for the player who turned it", () => {
    const rig = rigWith(1);
    rig.put("belt", X, Y, 0, "someone-else");
    const sum = () => JSON.stringify(rig.state.samples.cur);
    const before = sum();
    rig.act(0, belt(2));
    expect(sum()).not.toBe(before);
  });

  it("the same way is accepted and changes nothing", () => {
    const rig = rigWith(3);
    rig.put("belt", X, Y, 3);
    rig.fill(X, Y, [["coal", 1]], 4);
    const before = structuredClone(rig.state);
    const events = rig.act(0, belt(3));
    expect(events).toEqual([]);
    expect(rig.state).toEqual(before);
  });

  it("needs no belt in hand: the slot is not read", () => {
    const rig = rigWith(0);
    rig.put("belt", X, Y, 0);
    rig.act(0, belt(1));
    expect(must(buildingAt(rig.state, X, Y)).rot).toBe(1);
    expect(countItem(mine(rig).inv, "belt")).toBe(0);
  });

  it("is refused out of reach, like any placement", () => {
    const rig = rigWith(1);
    rig.put("belt", X, Y, 0);
    rig.place(0, 10.5, 10.5);
    expect(() => rig.act(0, belt(1))).toThrow("Too far away.");
    expect(must(buildingAt(rig.state, X, Y)).rot).toBe(0);
  });

  it("is still refused onto any other building, and a chest or mine onto a belt", () => {
    const rig = rigWith(3);
    rig.give(0, "chest", 1);
    rig.put("chest", X, Y, 0);
    expect(() => rig.act(0, belt(1))).toThrow("You cannot build there.");
    rig.put("belt", X + 1, Y, 0);
    const slotOf = (item: string) => mine(rig).inv.findIndex((s) => s?.item === item);
    expect(() =>
      rig.act(0, { type: "place", slot: slotOf("chest"), item: "chest", x: X + 1, y: Y, rot: 0 }),
    ).toThrow("You cannot build there.");
    expect(countItem(mine(rig).inv, "chest")).toBe(1);
    expect(countItem(mine(rig).inv, "belt")).toBe(3);
  });

  it("the turned belt sends its items the new way", () => {
    const rig = rigWith(1);
    rig.put("belt", X, Y, 0);
    rig.put("belt", X + 1, Y, 0); // the old way on
    rig.put("belt", X, Y + 1, 1); // the new way on
    rig.fill(X, Y, [["coal", 2]], 4);
    rig.act(0, belt(1));
    rig.run(60);
    const total = (x: number, y: number) => (rig.beltAt(x, y)?.q ?? []).length;
    expect(total(X + 1, Y)).toBe(0);
    expect(total(X, Y) + total(X, Y + 1)).toBe(2); // none lost, none doubled
    expect(total(X, Y + 1)).toBeGreaterThan(0);
  });
});

describe("belt onto belt: guests", () => {
  it("a guest hears the turn by the build event and ends with the host's buildings", () => {
    const host = rigWith(1);
    host.put("belt", X, Y, 0);
    const guest = structuredClone(host.state);
    for (const e of host.act(0, belt(2))) applyEventTo(guest, e);
    expect(must(buildingAt(guest, X, Y)).rot).toBe(2);
    expect(withoutHostTruth(guest).chunks).toEqual(withoutHostTruth(host.state).chunks);
    expect(guest.nextId).toBe(host.state.nextId);
  });
});
