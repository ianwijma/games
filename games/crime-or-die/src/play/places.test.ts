/** The one list of places, the search in it, and where they are. */
import { describe, expect, test, vi } from "vitest";
import { clockOf } from "../designer/clock";
import { parkedIn } from "../drive/parked";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import { Flow } from "../traffic/flow";
import { Rides } from "../traffic/rides";
import { KINDS, placesOf, search, spotOf, teleport } from "./places";
import { friends } from "./places/friends";
import { farText } from "./placewords";
import { Streets } from "./streets";
import { testSpot } from "./testspot";
import { World } from "./world";

vi.setConfig({ testTimeout: 60_000 });

const NOTHING = {
  ...{ malls: [], hotels: [], banks: [], dens: [], ownCars: [], givers: [], wanted: [] },
  ...{ stations: [], hospitals: [], warehouses: [], boats: () => [], hits: [], marinas: [] },
  prisons: [],
};
const ALL = placesOf({ ...NOTHING, hero: { x: 0, y: 0 } });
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

describe("where they are", () => {
  const city = makeCity(defaults());
  const begin = testSpot(city);
  const flow = new Flow(city);
  const newcomer = () => new World(flow, begin.x, begin.y, parkedIn, undefined, Rides.of(city));

  test("a place of the list is the closest one, beside a street, and teleport goes to the same", () => {
    const world = newcomer();
    const streets = new Streets(city);
    Object.assign(world.hero, begin);
    const all = placesOf(world)
      .flatMap((g) => g.places)
      .map((p) => ({ ...p, spot: spotOf(world, p.id) }));
    const there = all.filter((p) => p.spot);
    // A city does not have every kind of shop.
    expect(there.length, `of ${all.length}`).toBeGreaterThan(all.length * 0.6);
    for (const { id, name, spot } of there) {
      const { x, y } = spot as { x: number; y: number };
      // On the prison island there is no street but the one at the ferry.
      if (world.prisons.some((u) => u.key === id)) continue;
      // Planes stand far from any street. The last bit is over the field.
      expect(streets.door(x, y)?.off, name).toBeLessThan(id === "airport" ? 600 : 260);
    }
    for (const { id, name, spot } of all) {
      Object.assign(world.hero, begin);
      const went = teleport(world, id);
      expect(went, name).toBe(spot !== null);
      // Who gets a buyer is put beside the mat, not on it.
      if (!spot || id.startsWith("buyer-")) continue;
      const far = Math.hypot(world.hero.x - spot.x, world.hero.y - spot.y);
      // Teleport never goes to the shop you stand at already.
      if (Math.hypot(spot.x - begin.x, spot.y - begin.y) > 30) expect(far, name).toBeLessThan(1);
    }
  });

  test("no shop and no building of a city is taken for something else, such as a friend or a stop", () => {
    const { open, malls, hotels, banks, dens, stations, hospitals, prisons, warehouses } =
      newcomer();
    const all = [open, malls, hotels, banks, dens, stations, hospitals, prisons, warehouses].flat();
    const begins = KINDS.flatMap(({ own }) => own?.begins ?? []);
    expect(begins).toContain("friend-");
    const keys = [...new Set(all.map((u) => u.key))];
    expect(keys.length).toBeGreaterThan(1000);
    expect(keys.filter((key) => begins.some((begin) => key.startsWith(begin)))).toEqual([]);
  });

  test("the closest shop is the same one, however much of the city is worked out", () => {
    const [explored, known] = [newcomer(), newcomer()];
    expect(known.open.length).toBeGreaterThan(1000);
    for (let n = 0; n < 40; n++) explored.explore(300);
    expect(explored.open).toHaveLength(known.open.length);
    const kinds = ALL.flatMap((g) => g.places).filter((p) => p.sort);
    // A few of them: every one needs somebody who does not know the city yet.
    for (const { id } of kinds.filter((_, i) => i % 24 === 0)) {
      expect(newcomer().shopDoor(id), id).toEqual(known.shopDoor(id));
      expect(explored.shopDoor(id), id).toEqual(known.shopDoor(id));
    }
  });

  test("friends are in it too, with how far away they are now", () => {
    const world = newcomer();
    expect(friends.list(world).places).toEqual([]);
    const bo = { id: "b", name: "Bo", x: begin.x + 300, y: begin.y, h: 0, shop: 0, state: "walk" };
    world.friends = [bo];
    expect(friends.list(world).places).toEqual([{ id: "friend-b", name: "Bo", sort: "300 m" }]);
    expect(spotOf(world, "friend-b")).toEqual({ x: bo.x, y: bo.y, friend: "b" });
    expect(teleport(world, "friend-b")).toBe(true);
    expect(Math.hypot(world.hero.x - bo.x, world.hero.y - bo.y)).toBeLessThan(60);
  });
});

test("how far it says it is", () => {
  expect(farText(4)).toBe("0 m");
  expect(farText(83)).toBe("80 m");
  expect(farText(994)).toBe("990 m");
  expect(farText(996)).toBe("1.0 km");
  expect(farText(1234)).toBe("1.2 km");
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
