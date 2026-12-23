import { describe, expect, test } from "vitest";
import { SHOP_KINDS } from "../shops/kinds";
import { SORTED, sortOf } from "../shops/sorts";
import { Signpost } from "./signpost";

const area = (name: string) => ({ name, zone: "Downtown", island: "Amber Sound" });
const casino = { name: "The Rigged Moon", slogan: "Everybody howls.", sort: "Casino" };

describe("the label that says where you are", () => {
  test("shows a shop with its kind, and the area when you come out", () => {
    const post = new Signpost();
    const at = (shop: typeof casino | null, where: string, now: number) =>
      post.look({ shop, area: area(where), hidden: false }, now);
    expect(at(null, "Quince Plaza", 0)).toMatchObject({ name: "Quince Plaza", over: "Downtown" });
    expect(at(casino, "Quince Plaza", 5)).toMatchObject({ name: casino.name, over: "Casino" });
    const inside = post.sign?.key;
    expect(at(casino, "Quince Plaza", 6)?.key).toBe(inside);
    // The same area as before, but you came out of a door.
    expect(at(null, "Quince Plaza", 9)?.name).toBe("Quince Plaza");
    expect(at(null, "Quince Plaza", 20)?.key).toBe((inside ?? 0) + 1);
  });

  test("shows a new area once you are really in it, and nothing under the ground", () => {
    const post = new Signpost();
    const at = (name: string | null, now: number, hidden = false) =>
      post.look({ shop: null, area: name ? area(name) : null, hidden }, now)?.name;
    at("Quince Plaza", 0);
    // A few steps over the edge and back.
    expect(at("Ivory Slip", 5)).toBe("Quince Plaza");
    expect(at("Quince Plaza", 5.5)).toBe("Quince Plaza");
    expect(at("Ivory Slip", 6)).toBe("Quince Plaza");
    expect(at("Ivory Slip", 7.1)).toBe("Ivory Slip");
    expect(at(null, 8)).toBe("Ivory Slip");
    expect(at("Birch Terraces", 9, true)).toBe("Ivory Slip");
    expect(at("Birch Terraces", 30, true)).toBe("Ivory Slip");
  });

  test("every kind of shop has a word for what it is", () => {
    expect(SHOP_KINDS.filter((kind) => !sortOf({ kind })).map((k) => k.id)).toEqual([]);
    const ids = new Set(SHOP_KINDS.map((k) => k.id));
    expect([...SORTED].filter((id) => !ids.has(id))).toEqual([]);
  });
});
