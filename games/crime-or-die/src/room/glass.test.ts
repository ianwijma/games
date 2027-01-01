/** Shop windows that break, for everybody, and grenades that lie there for a moment first. */
import { beforeEach, describe, expect, test, vi } from "vitest";
import { vehicleOf } from "../drive/vehicles";
import { spotOf } from "../features/shells/rules";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import type { City } from "../map/types";
import { ARMS, NONE, numberOfArm } from "../people/arms";
import { FUSE } from "../play/flying";
import { testSpot } from "../play/testspot";
import type { World } from "../play/world";
import type { Inside } from "../shops/inside";
import type { Side } from "../shops/spots";
import { type Page, TestRoom } from "./testroom";

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

const settings = {
  ...defaults(),
  ...{ traffic: 0, walkers: 1, "time-of-day": 14, "day-length": 0, weather: "clear" },
};
const city: City = makeCity(settings);
const HERE = testSpot(city);
let room: TestRoom;
let pages: Page[];
const at = (n: number) => (pages[n] as Page).me;
const STILL = { v: 0, h: 0, z: 0, vx: 0, vy: 0, vz: 0, down: 0 };

function arm(n: number, id: (typeof ARMS)[number]["id"]) {
  at(n).fight.wear(ARMS.map((a) => (a.id === id && a.gun ? a.gun.box : a.gun ? NONE : 0)));
  at(n).fight.take(numberOfArm(id));
  room.run(0.3);
}
function use(n: number, aim: number, seconds: number, far?: number) {
  const page = pages[n] as Page;
  page.wish = { fire: true, aim, ...(far !== undefined && { exact: true, far }) };
  room.run(seconds);
  page.wish = {};
}
/** Into the biggest mall. */
function enter(n: number): Inside {
  const me = at(n);
  const key = me.malls.find((u) => (u.mall?.levels ?? 0) > 1)?.key;
  if (!key || !me.visitMall(key)) throw new Error("No mall here");
  room.run(1.2);
  const shop = [...me.shops.values()].find((s) => s.unit.key === key);
  if (!shop) throw new Error("The mall is not ready");
  me.inside = shop;
  return shop;
}
/** A pane of a shop in the mall, and which way that shop lies, seen from the hall. */
function window(shop: Inside): { pane: Side; into: 1 | -1; a: number; b: number } {
  const { walls, halls, grid } = shop.room;
  for (const pane of walls) {
    if (!pane.glass || pane.a1 - pane.a0 < 2) continue;
    const a = (pane.a0 + pane.a1) / 2;
    const stall = halls?.stalls.find(
      ({ rect: r }) => a > r.a0 && a < r.a1 && pane.b0 >= r.b0 - 0.01 && pane.b1 <= r.b1 + 0.01,
    );
    if (!stall) continue;
    const into = stall.flip ? -1 : 1;
    const edge = stall.flip ? pane.b1 : pane.b0;
    const free = (b: number) =>
      [-0.4, 0, 0.4].every((d) => grid.at(grid.col(a + d), grid.row(b)) !== 1);
    // Room to stand before it, and to walk on behind it, as wide as somebody is.
    if (
      [1, 1.5, 2, 3].every((d) => free(edge - into * d)) &&
      [0.9, 1.4].every((d) => free(edge + into * d))
    ) {
      return { pane, into, a, b: edge };
    }
  }
  throw new Error("No window with room round it");
}
function stand(me: World, shop: Inside, a: number, b: number, into: number): number {
  const [x, y] = shop.toMap(a, b);
  const [dx, dy] = shop.wayOnMap(0, into);
  Object.assign(me.hero, { x, y, dx, dy, ...STILL });
  for (const p of shop.people) Object.assign(p, { a: 1, b: 1, path: [], wait: 60, rush: 0 });
  return Math.atan2(dy, dx);
}

beforeEach(() => {
  room = new TestRoom(city, settings, 2);
  pages = room.pages as Page[];
  room.run(1);
});

