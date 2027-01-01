/** In a bed of a hospital or a cell, where they wake up, and at home in a safehouse. See `indoors.test.ts`. */
import { describe, expect, test, vi } from "vitest";
import { HANDS_OFF, STEP } from "../drive/car";
import { FLEET } from "../drive/vehicles";
import { across, BOARD, CONTROL, GO } from "../shops/den";
import { levelsOf, roomOf } from "../shops/floors";
import type { Point, Rect } from "../shops/spots";
import type { Unit } from "../shops/unit";
import { inUnit } from "../shops/units";
import { type Way, mid, must, ward, lies, indoorCity } from "./testindoors";


vi.setConfig({ testTimeout: 60_000 });

const { HERE, start, sells } = indoorCity();

describe("beds", () => {
  test("a full cell still takes them, on their feet, and a full hospital does not", () => {
    for (const [what, takes] of [
      ["police", true],
      ["hospital", false],
    ] as const) {
      const { me } = start();
      const house = must(what, (takes ? me.stations : me.hospitals)[0]);
      const floors = levelsOf(must("floors", house.mall));
      const floor = must(
        "floor with beds",
        floors.find((u) => roomOf(u).halls?.care?.beds.some((b) => b.wakes)),
      );
      me.goesInto(floor);
      const inside = must("floor", me.inside);
      me.inside = null;
      me.friends = (inside.room.halls?.care?.beds ?? []).map((b, k) => lies(inside, b, k));
      expect(me.wakeIn(house), what).toBe(takes);
      expect(me.inBed).toBeNull();
      expect(me.gown).toBe(takes ? "suit" : null);
      expect(me.inside).toBe(takes ? inside : null);
      if (takes) {
        // Beside the bed of somebody else.
        const other = must(
          "bed",
          inside.room.halls?.care?.beds.find((b) => b.wakes),
        );
        expect([me.hero.x, me.hero.y]).toEqual(inside.toMap(other.outs[0].a, other.outs[0].b));
      }
      me.friends = [];
      expect(me.wakeIn(house)).toBe(true);
      expect(me.inBed).not.toBeNull();
      expect(me.gown).toBe(takes ? "suit" : "gown");
    }
  });

  test("whoever is brought in never wakes up in a bed that is only for being patched up", () => {
    const { me, town } = start();
    const house = must("hospital", me.hospitals[0]);
    for (let k = 0; k < 12; k++) {
      town.now = k * 1.7;
      expect(me.wakeIn(house)).toBe(true);
      expect(me.inBed?.bed.wakes).toBe(true);
    }
    expect(me.wakeIn(sells("snack")), "a shop has none").toBe(false);
  });

  test("nor in one where somebody lies all day, and never when all of them are like that", () => {
    const { me, town } = start();
    const house = must("hospital", me.hospitals[0]);
    expect(me.wakeIn(house)).toBe(true);
    const { shop } = must("bed", me.inBed);
    const beds = (shop.room.halls?.care?.beds ?? []).filter((b) => b.wakes);
    expect(beds.length).toBeGreaterThan(1);
    const free = must("last bed", beds.at(-1));
    /** Somebody who only lies there. */
    const stays = ({ a, b }: Point) => ({ a, b }) as never;
    shop.people.length = 0;
    shop.people.push(...beds.filter((b) => b !== free).map(stays));
    for (let k = 0; k < 8; k++) {
      town.now = k * 1.7;
      expect(me.wakeIn(house)).toBe(true);
      expect(me.inBed?.bed).toBe(free);
    }
    me.getOutOfBed();
    shop.people.push(stays(free));
    expect(me.wakeIn(house)).toBe(false);
    expect(me.inBed).toBeNull();
  });

  test("they wake up on the floor that has beds for it, whichever floor they are brought to", () => {
    const { me } = start();
    const isWard = (u: Unit) => roomOf(u).halls?.care?.beds.some((b) => b.wakes) === true;
    const houses = [...me.hospitals, ...me.stations].map((u) => levelsOf(must("floors", u.mall)));
    const floors = must(
      "house with another floor too",
      houses.find((all) => all.some(isWard) && !all.every(isWard)),
    );
    const other = must(
      "floor without beds",
      floors.find((u) => !isWard(u)),
    );
    expect(me.wakeIn(other)).toBe(true);
    expect(me.inside?.unit.key).toBe(floors.find(isWard)?.key);
  });

  test("also when they are upstairs, and not on the ground floor as in every house so far", () => {
    const { me } = start();
    const real = must(
      "house with two floors",
      [...me.hospitals, ...me.stations].find((u) => u.mall?.civic?.site.plans.length === 2),
    );
    const mall = must("floors", real.mall);
    const { site } = must("site", mall.civic);
    // The same house with its ground floor on top.
    const upside = {
      ...site,
      plans: [...site.plans].reverse(),
      fits: [...site.fits].reverse(),
    };
    const house = { ...real, mall: { ...mall, civic: { ...mall.civic, site: upside } } } as Unit;
    const wakes = levelsOf(must("floors", house.mall)).map(
      (u) => (roomOf(u).halls?.care?.beds ?? []).filter((b) => b.wakes).length,
    );
    expect(wakes[0]).toBe(0);
    expect(wakes[1]).toBeGreaterThan(0);
    expect(me.wakeIn(house)).toBe(true);
    expect(me.inBed).not.toBeNull();
    expect(me.inside?.unit.mall?.level).toBe(1);
  });

  test("nobody is still in bed when they are put somewhere else, or when a new day begins", () => {
    const { me, hero } = start();
    const house = must("hospital", me.hospitals[0]);
    for (const [how, goes] of [
      ["sent", () => me.send({ x: HERE.x, y: HERE.y })],
      ["a new day", () => me.dawn(HERE.x, HERE.y)],
    ] as const) {
      expect(me.wakeIn(house), how).toBe(true);
      expect(me.inBed, how).not.toBeNull();
      goes();
      expect(me.inBed, how).toBeNull();
      expect(me.inside, how).toBeNull();
      expect(Math.hypot(hero.x - HERE.x, hero.y - HERE.y), how).toBeLessThan(20);
    }
  });

  test("which one they wake up in is up to the clock, and each can come out", () => {
    const { me, town } = start();
    const house = must("hospital", me.hospitals[0]);
    expect(me.wakeIn(house)).toBe(true);
    const { shop } = must("bed", me.inBed);
    shop.people.length = 0;
    const free = (shop.room.halls?.care?.beds ?? []).filter((b) => b.wakes);
    const came = new Set<number>();
    for (let k = 0; k < 40; k++) {
      town.now = k * 1.3;
      const roll = Math.sin(town.now * 37.1) * 0.5 + 0.5;
      const n = Math.floor(roll * free.length * 0.999);
      expect(me.wakeIn(house)).toBe(true);
      expect(me.inBed?.bed, `at ${town.now}`).toBe(free[n]);
      came.add(n);
    }
    expect(came.size).toBe(free.length);
  });

  test("they lie still at first, and then get up on the side they walk to", () => {
    const { me, hero } = start();
    const house = must("hospital", me.hospitals[0]);
    const wakes = () => {
      hero.v = 3;
      expect(me.wakeIn(house)).toBe(true);
      return must("bed", me.inBed);
    };
    const { shop, bed } = wakes();
    expect([hero.x, hero.y]).toEqual(shop.toMap(bed.a, bed.b));
    expect([hero.dx, hero.dy]).toEqual(shop.wayOnMap(bed.da, bed.db));
    expect(hero.v).toBe(0);
    // A thumb that is still down does nothing for 0.8 seconds.
    for (let t = 2 * STEP; t < 0.79; t += STEP) me.rest([1, 0, 1]);
    expect(me.inBed).not.toBeNull();
    for (let k = 0; k < 30; k++) me.rest([1, 0, 0.29]);
    expect(me.inBed, "they hardly push").not.toBeNull();
    me.rest([1, 0, 0.35]);
    expect(me.inBed).toBeNull();
    expect(me.getOutOfBed(), "they are out already").toBe(false);
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      const on = wakes();
      const [x, y] = [hero.x, hero.y];
      const sides = on.bed.outs.map(({ a, b }) => on.shop.toMap(a, b));
      const over = ([px, py]: readonly [number, number]) => (px - x) * dx + (py - y) * dy;
      expect(me.getOutOfBed(dx, dy)).toBe(true);
      expect(sides).toContainEqual([hero.x, hero.y]);
      expect(over([hero.x, hero.y])).toBe(Math.max(...sides.map(over)));
    }
  });

  test("whoever was brought in leaves by the front door, and a visitor does not", () => {
    const { me, hero, goes } = start();
    const { floor } = ward(me);
    goes(floor, { a: 1, b: 1 });
    expect(me.discharge()).toBe(false);
    expect(me.inside).not.toBeNull();
    const house = must("hospital", me.hospitals[0]);
    expect(me.wakeIn(house)).toBe(true);
    expect(me.discharge()).toBe(true);
    expect([me.inside, me.inBed, me.gown]).toEqual([null, null, null]);
    expect([hero.dx, hero.dy]).toEqual([house.uy, -house.ux]);
    expect(inUnit(house, hero.x, hero.y).b).toBeCloseTo(-1.5);
  });

  test("nobody is patched up in a cell, nor for a scratch, and somebody asleep in there is no friend", () => {
    const { me, goes } = start();
    const cells = levelsOf(must("floors", must("station", me.stations[0]).mall));
    const cell = must(
      "floor with cells",
      cells.find((u) => roomOf(u).halls?.care?.beds.some((b) => b.wakes)),
    );
    const patches = () => me.offer()?.goods.some((g) => g.does === "patch") === true;
    me.vitals.health = 20;
    const [bunk] = (roomOf(cell).halls?.care?.beds ?? []).filter((b) => b.wakes);
    goes(cell, must("bunk", bunk));
    expect(patches()).toBe(false);
    const { floor, beds } = ward(me);
    const at = must(
      "bed",
      beds.find((b) => b.mends),
    );
    const inside = goes(floor, at);
    expect(patches()).toBe(true);
    me.vitals.health = 99.1;
    expect(patches()).toBe(false);
    me.vitals.health = 98.9;
    expect(patches()).toBe(true);
    inside.people.push(...beds.map(({ a, b }) => ({ a, b }) as never));
    me.score = 1000;
    expect(me.buy(0)).toBe(true);
    expect(me.inBed?.bed).toEqual(at);
  });

  test("whoever is patched up lies down in the closest one that is free", () => {
    const { me, goes } = start();
    const { floor, beds } = ward(me);
    const all = beds.filter((b) => b.mends);
    expect(all.length).toBeGreaterThan(1);
    me.score = 10_000;
    for (const [k, bed] of all.entries()) {
      const inside = goes(floor, bed);
      me.friends = [];
      me.vitals.health = 20;
      expect(me.buy(0), `bed ${k + 1}`).toBe(true);
      // Equal and not the same: the room can be worked out again in between.
      expect(me.inBed?.bed).toEqual(bed);
      me.getOutOfBed();
      // With a friend in it the next closest.
      goes(floor, bed);
      me.friends = [lies(inside, bed, k)];
      const far = (b: Point) => Math.hypot(b.a - bed.a, b.b - bed.b);
      const next = all.filter((b) => b !== bed).sort((p, q) => far(p) - far(q))[0];
      expect(me.buy(0)).toBe(true);
      expect(far(must("bed", me.inBed?.bed))).toBeCloseTo(far(must("bed", next)));
      me.getOutOfBed();
    }
  });
});

