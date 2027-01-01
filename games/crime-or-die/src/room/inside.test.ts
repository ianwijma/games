/** Weapons in malls and shops: the same people go down for everybody, and it stays between those walls. */
import { beforeEach, describe, expect, test, vi } from "vitest";
import { stateIn } from "../draw/room";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import type { City } from "../map/types";
import { ARMS, NONE, numberOfArm } from "../people/arms";
import { FULL } from "../people/health";
import { traceInside } from "../play/shots";
import type { World } from "../play/world";
import { forget } from "../shops/comings";
import type { Inside } from "../shops/inside";
import { type Page, TestRoom } from "./testroom";

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

const settings = {
  ...defaults(),
  ...{ traffic: 0, walkers: 1, "time-of-day": 14, "day-length": 0, weather: "clear" },
};
const city: City = makeCity(settings);
let room: TestRoom;
let pages: Page[];
const at = (n: number) => (pages[n] as Page).me;
const inTown = (n: number) => {
  const v = room.live.guests.get(`p${n}`);
  if (!v) throw new Error(`p${n} is not here`);
  return v;
};
const place = (n: number): Inside => {
  const { inside } = at(n);
  if (!inside) throw new Error(`p${n} is not inside`);
  return inside;
};
/** Puts somebody in the biggest mall that has more than one floor, `a` metres beside the middle of the hall. */
function enter(n: number, spot = 0) {
  const me = at(n);
  const key = me.malls.find((u) => (u.mall?.levels ?? 0) > 1)?.key;
  if (!key || !me.visitMall(key)) throw new Error("No mall here");
  room.run(1.2);
  const shop = [...me.shops.values()].find((s) => s.unit.key === key);
  if (!shop) throw new Error("The mall is not ready");
  me.inside = shop;
  stand(me, shop, spot);
  room.run(0.4);
}
/** A spot in the hall with room around it, and the same one on every page. */
function middle(shop: Inside): { a: number; b: number } {
  const { grid, wide, deep } = shop.room;
  const free = (a: number, b: number) => grid.at(grid.col(a), grid.row(b)) !== 1;
  for (let far = 0; far < 30; far += 0.5) {
    for (let k = 0; k < 16; k++) {
      const [a, b] = [wide / 2 + Math.cos(k * 0.39) * far, deep / 2 + Math.sin(k * 0.39) * far];
      let open = true;
      for (let da = -1.5; da <= 6; da += 0.5) {
        for (const db of [-0.8, 0, 0.8]) open &&= free(a + da, b + db);
      }
      if (open) return { a, b };
    }
  }
  throw new Error("No open floor in this mall");
}
/** So many metres further into the hall, looking that way. */
function stand(me: World, shop: Inside, more = 0) {
  const { a, b } = middle(shop);
  const [x, y] = shop.toMap(a + more, b);
  const [dx, dy] = shop.wayOnMap(1, 0);
  Object.assign(me.hero, { x, y, dx, dy, v: 0, h: 0, z: 0, down: 0 });
}
/** Everybody out of the way on this page, and number so much right in front, so many metres. */
function victim(n: number, ahead: number): number {
  const shop = place(n);
  const { a, b } = middle(shop);
  const k = shop.people.findIndex((p) => !p.staff);
  shop.people.forEach((p, i) => {
    const spot = i === k ? { a: a + ahead, b } : { a: 1, b: 1 };
    // Whatever they were up to, and also when they left already.
    forget(p);
    const still = { path: [], wait: 60, rush: 0, down: 0, va: 0, vb: 0, gone: false };
    Object.assign(p, { ...spot, ...still });
  });
  return k;
}
const aim = (n: number) => Math.atan2(...(place(n).wayOnMap(1, 0).reverse() as [number, number]));
function use(n: number, seconds: number) {
  (pages[n] as Page).wish = { fire: true, aim: aim(n) };
  room.run(seconds);
  (pages[n] as Page).wish = {};
}
function arm(n: number, id: (typeof ARMS)[number]["id"]) {
  at(n).fight.wear(ARMS.map((a) => (a.id === id && a.gun ? a.gun.box : a.gun ? NONE : 0)));
  at(n).fight.take(numberOfArm(id));
  room.run(0.3);
}

