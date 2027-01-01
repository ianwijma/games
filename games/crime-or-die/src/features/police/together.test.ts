/** The police in a room: the owner's device thinks about them, and every page sees the same. */
import { beforeEach, describe, expect, test, vi } from "vitest";
import { speedOf } from "../../drive/car";
import { vehicleOf } from "../../drive/vehicles";
import { makeCity } from "../../map/generate";
import { defaults } from "../../map/settings";
import type { City } from "../../map/types";
import { CREW, lookOf } from "../../people/folk";
import { type Law, noLaw } from "../../play/law";
import { Patrol } from "../../play/patrol";
import { testSpot } from "../../play/testspot";
import type { Loose } from "../../play/world";
import { game } from "../../room/game";
import { type Page, TestRoom } from "../../room/testroom";
import { type Near, packNear, readNear } from "../../room/wire";
import { showsStrength } from "./page";

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

const settings = {
  ...defaults(),
  ...{ traffic: 0, walkers: 0, "time-of-day": 14, "day-length": 0, weather: "clear" },
};
const city: City = makeCity(settings);
const HERE = testSpot(city);
let room: TestRoom;
let pages: Page[];
const at = (n: number) => (pages[n] as Page).me;
const visitor = (n: number) => {
  const v = room.live.guests.get(`p${n}`);
  if (!v) throw new Error(`p${n} is not here`);
  return v;
};

/** Two friends on the road, twelve metres apart, in a city with police. */
function open(players = 2) {
  room = new TestRoom(city, settings, players);
  room.live.police = "normal";
  pages = room.pages as Page[];
  for (const p of pages) p.mirror.systems.desk.strength = "normal";
  pages.forEach((_, n) => {
    const v = visitor(n);
    Object.assign(v.hero, { x: HERE.x + n * 12, y: HERE.y - n * 9 });
  });
  room.run(1);
  pages.forEach((p, n) => {
    Object.assign(p.me.hero, { x: HERE.x + n * 12, y: HERE.y - n * 9, down: 0 });
  });
  room.run(0.3);
}
/** A patrol car with two officers, so many metres to the side. */
function patrol(x: number): Loose {
  const { town } = room.live;
  const car = town.free(vehicleOf("patrol"), [240, 240, 240], 0.4, HERE.x + x, HERE.y, 0);
  car.aboard = [1, 2].map((k) => lookOf(CREW.officer, k));
  const unit = new Patrol(town.police);
  unit.adopt(car);
  town.police.units.push(unit);
  return car;
}
const until = (seconds: number, done: () => boolean) => {
  for (let t = 0; t < seconds; t += 0.1) {
    if (done()) return t;
    room.run(0.1);
  }
  return Number.POSITIVE_INFINITY;
};

