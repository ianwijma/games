/** Cranes and forklifts in a room: one player works them, and everybody sees what hangs on them and falls. */
import { beforeEach, describe, expect, test, vi } from "vitest";
import { vehicleOf } from "../../drive/vehicles";
import { makeCity } from "../../map/generate";
import { defaults } from "../../map/settings";
import type { City } from "../../map/types";
import type { Loose } from "../../play/loose";
import { type Page, TestRoom } from "../../room/testroom";
import type { Machine } from "../../traffic/atwork";

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

const settings = {
  ...defaults(),
  ...{ traffic: 0, walkers: 0, "time-of-day": 14, "day-length": 0, weather: "clear" },
};
const city: City = makeCity(settings);
let room: TestRoom;

const near = (m: Machine, a: number, b: number) => ({
  x: m.x + a * m.dx - b * m.dy,
  y: m.y + a * m.dy + b * m.dx,
});
/** Everybody at this spot, side by side. */
function open(players: number, x: number, y: number) {
  room = new TestRoom(city, settings, players);
  room.pages.forEach(({ id }, i) => {
    const v = room.live.guests.get(id);
    if (v) Object.assign(v.hero, { x: x + i * 1.2, y });
  });
  room.run(0.8);
  return room.pages as [Page, Page, Page];
}
function put(name: string, x: number, y: number): Loose {
  const car = room.live.town.free(vehicleOf(name), [200, 60, 60], 0.4, x, y, 0);
  car.driven = false;
  return car;
}
/** The one with this number on somebody's page. */
function same(page: Page, car: Loose): Loose {
  const own = page.mirror.numbered(car.id);
  if (!own) throw new Error(`${page.id} does not know number ${car.id}`);
  return own;
}
const apart = (o: { x: number; y: number }, p: { x: number; y: number }) =>
  Math.hypot(o.x - p.x, o.y - p.y);
/** Swings the hook to a spot, and waits until it hangs still. */
function swing(page: Page, to: { x: number; y: number }) {
  for (let k = 0; k < 400 && apart(page.me.focus(), to) > 0.4; k++) {
    const at = page.me.focus();
    const push = Math.min(1, apart(at, to) / 3);
    page.wish = { toward: Math.atan2(to.y - at.y, to.x - at.x), push };
    room.run(0.05);
  }
  page.wish = {};
  room.run(0.8);
}
/** Holds a button for so many seconds. */
function hold(page: Page, seconds: number, wish: Page["wish"]) {
  page.wish = wish;
  room.run(seconds);
  page.wish = {};
}

const { machines } = new TestRoom(city, settings, 1).live.flow.works;
const crane = machines.filter((m) => m.what === "crane")[20] as Machine;

describe("a crane in a room", () => {
  let [a, b]: Page[] = [];
  let load: Loose;
  const spot = near(crane, 9, 9);
  beforeEach(() => {
    const foot = near(crane, 0, 3.4);
    [a, b] = open(2, foot.x, foot.y);
    load = put("tamsin", spot.x, spot.y);
    room.run(0.4);
  });
  /** The first player climbs in and takes the car. */
  function lift() {
    const page = a as Page;
    expect(page.me.crane()?.label).toBe("tower crane");
    expect(page.me.use()).toBe(true);
    swing(page, spot);
    hold(page, 4, { hand: true });
    expect(page.me.machines.holds).toBe(same(page, load));
    room.run(4);
    return page;
  }

  test("the others see the hook go where it goes, without a jump", () => {
    const [me, other] = [a, b] as [Page, Page];
    me.me.use();
    room.run(0.6);
    const hook = (p: Page) => p.flow.works.hookOf(crane, p.flow.time);
    let last = hook(other);
    let jump = 0;
    me.wish = { toward: 1, push: 1 };
    room.run(4, () => {
      const now = hook(other);
      jump = Math.max(jump, Math.abs(now.out - last.out), Math.abs(now.turn - last.turn) * 6);
      last = now;
    });
    me.wish = {};
    room.run(1);
    expect(jump).toBeLessThan(0.5);
    expect(hook(other).out).toBeCloseTo(hook(me).out, 1);
    expect(hook(other).turn).toBeCloseTo(hook(me).turn, 1);
    // Somebody sits in it, so nobody else can get in.
    expect(other.me.crane()).toBeNull();
  });

  test("what hangs on it hangs there for everybody, and is nobody's to steal", () => {
    const me = lift();
    const other = b as Page;
    for (const c of [load, same(other, load), same(me, load)]) expect(c.h).toBeGreaterThan(9);
    expect(apart(same(other, load), same(me, load))).toBeLessThan(0.3);
    expect(room.live.town.isHeld(load)).toBe(true);
    // Right below it there is nothing to get into.
    Object.assign(other.me.hero, { x: load.x, y: load.y });
    room.run(0.3);
    expect(other.me.within()).toBeNull();
  });

  test("let go of high up it falls for everybody, and the town says what breaks", () => {
    const me = lift();
    const other = b as Page;
    const below = near(crane, 14, -3);
    swing(me, below);
    const under = put("merrow", me.me.focus().x, me.me.focus().y);
    hold(me, 0.1, { special: true });
    expect(me.me.machines.holds).toBeNull();
    let highest = Number.POSITIVE_INFINITY;
    let up = 0;
    room.run(3, () => {
      const h = same(me, load).h;
      up = Math.max(up, h - highest);
      highest = h;
    });
    // On the page of who dropped it, it never goes up again.
    expect(up).toBeLessThan(0.3);
    for (const c of [load, same(other, load), same(me, load)]) {
      expect(c.h).toBeLessThan(2.5);
      expect(c.damage).toBeGreaterThan(30);
    }
    expect(under.damage).toBeGreaterThan(10);
    // Whoever dropped it is to blame, and gets the money.
    expect(under.by).toBe(room.live.guests.get("p0"));
  });

  test("they climb down: the load falls, and the crane is free for somebody else", () => {
    const me = lift();
    const other = b as Page;
    expect(me.me.use()).toBe(true);
    room.run(2.5);
    expect(room.live.town.isHeld(load)).toBe(false);
    expect(load.h).toBeLessThan(0.5);
    expect(room.live.flow.works.mine.get(crane.key)?.left).not.toBeNull();
    const foot = near(crane, 0, 3.4);
    Object.assign(other.me.hero, foot);
    room.run(0.3);
    expect(other.me.crane()?.label).toBe("tower crane");
  });

  test("two get in at once: one works it, and the other stands beside it", () => {
    const [me, other] = [a, b] as [Page, Page];
    expect(me.me.use()).toBe(true);
    expect(other.me.use()).toBe(true);
    room.run(0.6);
    const who = room.pages.filter((p) => p.me.machines.run !== null);
    expect(who.length).toBe(1);
    // It goes where the one who has it says.
    const [one] = who as [Page];
    const rig = room.live.guests.get(one.id)?.rig;
    expect(rig?.crane).toBe(crane.key);
  });

  test("somebody whose connection is gone for good drops it", () => {
    lift();
    room.live.leave("p0");
    room.run(2.5);
    expect(load.h).toBeLessThan(0.5);
    expect(room.live.flow.works.mine.get(crane.key)?.left).not.toBeNull();
  });

  test("the owner reloads: it still hangs there", () => {
    const [me, other] = [a, b] as [Page, Page];
    // The other one works it this time: the page of the owner is a new one after this.
    Object.assign(me.me.hero, near(crane, 0, 12));
    room.run(0.3);
    expect(other.me.use()).toBe(true);
    swing(other, spot);
    hold(other, 4, { hand: true });
    room.run(4);
    const { id } = load;
    room.reload(room.save());
    room.run(1.5);
    const again = room.live.town.loose.find((c) => c.id === id) as Loose;
    expect(again.h).toBeGreaterThan(9);
    expect(room.live.town.isHeld(again)).toBe(true);
    expect(other.me.machines.holds).toBe(same(other, again));
    hold(other, 0.1, { special: true });
    room.run(2.5);
    expect(again.h).toBeLessThan(0.5);
  });
});

