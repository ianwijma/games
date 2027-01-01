/** Guns and what lies on the street: the way of a bullet, what it does, and who picks up what. */
import { beforeEach, describe, expect, test, vi } from "vitest";
import { type Box, turnTo } from "../drive/car";
import { vehicleOf } from "../drive/vehicles";
import { Finds } from "../features/finds/rules";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import type { City } from "../map/types";
import { ARMS, armOf, CARRIES, mostFor, NONE, numberOfArm } from "../people/arms";
import { CREW, FOLK, lookOf } from "../people/folk";
import { FULL } from "../people/health";
import type { Kind } from "../people/look";
import type { Drop } from "../play/drop";
import { boxAhead, roundAhead, trace } from "../play/shots";
import { testSpot } from "../play/testspot";
import { FIRST_AID } from "../play/world/finding";
import type { Walker } from "../traffic/walker";
import { type Page, TestRoom } from "./testroom";

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

// Hardly anybody on the street. With nobody at all the people do not even move.
const settings = {
  ...defaults(),
  ...{ traffic: 0, walkers: 1, "time-of-day": 14, "day-length": 0, weather: "clear" },
  // On this map more than one thing lies close to where they begin.
  ...{ railway: false, "grand-casino": false },
};
const city: City = makeCity(settings);
const HERE = testSpot(city);
const [PISTOL, SMG, SHOTGUN] = [numberOfArm("pistol"), numberOfArm("smg"), numberOfArm("shotgun")];
const boxOf = (number: number) => armOf(number).gun?.box ?? 0;
let room: TestRoom;
let pages: Page[];
const at = (n: number) => (pages[n] as Page).me;
const inTown = (n: number) => {
  const v = room.live.guests.get(`p${n}`);
  if (!v) throw new Error(`p${n} is not here`);
  return v;
};
beforeEach(() => {
  room = new TestRoom(city, settings, 2);
  pages = room.pages as Page[];
  room.live.guests.forEach((v) => {
    Object.assign(v.hero, { x: HERE.x, y: HERE.y });
  });
  room.run(1);
  // The second one stands well out of the way.
  put(0, 0);
  put(1, -8);
  room.run(0.5);
});
/** On the road, so many metres to the east, looking that way. */
function put(n: number, x: number, y = 0) {
  const still = { y: HERE.y + y, h: 0, z: 0, vz: 0, vx: 0, vy: 0, down: 0, v: 0, dx: 1, dy: 0 };
  Object.assign(at(n).hero, { x: HERE.x + x, ...still });
}
/** Holds the button for so many seconds. */
function shoot(n: number, seconds: number, aim: number | null = null) {
  (pages[n] as Page).wish = { fire: true, aim };
  room.run(seconds);
  (pages[n] as Page).wish = {};
}
/** Somebody who stands there and waits, so many metres to the east. */
function bystander(x: number, y = 0): Walker {
  const { people } = room.live.flow;
  const kind = FOLK.find((k) => k.name === "walker") as Kind;
  const w = people.join(HERE.x + x, HERE.y + y, lookOf(kind, 7919), 77);
  if (!w) throw new Error("No room for anybody here");
  Object.assign(w, { state: "stand", left: 60, x: HERE.x + x, y: HERE.y + y });
  room.run(0.4);
  return w;
}
/** A car across the road, so many metres to the east. */
function carAt(x: number) {
  const { town } = room.live;
  const colour = [200, 60, 60] as [number, number, number];
  const car = town.free(vehicleOf("merrow"), colour, 0.4, HERE.x + x, HERE.y, Math.PI / 2);
  car.driven = false;
  room.run(0.6);
  return car;
}

