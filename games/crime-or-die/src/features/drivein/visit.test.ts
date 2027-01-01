/** Driving into a shop, and breaking what stands in it: see docs/crime-or-die/driving-in.md. */
import { beforeEach, describe, expect, test, vi } from "vitest";
import { HANDS_OFF, inBox, STEP } from "../../drive/car";
import { parkedIn } from "../../drive/parked";
import { vehicleOf } from "../../drive/vehicles";
import { makeCity } from "../../map/generate";
import { defaults } from "../../map/settings";
import type { City } from "../../map/types";
import { numberOfArm } from "../../people/arms";
import type { Loose } from "../../play/loose";
import { freeShops, outside } from "../../play/testshops";
import { PLAIN } from "../../play/testspot";
import type { Wish } from "../../play/wish";
import { World } from "../../play/world";
import { forget } from "../../shops/comings";
import { levelsOf, roomOf } from "../../shops/floors";
import type { Inside } from "../../shops/inside";
import { frontKey, piecesOf, shutIn, stuffKey } from "../../shops/pieces";
import type { Unit } from "../../shops/unit";
import { onMapOf, unitsOf } from "../../shops/units";
import { Flow } from "../../traffic/flow";
import { Rides } from "../../traffic/rides";

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });
const city: City = makeCity({ ...defaults(), ...PLAIN });
const rides = Rides.of(city);

/** A town with nobody in the street, and somebody who plays at this spot. */
function begin(x: number, y: number) {
  const flow = new Flow(city, rides.street());
  Object.assign(flow, { cars: 0, walkers: 0, hour: 14 });
  let world: World | null = null;
  const look = () => {
    const at = world?.hero ?? { x, y };
    return { x0: at.x - 60, y0: at.y - 45, x1: at.x + 60, y1: at.y + 45 };
  };
  flow.advance(100, look());
  world = new World(flow, x, y, parkedIn);
  world.town.police.strength = "off";
  const me = world;
  let now = 100;
  const run = (seconds: number, wish: Partial<Wish> = {}, each?: () => void) => {
    for (let t = 0; t < seconds; t += STEP) {
      now += STEP;
      flow.advance(now, look());
      me.step({ ...HANDS_OFF, run: false, ...wish });
      each?.();
    }
  };
  return { me, town: me.town, run };
}
const [SHOP] = freeShops(city, 1) as [Unit];

let all: ReturnType<typeof begin>;
let car: Loose;
beforeEach(() => {
  const at = outside(SHOP, 7);
  all = begin(at.x, at.y);
  car = all.town.free(vehicleOf("merrow"), [200, 60, 60], 0.4, at.x, at.y, at.dir);
  car.driven = false;
  all.me.hero.car = car;
  all.run(0.3);
});
/** Straight at the front, so fast. */
function drives(v: number, name = "merrow", u = SHOP) {
  const at = outside(u, 7);
  if (name !== "merrow") {
    all.town.remove(car);
    car = all.town.free(vehicleOf(name), [200, 60, 60], 0.4, at.x, at.y, at.dir);
    car.driven = false;
    all.me.hero.car = car;
  }
  Object.assign(car, { x: at.x, y: at.y, dir: at.dir, vx: Math.cos(at.dir) * v });
  car.vy = Math.sin(at.dir) * v;
}
const shopOf = () => all.me.shops.get(SHOP.key) as Inside;
const taken = () => all.town.stands.taken;
const inRoom = (o: { x: number; y: number }) => shopOf().toRoom(o.x, o.y);

