import { describe, expect, test } from "vitest";
import { SHOP_KINDS } from "../shops/kinds";
import { GROUPS, SORTED, sortOf, WORDS } from "../shops/sorts";
import type { Unit } from "../shops/units";
import { placesOf } from "./places";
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

  test("shows every room of a big building in a small label, but not the one you come in at", () => {
    const post = new Signpost();
    const station = { name: "District Police", slogan: "Your call is in a queue.", sort: "Police" };
    const at = (room: string | null, now: number) =>
      post.look({ shop: { ...station, room }, area: null, hidden: false }, now);
    expect(at(null, 0)).toMatchObject({ name: station.name, small: false });
    const first = at("Hall", 1)?.key;
    expect(at("Hall", 5)?.key).toBe(first);
    // Over the corridor, that has no name, into a room and back.
    expect(at(null, 6)?.key).toBe(first);
    expect(at("Evidence", 8)).toMatchObject({ name: "Evidence", small: true });
    expect(at(null, 9)?.name).toBe("Evidence");
    expect(at("Evidence", 10)?.key).toBe((first ?? 0) + 1);
    expect(at("Hall", 12)).toMatchObject({ name: "Hall", small: true });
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

  test("in a list of places every shop is in one group, and what you visit most is at the top", () => {
    const words = GROUPS.flatMap(([, sorts]) => sorts);
    expect([...WORDS].filter((w) => !words.includes(w))).toEqual([]);
    expect(words.filter((w) => !WORDS.has(w))).toEqual([]);
    expect(new Set(words).size).toBe(words.length);
    const one = { key: "mall:1", title: { name: "Loot", slogan: "" }, mall: { levels: 2 } } as Unit;
    const hotels = [{ ...one, key: "mall:2" }];
    const hero = { x: 0, y: 0 };
    const others = { banks: [], stations: [], hospitals: [], warehouses: [], boats: () => [] };
    const own = { dens: [], ownCars: [], givers: [], wanted: [], hits: [], marinas: [] };
    const none = { ...own, prisons: [] };
    const groups = placesOf({ malls: [one], hotels, ...none, ...others, hero });
    expect(groups.slice(0, 3).map((g) => g.name)).toEqual(["Malls", "Closest hotels", "Guns"]);
    expect(groups[0]?.places).toEqual([{ id: "mall:1", name: "Loot", sort: "2 floors" }]);
    const places = groups.flatMap((g) => g.places.map((p) => p.id));
    expect(new Set(places).size).toBe(places.length);
    expect(SHOP_KINDS.filter((k) => !places.includes(k.id)).map((k) => k.id)).toEqual([]);
    expect(groups.every((g) => g.places.length > 0)).toBe(true);
  });
});