describe("the way of a bullet", () => {
  const box = { x: 10, y: 0, dir: 0, long: 4, wide: 2 } as Box;
  test("it stops at the side of a box, also when that is turned", () => {
    expect(boxAhead(box, 0, 0, 1, 0)).toBeCloseTo(8);
    expect(boxAhead({ ...box, dir: Math.PI / 2 }, 0, 0, 1, 0)).toBeCloseTo(9);
    expect(boxAhead(box, 0, 0, -1, 0)).toBeNull();
    expect(boxAhead(box, 0, 1.5, 1, 0)).toBeNull();
    expect(boxAhead(box, 10, -5, 0, 1)).toBeCloseTo(4);
  });
  test("and at somebody, but not behind it", () => {
    expect(roundAhead({ x: 5, y: 0 }, 0.5, 0, 0, 1, 0)).toBeCloseTo(4.5);
    expect(roundAhead({ x: 5, y: 0.6 }, 0.5, 0, 0, 1, 0)).toBeNull();
    expect(roundAhead({ x: -5, y: 0 }, 0.5, 0, 0, 1, 0)).toBeNull();
  });
  test("a house is in the way", () => {
    const me = at(0);
    const wall = me.near.walls.find((w) => w.h === undefined && w.long > 6 && w.wide > 6);
    if (!wall) throw new Error("No house here");
    const { x, y } = me.hero;
    const dir = Math.atan2(wall.y - y, wall.x - x);
    const stop = trace(me, { x, y, h: 0, dir }, 100, []);
    expect(stop.far).toBeLessThan(Math.hypot(wall.x - x, wall.y - y));
  });
});