describe("a car against the front of a shop", () => {
  test("slowly it stops there, as against every house", () => {
    drives(5);
    all.run(2.5, { gas: 0 });
    expect(taken().has(frontKey(SHOP))).toBe(false);
    expect(inRoom(car).b).toBeLessThan(-1.5);
  });

  test("fast enough it goes through, for some speed and some damage", () => {
    drives(17);
    let deepest = Number.NEGATIVE_INFINITY;
    all.run(1.5, { gas: 1 }, () => {
      deepest = Math.max(deepest, inRoom(car).b);
    });
    expect(taken().has(frontKey(SHOP))).toBe(true);
    expect(deepest).toBeGreaterThan(1.5);
    // At 61 km/h that is a real crash, and there are walls inside too: this one burns.
    expect(car.damage).toBeGreaterThan(50);
    expect(shopOf().broken.filter((p) => p.outer).length).toBeGreaterThan(0);
    // Not the whole shop at once.
    expect(shopOf().pieces.length).toBeGreaterThan(shopOf().broken.length);
  });

  /** Where along a front there is nothing but wall, or nothing but glass, for as wide as a car is. */
  interface Stretch {
    u: Unit;
    /** So many metres before it, with the nose to it. */
    from(out: number): { x: number; y: number; dir: number };
  }
  /** Of a front that is glass, and of the back that is wall, when there is room for a car behind it. */
  const stretch = (glass: boolean): Stretch => {
    for (const u of freeShops(city, 120)) {
      const room = roomOf(u);
      const side = piecesOf(u, room).filter(
        (p) => p.outer && p.a1 - p.a0 > 0.3 && (glass ? p.b0 < 0.1 : p.b1 > u.deep - 0.1),
      );
      for (let a = 1.6; a < u.wide - 1.6; a += 0.4) {
        const own = side.filter((p) => p.a0 < a + 1.35 && p.a1 > a - 1.35);
        const wide = own.reduce((sum, p) => sum + p.a1 - p.a0, 0);
        const door = glass && Math.abs(room.door - a) < room.half + 1.4;
        if (door || wide < 2.6 || own.some((p) => Boolean(p.pane) !== glass)) continue;
        const from = (out: number) => {
          if (glass) return outside(u, out, a);
          const [x, y] = onMapOf(u, a, u.deep + out);
          return { x, y, dir: Math.atan2(-u.ux, u.uy) };
        };
        const free = [1.2, 3, 5].every((out) => {
          const { x, y } = from(out);
          all.me.near.look(x, y);
          const { near } = all.me;
          return ![...near.wallsAt(0), ...near.panels].some((w) => inBox(w, x, y, 1));
        });
        const shut = shutIn(room).some((r) => r.a0 < a + 1 && r.a1 > a - 1 && r.b1 > u.deep - 2);
        if (free && !shut) return { u, from };
      }
    }
    throw new Error(glass ? "No glass" : "No wall");
  };
  /** From so close that only the outside counts. Gives back what it cost, and whether they are in. */
  const hits = ({ u, from }: Stretch, v: number, name = "merrow") => {
    drives(v, name, u);
    const { x, y, dir } = from(car.long / 2 + 0.9);
    Object.assign(car, { x, y, dir, vx: Math.cos(dir) * v, vy: Math.sin(dir) * v, damage: 0 });
    all.run(0.2, { gas: 0 });
    return { damage: car.damage, open: taken().has(frontKey(u)) };
  };

  test("a wall costs as much as a crash against it, for a truck too, and glass next to nothing", () => {
    const [wall, glass] = [stretch(false), stretch(true)];
    const through = hits(wall, 14);
    expect(through.open).toBe(true);
    // 35 at this speed: see `harm`. A bit less when it was not straight, and a bit more with something right behind the wall.
    expect(through.damage).toBeGreaterThan(24);
    expect(through.damage).toBeLessThan(50);
    expect(hits(glass, 14)).toEqual({ damage: 5, open: true });
    for (const n of [...taken()]) all.town.stands.bringBack(n, car.x, car.y);
    const truck = hits(wall, 14, "goliard");
    expect(truck.open).toBe(true);
    expect(truck.damage).toBeGreaterThan(24);
  });

  test("the world decides what a car goes through: only windows, or nothing", () => {
    const [wall, glass] = [stretch(false), stretch(true)];
    all.town.breaks = "windows";
    const held = hits(wall, 14);
    expect(held.open).toBe(false);
    expect(held.damage).toBeGreaterThan(24);
    expect(hits(glass, 14).open).toBe(true);
    for (const n of [...taken()]) all.town.stands.bringBack(n, car.x, car.y);
    all.town.breaks = "nothing";
    expect(hits(glass, 14).open).toBe(false);
    expect(hits(wall, 20).open).toBe(false);
  });

  test("a truck needs half the speed", () => {
    drives(5, "goliard");
    all.run(1.5, { gas: 1 });
    expect(taken().has(frontKey(SHOP))).toBe(true);
  });

  test("what stands in there breaks, and it pays", () => {
    const before = all.me.score;
    drives(19);
    all.run(2.5, { gas: 1 });
    const stuff = shopOf().broken.filter((p) => !p.wall);
    expect(stuff.length).toBeGreaterThan(1);
    expect(all.me.score).toBeGreaterThanOrEqual(before + 100 + stuff.length * 15);
  });

  test("whoever stands in the way goes down, and stays there", () => {
    all.run(0.2);
    const shop = shopOf();
    const [p] = shop.people;
    if (!p) throw new Error("Nobody works here");
    Object.assign(p, { a: SHOP.wide / 2, b: 2.2, wait: 99, path: [], post: null });
    drives(17);
    all.run(1);
    expect(p.down).toBeGreaterThan(60);
    expect(p.hurt).toBe(true);
  });

  test("nobody else goes on as if nothing happened (decision 560)", () => {
    drives(17);
    all.run(1);
    const up = shopOf().people.filter((p) => p.down <= 0 && !p.gone);
    expect(up.length).toBeGreaterThan(0);
    // Some run, some do not dare to move, and some look.
    const minds = (p: (typeof up)[number]) => p.rush > 0 || p.nerve || p.hides !== undefined;
    expect(up.filter((p) => !minds(p)).map(({ a, b }) => ({ a, b }))).toEqual([]);
  });

  test("the police hear of it", () => {
    all.town.police.strength = "normal";
    const crime = vi.spyOn(all.town.police, "crime");
    drives(17);
    all.run(1);
    expect(crime.mock.calls.filter(([, what]) => what === "wreck")).toHaveLength(1);
  });
});