beforeEach(() => {
  room = new TestRoom(city, settings, 2);
  pages = room.pages as Page[];
  room.run(1);
  enter(0);
});

describe("people in a mall", () => {
  test("three punches floor somebody, for everybody who is there, and it pays once", () => {
    enter(1, -1.2);
    expect(at(1).shop).toBe(at(0).shop);
    expect(at(0).fight.ready).toBe(true);
    const k = victim(0, 1);
    const before = inTown(0).money;
    use(0, 0.2);
    room.run(0.1);
    expect(place(0).people[k]?.down).toBe(0);
    expect(inTown(0).money).toBe(before);
    victim(0, 1);
    use(0, 0.9);
    room.run(0.4);
    // The same person on both pages, wherever they walked on the other one.
    expect(place(0).people[k]?.down).toBeGreaterThan(0);
    expect(place(1).people[k]?.down).toBeGreaterThan(0);
    expect(place(0).people.filter((p) => p.down > 0)).toHaveLength(1);
    expect(place(1).people.filter((p) => p.down > 0)).toHaveLength(1);
    const paid = inTown(0).money;
    expect(paid).toBeGreaterThan(before);
    // After a punch they get up again, and run.
    room.run(5.5);
    expect(place(0).people[k]?.down).toBe(0);
    victim(0, 1);
    use(0, 1.1);
    room.run(0.3);
    // The second time in a row they stay there, also for who only looks on.
    for (const n of [0, 1]) expect(place(n).people[k]?.down, `page ${n}`).toBeGreaterThan(60);
    expect(inTown(0).money).toBe(paid);
  });

  test("they go limp for everybody who is there, stay between the walls, and get up again", () => {
    enter(1, -1.2);
    const k = victim(0, 1);
    victim(1, 1);
    use(0, 0.2);
    expect(at(0).town.systems.ragdolls.of(place(0).people[k] as object)?.mode, "a punch").toBe(
      "flinch",
    );
    use(0, 0.9);
    room.run(1.6);
    for (const n of [0, 1]) {
      const shop = place(n);
      const p = shop.people[k];
      if (!p) throw new Error("Nobody here");
      const doll = at(n).town.systems.ragdolls.of(p);
      expect(doll?.mode, `page ${n}`).toBe("limp");
      expect(doll?.z, `page ${n}`).toBeLessThan(0.6);
      const [x, y] = shop.toMap(p.a, p.b);
      expect(Math.hypot((doll?.x ?? 99) - x, (doll?.y ?? 99) - y), `page ${n}`).toBeLessThan(1);
    }
    room.run(6);
    expect(at(0).town.systems.ragdolls.all.size).toBe(0);
    expect(at(1).town.systems.ragdolls.all.size).toBe(0);
  });

  test("in a shop a limp body never ends up in a wall or a counter", () => {
    const shop = place(0);
    const { counters, walls } = shop.room;
    const solid = [...counters, ...walls].filter((r) => r.a1 - r.a0 > 0.4 || r.b1 - r.b0 > 0.4);
    const { people } = shop;
    people.forEach((p, n) => {
      const [vx, vy] = shop.wayOnMap(Math.cos(n * 2.4) * 6, Math.sin(n * 2.4) * 6);
      if (n < 20) shop.floor(n, vx, vy, true, false);
      else Object.assign(p, { wait: 60 });
    });
    room.run(3);
    let limp = 0;
    for (const p of people) {
      const doll = at(0).town.systems.ragdolls.of(p);
      if (!doll) continue;
      limp++;
      const { a, b } = shop.toRoom(doll.x, doll.y);
      const stuck = solid.some((r) => a > r.a0 && a < r.a1 && b > r.b0 && b < r.b1);
      expect(stuck && doll.z < 0.8, `${p.a} ${p.b}`).toBe(false);
    }
    expect(limp).toBeGreaterThan(3);
  });

  test("whoever plays goes limp in a shop too, also for a friend", () => {
    enter(1, 1.5);
    at(0).hurt(500);
    room.run(1.5);
    expect(at(0).town.systems.ragdolls.of(at(0).hero)?.mode).toBe("limp");
    const friend = at(1).friends[0];
    expect(friend && at(1).town.systems.ragdolls.of(friend)?.mode).toBe("limp");
  });

  test("a bat does it at once, and a bullet from across the hall. Most of the others go on", () => {
    const k = victim(0, 1.4);
    arm(0, "bat");
    use(0, 0.3);
    expect(place(0).people[k]?.down).toBeGreaterThan(10);
    arm(0, "pistol");
    victim(0, 5);
    const others = place(0).people.filter((p, i) => i !== k && !p.staff);
    use(0, 0.05);
    room.run(0.3);
    // Who is far away in another part of the mall did not even hear it (decision 560).
    const flees = (p: (typeof others)[number]) => p.rush > 0 || p.gone || p.hides !== undefined;
    expect(others.filter(flees).length).toBeLessThan(others.length * 0.5);
    victim(0, 5);
    use(0, 0.05);
    room.run(0.2);
    expect(place(0).people[k]?.down).toBeGreaterThan(0);
    // Nobody on the street heard a thing.
    expect(room.live.flow.people.walkers.every((w) => w.state !== "flee")).toBe(true);
  });

  test("who is shot stays down, and does not get up a moment later", () => {
    enter(1, -1.2);
    const k = victim(0, 5);
    arm(0, "pistol");
    use(0, 0.6);
    room.run(0.4);
    for (const n of [0, 1]) expect(place(n).people[k]?.hurt, `page ${n}`).toBe(true);
    const { a, b } = place(0).people[k] ?? { a: 0, b: 0 };
    room.run(40);
    for (const n of [0, 1]) expect(place(n).people[k]?.down, `page ${n}`).toBeGreaterThan(0);
    // Much later somebody else comes in through the door.
    const shop = place(0);
    Object.assign(shop.people[k] ?? {}, { down: 0.05 });
    room.run(0.3);
    const next = shop.people[k];
    expect(next?.down).toBe(0);
    expect(Math.hypot((next?.a ?? 0) - a, (next?.b ?? 0) - b)).toBeGreaterThan(1);
  });

  test("who works there ducks behind the counter for a shot, and goes on when it is quiet", () => {
    const shop = place(0);
    const staff = shop.people.filter((p) => p.staff);
    expect(staff.length).toBeGreaterThan(3);
    const from = staff.map(({ a, b }) => ({ a, b }));
    // Something explodes: nobody thinks twice about that.
    shop.panic(shop.toRoom(at(0).hero.x, at(0).hero.y), "blast");
    const scared = staff.filter((p) => p.rush > 0);
    expect(scared.length).toBeGreaterThan(1);
    room.run(3);
    // Nobody gets into a storeroom of a mall, so there is no back room to run to.
    const small = scared.filter((p) => stateIn(p) === "cower").length;
    expect(small).toBeGreaterThan(scared.length * 0.8);
    room.run(50);
    const far = staff.map((p, i) => Math.hypot(p.a - (from[i]?.a ?? 0), p.b - (from[i]?.b ?? 0)));
    expect(far.filter((d) => d < 0.6).length).toBeGreaterThan(staff.length * 0.8);
    expect(staff.some((p) => stateIn(p) === "cower")).toBe(false);
  });

  test("a bullet stops at a wall, and flies over a counter", () => {
    const shop = place(0);
    const { x, y } = at(0).hero;
    for (let k = 0; k < 12; k++) {
      const { far, hard } = traceInside(shop, { x, y, h: 0, dir: (k * Math.PI) / 6 }, 400, []);
      const p = shop.toRoom(
        x + Math.cos((k * Math.PI) / 6) * far,
        y + Math.sin((k * Math.PI) / 6) * far,
      );
      if (hard !== true) continue;
      expect(p.a).toBeGreaterThan(-0.5);
      expect(p.a).toBeLessThan(shop.room.wide + 0.5);
      expect(p.b).toBeGreaterThan(-0.5);
      expect(p.b).toBeLessThan(shop.room.deep + 0.5);
    }
    const low = { a0: 10, a1: 12, b0: 4, b1: 6, high: 0.9 };
    const wall = { a0: 20, a1: 21, b0: 0, b1: 10 };
    const stage = (high: number) => {
      const pieces = [
        { ...low, high, less: 0 },
        { ...wall, high: 9, less: 0, wall: true },
      ];
      const own_ = { shut: [], people: [], pieces };
      const empty = { ...shop, ...own_, toRoom: () => ({ a: 5, b: 5 }) };
      return empty as unknown as Inside;
    };
    const { ux, uy } = shop.unit;
    const from = { x: 0, y: 0, h: 0, dir: Math.atan2(uy, ux) };
    expect(traceInside(stage(0.9), from, 50, []).far).toBeCloseTo(15);
    expect(traceInside(stage(2), from, 50, []).far).toBeCloseTo(5);
  });
});