describe("shooting", () => {
  test("a pistol comes with bullets, in your hands, and the town knows", () => {
    expect(at(0).fight.has(PISTOL)).toBe(false);
    expect(at(0).fight.take(PISTOL)).toBe(false);
    at(0).finds("pistol");
    expect(at(0).fight.armed).toBe(PISTOL);
    expect(at(0).fight.left).toBe(boxOf(PISTOL));
    room.run(0.2);
    expect(inTown(0).gear[PISTOL]).toBe(boxOf(PISTOL));
    // Another one is a box of bullets, and does not change hands.
    at(0).fight.take(0);
    at(0).finds("pistol");
    expect(at(0).fight.armed).toBe(0);
    expect(at(0).fight.gear[PISTOL]).toBe(2 * boxOf(PISTOL));
  });

  test("every tap is a shot, also when it comes too soon after the last one", () => {
    at(0).finds("pistol");
    room.run(0.3);
    const { fight } = at(0);
    const before = fight.left ?? 0;
    // Four taps in half a second. A pistol needs more than a quarter of a second for each.
    for (let k = 0; k < 4; k++) {
      (pages[0] as Page).wish = { fire: true, tap: true, aim: null };
      room.run(0.02);
      (pages[0] as Page).wish = {};
      room.run(0.12);
    }
    room.run(0.6);
    const shots = before - (fight.left ?? 0);
    // One of them waits at the most, so it never goes on shooting by itself.
    expect(shots).toBeGreaterThanOrEqual(3);
    expect(shots).toBeLessThanOrEqual(4);
    const { left } = fight;
    room.run(1);
    expect(fight.left).toBe(left);
  });

  test("how many bullets somebody can carry is up to the world", () => {
    const most = armOf(PISTOL).gun?.most ?? 0;
    expect(CARRIES.map((c) => mostFor(PISTOL, c))).toEqual([most / 2, most, most * 2, 9999]);
    // Whatever it is, what they just bought always fits.
    for (const c of CARRIES) {
      for (const [n, { gun }] of ARMS.entries()) {
        expect(mostFor(n, c), `${n} ${c}`).toBeGreaterThanOrEqual(gun?.box ?? 0);
      }
    }
    const { fight, town } = at(0);
    for (const carry of ["low", "high", "unlimited"] as const) {
      Object.assign(town, { carry });
      Object.assign(room.live.town, { carry });
      fight.wear(ARMS.map((a) => (a.gun ? NONE : 0)));
      let boxes = 0;
      while (boxes < 60 && at(0).finds("pistol")) boxes++;
      const full = mostFor(PISTOL, carry);
      expect(fight.gear[PISTOL], carry).toBe(Math.min(full, 60 * boxOf(PISTOL)));
      room.run(0.3);
      // The town lets them have another box from the street only when there is room for it.
      const drop = { what: "bullets" } as Drop;
      expect(inTown(0).takes(drop), carry).toBe(carry === "unlimited");
    }
  });

  test("two shots of a pistol knock somebody over from far away, and it pays", () => {
    const w = bystander(9);
    const before = inTown(0).money;
    at(0).finds("pistol");
    room.run(0.3);
    shoot(0, 0.1, 0);
    room.run(0.2);
    expect(w.bruises).toBe(ARMS[PISTOL]?.people);
    shoot(0, 0.1, 0);
    // They ran, so this one may have gone past.
    for (let k = 0; k < 6 && w.state !== "lie" && w.state !== "fly"; k++) {
      Object.assign(w, { state: "stand", left: 60, x: HERE.x + 9, y: HERE.y });
      room.run(0.35);
      shoot(0, 0.05, 0);
      room.run(0.2);
    }
    expect(["fly", "lie"]).toContain(w.state);
    expect(w.hurt).toBe(true);
    expect(inTown(0).money).toBeGreaterThan(before);
    expect(at(0).fight.left).toBeLessThan(boxOf(PISTOL));
  });

  test("one shot of a sniper rifle is enough for a soldier, and one of a rifle is not (feedback 349)", () => {
    const soldier = (x: number, id: number) => {
      const look = lookOf(CREW.soldier, 7919);
      const w = room.live.flow.people.join(HERE.x + x, HERE.y, look, id);
      if (!w) throw new Error("No room for anybody here");
      Object.assign(w, { state: "stand", left: 60, x: HERE.x + x, y: HERE.y });
      room.run(0.4);
      return w;
    };
    const falls = (gun: "rifle" | "sniper", w: Walker) => {
      at(0).fight.wear(ARMS.map((a) => (a.id === gun && a.gun ? a.gun.box : a.gun ? NONE : 0)));
      at(0).fight.take(numberOfArm(gun));
      room.run(0.3);
      shoot(0, 0.05, 0);
      room.run(0.25);
      return w.state === "fly" || w.state === "lie";
    };
    const w = soldier(9, 78);
    expect(falls("rifle", w)).toBe(false);
    Object.assign(w, { state: "stand", left: 60, x: HERE.x + 9, y: HERE.y, bruises: 0 });
    room.run(0.4);
    expect(falls("sniper", w)).toBe(true);
    expect(w.hurt).toBe(true);
  });

  test("a thumb that is a little off still hits, and a mouse does not", () => {
    const w = bystander(9);
    at(0).finds("pistol");
    room.run(0.3);
    (pages[0] as Page).wish = { fire: true, aim: 0.11, exact: true };
    room.run(0.1);
    (pages[0] as Page).wish = {};
    room.run(0.3);
    expect(w.bruises).toBe(0);
    Object.assign(w, { state: "stand", left: 60, x: HERE.x + 9, y: HERE.y });
    room.run(0.3);
    shoot(0, 0.1, 0.11);
    room.run(0.2);
    expect(w.bruises).toBeGreaterThan(0);
  });

  test("whoever holds the button turns along with the mouse, also between two shots", () => {
    for (const [weapon, shots] of [
      ["shotgun", 2],
      [null, 5],
    ] as const) {
      if (weapon) at(0).finds(weapon);
      else at(0).fight.take(0);
      room.run(0.4);
      const { fight, hero } = at(0);
      const before = fight.blows;
      const page = pages[0] as Page;
      let most = 0;
      for (let k = 0; k <= 30; k++) {
        const aim = k * 0.1;
        page.wish = { fire: true, aim, exact: true };
        room.run(0.05);
        most = Math.max(most, Math.abs(turnTo(Math.atan2(hero.dy, hero.dx), aim)));
      }
      page.wish = {};
      expect(most, weapon ?? "fists").toBeLessThan(0.01);
      // Turning does not make them any faster or slower.
      expect(Math.abs(fight.blows - before - shots), weapon ?? "fists").toBeLessThanOrEqual(1);
      room.run(1);
    }
  });

  test("whoever hears it runs, also when nobody is hit", () => {
    const w = bystander(3, 5);
    at(0).finds("smg");
    room.run(0.3);
    const { left } = at(0).fight;
    shoot(0, 1, -Math.PI / 2);
    room.run(0.3);
    expect(w.bruises).toBe(0);
    expect(Math.hypot(w.x - HERE.x - 3, w.y - HERE.y - 5)).toBeGreaterThan(1);
    // Eleven a second, give or take one.
    const shot = (left ?? 0) - (at(0).fight.left ?? 0);
    expect(shot).toBeGreaterThanOrEqual(10);
    expect(shot).toBeLessThanOrEqual(12);
  });

  test("a shotgun wrecks a car close by, and hardly touches it from far away", () => {
    const car = carAt(3.5);
    at(0).finds("shotgun");
    room.run(0.3);
    shoot(0, 0.1, 0);
    room.run(0.4);
    const close = car.damage;
    expect(close).toBeCloseTo((ARMS[SHOTGUN]?.car ?? 0) * 7, 0);
    expect(at(0).loose[0]?.damage).toBeCloseTo(close, 0);
    put(0, car.x - HERE.x - 12.5);
    room.run(0.6);
    shoot(0, 0.1, 0);
    room.run(0.4);
    expect(car.damage - close).toBeLessThan(close);
  });

  test("without bullets it only clicks", () => {
    at(0).fight.wear(ARMS.map((_, n) => (n === PISTOL ? 1 : n < 2 ? 0 : NONE)));
    at(0).fight.take(PISTOL);
    room.run(0.3);
    shoot(0, 1, 0);
    expect(at(0).fight.blows).toBe(1);
    expect(at(0).fight.left).toBe(0);
    expect(at(0).fight.clicks).toBeGreaterThan(0);
    at(0).finds("bullets");
    expect(at(0).fight.left).toBe(boxOf(PISTOL));
  });

  test("the others see the shots, and which way", () => {
    at(0).finds("smg");
    room.run(0.4);
    shoot(0, 0.5, Math.PI / 2);
    room.run(0.2);
    const seen = (pages[1] as Page).others[0];
    expect(seen?.arm).toBe(SMG);
    expect(seen?.blows).toBe(at(0).fight.blows);
    expect(Math.sin(seen?.dir ?? 0)).toBeGreaterThan(0.9);
    at(1).fight.seen({ x: HERE.x, y: HERE.y, h: 0, dir: 0 }, SHOTGUN);
    expect(at(1).fight.traces).toHaveLength(7);
  });
});