describe("a container", () => {
  test("comes off the top of a pile for everybody", () => {
    const pile = pileBelowACrane();
    const foot = near(pile.crane, 0, 3.4);
    const [me, other] = open(2, foot.x, foot.y);
    expect(me.me.use()).toBe(true);
    swing(me, pile);
    hold(me, 5, { hand: true });
    const box = me.me.machines.holds;
    expect(box?.vehicle.name).toBe("steelbox1");
    room.run(3);
    // Every page knows it under the same number, once.
    const [held] = room.live.town.loose.filter((c) => room.live.town.isHeld(c));
    if (!held) throw new Error("Nothing hangs in the town");
    expect(same(me, held)).toBe(box);
    expect(same(other, held).h).toBeGreaterThan(5);
    for (const p of [me, other]) {
      const boxes = p.me.loose.filter((c) => c.vehicle.name.startsWith("steelbox"));
      expect(boxes.length, p.id).toBe(2);
      expect(p.me.taken.has(pile.key), p.id).toBe(true);
    }
  });
  /** Two or more containers on top of each other, that a tower crane can reach. */
  function pileBelowACrane() {
    const { town } = new TestRoom(city, settings, 1).live;
    for (const m of machines) {
      if (m.what !== "crane" || m.floor < -1) continue;
      for (const k of town.stands.kerbsNear(m.x, m.y)) {
        const far = apart(k, m);
        if (!k.box || k.box < 2 || far < 8 || far > 32) continue;
        return { x: k.x, y: k.y, crane: m, key: k.key, levels: k.box };
      }
    }
    throw new Error("No crane reaches a pile");
  }
});

describe("a forklift in a room", () => {
  test("lifts what stands before it, for everybody", () => {
    const [me, other] = open(2, -1100, 1521);
    const { x, y } = me.me.hero;
    const fork = put("prongs", x + 2, y - 2);
    const load = put("tamsin", x + 5.4, y - 2);
    load.dir = Math.PI / 2;
    room.run(0.5);
    expect(me.me.use()).toBe(true);
    room.run(0.5);
    expect(me.me.hero.car).toBe(same(me, fork));
    expect(me.me.special()).toBe("Lift");
    hold(me, 0.1, { special: true });
    room.run(1.5);
    expect(me.me.machines.holds).toBe(same(me, load));
    expect(load.h).toBeGreaterThan(0.8);
    expect(same(other, load).h).toBeGreaterThan(0.8);
    const before = { x: load.x, y: load.y };
    hold(me, 2, { gas: 1 });
    room.run(0.4);
    expect(apart(load, before)).toBeGreaterThan(2);
    expect(apart(same(other, load), same(me, load))).toBeLessThan(1.5);
    hold(me, 0.1, { special: true });
    room.run(1.5);
    expect(room.live.town.isHeld(load)).toBe(false);
    for (const c of [load, same(other, load), same(me, load)]) expect(c.h).toBeLessThan(0.2);
  });
});