describe("the police in a room", () => {
  beforeEach(() => open());

  test("a patrol car drives on every page where it drives in the town, with its lights on, and nobody gets in", () => {
    const car = patrol(-40);
    room.live.town.police.accuse(visitor(0), 1);
    room.run(1.2);
    for (const { mirror } of pages) {
      const own = mirror.numbered(car.id);
      if (!own) throw new Error("not on this page");
      expect(mirror.hasSiren(own)).toBe(true);
      expect(mirror.hasSeat(own)).toBe(false);
      // A bit behind the town, as everything there is.
      expect(Math.hypot(own.x - car.x, own.y - car.y)).toBeLessThan(speedOf(car) * 0.4 + 1);
    }
    // Only who did it has heat.
    expect(at(0).heat).toBe(1);
    expect(at(0).law.seen).toBe(true);
    expect(at(1).heat).toBe(0);
  });

  test("whoever is caught rides along in the back on both pages, and is in a cell at the end", () => {
    const car = patrol(-40);
    room.live.town.police.accuse(visitor(0), 1);
    expect(until(40, () => at(0).law.cuffs)).toBeLessThan(40);
    room.run(0.6);
    expect(at(0).hero.rides).toBe((pages[0] as Page).mirror.numbered(car.id));
    expect((pages[1] as Page).others[0]).toMatchObject({ state: "along", car: car.id });
    expect(until(15, () => speedOf(car) > 5)).toBeLessThan(15);
    room.run(0.5);
    const own = at(0).hero.rides;
    expect(Math.hypot(at(0).hero.x - (own?.x ?? 0), at(0).hero.y - (own?.y ?? 0))).toBeLessThan(1);
    expect(at(0).law.cuffs).toBe(true);
    // They do not want to wait.
    expect(at(0).giveUp()).toBe(true);
    expect(until(2, () => at(0).arrested)).toBeLessThan(2);
    room.run(0.4);
    expect((pages[1] as Page).others[0]?.state).toBe("caught");
    expect(visitor(0).money).toBe(0);
    expect(visitor(0).tally.arrests).toBe(1);
    expect(visitor(0).tally.downs).toBe(0);
    expect(until(8, () => at(0).gown === "suit")).toBeLessThan(8);
    room.run(0.6);
    expect(["bunk", "suit"]).toContain((pages[1] as Page).others[0]?.state);
    expect(at(0).heat).toBe(0);
  });

  test("a friend who wrecks that car frees them, with their cash", () => {
    const car = patrol(-40);
    const { money } = visitor(0);
    room.live.town.police.accuse(visitor(0), 1);
    until(40, () => at(0).law.cuffs);
    until(15, () => speedOf(car) > 5);
    car.damage = 70;
    room.run(0.8);
    expect(at(0).law.cuffs).toBe(false);
    expect(at(0).hero.rides).toBeNull();
    expect(at(0).arrested).toBe(false);
    expect(visitor(0).money).toBe(money);
    expect(at(0).heat).toBe(1);
    // They stand beside it, and can run off before the officers come to their senses.
    const { x, y } = at(0).hero;
    const away = Math.atan2(y - car.y, x - car.x);
    (pages[0] as Page).wish = { push: 1, toward: away };
    room.run(1.5);
    expect(Math.hypot(at(0).hero.x - x, at(0).hero.y - y)).toBeGreaterThan(3);
    expect(at(0).law.grip).toBe(0);
  });

  test("caught a second time, and at once they do not want to wait", () => {
    const { police } = room.live.town;
    const first = patrol(-40);
    police.accuse(visitor(0), 1);
    until(40, () => at(0).law.cuffs);
    until(15, () => speedOf(first) > 5);
    first.damage = 70;
    room.run(0.8);
    expect(at(0).law.cuffs).toBe(false);
    // In a wreck they bring nobody anywhere, so it takes another car.
    const second = patrol(-30);
    expect(until(60, () => at(0).law.cuffs)).toBeLessThan(60);
    expect(visitor(0).hero.rides).toBe(second);
    // Before their page even knows which car they sit in.
    expect(at(0).giveUp()).toBe(true);
    expect(until(3, () => at(0).arrested)).toBeLessThan(3);
    expect(visitor(0).tally.arrests).toBe(1);
  });

  test("a shot of one player gives heat to that one, when an officer hears it", () => {
    patrol(-35);
    at(1).fight.wear([0, 0, 12]);
    at(1).fight.take(2);
    room.run(0.3);
    (pages[1] as Page).wish = { fire: true, aim: Math.PI / 2 };
    expect(until(4, () => visitor(1).law.heat > 0)).toBeLessThan(4);
    (pages[1] as Page).wish = {};
    room.run(0.3);
    expect(at(1).heat).toBe(2);
    expect(at(0).heat).toBe(0);
  });

  test("officers can be shot in their car, one bullet each, and that is as bad as on foot", () => {
    const car = patrol(8);
    const { town } = room.live;
    const lies = () => town.flow.people.walkers.filter((w) => w.hurt).length;
    // From the driver's side, twice: who is left has the wheel then.
    for (const left of [1, 0]) {
      town.shootsInto(car, [{ a: 0.15, b: -6, way: Math.PI / 2 }], visitor(1));
      expect(car.aboard).toHaveLength(left);
      expect(lies()).toBe(2 - left);
    }
    room.run(1);
    expect(at(1).heat).toBeGreaterThanOrEqual(3);
    expect(at(0).heat).toBe(0);
    // Nobody drives it any more.
    const { x, y } = car;
    room.run(3);
    expect(Math.hypot(car.x - x, car.y - y)).toBeLessThan(2);
    expect(car.aboard).toHaveLength(0);
  });

  test("spikes, a closed bridge and flat tyres are the same on every page", () => {
    const { town } = room.live;
    vi.spyOn(town.police.blocks, "tick").mockImplementation(() => {});
    const strip = { id: 3, x: HERE.x + 14, y: HERE.y, dir: 0, long: 8, out: true };
    const mouth = { x: HERE.x + 700, y: HERE.y - 300, dx: 0.6, dy: 0.8, half: 9 };
    town.systems.desk.strips.push(strip);
    town.systems.desk.closed.push(mouth);
    const car = town.free(vehicleOf("merrow"), [214, 70, 58], 0.4, HERE.x + 2, HERE.y, 0);
    car.driven = false;
    room.run(0.5);
    for (const { mirror } of pages) {
      expect(mirror.systems.desk.strips).toHaveLength(1);
      expect(mirror.systems.desk.strips[0]).toMatchObject({ id: 3, long: 8, out: true });
      expect(Math.abs((mirror.systems.desk.strips[0]?.x ?? 0) - strip.x)).toBeLessThan(0.1);
      const [far] = mirror.systems.desk.closed;
      expect(Math.hypot((far?.x ?? 0) - mouth.x, (far?.y ?? 0) - mouth.y)).toBeLessThan(2);
      expect(far?.half).toBeCloseTo(9, 1);
      expect(mirror.numbered(car.id)?.flat).toBe(false);
    }
    // The first one drives over it, and feels it on their own page.
    Object.assign(at(0).hero, { x: car.x, y: car.y - 1.8 });
    room.run(0.2);
    at(0).use();
    room.run(0.4);
    expect(at(0).hero.car).not.toBeNull();
    (pages[0] as Page).wish = { gas: 1 };
    expect(until(8, () => at(0).hero.car?.flat === true)).toBeLessThan(8);
    (pages[0] as Page).wish = {};
    room.run(0.3);
    expect(car.flat).toBe(true);
    expect((pages[1] as Page).mirror.numbered(car.id)?.flat).toBe(true);
    // A garage does it on that page first, and what the town still says of a moment ago does not undo that.
    const own = at(0).hero.car as Loose;
    at(0).town.mend(own);
    expect(own.flat).toBe(false);
    room.run(0.05);
    expect(own.flat).toBe(false);
    room.run(0.6);
    expect(own.flat).toBe(false);
    expect(car.flat).toBe(false);
  });

  test("an officer who shoots has a gun in their hands on every page, and only who they shoot at feels it", () => {
    const { town } = room.live;
    vi.spyOn(town as unknown as { dice: () => number }, "dice").mockReturnValue(0);
    patrol(-9);
    town.police.accuse(visitor(0), 3);
    const aims = (n: number) =>
      (pages[n] as Page).mirror.flow.people.walkers.some((w) => w.state === "fight");
    expect(until(20, () => aims(0) && aims(1))).toBeLessThan(20);
    expect(until(8, () => at(0).vitals.health < 100)).toBeLessThan(8);
    expect(at(1).vitals.health).toBe(100);
    // Both saw the bullet.
    for (const { me } of pages) expect(me.fight.traces.length).toBeGreaterThan(0);
  });

  test("the helicopter flies on every page, and everybody can shoot at it", () => {
    const { town } = room.live;
    vi.spyOn(town.police as unknown as { sends: () => void }, "sends").mockImplementation(() => {});
    town.police.accuse(visitor(0), 4);
    expect(until(40, () => town.systems.helicopters.flying?.sees === true)).toBeLessThan(40);
    room.run(1.5);
    const air = town.systems.helicopters.flying;
    if (!air) throw new Error("no helicopter");
    for (const { mirror } of pages) {
      const own = mirror.systems.helicopters.flying;
      if (!own) throw new Error("not on this page");
      expect(Math.hypot(own.x - air.x, own.y - air.y)).toBeLessThan(2.5);
      expect(Math.hypot(own.lx - air.lx, own.ly - air.ly)).toBeLessThan(2.5);
      expect(own.sees).toBe(true);
      expect(own.whole).toBe(1);
    }
    // The other one shoots it down for them.
    const friend = pages[1] as Page;
    friend.me.fight.wear([0, 0, 400]);
    friend.me.fight.take(2);
    for (let k = 0; k < 90 && !air.falls; k++) {
      const { hero } = friend.me;
      const own = friend.mirror.systems.helicopters.flying ?? air;
      const aim = Math.atan2(own.y - hero.y, own.x - hero.x);
      friend.wish = { fire: true, exact: true, aim };
      room.run(0.3);
    }
    friend.wish = {};
    expect(air.falls).toBe(true);
    // Whoever does that is wanted too.
    expect(visitor(1).law.heat).toBeGreaterThanOrEqual(2);
    room.run(3);
    for (const { mirror } of pages) expect(mirror.systems.helicopters.flying).toBeNull();
  });

  test("where the attack helicopter of the army shoots is the same on every page, and it hurts who is there", () => {
    const { town } = room.live;
    vi.spyOn(town.police as unknown as { sends: () => void }, "sends").mockImplementation(() => {});
    town.police.accuse(visitor(0), 6);
    expect(until(50, () => town.systems.helicopters.flying?.gun === "aims")).toBeLessThan(50);
    room.run(0.5);
    const air = town.systems.helicopters.flying;
    if (!air) throw new Error("no helicopter");
    for (const { mirror } of pages) {
      const own = mirror.systems.helicopters.flying;
      if (!own) throw new Error("not on this page");
      expect([own.army, own.gun]).toEqual([true, "aims"]);
      expect(Math.hypot(own.gx - air.gx, own.gy - air.gy)).toBeLessThan(2);
    }
    expect(
      until(4, () => pages.every((p) => p.mirror.systems.helicopters.flying?.gun === "fires")),
    ).toBeLessThan(4);
    expect(until(3, () => at(0).vitals.health < 100)).toBeLessThan(3);
  });

  test("whoever comes back after a night is wanted no more", () => {
    room.live.town.police.accuse(visitor(0), 2);
    room.run(0.4);
    expect(at(0).heat).toBe(2);
    room.dawn();
    room.live.police = "normal";
    room.run(1);
    expect(at(0).heat).toBe(0);
    expect(room.live.town.police.units).toHaveLength(0);
  });
});