describe("a friend", () => {
  test("a bullet costs them a bit. Down by you, their cash is still theirs", () => {
    put(1, 6);
    at(0).finds("pistol");
    room.run(0.4);
    shoot(0, 0.05, 0);
    room.run(0.4);
    expect(at(1).vitals.health).toBe(FULL - (ARMS[PISTOL]?.player ?? 0));
    const { money } = inTown(1);
    expect(money).toBeGreaterThan(0);
    for (let k = 0; k < 12 && at(1).vitals.condition === "up"; k++) {
      put(1, 6);
      room.run(0.15);
      shoot(0, 0.05, 0);
      room.run(0.35);
    }
    room.run(1);
    expect(at(1).vitals.condition).toBe("down");
    expect(inTown(1).money).toBe(money);
    expect(room.live.town.systems.finds.marks).toHaveLength(0);
  });

  test("who goes to the hospital leaves a bag with their cash, and keeps the guns", () => {
    at(1).finds("pistol");
    const { money } = inTown(1);
    at(1).hurt(200);
    room.run(1);
    expect(at(1).vitals.condition).toBe("down");
    expect(inTown(1).money).toBe(money);
    expect(room.live.town.systems.finds.marks).toHaveLength(0);
    const { x, y } = at(1).hero;
    at(1).giveUp();
    room.run(6);
    expect(at(1).vitals.condition).toBe("up");
    expect(inTown(1).money).toBe(0);
    expect(at(1).fight.gear[PISTOL]).toBe(boxOf(PISTOL));
    const [bag] = room.live.town.systems.finds.bags;
    expect(bag?.much).toBe(money);
    expect(Math.hypot((bag?.x ?? 0) - x, (bag?.y ?? 0) - y)).toBeLessThan(0.5);
  });
});

