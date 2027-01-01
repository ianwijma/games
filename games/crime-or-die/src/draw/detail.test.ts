/**
 * How good the picture is (feedback 276): parked cars in full, and nothing else in the streets changes. And two ways into a building: they
 * are here because a city takes long to make.
 */
import { describe, expect, test, vi } from "vitest";
import { parkedIn } from "../drive/parked";
import { Finder } from "../map/finder";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import { measure } from "../map/things";
import type { City } from "../map/types";
import { garagesOf } from "../shops/garages";
import { hotelOf } from "../shops/hotel";
import { frontKey, piecesOf } from "../shops/pieces";
import { warehouseRoom, warehousesOf } from "../shops/warehouse";
import { DETAILS, detailOf, USUAL_DETAIL } from "./detail";
import { garageSolids } from "./garage";
import { Packer } from "./gl";
import { indexPatches, THING_PATCH, thingPatch } from "./meshes";
import { hotelDoorway } from "./meshes/doorways";
import { SOLID_BYTES, Solids } from "./solids";
import { Calls } from "./testcalls";
import { drawVehicle } from "./vehicles";

vi.setConfig({ testTimeout: 60_000 });
const city: City = makeCity(defaults());
const boxes = (data: Uint8Array) => data.byteLength / SOLID_BYTES;
const totals = measure(city.islands);
const index = indexPatches(city);

describe("the ways into a building", () => {
  test("a grand hotel has a wider roof over its door than any other", () => {
    const hotels = [...new Finder(city).everyHouse()].flatMap((h) => hotelOf(city, h) ?? []);
    const roofs = hotels.map((hotel) => {
      const s = new Calls();
      hotelDoorway(hotel, s, new Packer(), new Packer());
      // The roof is the one box from -5.4 to -2.5 metres before the door, over its whole width.
      const all = s.calls.flatMap((call) => {
        const [, from, to] = /^box \[\[([-\d.]+),([-\d.]+)\],\[-5\.4,-2\.5\]/.exec(call) ?? [];
        return from && to ? [Math.round((Number(to) - Number(from)) * 10) / 10] : [];
      });
      return `${hotel.hotel?.site.style === "grand" ? "grand" : "other"} ${all}`;
    });
    expect([...new Set(roofs)].sort()).toEqual(["grand 12.4", "other 9.6"]);
  });

  test("the gate of a warehouse is shut until somebody opened it", () => {
    const [hall] = warehousesOf(city);
    if (!hall) throw new Error("no warehouse");
    const gate = piecesOf(hall, warehouseRoom(hall)).filter((p) => p.gate);
    const { x, y } = hall.house;
    const key = `${Math.floor(x / THING_PATCH)},${Math.floor(y / THING_PATCH)}`;
    const count = (...taken: string[]) =>
      boxes(thingPatch(city, totals, index, key, [], new Set(taken)).solids);
    const [shut, front] = [count(), frontKey(hall)];
    expect(gate.length).toBeGreaterThan(0);
    // The front alone is another hole in it, and a gate without the front is that of nobody.
    expect(count(front)).toBe(shut);
    expect(count(...gate.map((p) => p.key))).toBe(shut);
    // The door itself is one box. Its roof, its posts and the lines on the ground stay.
    expect(count(front, ...gate.map((p) => p.key))).toBe(shut - 1);
  });
});

describe("parked cars", () => {
  const patch = (key: string, life: "cars"[], rich?: boolean) =>
    thingPatch(city, totals, index, key, life, undefined, rich);
  // The one with the most cars of a few.
  const [key] = [...index.keys()]
    .filter((_, k) => k % 40 === 0)
    .map((k) => ({ k, n: boxes(patch(k, ["cars"]).solids) - boxes(patch(k, []).solids) }))
    .sort((a, b) => b.n - a.n)
    .map((o) => o.k);

  test("get more parts, and everything that is not a car stays as it was", () => {
    if (!key) throw new Error("no street");
    const [plain, rich] = [patch(key, ["cars"]), patch(key, ["cars"], true)];
    expect(boxes(rich.solids)).toBeGreaterThan(boxes(plain.solids) * 1.2);
    expect(rich.sprites).toEqual(plain.sprites);
    expect(rich.glows).toEqual(plain.glows);
    expect(patch(key, [], true).solids).toEqual(patch(key, []).solids);
  });

  test("have the parts of one that drives, also in a garage", () => {
    const garage = garagesOf(city).all.find((g) => g.bays.some((b) => b.floor === 1));
    if (!garage) throw new Error("no garage");
    const count = (rich: boolean) => boxes(garageSolids(garage, 1, 0, new Set(), rich).out.done());
    const each = (plain: boolean) => {
      const s = new Solids(() => 0);
      for (const bay of garage.bays.filter((b) => b.floor === 1)) {
        const { vehicle, colour } = parkedIn(garage.zone, bay.dice);
        drawVehicle(s.at(0, 0), vehicle, { colour, dice: bay.dice, plain });
      }
      return boxes(s.out.done());
    };
    expect(each(false)).toBeGreaterThan(each(true));
    expect(count(true) - count(false)).toBe(each(false) - each(true));
  });
});

test("every step asks more of a computer than the one before, and who never picked has the usual one", () => {
  const pairs = DETAILS.slice(1).map((d, k) => [detailOf(k), d] as const);
  for (const [less, more] of pairs) {
    expect(more.pixel).toBeLessThanOrEqual(less.pixel);
    expect(more.ahead).toBeGreaterThanOrEqual(less.ahead);
    expect(Number(more.parked)).toBeGreaterThanOrEqual(Number(less.parked));
    expect(more).not.toEqual(less);
  }
  expect(detailOf(USUAL_DETAIL)).toEqual({ pixel: 1, parked: false, ahead: 20 });
  for (const n of [-1, 9, Number.NaN]) expect(detailOf(n)).toBe(detailOf(USUAL_DETAIL));
});