describe("in a shop that is open to the street", () => {
  /** Through the front, and stands still in there. */
  const parks = () => {
    drives(17);
    all.run(1.2, { gas: 1 });
    Object.assign(car, { vx: 0, vy: 0, spin: 0 });
    all.run(0.4, { brake: 1 });
    Object.assign(car, { vx: 0, vy: 0, spin: 0 });
  };
  test("you get out in there, and in again", () => {
    parks();
    expect(inRoom(car).b).toBeGreaterThan(0);
    expect(all.me.hero.car).toBe(car);
    expect(all.me.use()).toBe(true);
    all.run(0.3);
    expect(all.me.hero.car).toBeNull();
    expect(all.me.inside?.unit.key).toBe(SHOP.key);
    // Not in the car, and not in a shelf.
    expect(inBox(car, all.me.hero.x, all.me.hero.y, 0.2)).toBe(false);
    expect(all.me.use()).toBe(true);
    expect(all.me.hero.car).toBe(car);
    all.run(0.2);
    expect(all.me.inside).toBeNull();
    expect(all.me.hole?.unit.key).toBe(SHOP.key);
  });

  test("on foot you walk out through the hole, and in again", () => {
    parks();
    all.me.use();
    all.run(0.2);
    all.town.remove(car);
    const hole = shopOf().broken.find((p) => p.outer && p.b0 < 0.1);
    if (!hole) throw new Error("No hole");
    const mid = (hole.a0 + hole.a1) / 2;
    const [x, y] = onMapOf(SHOP, mid, 1.2);
    Object.assign(all.me.hero, { x, y, v: 0 });
    all.run(0.1);
    expect(all.me.inside).not.toBeNull();
    const out = Math.atan2(-SHOP.ux, SHOP.uy);
    all.run(1.6, { toward: out, push: 1 });
    expect(all.me.inside).toBeNull();
    expect(inRoom(all.me.hero).b).toBeLessThan(-1);
    all.run(1.8, { toward: out + Math.PI, push: 1 });
    expect(all.me.inside?.unit.key).toBe(SHOP.key);
  });

  test("the walls that still stand hold you and the car", () => {
    parks();
    const wall = shopOf().pieces.find((p) => p.outer && p.b0 < 0.1 && p.a1 - p.a0 > 0.6);
    if (!wall) throw new Error("Nothing stands any more");
    const [x, y] = onMapOf(SHOP, (wall.a0 + wall.a1) / 2, 1);
    all.me.use();
    Object.assign(all.me.hero, { x, y, v: 0 });
    all.run(1.5, { toward: Math.atan2(-SHOP.ux, SHOP.uy), push: 1 });
    expect(inRoom(all.me.hero).b).toBeGreaterThan(0.2);
  });

  test("from the street a bullet hits who is in there", () => {
    parks();
    all.me.use();
    const hole = shopOf().broken.find((p) => p.outer);
    if (!hole) throw new Error("No hole");
    all.town.remove(car);
    const mid = (hole.a0 + hole.a1) / 2;
    const [x, y] = onMapOf(SHOP, mid, -4);
    Object.assign(all.me.hero, { x, y, v: 0, h: 0 });
    all.run(0.3);
    expect(all.me.inside).toBeNull();
    const n = shopOf().people.findIndex((p) => p.down <= 0 && !p.gone);
    const p = shopOf().people[n];
    if (!p) throw new Error("Nobody left");
    const stay = () => {
      forget(p);
      Object.assign(p, { a: mid, b: 1.3, path: [], wait: 9, v: 0 });
    };
    all.me.fight.give("pistol");
    all.me.fight.take(numberOfArm("pistol"));
    const aim = Math.atan2(SHOP.ux, -SHOP.uy);
    all.run(1.2, { fire: true, aim }, () => p.down <= 0 && stay());
    expect(p.down).toBeGreaterThan(0);
  });

  test("the next morning it is whole again", () => {
    drives(17);
    all.run(1, { gas: 1 });
    const { stands } = all.town;
    const names = [...taken()].filter((n) => /^(front|wall|glass|stuff):/.test(n));
    expect(names.length).toBeGreaterThan(1);
    for (const n of names) stands.bringBack(n, car.x, car.y);
    all.town.remove(car);
    all.me.hero.car = null;
    all.run(0.2);
    expect(stands.isOpen(SHOP)).toBe(false);
    expect(all.me.hole).toBeNull();
    // A solid block again.
    const [x, y] = onMapOf(SHOP, SHOP.wide / 2, SHOP.deep / 2);
    all.me.near.look(x, y);
    expect(all.me.near.wallsAt(0).some((w) => inBox(w, x, y, 0))).toBe(true);
  });
});