describe("fire and rockets inside", () => {
  test("a rocket goes off where it hits, for who is in there, and not for the street", () => {
    // The second one stands on the street, right outside.
    const k = victim(0, 5);
    arm(0, "rocket");
    use(0, 0.05);
    room.run(1);
    expect(at(0).effects.some((e) => e.kind === "blast")).toBe(true);
    expect(place(0).people[k]?.down).toBeGreaterThan(0);
    expect(at(1).effects.some((e) => e.kind === "blast")).toBe(false);
    expect(at(1).vitals.health).toBe(FULL);
    // Close by it hurts you too, and nobody ends up outside the building.
    expect(at(0).vitals.health).toBeLessThan(FULL);
    expect(at(0).inside).not.toBeNull();
    expect(place(0).covers(at(0).hero.x, at(0).hero.y)).toBe(true);
  });

  test("a molotov burns on the floor there, and only there", () => {
    const k = victim(0, 4);
    arm(0, "molotov");
    use(0, 0.2);
    room.run(1);
    // The floor round it burns too: those are small ones.
    const bottles = (i: number) => at(i).town.systems.shells.pools.filter((p) => p.wide > 2);
    expect(bottles(0)).toHaveLength(1);
    expect(at(1).town.systems.shells.pools).toHaveLength(0);
    expect(place(0).people[k]?.down).toBeGreaterThan(0);
    enter(1, -1.2);
    expect(bottles(1)).toHaveLength(1);
    expect(at(1).vitals.health).toBe(FULL);
  });

  test("the flamethrower sets on fire who is close", () => {
    const k = victim(0, 3);
    arm(0, "flamer");
    use(0, 0.3);
    expect(place(0).people[k]?.burns).toBeGreaterThan(0);
    expect(place(0).people[k]?.down).toBeGreaterThan(0);
  });
});

