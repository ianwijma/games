/** Breaking into the rooms of a hotel (L9), in a real room: the lock, what is in there, and who hears it. */
import { beforeEach, describe, expect, test, vi } from "vitest";
import { Finder } from "../../map/finder";
import { makeCity } from "../../map/generate";
import { defaults } from "../../map/settings";
import type { City } from "../../map/types";
import { type Page, TestRoom } from "../../room/testroom";
import { levelsOf, roomOf, towerOf } from "../../shops/floors";
import { lootKey } from "../../shops/hotel";
import type { Inside } from "../../shops/inside";
import type { Lock } from "../../shops/roomparts";
import type { Unit } from "../../shops/unit";
import { onMapOf } from "../../shops/units";
import { lootOf, lootText, PICKS, SEARCHES, searchSpot } from "./rules";

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });
const settings = {
  ...{ ...defaults(), traffic: 0, walkers: 1 },
  ...{ "time-of-day": 14, "day-length": 0, weather: "clear" },
};
const city: City = makeCity(settings);
/** A motel: its rooms are on the street floor, so nobody needs a lift. */
const locksOf = (u: Unit) => roomOf(u).halls?.locks ?? [];
const MOTEL = [...new Finder(city).everyHouse()]
  .flatMap((h) => {
    const tower = towerOf(city, h);
    return tower?.hotel ? levelsOf(tower).slice(0, 1) : [];
  })
  .find((u) => locksOf(u).filter((l) => !l.open).length > 5) as Unit;

let room: TestRoom;
let a: Page;
let b: Page;
const still = { h: 0, z: 0, vz: 0, vx: 0, vy: 0, down: 0, v: 0 };
const money = (p: Page) => room.live.guests.get(p.id)?.money ?? 0;
function goes(p: Page, at: { a: number; b: number }) {
  const [x, y] = onMapOf(MOTEL, at.a, at.b);
  Object.assign(p.me.hero, { x, y, ...still });
  p.me.inside = p.me.shops.get(MOTEL.key) as Inside;
  room.run(0.4);
}
const hold = (p: Page, seconds: number) => {
  p.wish = { help: true };
  room.run(seconds);
  p.wish = {};
  room.run(0.5);
};
const shut = () => locksOf(MOTEL).filter((l) => !l.open);
const inside = (p: Page) => p.me.inside as Inside;
/** Picks its lock and goes through it. What it said. */
function robs(p: Page, lock: Lock): string {
  const times = p.me.haul?.times ?? 0;
  goes(p, lock.before);
  if (!inside(p).isOpen(lock)) hold(p, PICKS + 0.4);
  goes(p, searchSpot(lock));
  hold(p, SEARCHES + 0.4);
  expect(p.me.haul?.times).toBe(times + 1);
  return p.me.haul?.text ?? "";
}
beforeEach(() => {
  room = new TestRoom(city, settings, 2, 0.06);
  [a, b] = room.pages as [Page, Page];
  room.live.town.police.strength = "normal";
  const [x, y] = onMapOf(MOTEL, MOTEL.wide / 2, -3);
  for (const v of room.live.guests.values()) Object.assign(v.hero, { x, y });
  room.run(1);
  for (const p of [a, b]) Object.assign(p.me.hero, { x, y, ...still });
  room.run(1.5);
});

describe("a locked door", () => {
  test("opens without noise for who takes the time, and then for a friend too", () => {
    const [lock] = shut() as [Lock];
    const heard = vi.spyOn(room.live.town.police, "heldUp");
    goes(a, lock.before);
    expect(a.me.breakHere()).toMatchObject({ what: "lock", lock: { number: lock.number } });
    hold(a, PICKS * 0.7);
    // Whoever lets go begins again.
    expect(a.me.breaking).toBeNull();
    expect(inside(a).isOpen(lock)).toBe(false);
    hold(a, PICKS * 0.7);
    expect(inside(a).isOpen(lock)).toBe(false);
    hold(a, PICKS + 0.4);
    expect(inside(a).isOpen(lock)).toBe(true);
    expect(inside(a).opened.get(lock.number)).toBe("picked");
    expect(heard).not.toHaveBeenCalled();
    goes(b, lock.before);
    expect(inside(b).isOpen(lock)).toBe(true);
    expect(b.me.breakHere()).toBeNull();
  });

  test("gives way at once for who kicks it in, and then the police know", () => {
    const [lock] = shut() as [Lock];
    const heard = vi.spyOn(room.live.town.police, "heldUp");
    goes(a, lock.before);
    const [dx, dy] = inside(a).wayOnMap(0, lock.before.db);
    a.wish = { toward: Math.atan2(dy, dx), push: 0.6 };
    room.run(2.2);
    a.wish = {};
    room.run(0.4);
    expect(inside(a).opened.get(lock.number)).toBe("kicked");
    expect(heard).toHaveBeenCalledTimes(1);
  });
});

describe("a room", () => {
  test("has what the owner's device says, once a day", () => {
    const [lock] = shut() as [Lock];
    const { what, much, find } = lootOf(MOTEL, lock.number, 0);
    const had = money(a);
    const text = robs(a, lock);
    const kept = find !== null && money(a) === had;
    expect(money(a) - had).toBe(kept ? 0 : much);
    expect(text).toBe(lootText(what, kept ? 0 : much, false));
    expect(room.live.town.stands.taken.has(lootKey(MOTEL, lock.number))).toBe(true);
    // For nobody any more.
    for (const p of [a, b]) {
      goes(p, searchSpot(lock));
      expect(p.me.breakHere()).toBeNull();
    }
    const after = money(a);
    a.me.town.systems.burglaries.searches(a.me, MOTEL, lock.number);
    room.run(0.5);
    expect(money(a)).toBe(after);
  });

  test("nobody misses the first one, and sooner or later somebody calls the police", () => {
    const heard = vi.spyOn(room.live.town.police, "heldUp");
    const said = shut()
      .slice(0, 6)
      .map((lock) => robs(a, lock));
    expect(said[0]).not.toContain("police");
    const calls = said.filter((t) => t.includes("police")).length;
    expect(heard).toHaveBeenCalledTimes(calls);
    expect(calls).toBeGreaterThan(0);
  });

  test("that you paid for has nothing to steal", () => {
    const [lock] = shut() as [Lock];
    inside(a)?.opened.set(lock.number, "key");
    goes(a, searchSpot(lock));
    inside(a).opened.set(lock.number, "key");
    expect(a.me.breakHere()).toBeNull();
  });

  test("is worth something most of the time, and now and then a lot", () => {
    const all = Array.from({ length: 4000 }, (_, k) => lootOf(MOTEL, k, 3));
    const part = (what: string) => all.filter((l) => l.what === what).length / all.length;
    expect(part("empty")).toBeCloseTo(0.15, 1);
    expect(part("gun")).toBeCloseTo(0.1, 1);
    expect(part("bag")).toBeGreaterThan(0.02);
    expect(all.every((l) => (l.what === "empty" ? l.much === 0 : l.much >= 15))).toBe(true);
    // Another day, another guest.
    expect(all.filter((l, k) => l.much === lootOf(MOTEL, k, 4).much).length).toBeLessThan(1500);
  });
});
