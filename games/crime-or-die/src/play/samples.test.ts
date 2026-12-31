/** Free samples in a warehouse club: where the stands are, and what somebody gets there (feedback 358). */
import { describe, expect, test, vi } from "vitest";
import { HANDS_OFF, STEP } from "../drive/car";
import { parkedIn } from "../drive/parked";
import { Finder } from "../map/finder";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import type { City } from "../map/types";
import { mealOf } from "../people/health";
import { roomOf } from "../shops/floors";
import type { ShopKind } from "../shops/kind";
import { SHOP_KINDS } from "../shops/kinds";
import { layoutOf, passes } from "../shops/layout";
import { stuffKey } from "../shops/pieces";
import type { Room } from "../shops/room";
import { type Tasting, tastingsOf } from "../shops/samples";
import type { Point } from "../shops/spots";
import { onMapOf, unitsOf } from "../shops/units";
import { doesFor } from "../shops/uses";
import { Flow } from "../traffic/flow";
import { AGAIN } from "./samples";
import { World } from "./world";

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });
const CLUBS = SHOP_KINDS.filter((k) => k.samples);
const apart = (p: Point, q: Point) => Math.hypot(p.a - q.a, p.b - q.b);

/** Rooms from the smallest to the biggest that such a shop gets. */
const roomsOf = (kind: ShopKind): Room[] =>
  Array.from({ length: 24 }, (_, k) => {
    const wide = kind.wide[0] + ((kind.wide[1] - kind.wide[0]) * k) / 23;
    const deep = kind.deep[0] + ((kind.deep[1] - kind.deep[0]) * ((k * 7) % 24)) / 24;
    return layoutOf(kind, wide, deep, 4000 + k);
  });
const rooms = CLUBS.flatMap(roomsOf);

describe("the stands", () => {
  test("are in both warehouse clubs, and nowhere else", () => {
    expect(CLUBS.map((k) => k.id).sort()).toEqual(["club", "costcon"]);
    const [one, two] = CLUBS;
    expect(one?.samples).not.toEqual(two?.samples);
  });

  test("there is one in every room, and in most of them a few", () => {
    const counts = rooms.map((r) => tastingsOf(r).length);
    expect(Math.min(...counts)).toBeGreaterThan(0);
    expect(counts.filter((n) => n > 1).length).toBeGreaterThan(counts.length * 0.9);
    for (const r of rooms) expect(passes(r)).toBe(true);
  });

  test("leave the shop as full of racks as it was", () => {
    const racks = (all: readonly Room[]) =>
      all.flatMap((r) => r.things).filter((t) => t.thing === "rack").length;
    const without = CLUBS.flatMap((kind) => roomsOf({ ...kind, things: kind.things.slice(1) }));
    expect(CLUBS.every((k) => k.things[0]?.thing === "samples")).toBe(true);
    expect(racks(rooms)).toBeGreaterThan(racks(without) * 0.9);
  });

  test("everybody can get to the front, and whoever works there to their place behind it", () => {
    for (const room of rooms) {
      const { grid } = room;
      for (const { take, serve } of tastingsOf(room)) {
        for (const p of [take, serve]) {
          expect(grid.isOpen(p.a, p.b)).toBe(true);
          const way = grid.path({ a: room.door, b: 1.2 }, p);
          expect(way).not.toBeNull();
          expect(apart(way?.at(-1) ?? { a: 0, b: 0 }, p)).toBeLessThan(0.8);
        }
        // They look at each other over it.
        expect(take.da + serve.da).toBeCloseTo(0);
        expect(take.db + serve.db).toBeCloseTo(0);
        expect(apart(take, serve)).toBeGreaterThan(1.8);
        // Nobody pays at a stand.
        for (const t of room.tills) expect(apart(t.pay, take)).toBeGreaterThan(4);
      }
    }
  });
});