test("without police in the world the officers in a station do not mind either", () => {
  open(1);
  const { mirror } = pages[0] as Page;
  expect(mirror.systems.desk.policed()).toBe(true);
  mirror.systems.desk.strength = "off";
  expect(mirror.systems.desk.policed()).toBe(false);
});

test("a page hears it too when there are no police any more", () => {
  const desk = { strength: "low" };
  for (const police of ["high", "off"] as const) {
    showsStrength({ systems: { desk } } as never, { police } as never);
    expect(desk.strength).toBe(police);
  }
});

test("what somebody knows about the police survives the wire", () => {
  open(1);
  const near = readNear(room.live.message("p0") as string);
  const there = (law: Partial<Law>): Law => {
    const all: Near = { ...near, law: { ...noLaw(), ...law }, jails: 200 };
    const read = readNear(packNear(all).text);
    expect(read.jails).toBe(200);
    expect(read.x).toBeCloseTo(near.x, 1);
    return read.law;
  };
  expect(there({})).toEqual(noLaw());
  const circle = { x: near.x + 1200, y: near.y - 900, r: 180 };
  const caller = { x: near.x + 9, y: near.y - 4, left: 1.5 };
  const knows = { known: 171.2, looks: 12.3 };
  const read = there({ heat: 2, seen: true, grip: 0.5, circle, caller, ...knows, cuffs: true });
  expect(read).toMatchObject({ heat: 2, seen: true, known: 172, looks: 13, cuffs: true });
  // Also without anything else.
  expect(there({ looks: 180 })).toEqual({ ...noLaw(), looks: 180 });
  expect(read.grip).toBeCloseTo(0.5, 1);
  const { x = 0, y = 0, r } = read.circle ?? {};
  expect(Math.hypot(x - circle.x, y - circle.y)).toBeLessThan(1.5);
  expect(r).toBe(180);
  expect(read.caller?.left).toBeCloseTo(1.5, 1);
});

test("how strong the police are belongs to the world, and a save from before it is normal", () => {
  const { world } = game;
  if (!world) throw new Error("no world");
  open(1);
  const head = { players: {}, map: "", code: "", start: 0, friendly: true };
  const load = (more: object) => {
    const save = { head: { ...head, ...more }, world: room.save() };
    return world.fromSave(JSON.parse(JSON.stringify(save)), {} as never).head;
  };
  expect(load({ police: "high" }).police).toBe("high");
  expect(load({}).police).toBe("normal");
  expect(() => load({ police: "army" })).toThrow();
});