describe("shop windows", () => {
  test.each(["fists", "bat", "pistol"] as const)("%s break one, for a friend too", (id) => {
    const shop = enter(0);
    const { pane, into, a, b } = window(shop);
    const dir = stand(at(0), shop, a, b - into * 0.7, into);
    arm(0, id);
    expect(shop.isBroken(pane)).toBe(false);
    use(0, dir, 0.4);
    room.run(0.5);
    const key = shop.paneKey(pane);
    expect(shop.isBroken(pane)).toBe(true);
    // Only this one: the shop has more of them.
    expect([...at(0).town.stands.taken].filter((k) => k.startsWith("glass:"))).toEqual([key]);
    expect(room.live.town.stands.taken.has(key)).toBe(true);
    expect(at(1).town.stands.taken.has(key)).toBe(true);
    expect(at(0).mess.bits.some((o) => o.kind === "glass")).toBe(true);
  });

  test("whole it stops you, and broken you walk and shoot through it", () => {
    const shop = enter(0);
    const { into, a, b } = window(shop);
    const dir = stand(at(0), shop, a, b - into * 0.8, into);
    const past = () => (shop.toRoom(at(0).hero.x, at(0).hero.y).b - b) * into;
    const page = pages[0] as Page;
    page.wish = { toward: dir, push: 1 };
    room.run(1);
    expect(past()).toBeLessThan(0);
    page.wish = {};
    arm(0, "pistol");
    const before = at(0).fight.sight(dir).far;
    use(0, dir, 0.05);
    room.run(0.3);
    expect(at(0).fight.sight(dir).far).toBeGreaterThan(before + 0.5);
    page.wish = { toward: dir, push: 1 };
    room.run(0.7);
    expect(past()).toBeGreaterThan(0.4);
  });

  test("a shop on the street too, from outside, and then you get in that way", () => {
    const me = at(0);
    if (!["guns", "surplus", "pharmacy", "supermarket"].some((kind) => me.visit(kind))) {
      throw new Error("No shop at all");
    }
    room.run(2);
    const shop = [...me.shops.values()].find(
      (s) => !s.unit.mall && s.room.walls.some((w) => w.glass && w.b0 === 0 && w.a1 - w.a0 > 1.8),
    );
    const pane = shop?.room.walls.find((w) => w.glass && w.b0 === 0 && w.a1 - w.a0 > 1.8);
    if (!shop || !pane) throw new Error("No shop with a window");
    const a = (pane.a0 + pane.a1) / 2;
    const dir = stand(me, shop, a, -1.1, 1);
    me.inside = null;
    arm(0, "bat");
    expect(me.inside).toBeNull();
    use(0, dir, 0.4);
    room.run(0.4);
    expect(shop.isBroken(pane)).toBe(true);
    (pages[0] as Page).wish = { toward: dir, push: 1 };
    room.run(0.6);
    expect(me.inside).toBe(shop);
  });

  test("a car that drives into one breaks it, and one that only touches it does not", () => {
    const me = at(0);
    if (!["guns", "surplus", "pharmacy", "supermarket"].some((kind) => me.visit(kind))) {
      throw new Error("No shop at all");
    }
    room.run(2);
    const wide = (w: Side) => w.glass !== undefined && w.b0 === 0 && w.a1 - w.a0 > 1.8;
    // The one they stand before: only there the walls are known.
    const far = ({ unit: u }: Inside) => Math.hypot(u.x - me.hero.x, u.y - me.hero.y);
    const [shop] = [...me.shops.values()]
      .filter((s) => !s.unit.mall && s.room.walls.some(wide))
      .sort((s, t) => far(s) - far(t));
    const pane = shop?.room.walls.find(wide);
    if (!shop || !pane) throw new Error("No shop with a window");
    const [dx, dy] = shop.wayOnMap(0, 1);
    me.near.kerbs = [];
    for (const [v, breaks] of [
      [2, false],
      [12, true],
    ] as const) {
      const [x, y] = shop.toMap((pane.a0 + pane.a1) / 2, -3.2);
      const car = me.town.free(vehicleOf("merrow"), [90, 90, 90], 0.4, x, y, Math.atan2(dy, dx));
      Object.assign(car, { vx: dx * v, vy: dy * v, driven: false });
      me.hero.car = car;
      for (let k = 0; k < 40; k++) {
        [car.x, car.y] = [car.x + car.vx / 60, car.y + car.vy / 60];
        me.town.crash(car);
      }
      expect(shop.isBroken(pane), `${v} m/s`).toBe(breaks);
      me.hero.car = null;
      me.town.loose.length = 0;
    }
  });

  test("nobody breaks one from far away, and a page cannot make up names", () => {
    const { hero } = at(0);
    at(0).town.tearDown("glass:0:1:2:f0", hero.x + 500, hero.y, 0, 0, "glass");
    // On their own page it breaks at once: that waits for nobody.
    expect(at(0).town.stands.taken.has("glass:0:1:2:f0")).toBe(true);
    room.run(0.5);
    expect([...room.live.town.stands.taken].some((k) => k.startsWith("glass:"))).toBe(false);
    at(0).town.tearDown("glass:0:1:not a name", hero.x, hero.y, 0, 0, "glass");
    expect(() => room.run(0.5)).toThrow("refuses");
  });
});