describe("whoever plays", () => {
  const city: City = makeCity(defaults());
  const finder = new Finder(city);
  const unit = [...finder.housesIn(-9000, -9000, 9000, 9000)]
    .flatMap((house) => unitsOf(city, house).filter((u) => u.kind.samples))
    .find((u) => tastingsOf(roomOf(u)).length > 1);

  /** Somebody in there, before the first stand. */
  function start() {
    if (!unit) throw new Error("no warehouse club in this city");
    const flow = new Flow(city);
    Object.assign(flow, { cars: 0, walkers: 0, hour: 14 });
    const [x, y] = onMapOf(unit, roomOf(unit).door, -1);
    const world = new World(flow, x, y, parkedIn);
    // They begin on the closest pavement, and that is not at this door.
    Object.assign(world.hero, { x, y });
    const run = (seconds: number) => {
      for (let t = 0; t < seconds; t += STEP) world.step({ ...HANDS_OFF, run: false });
    };
    run(0.5);
    const inside = world.shops.get(unit.key);
    if (!inside) throw new Error("the shop is not open");
    const stands = tastingsOf(inside.room);
    const to = (p: Point) => {
      [world.hero.x, world.hero.y] = inside.toMap(p.a, p.b);
      world.inside = inside;
    };
    const [first, second] = stands as [Tasting, Tasting];
    to(first.take);
    world.vitals.health = 40;
    return { world, inside, first, second, to, run };
  }

  test("takes one for nothing, and it helps a little", () => {
    const { world, inside } = start();
    const { score } = world;
    const offer = world.offer();
    expect(offer?.shop).toBe("Free samples");
    expect(offer?.goods).toHaveLength(1);
    const [bite] = offer?.goods ?? [];
    expect(bite).toMatchObject({ price: 0, does: "snack" });
    expect(inside.unit.kind.samples).toContain(bite?.name);
    expect(world.buy(0)).toBe(true);
    expect(world.score).toBe(score);
    expect(world.vitals.health).toBe(40 + mealOf(0));
    expect(world.heat).toBe(0);
  });

  test("gets one from every stand, and the next one a minute later", () => {
    const { world, first, second, to } = start();
    expect(world.buy(0)).toBe(true);
    const again = world.offer()?.goods[0];
    expect(again?.soon).toBe(true);
    if (!again) throw new Error("nothing there");
    expect(doesFor(again, world.buyer)).toMatchObject({ idle: true });
    expect(doesFor(again, world.buyer)?.text).toMatch(/One each/);
    expect(world.buy(0)).toBe(false);
    expect(world.vitals.health).toBe(48);
    to(second.take);
    expect(world.buy(0)).toBe(true);
    expect(world.vitals.health).toBe(56);
    to(first.take);
    world.town.now += AGAIN;
    expect(world.offer()?.goods[0]?.soon).toBeUndefined();
    expect(world.buy(0)).toBe(true);
  });

  test("gets nothing from somebody who is scared, until they are calm again", () => {
    const { world, inside, first } = start();
    const works = inside.people.find((p) => p.post === first.serve);
    if (!works) throw new Error("nobody stands there");
    // They do not walk off to look when something breaks elsewhere.
    expect(works.stays).toBe(true);
    const idle = { tool: "fists", rests: 0, swung: 9, again: 0, side: 1 } as const;
    works.nerve = { does: "freezes", left: 5, at: null, foe: null, ...idle };
    expect(world.offer()?.shop).not.toBe("Free samples");
    works.nerve = undefined;
    works.up = 3;
    expect(world.offer()?.shop).not.toBe("Free samples");
    works.up = 0;
    expect(world.offer()?.shop).toBe("Free samples");
  });

  test("gets nothing when nobody stands behind it, when it is broken, or from the other side of the shop", () => {
    const { world, inside, first, to } = start();
    const works = inside.people.findIndex((p) => p.post === first.serve);
    expect(inside.people[works]?.look.head).toBe("chef");
    inside.floor(works, 0, 0, true, false);
    expect(world.offer()?.shop).not.toBe("Free samples");
    const again = start();
    again.world.town.stands.take(stuffKey(inside.unit, inside.unit, first.rect), 0, 0);
    expect(again.world.offer()?.shop).not.toBe("Free samples");
    to({ a: first.take.a, b: first.take.b + (first.take.b > inside.unit.deep / 2 ? -5 : 5) });
    expect(world.offer()?.shop).not.toBe("Free samples");
  });
});