describe("what lies on the street", () => {
  const drop = (what: Parameters<Finds["drop"]>[0], x: number) =>
    room.live.town.systems.finds.drop(what, { x: HERE.x + x, y: HERE.y, h: 0 });
  const lies = (what: string) =>
    room.live.town.systems.finds.all.some((d) => d.from === "" && d.what === what);

  test("you only take what you can use", () => {
    drop("health", 0);
    drop("bullets", 0);
    room.run(0.5);
    expect(lies("health")).toBe(true);
    expect(lies("bullets")).toBe(true);
    expect((pages[1] as Page).mirror.systems.finds.all.some((d) => d.what === "health")).toBe(true);
    at(0).hurt(70);
    at(0).finds("pistol");
    room.run(0.5);
    expect(at(0).vitals.health).toBeCloseTo(30 + FIRST_AID, 0);
    expect(at(0).fight.gear[PISTOL]).toBe(2 * boxOf(PISTOL));
    expect(lies("health")).toBe(false);
    expect(lies("bullets")).toBe(false);
  });

  test("two at once: one of them has it", () => {
    put(0, 0);
    put(1, 0.8);
    room.run(0.4);
    drop("shotgun", 0.4);
    room.run(0.5);
    const have = [0, 1].filter((n) => at(n).fight.has(SHOTGUN));
    expect(have).toHaveLength(1);
    expect(at(have[0] as number).found?.what).toBe("shotgun");
  });

  test("things lie around, the same for everybody, and come back after a while", () => {
    const { town } = room.live;
    room.run(0.6);
    const [first] = town.systems.finds.all.filter((d) => d.from !== "");
    if (!first) throw new Error("Nothing lies here");
    expect(town.ground.at(first.x, first.y).water).toBe(false);
    const again = new TestRoom(city, settings, 1);
    again.live.guests.forEach((v) => {
      Object.assign(v.hero, { x: HERE.x, y: HERE.y });
    });
    again.run(1);
    const there = again.live.town.systems.finds.all.find((d) => d.from === first.from);
    expect(there).toMatchObject({ what: first.what, x: first.x, y: first.y });
    // Somebody who can use it walks over it.
    Object.assign(at(0).vitals, { health: 40 });
    at(0).finds("pistol");
    Object.assign(at(0).hero, { x: first.x, y: first.y });
    room.run(1.2);
    const lie = () => town.systems.finds.all.some((d) => d.from === first.from);
    expect(lie()).toBe(false);
    expect(at(0).found?.what).toBe(first.what);
    // Nor is it there again for who reloads.
    const saved = room.save();
    const late = new TestRoom(city, settings, 1);
    late.live.load(saved);
    late.live.guests.forEach((v) => {
      Object.assign(v.hero, { x: HERE.x, y: HERE.y });
    });
    late.run(1);
    expect(late.live.town.systems.finds.all.length).toBeGreaterThan(0);
    expect(late.live.town.systems.finds.all.some((d) => d.from === first.from)).toBe(false);
    put(0, 0);
    town.now += 200;
    room.run(1);
    expect(lie()).toBe(true);
  });

  test("no gun lies where everybody begins", () => {
    const { town, home } = room.live;
    expect(town.systems.finds.home).toEqual(home);
    const isGun = (d: Drop) => d.what === "pistol" || d.what === "smg" || d.what === "shotgun";
    /** Everything round a spot, when everybody begins at `start`. */
    const round = (x: number, y: number, start: Finds["home"]) => {
      const own = new Finds(town);
      own.home = start;
      // Out of reach, so nobody takes it.
      for (const { hero } of town.guests) Object.assign(hero, { x: x + 5, y });
      own.step();
      return [...own.all];
    };
    let gun: Drop | undefined;
    for (let k = 0; k < 64 && !gun; k++) {
      const [x, y] = [((k % 8) - 4) * 150, (Math.floor(k / 8) - 4) * 150];
      gun = round(HERE.x + x, HERE.y + y, null).find(isGun);
    }
    if (!gun) throw new Error("No gun anywhere in this city");
    const { x, y, from } = gun;
    expect(round(x, y, null).some(isGun)).toBe(true);
    // The same part of the city, but now they begin there.
    const early = round(x, y, { x, y });
    expect(early.find((d) => d.from === from)?.what).toBe("health");
    expect(early.some(isGun)).toBe(false);
  });

  test("a gun and its bullets are still there after a reload", () => {
    at(0).finds("smg");
    at(1).finds("shotgun");
    room.run(0.4);
    shoot(0, 0.5, 0);
    room.run(0.3);
    const { left } = at(0).fight;
    room.reload(room.save());
    room.run(1);
    expect(at(0).fight.has(SMG)).toBe(true);
    expect(at(0).fight.gear[SMG]).toBe(left);
    expect(at(0).fight.has(PISTOL)).toBe(false);
    expect(at(1).fight.gear[SHOTGUN]).toBe(boxOf(SHOTGUN));
  });
});
