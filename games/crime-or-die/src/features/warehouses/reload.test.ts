/** The big door of a warehouse in a room: who opens it, who sees it, and what a save knows (feedback 213). */
import { describe, expect, test, vi } from "vitest";
import { makeCity } from "../../map/generate";
import { defaults } from "../../map/settings";
import type { City } from "../../map/types";
import { type Page, TestRoom } from "../../room/testroom";
import { roomOf } from "../../shops/floors";
import type { Depot } from "../../shops/roomparts";
import type { Unit } from "../../shops/unit";
import { onMapOf } from "../../shops/units";
import { warehousesOf } from "../../shops/warehouse";

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });
const settings = {
  ...{ ...defaults(), traffic: 0, walkers: 0 },
  ...{ "time-of-day": 14, "day-length": 0, weather: "clear" },
};
const city: City = makeCity(settings);
const HALL = warehousesOf(city)[0] as Unit;
const DEPOT = roomOf(HALL).halls?.depot as Depot;
const { chain } = DEPOT;
const still = { h: 0, z: 0, vz: 0, vx: 0, vy: 0, down: 0, v: 0 };

describe("the big door in a room", () => {
  test("one of them opens it, the other sees it from the street, and it is still open after a reload", () => {
    const room = new TestRoom(city, settings, 2, 0.06);
    const [a, b] = room.pages as [Page, Page];
    const [x, y] = onMapOf(HALL, chain.a, -4);
    for (const v of room.live.guests.values()) Object.assign(v.hero, { x, y });
    room.run(1);
    for (const p of [a, b]) Object.assign(p.me.hero, { x, y, ...still });
    room.run(1);
    const shut = (p: Page) => p.me.town.stands.roomIn(HALL).pieces.filter((o) => o.gate);
    const isOpen = (p: Page) => shut(p).every((o) => p.me.town.stands.taken.has(o.key));
    expect(isOpen(b)).toBe(false);
    expect(b.me.hole).toBeNull();
    // The guest does it, so the owner's device has to believe them.
    const [cx, cy] = onMapOf(HALL, chain.a, chain.b);
    Object.assign(b.me.hero, { x: cx, y: cy, ...still });
    b.me.inside = b.me.shops.get(HALL.key) ?? null;
    room.run(0.4);
    expect(b.me.use()).toBe(true);
    room.run(0.6);
    for (const p of [a, b]) expect(isOpen(p), p.id).toBe(true);
    // Who stands before it looks right in.
    expect(a.me.hole?.unit.key).toBe(HALL.key);
    room.reload(room.save());
    room.run(1);
    for (const p of room.pages) expect(isOpen(p), p.id).toBe(true);
    // And in the morning it is shut again.
    room.dawn();
    room.run(1);
    for (const p of room.pages) expect(isOpen(p), p.id).toBe(false);
  });
});