describe("weapons in a shop", () => {
  const enter = () => {
    all.town.remove(car);
    all.me.hero.car = null;
    all.run(0.4);
    all.me.inside = shopOf();
    return shopOf();
  };
  /** Right before something that stands there, with their face to it. Gives back which way that is. */
  const faces = (shop: Inside, high: (h: number) => boolean) => {
    for (const p of shop.pieces) {
      if (p.wall || !high(p.high) || !Number.isFinite(p.takes)) continue;
      const [a, b] = [(p.a0 + p.a1) / 2, (p.b0 + p.b1) / 2];
      for (const [da, db] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ] as const) {
        const half = da ? (p.a1 - p.a0) / 2 : (p.b1 - p.b0) / 2;
        const at = { a: a - da * (half + 0.6), b: b - db * (half + 0.6) };
        const { grid } = shop.room;
        if (grid.at(grid.col(at.a), grid.row(at.b)) === 1) continue;
        const [x, y] = shop.toMap(at.a, at.b);
        const [dx, dy] = shop.wayOnMap(da, db);
        Object.assign(all.me.hero, { x, y, dx, dy, v: 0 });
        return { piece: p, aim: Math.atan2(dy, dx) };
      }
    }
    throw new Error("Nothing to break");
  };

  test("a bat breaks what stands before you, and it pays", () => {
    const shop = enter();
    shop.people.length = 0;
    const { piece, aim } = faces(shop, () => true);
    const before = all.me.score;
    all.me.fight.take(1);
    all.run(12, { fire: true, aim }, () => {
      all.me.inside = shop;
    });
    expect(taken().has(piece.key)).toBe(true);
    expect(shop.broken.length).toBeGreaterThan(0);
    all.run(1);
    expect(all.me.score).toBeGreaterThan(before);
    // The outside of the building does not go down with a bat.
    expect(shop.broken.some((p) => p.wall && !p.pane)).toBe(false);
  });

  test("bullets do too, and what is gone is not in the way", () => {
    const shop = enter();
    shop.people.length = 0;
    const { piece, aim } = faces(shop, (h) => h >= 1.15);
    all.me.fight.give("smg");
    all.me.fight.take(numberOfArm("smg"));
    const far = () => all.me.fight.sight(aim).far;
    const first = far();
    all.run(4, { fire: true, aim });
    expect(taken().has(piece.key)).toBe(true);
    expect(far()).toBeGreaterThan(first);
  });

  test("a rocket on the street opens the front, and one inside wrecks the room", () => {
    const [x, y] = onMapOf(SHOP, SHOP.wide / 2, -0.3);
    all.town.burst({ x, y, h: 0 }, { wrecks: 4, pushes: 9, spreads: false, pays: 0 }, all.me, null);
    all.run(0.2);
    expect(taken().has(frontKey(SHOP))).toBe(true);
    const broken = shopOf().broken.length;
    expect(broken).toBeGreaterThan(1);
    const [ix, iy] = onMapOf(SHOP, SHOP.wide / 2, SHOP.deep * 0.6);
    all.town.boom(ix, iy, 0, shopOf().id, all.me);
    all.run(0.2);
    expect(shopOf().broken.length).toBeGreaterThan(broken + 2);
  });
});