describe("a grenade", () => {
  const bangs = (n: number) => at(n).effects.filter((e) => e.kind === "blast").length;
  test("lies there for a moment, for everybody, and then goes off", () => {
    Object.assign(at(0).hero, { x: HERE.x - 6, y: HERE.y, dx: 1, dy: 0, ...STILL });
    Object.assign(at(1).hero, { x: HERE.x - 6, y: HERE.y + 9, ...STILL });
    room.run(0.5);
    arm(0, "grenade");
    use(0, 0, 0.1, 12);
    // They only let go of the button now.
    expect(at(0).fight.left).toBe(3);
    room.run(1);
    expect(at(0).fight.left).toBe(2);
    for (const n of [0, 1]) {
      expect(
        at(n).town.systems.shells.all.map((s) => s.what),
        `page ${n}`,
      ).toEqual(["grenade"]);
      expect(bangs(n)).toBe(0);
    }
    room.run(FUSE + 0.6);
    for (const n of [0, 1]) {
      expect(bangs(n), `page ${n}`).toBe(1);
      expect(at(n).town.systems.shells.all).toHaveLength(0);
    }
  });

  /** A thumb on the button, pushed out so far that way. */
  const thumb = (aim: number, out: number, more = {}) => {
    (pages[0] as Page).wish = { fire: true, aim, out, ...more };
  };
  const ready = () => {
    Object.assign(at(0).hero, { x: HERE.x - 6, y: HERE.y, dx: 1, dy: 0, ...STILL });
    room.run(0.3);
    arm(0, "grenade");
  };
  test("is held back while they aim, and goes where the mark was when they let go", () => {
    ready();
    const { fight, hero } = at(0);
    thumb(0, 0.2);
    room.run(0.5);
    const near = fight.winds?.far ?? 0;
    thumb(0.3, 0.8);
    room.run(1.5);
    expect(fight.left).toBe(3);
    expect(at(0).town.systems.shells.all).toHaveLength(0);
    const { winds } = fight;
    if (!winds) throw new Error("Nothing in their hand");
    expect(winds.far).toBeGreaterThan(near + 5);
    expect(winds.dir).toBeCloseTo(0.3);
    // The mark is drawn where it comes down.
    const mark = fight.sight(winds.dir).far;
    const goal = { x: hero.x + Math.cos(0.3) * mark, y: hero.y + Math.sin(0.3) * mark };
    (pages[0] as Page).wish = {};
    room.run(1.4);
    expect(fight.left).toBe(2);
    expect(fight.winds).toBeNull();
    for (const n of [0, 1]) {
      const [s] = at(n).town.systems.shells.all;
      if (!s) throw new Error(`Page ${n} sees no grenade`);
      const { x, y } = spotOf(s);
      expect(Math.hypot(x - goal.x, y - goal.y), `page ${n}`).toBeLessThan(0.6);
    }
  });

  test("stays in their hand when they change their mind, fall over, or take something else", () => {
    ready();
    const { fight } = at(0);
    thumb(0, 0.6);
    room.run(0.3);
    expect(fight.winds).not.toBeNull();
    (pages[0] as Page).wish = { fire: false, off: true };
    room.run(0.1);
    (pages[0] as Page).wish = {};
    room.run(0.5);
    expect([fight.left, fight.winds]).toEqual([3, null]);

    thumb(0, 0.6);
    room.run(0.3);
    at(0).hero.down = 0.4;
    room.run(0.1);
    (pages[0] as Page).wish = {};
    room.run(0.8);
    expect([fight.left, fight.winds]).toEqual([3, null]);

    thumb(0, 0.6);
    room.run(0.3);
    fight.take(1);
    (pages[0] as Page).wish = {};
    room.run(0.8);
    expect(at(0).town.systems.shells.all).toHaveLength(0);
    expect(fight.gear[numberOfArm("grenade")]).toBe(3);
  });

  test("a second one waits for their arm, and is not forgotten", () => {
    ready();
    const { fight } = at(0);
    for (let k = 0; k < 2; k++) {
      thumb(0, 0.9);
      room.run(0.1);
      (pages[0] as Page).wish = {};
      room.run(0.1);
    }
    expect(fight.left).toBe(2);
    room.run(1);
    expect(fight.left).toBe(1);
  });

  test("in a mall it breaks the windows round it", () => {
    const shop = enter(0);
    const { pane, into, a, b } = window(shop);
    const dir = stand(at(0), shop, a, b - into * 2.5, into);
    arm(0, "grenade");
    use(0, dir, 0.1, 2);
    room.run(FUSE + 1.2);
    expect(bangs(0)).toBe(1);
    expect(shop.isBroken(pane)).toBe(true);
    expect(
      [...room.live.town.stands.taken].filter((k) => k.startsWith("glass:")).length,
    ).toBeGreaterThan(1);
  });
});