describe("a friend inside", () => {
  test("in the same hall you can hit them, and their bag stays there when nobody helps", () => {
    enter(1, 3);
    victim(0, -1);
    arm(0, "pistol");
    use(0, 0.05);
    room.run(0.3);
    expect(at(1).vitals.health).toBe(FULL - (ARMS[numberOfArm("pistol")]?.player ?? 0));
    const { money } = inTown(1);
    expect(money).toBeGreaterThan(0);
    Object.assign(at(1).vitals, { health: 5 });
    use(0, 0.05);
    room.run(0.8);
    expect(at(1).vitals.condition).toBe("down");
    expect(room.live.town.systems.finds.marks).toHaveLength(0);
    at(1).giveUp();
    room.run(0.4);
    const [bag] = room.live.town.systems.finds.bags;
    expect(bag).toMatchObject({ much: money, shop: at(0).shop });
    const before = inTown(0).money;
    Object.assign(at(0).hero, { x: bag?.x, y: bag?.y });
    room.run(0.5);
    expect(inTown(0).money).toBe(before);
    expect(at(0).pickUp()).toBe(true);
    room.run(0.3);
    expect(inTown(0).money).toBe(before + money);
  });

  test("on the street right above or beside it nobody feels a thing", () => {
    victim(0, -1);
    arm(0, "smg");
    // The same spot on the map, but not in the mall.
    const { x, y } = at(0).hero;
    const [dx, dy] = place(0).wayOnMap(1, 0);
    room.live.guests.forEach((v, id) => {
      if (id === "p1") Object.assign(v.hero, { x: x + dx * 3, y: y + dy * 3 });
    });
    use(0, 0.5);
    room.run(0.3);
    expect(at(1).vitals.health).toBe(FULL);
  });
});