describe("the names of what breaks", () => {
  const finder = new Flow(city, rides.street()).finder;
  const floors: Unit[] = [];
  const seen = new Set<string>();
  for (const h of finder.everyHouse()) {
    for (const u of unitsOf(city, h)) {
      if (u.mall || seen.has(u.kind.id)) continue;
      floors.push(u);
      seen.add(u.kind.id);
    }
  }
  const { malls, hotels, banks, hospitals, stations } = begin(0, 0).me;
  const [many, civics] = [[...malls.slice(0, 3), ...hotels, ...banks.slice(0, 4)], hospitals];
  for (const u of [...many, ...civics.slice(0, 5), ...stations.slice(0, 4)]) {
    floors.push(...(u.mall ? levelsOf(u.mall) : [u]));
  }

  test("every one has its own, in every kind of shop and on every floor", () => {
    expect(floors.length).toBeGreaterThan(60);
    for (const u of floors) {
      const pieces = piecesOf(u, roomOf(u));
      expect(new Set(pieces.map((p) => p.key)).size).toBe(pieces.length);
      expect(pieces.length).toBeGreaterThan(8);
    }
  });

  test("whoever draws a shop in a mall finds the same names", () => {
    let count = 0;
    for (const u of floors) {
      const room = roomOf(u);
      const names = new Set(piecesOf(u, room).map((p) => p.key));
      for (const { unit, room: own } of room.halls?.stalls ?? []) {
        for (const t of own.things) {
          count++;
          expect(names.has(stuffKey(u, unit, t)), `${t.thing} in ${unit.key}`).toBe(true);
        }
      }
      for (const t of room.halls?.things ?? []) expect(names.has(stuffKey(u, u, t))).toBe(true);
    }
    expect(count).toBeGreaterThan(300);
  });
});

describe("malls, hotels, banks, hospitals and police stations", () => {
  const { malls, hotels, banks, hospitals, stations } = begin(0, 0).me;
  test.each([
    ["a mall", malls],
    ["a hotel", hotels],
    ["a bank", banks],
    ["a hospital", hospitals],
    ["a police station", stations],
  ])("a car gets into %s, and never stands in a hole that leads nowhere", (_, list) => {
    let [open, tried] = [0, 0];
    for (const u of list.slice(0, 2)) {
      for (const part of [0.15, 0.32, 0.5, 0.68, 0.85]) {
        const at = outside(u, 6, u.wide * part);
        const { me, town, run } = begin(at.x, at.y);
        const own = town.free(vehicleOf("merrow"), [200, 60, 60], 0.4, at.x, at.y, at.dir);
        own.driven = false;
        me.hero.car = own;
        me.near.look(at.x, at.y);
        const clear = [3, 4.5, 6].every((out) => {
          const { x, y } = outside(u, out, u.wide * part);
          const { near } = me;
          const boxes = [...near.wallsAt(0), ...near.panels];
          const round = near.kerbs.some((k) => k.round && Math.hypot(k.x - x, k.y - y) < 1.9);
          return !round && !boxes.some((w) => inBox(w, x, y, 1.2));
        });
        if (!clear) continue;
        tried++;
        Object.assign(own, { vx: Math.cos(at.dir) * 19, vy: Math.sin(at.dir) * 19 });
        let deepest = -9;
        run(0.8, { gas: 1 }, () => {
          const [dx, dy] = [own.x - u.x, own.y - u.y];
          deepest = Math.max(deepest, dy * u.ux - dx * u.uy);
        });
        if (!town.stands.isOpen(u)) continue;
        open++;
        expect(deepest, `${u.key} at ${part}`).toBeGreaterThan(-1);
      }
    }
    expect(tried).toBeGreaterThan(2);
    expect(open).toBeGreaterThan(tried * 0.4);
  });
});
