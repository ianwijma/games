/** The pick-up popup's pure parts: which gains are work's, and how popups merge and stack. */
import { describe, expect, it } from "vitest";
import type { Slot } from "../items";
import { addPopup, gainsOf, livePopups, POPUP_LIFE_MS, POPUP_SLOTS, type Popup } from "./pickup";

const inv = (...slots: Slot[]): Slot[] => [
  ...slots,
  ...Array.from({ length: 15 - slots.length }, () => null),
];

describe("gainsOf", () => {
  it("lists the work items there are more of, in a fixed order", () => {
    const before = inv({ item: "wood", n: 4 });
    const after = inv(
      { item: "wood", n: 8 },
      { item: "sapling", n: 1 },
      { item: "iron-ore", n: 2 },
    );
    expect(gainsOf(before, after)).toEqual([
      { item: "iron-ore", n: 2 },
      { item: "wood", n: 4 },
      { item: "sapling", n: 1 },
    ]);
  });

  it("counts a whole inventory, so a stack that spills into a new slot is one gain", () => {
    const before = inv({ item: "coal", n: 20 });
    const after = inv({ item: "coal", n: 20 }, { item: "coal", n: 1 });
    expect(gainsOf(before, after)).toEqual([{ item: "coal", n: 1 }]);
  });

  it("shows nothing for a move, a loss, or an item that work does not give", () => {
    const a = inv({ item: "stone", n: 3 }, null, { item: "plank", n: 2 });
    expect(gainsOf(a, inv(null, { item: "stone", n: 3 }, { item: "plank", n: 2 }))).toEqual([]);
    expect(gainsOf(a, inv({ item: "stone", n: 1 }))).toEqual([]);
    expect(
      gainsOf(a, inv({ item: "stone", n: 3 }, { item: "plank", n: 6 }, { item: "gear", n: 1 })),
    ).toEqual([]);
  });
});

describe("addPopup", () => {
  const wood = (n: number) => ({ item: "wood" as const, n });

  it("starts a popup in the lowest place", () => {
    const list = addPopup([], wood(4), 0);
    expect(list).toEqual([{ id: 1, item: "wood", n: 4, at: 0, slot: 0 }]);
    const two = addPopup(list, { item: "sapling", n: 1 }, 100);
    expect(two.map((p) => [p.item, p.slot])).toEqual([
      ["wood", 0],
      ["sapling", 1],
    ]);
  });

  it("merges a gain of the same item into the live popup and starts its life over", () => {
    const first = addPopup([], { item: "iron-ore", n: 1 }, 0);
    const second = addPopup(first, { item: "iron-ore", n: 1 }, 700);
    expect(second).toHaveLength(1);
    expect(second[0]).toMatchObject({ item: "iron-ore", n: 2, at: 700, slot: 0 });
    // A new id, so the animation starts over.
    expect(second[0]?.id).not.toBe(first[0]?.id);
  });

  it("does not merge into a popup that has already gone", () => {
    const first = addPopup([], wood(1), 0);
    const later = addPopup(first, wood(1), POPUP_LIFE_MS);
    expect(later).toHaveLength(1);
    expect(later[0]).toMatchObject({ n: 1, at: POPUP_LIFE_MS, slot: 0 });
  });

  it("reuses a place that has been freed", () => {
    let list: Popup[] = addPopup([], wood(1), 0);
    list = addPopup(list, { item: "coal", n: 1 }, 500);
    list = addPopup(list, { item: "stone", n: 1 }, 600); // wood is gone by 1,000; this is at 1,100
    list = addPopup(list, { item: "iron-ore", n: 1 }, 1100);
    expect(list.map((p) => [p.item, p.slot])).toEqual([
      ["coal", 1],
      ["stone", 2],
      ["iron-ore", 0],
    ]);
  });

  it("never piles up: with every place taken the oldest makes way", () => {
    let list: Popup[] = [];
    const items = ["iron-ore", "copper-ore", "coal", "stone"] as const;
    items.forEach((item, i) => {
      list = addPopup(list, { item, n: 1 }, i * 10);
    });
    expect(list).toHaveLength(POPUP_SLOTS);
    expect(list.map((p) => p.item)).toEqual(["copper-ore", "coal", "stone"]);
    expect(new Set(list.map((p) => p.slot)).size).toBe(POPUP_SLOTS);
  });

  it("does not change the list it is given", () => {
    const list = addPopup([], wood(1), 0);
    const copy = structuredClone(list);
    addPopup(list, wood(2), 10);
    expect(list).toEqual(copy);
  });
});

describe("livePopups", () => {
  it("drops the popups whose life is over", () => {
    let list: Popup[] = addPopup([], { item: "coal", n: 1 }, 0);
    list = addPopup(list, { item: "stone", n: 1 }, 600);
    expect(livePopups(list, POPUP_LIFE_MS - 1)).toHaveLength(2);
    expect(livePopups(list, POPUP_LIFE_MS).map((p) => p.item)).toEqual(["stone"]);
    expect(livePopups(list, 600 + POPUP_LIFE_MS)).toEqual([]);
  });
});