describe("at home", () => {
  test("they wait for the next day, read the last one and look at the jobs, each at its own place", () => {
    const { me, hero, goes } = start();
    const den = must("safehouse", me.dens[0]);
    const at = (r: Rect): Point => ({ a: across(den, mid(r).a), b: mid(r).b });
    const read = vi.fn();
    const talk = vi.fn();
    Object.assign(me, { report: read, talk });
    const can = () => [me.waitsAtGo(), me.canRead(), me.offers()];
    goes(den, at(GO));
    expect(can()).toEqual([true, false, null]);
    hero.v = 1;
    expect(me.waitsAtGo(), "on their way").toBe(false);
    hero.v = 0;
    hero.down = 1;
    expect(me.waitsAtGo()).toBe(false);
    hero.down = 0;
    goes(den, { a: across(den, 24), b: 20 });
    expect(mid(CONTROL).b).toBeCloseTo(20.25);
    expect(can()).toEqual([false, true, null]);
    expect(me.reads()).toBe(true);
    hero.down = 1;
    expect(me.reads()).toBe(false);
    hero.down = 0;
    me.report = null;
    expect(me.canRead(), "nothing to read").toBe(false);
    expect(read).toHaveBeenCalledTimes(1);
    goes(den, { a: across(den, mid(BOARD).a), b: BOARD.b1 + 0.9 });
    expect(me.offers()).toBe("board");
    expect(me.talks()).toBe(true);
    expect(talk).toHaveBeenLastCalledWith("board");
    hero.down = 1;
    expect(me.talks()).toBe(false);
    hero.down = 0;
    me.talk = null;
    expect(me.offers()).toBeNull();
    // The same spot in another shop is nothing.
    Object.assign(me, { report: read, talk });
    goes(sells("snack"), { a: 1, b: 1 });
    expect(can()).toEqual([false, false, null]);
    expect(me.safe).toBe(false);
  });

  test("whoever has a job for them talks on the street, to who is on their feet", () => {
    const { me, hero, town } = start();
    const giver = { id: "swing-shift", name: "Al", x: hero.x + 2, y: hero.y, dx: 1, dy: 0 };
    vi.spyOn(town.systems.jobs, "givers", "get").mockReturnValue([giver] as never);
    const talk = vi.fn();
    expect(me.offers(), "nobody shows it").toBeNull();
    me.talk = talk;
    expect(me.givers).toEqual([giver]);
    expect(me.offers()).toBe(giver);
    expect(me.talks()).toBe(true);
    expect(talk).toHaveBeenLastCalledWith("swing-shift");
    hero.x += 6;
    expect(me.offers(), "too far").toBeNull();
    hero.x -= 6;
    hero.swims = true;
    expect(me.offers()).toBeNull();
    hero.swims = false;
    hero.down = 1;
    expect(me.offers()).toBeNull();
    hero.down = 0;
    hero.car = town.free(must("car", FLEET[0]), [1, 2, 3], 0.4, hero.x, hero.y, 0);
    expect(me.offers()).toBeNull();
    hero.car = null;
    must("ways to travel", me.travels).now = { kind: "ride" } as Way;
    expect(me.offers(), "from a tram").toBeNull();
    expect(me.talks()).toBe(false);
  });

  test("they come in by number, next to each other, and by day the door is open", () => {
    const { me, hero } = start();
    const den = must("safehouse", me.dens[0]);
    const spots = [0, 1, 6].map((n) => {
      me.comeHome(den, n);
      expect(me.shut).toBe(den);
      expect(me.inside?.unit.key).toBe(den.key);
      return `${hero.x.toFixed(2)} ${hero.y.toFixed(2)}`;
    });
    expect(new Set(spots).size).toBe(3);
    me.comeHome(den, 0, false);
    expect(me.shut).toBeNull();
    expect([hero.dx, hero.dy]).toEqual([-den.uy, den.ux]);
    me.step({ ...HANDS_OFF, run: false });
    expect(me.inside?.unit.key, `after ${STEP} seconds`).toBe(den.key);
  });
});
