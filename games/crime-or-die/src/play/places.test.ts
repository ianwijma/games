/** The one list of places, and the search in it. */
import { describe, expect, test } from "vitest";
import { clockOf } from "../designer/top";
import { placesOf, search } from "./places";

const ALL = placesOf({ malls: [], hotels: [] });
const found = (words: string) => search(ALL, words).flatMap((g) => g.places);

describe("the search in the list of places", () => {
  test("nothing typed yet: the whole list, in its own order", () => {
    expect(search(ALL, "")).toEqual(ALL);
    expect(search(ALL, "   ")).toEqual(ALL);
  });

  test("finds what a shop is, also when its name says nothing about it", () => {
    const guns = found("gun shop");
    expect(guns.length).toBeGreaterThan(0);
    for (const p of guns) expect(p.sort).toBe("Gun shop");
    expect(guns.some((p) => !/gun/i.test(p.name))).toBe(true);
  });

  test("capitals, accents and the order of the words do not matter", () => {
    const one = (words: string) => found(words).map((p) => p.id);
    expect(one("SHOP gun")).toEqual(one("gun shop"));
    const cafe = found("cafe").length;
    expect(cafe).toBeGreaterThan(0);
    expect(found("café")).toHaveLength(cafe);
  });

  test("every word has to fit, and groups with nothing left are gone", () => {
    expect(search(ALL, "gun zzz")).toEqual([]);
    for (const g of search(ALL, "tram")) expect(g.places.length).toBeGreaterThan(0);
    expect(found("tram").map((p) => p.id)).toContain("stop-tram");
  });
});

test("the clock says whole minutes, and begins again at midnight", () => {
  expect(clockOf(0)).toBe("00:00");
  expect(clockOf(9.5)).toBe("09:30");
  expect(clockOf(13.9999)).toBe("13:59");
  // A twelfth is five minutes, not four and a bit.
  expect(clockOf(8 + 1 / 12)).toBe("08:05");
  expect(clockOf(24)).toBe("00:00");
  expect(clockOf(25.25)).toBe("01:15");
});
