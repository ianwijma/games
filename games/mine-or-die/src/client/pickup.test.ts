/** The pick-up popup's pure parts: how popups merge and stack, per seat. */
import { describe, expect, it } from "vitest";
import {
  addPopup,
  addSeatGains,
  livePopups,
  liveSeatPopups,
  POPUP_LIFE_MS,
  POPUP_SLOTS,
  type Popup,
} from "./pickup";

describe("per seat (d187)", () => {
  it("keeps a separate stack for every seat", () => {
    let lists = addSeatGains([], 2, [{ item: "iron-ore", n: 1 }], 0);
    lists = addSeatGains(lists, 0, [{ item: "wood", n: 4 }], 50);
    expect(lists).toHaveLength(3);
    expect(lists[0]?.map((p) => [p.item, p.n])).toEqual([["wood", 4]]);
    expect(lists[1]).toEqual([]);
    expect(lists[2]?.map((p) => [p.item, p.n])).toEqual([["iron-ore", 1]]);
  });

  it("merges the same item inside one seat only", () => {
    let lists = addSeatGains([], 0, [{ item: "coal", n: 1 }], 0);
    lists = addSeatGains(lists, 1, [{ item: "coal", n: 1 }], 100);
    lists = addSeatGains(lists, 0, [{ item: "coal", n: 1 }], 400);
    expect(lists[0]).toHaveLength(1);
    expect(lists[0]?.[0]).toMatchObject({ n: 2, at: 400, slot: 0 });
    expect(lists[1]?.[0]).toMatchObject({ n: 1, at: 100 });
  });

  it("adds several items of one event in order, at most 3 per head", () => {
    const lists = addSeatGains(
      [],
      1,
      [
        { item: "wood", n: 4 },
        { item: "sapling", n: 1 },
      ],
      0,
    );
    expect(lists[1]?.map((p) => [p.item, p.slot])).toEqual([
      ["wood", 0],
      ["sapling", 1],
    ]);
    let many = lists;
    for (const item of ["coal", "stone", "iron-ore"] as const) {
      many = addSeatGains(many, 1, [{ item, n: 1 }], 10);
    }
    expect(many[1]).toHaveLength(POPUP_SLOTS);
  });

  it("one event gives one popup: the same gain twice is the caller's doing, not shown twice", () => {
    // Your own gain arrives only as an event, so a single event is a single popup.
    const lists = addSeatGains([], 0, [{ item: "wood", n: 4 }], 0);
    expect(lists[0]).toHaveLength(1);
    expect(lists[0]?.[0]?.n).toBe(4);
  });

  it("does not change the lists it is given", () => {
    const lists = addSeatGains([], 0, [{ item: "coal", n: 1 }], 0);
    const copy = structuredClone(lists);
    addSeatGains(lists, 0, [{ item: "coal", n: 1 }], 10);
    expect(lists).toEqual(copy);
  });

  it("drops finished popups in every seat, and returns the same lists when nothing ended", () => {
    let lists = addSeatGains([], 0, [{ item: "coal", n: 1 }], 0);
    lists = addSeatGains(lists, 1, [{ item: "stone", n: 1 }], 600);
    expect(liveSeatPopups(lists, 500)).toBe(lists);
    const later = liveSeatPopups(lists, POPUP_LIFE_MS);
    expect(later[0]).toEqual([]);
    expect(later[1]).toHaveLength(1);
  });
});

describe("addPopup", () => {
  const wood = (n: number) => ({ item: "wood" as const, n });

  it("starts a popup in the lowest place", () => {
    const list = addPopup([], wood(4), 0);
    expect(list).toMatchObject([{ item: "wood", n: 4, at: 0, slot: 0 }]);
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

  it("never reuses an id after a seat's popups expired, so the animation always restarts", () => {
    const first = addPopup([], wood(1), 0);
    const later = addPopup(livePopups(first, 5000), wood(1), 5000);
    expect(later[0]?.id).not.toBe(first[0]?.id);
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
