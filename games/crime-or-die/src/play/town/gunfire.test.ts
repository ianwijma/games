/**
 * Shots at somebody who plays, on the town alone: how far past them a miss goes, what is in the way, what a hit costs them or their car,
 * and who sees it. The dice are in the hand of the test, and everything stands right before or right behind the point where it begins to
 * count. With police who decide by themselves when to shoot: `features/police/war.test.ts`.
 */
import { expect, test, vi } from "vitest";
import { STEP } from "../../drive/car";
import type { House } from "../../map/finder";
import { hash, unit } from "../../map/num";
import { numberOfArm } from "../../people/arms";
import { OFFICER, shooterFor } from "../army";
import type { Floor } from "../floor";
import type { Hero } from "../guest";
import type { Kerb } from "../kerb";
import { chanceOf } from "../law";
import type { Loose } from "../loose";
import { PATROL } from "../officer";
import type { Premises } from "../premises";
import type { Town } from "../town";
import { SHIP } from "../vessel";
import { ahead, box, close, HERE, inOrder, NOW, start, TURNS } from "./testfoe";

vi.setConfig({ testTimeout: 60_000 });
const FROM = { ...HERE, h: 0 };
const hidden = (town: Town) => town as unknown as { dice(): number };
/** The next shot throws these two: whether it hits, and how far past them it goes. */
function throws(town: Town, a: number, b = 0) {
  vi.spyOn(hidden(town), "dice").mockReturnValueOnce(a).mockReturnValueOnce(b);
}
/** They always hit, whoever it is and however fast they go. */
const [SURE, NEVER] = [-1, 9];
const ROOM = { clear: vi.fn((_from: object, _to: object) => true), id: 77 };
const room = (clear: boolean) => {
  ROOM.clear.mockClear();
  ROOM.clear.mockReturnValue(clear);
  return ROOM as unknown as Premises & Floor;
};

test("the dice go by how many were thrown and by the clock", () => {
  const { town } = start();
  const row = (now: number, k: number) => unit(hash(k, Math.round(now / STEP), 5, 211));
  expect([1, 2, 3].map(() => hidden(town).dice())).toEqual([0, 1, 2].map((k) => row(NOW, k)));
  // Rounded up as well as down: between two steps it is the closest one.
  for (const [k, part] of [
    [3, 0.3],
    [4, 0.7],
  ] as const) {
    town.now = 73 + part * STEP;
    expect(hidden(town).dice()).toBe(row(73 + (part > 0.5 ? STEP : 0), k));
  }
});

test("everybody who plays sees a shot, and where it was", () => {
  const { town, me, crack, player } = start();
  crack.mockRestore();
  const [one, two] = [player(HERE), player(HERE)];
  const from = { ...FROM, dir: 1 };
  town.guests.push(one.guest, two.guest);
  const own = vi.spyOn(me, "glimpse").mockImplementation(() => {});
  town.crack(from, 3);
  town.crack(from, 4, 77);
  town.guests.length = 1;
  for (const { mock } of [own, one.glimpse, two.glimpse]) {
    expect(mock.calls).toEqual([
      [from, 3, 0],
      [from, 4, 77],
    ]);
  }
});

// --- What flies on by itself ---

test("a rocket of somebody who plays, and one of the army, that everybody hears", () => {
  const { town, me, near, bang, player, make } = start();
  const shoots = vi.spyOn(town.systems.shells, "shoots").mockImplementation(() => {});
  const launch = vi.spyOn(town.systems.shells, "launch").mockImplementation(() => {});
  const from = { x: 3, y: 4, h: 5, dir: 6 };
  town.systems.shells.shoots(me, 7, from, 8);
  town.systems.shells.shoots(me, 7, from, 8, true);
  expect(shoots.mock.calls).toEqual([
    [me, 7, from, 8, false],
    [me, 7, from, 8, true],
  ]);
  expect([launch.mock.calls, bang.mock.calls]).toEqual([[], []]);
  const tank = make("army-tank", HERE);
  const { guest } = player(HERE);
  town.bombards(guest, 7, from, 8, tank);
  town.bombards(guest, 7, from, 8);
  expect(launch.mock.calls).toEqual([
    [PATROL, 7, from, 8, near, 0, tank],
    [PATROL, 7, from, 8, near, 0, null],
  ]);
  expect(bang.mock.calls).toEqual([
    [3, 4],
    [3, 4],
  ]);
  inOrder(launch, bang);
});

// --- Somebody on the street shoots back ---

test("somebody with a gun shoots the way they look, everybody hears it, and it costs what that gun costs", () => {
  for (const way of TURNS) {
    for (const [tool, arm, aims, hurts, push] of [
      ["pistol", "pistol", 0.55, 9, 1],
      ["shotgun", "shotgun", 0.6, 22, 2.5],
    ] as const) {
      for (const hits of [true, false]) {
        const { town, flow, crack, bang, fighter, player } = start();
        const w = fighter(tool, way, { low: 2 });
        const { guest, mugged } = player(ahead(way, 5), { h: 2 });
        throws(town, hits ? aims - 0.001 : aims);
        flow.people.onBlow?.(w, guest);
        const dir = expect.closeTo(hits ? way : way - 0.12, 6);
        expect(crack.mock.calls).toEqual([[{ ...HERE, h: 2, dir }, numberOfArm(arm)]]);
        expect(bang.mock.calls).toEqual([[HERE.x, HERE.y]]);
        const speed = close(Math.cos(way) * push, Math.sin(way) * push);
        expect(mugged.mock.calls).toEqual(hits ? [[hurts, ...speed, "street"]] : []);
        inOrder(crack, bang, ...(hits ? [mugged] : []));
      }
    }
  }
});

test("a soldier who has nobody to tell them what to do shoots as with a pistol, and it is the army that has you", () => {
  const { town, flow, crack, person, player } = start();
  const { guest, mugged } = player(ahead(0.6, 5));
  throws(town, SURE);
  flow.people.onBlow?.(person("soldier", 0.6), guest);
  expect(crack.mock.calls).toEqual([[expect.anything(), numberOfArm("pistol")]]);
  expect(mugged.mock.calls).toEqual([[4, ...close(Math.cos(0.6), Math.sin(0.6)), "army"]]);
});

test("how far past you a miss of theirs goes, and to which side. Right beside them it hits all the same", () => {
  for (const way of TURNS) {
    for (const [b, off] of [
      [0, -0.12],
      [0.49, -0.12 - 0.49 * 0.3],
      [0.5, 0.12 + 0.5 * 0.3],
      [0.6, 0.12 + 0.6 * 0.3],
    ] as const) {
      const { town, flow, crack, fighter, player } = start();
      const { guest, mugged } = player(ahead(way, 1.2));
      throws(town, NEVER, b);
      flow.people.onBlow?.(fighter("shotgun", way), guest);
      const dir = expect.closeTo(way + off, 6);
      expect(crack.mock.calls).toEqual([[{ ...FROM, dir }, numberOfArm("shotgun")]]);
      const speed = close(Math.cos(way + off) * 2.5, Math.sin(way + off) * 2.5);
      expect(mugged.mock.calls).toEqual([[22, ...speed, "street"]]);
    }
  }
});

test("it flies four metres further than they would shoot from, out of the end of the gun, and stops at what is in the way", () => {
  for (const way of TURNS) {
    const { town, flow, near, person, fighter, player, make } = start();
    const w = fighter("pistol", way);
    const shot = (far: number, h = 0) => {
      const { guest, mugged } = player(ahead(way, far), { h });
      throws(town, SURE);
      flow.people.onBlow?.(w, guest);
      return mugged.mock.calls.length;
    };
    // The end of the gun, 11 and 4 metres, and half of how wide you are.
    const most = 0.6 + 15 + 0.45;
    expect([shot(most - 0.02), shot(most + 0.02), shot(8, 1.4), shot(8, 1.6)]).toEqual([
      1, 0, 1, 0,
    ]);
    // Who stands before the end of the gun is not in the way.
    const other = person();
    for (const [far, free] of [
      [0.55, 1],
      [0.65, 0],
    ] as const) {
      Object.assign(other, ahead(way, far));
      expect(shot(8)).toBe(free);
    }
    Object.assign(other, ahead(way, 30));
    const car = make("merrow", ahead(way, 5), way + 1);
    expect(shot(8)).toBe(0);
    Object.assign(car, ahead(way, 30));
    expect(shot(8)).toBe(1);
    near.wallsAt.mockReturnValue([box(ahead(way, 5), way, 0.2, 4)]);
    expect(shot(8)).toBe(0);
    near.wallsAt.mockReturnValue([]);
    vi.spyOn(town.stands, "vehicleAt").mockReturnValue(car.vehicle);
    near.kerbs.push({ what: "car", ...ahead(way, 5), dx: 1, dy: 0, h: 0 } as unknown as Kerb);
    expect(shot(8)).toBe(0);
  }
});

// --- The police, the army and guards ---

test("how often they hit: by how far it is, how fast you go, whether you drive, and what they shoot with", () => {
  const [way] = TURNS as [number];
  for (const [kind, far, sits] of [
    ["officer", 8, null],
    ["officer", 8, "car"],
    ["officer", 8, "rides"],
    ["sharpshooter", 28, null],
    ["soldier", 12, "car"],
  ] as const) {
    const { town, crack, player, make } = start();
    const gun = shooterFor(kind);
    const at = ahead(way, far);
    const car = sits && make("merrow", at, 1, { vx: 6, vy: -8 });
    const { guest } = player(at, { v: 3, ...(sits ? { [sits]: car } : {}) } as Partial<Hero>);
    // As the town measures it, or it is never exactly the chance.
    const is = Math.hypot(at.x - HERE.x, at.y - HERE.y);
    const chance = chanceOf(0.3 * gun.aims, is, car ? 10 : 3, car !== null, gun);
    for (const [a, hits] of [
      [chance - 1e-6, true],
      [chance, false],
      [chance + 1e-6, false],
    ] as const) {
      crack.mockClear();
      throws(town, a);
      town.shootsAt(FROM, guest, 0.3, "police", { gun });
      const [[from, arm] = [{ dir: 9 }, -1]] = crack.mock.calls;
      expect(Math.abs(from.dir - way) < 1e-6).toBe(hits);
      expect(arm).toBe(numberOfArm(gun.arm));
    }
  }
});

test("every shot throws two dice, hit or miss, or the row of all that come after it is another one", () => {
  const { town, flow, fighter, player } = start();
  const { guest } = player(ahead(0.6, 5));
  const w = fighter("pistol", 0.6);
  const dice = vi.spyOn(hidden(town), "dice");
  for (const a of [SURE, NEVER]) {
    dice.mockClear().mockReturnValue(a);
    town.shootsAt(FROM, guest, 1, "police");
    expect(dice).toHaveBeenCalledTimes(2);
    flow.people.onBlow?.(w, guest);
    expect(dice).toHaveBeenCalledTimes(4);
  }
});

test("a miss goes past you, and further past a car", () => {
  for (const way of TURNS) {
    for (const [b, side] of [
      [0, -1],
      [0.49, -1],
      [0.5, 1],
      [0.6, 1],
    ] as const) {
      for (const [sits, wide] of [
        [false, 0.8],
        [true, 2.4],
      ] as const) {
        for (const [far, counts] of [
          [1, 2],
          [2.3, 2.3],
          [8, 8],
        ] as const) {
          const { town, crack, bang, player, make } = start();
          const at = ahead(way, far);
          const car = sits ? make("merrow", at, way) : null;
          const { guest, mugged } = player(at, { car });
          throws(town, NEVER, b);
          town.shootsAt({ ...HERE, h: 3 }, guest, 1, "police");
          const dir = expect.closeTo(way + side * Math.atan2(wide + b * 1.8, counts), 6);
          const pistol = numberOfArm("pistol");
          expect(crack.mock.calls).toEqual([[{ ...HERE, h: 3, dir }, pistol, undefined]]);
          expect(bang.mock.calls).toEqual([[HERE.x, HERE.y]]);
          // Not even when it would touch them, as from this close.
          expect([mugged.mock.calls, car?.damage ?? 0]).toEqual([[], 0]);
        }
      }
    }
  }
});

test("a hit on foot: what that gun costs, and it pushes you the way it flies", () => {
  for (const way of TURNS) {
    for (const [kind, hurts, push] of [
      ["officer", 7, 1],
      ["soldier", 4, 1],
      ["sharpshooter", 34, 5],
    ] as const) {
      const { town, player, flash } = start();
      const { guest, mugged } = player(ahead(way, 9), { h: 2 });
      throws(town, SURE);
      town.shootsAt({ ...HERE, h: 2 }, guest, 1, "army", { gun: shooterFor(kind) });
      const speed = close(Math.cos(way) * push, Math.sin(way) * push);
      expect(mugged.mock.calls).toEqual([[hurts, ...speed, "army"]]);
      expect(flash).not.toHaveBeenCalled();
    }
  }
});

test("in a shop nobody outside hears it, and only what is in there is in the way", () => {
  const gun = shooterFor("sharpshooter");
  for (const way of TURNS) {
    for (const [where, clear, hits] of [
      ["floor", true, true],
      ["floor", false, true],
      ["floor", true, false],
      ["into", true, true],
      ["into", false, true],
    ] as const) {
      const { town, crack, bang, near, player } = start();
      // A wall on the street, that has nothing to do with it.
      near.wallsAt.mockReturnValue([box(ahead(way, 4), way, 0.2, 4)]);
      const { guest, mugged } = player(ahead(way, 9));
      throws(town, hits ? SURE : NEVER);
      const place = room(clear);
      const from = { ...FROM };
      town.shootsAt(from, guest, 1, "police", { [where]: place, gun });
      expect(crack.mock.calls).toHaveLength(1);
      expect(crack.mock.calls[0]?.[2]).toBe(where === "floor" ? 77 : undefined);
      expect(bang.mock.calls).toEqual(where === "floor" ? [] : [[HERE.x, HERE.y]]);
      expect(ROOM.clear.mock.calls).toEqual(hits ? [[from, guest.hero]] : []);
      const speed = close(Math.cos(way) * 5, Math.sin(way) * 5);
      expect(mugged.mock.calls).toEqual(clear && hits ? [[34, ...speed, "police"]] : []);
    }
  }
});

test("on the street it comes out of the end of the gun, and stops at what is in the way, but for their own car", () => {
  for (const way of TURNS) {
    const { town, near, person, player, make } = start();
    const shot = (own: Loose | null = null) => {
      const { guest, mugged } = player(ahead(way, 9));
      throws(town, SURE);
      town.shootsAt(FROM, guest, 1, "police", { own });
      return mugged.mock.calls.length;
    };
    const other = person();
    for (const [far, free] of [
      [0.55, 1],
      [0.65, 0],
    ] as const) {
      Object.assign(other, ahead(way, far));
      expect(shot()).toBe(free);
    }
    Object.assign(other, ahead(way, 30));
    const car = make("merrow", ahead(way, 1), way);
    expect([shot(), shot(car)]).toEqual([0, 1]);
    Object.assign(car, ahead(way, 30));
    near.wallsAt.mockReturnValue([box(ahead(way, 5), way, 0.2, 4)]);
    expect(shot()).toBe(0);
  }
});

test("another player who stands before you is not in the way, and is not hit either", () => {
  for (const way of TURNS) {
    const { town, flow, fighter, player } = start();
    const [you, other] = [player(ahead(way, 8)), player(ahead(way, 4))];
    town.guests.push(other.guest, you.guest);
    throws(town, SURE);
    town.shootsAt(FROM, you.guest, 1, "police");
    throws(town, SURE);
    flow.people.onBlow?.(fighter("pistol", way), you.guest);
    expect([you.mugged.mock.calls.length, other.mugged.mock.calls]).toEqual([2, []]);
  }
});

test("only a shot of over 34 metres, with four of them behind you, asks for buildings that nobody stands close to", () => {
  const [way] = TURNS as [number];
  const { town, flow, player } = start();
  vi.spyOn(flow.finder, "housesIn").mockReturnValue(new Set([{} as House]));
  vi.spyOn(town.stands, "wallsOf").mockReturnValue([box(ahead(way, 10), way, 0.2, 4)]);
  for (const [far, hits] of [
    [29.5, 1],
    [30.5, 0],
  ] as const) {
    const { guest, mugged } = player(ahead(way, far));
    throws(town, SURE);
    town.shootsAt(FROM, guest, 1, "army", { gun: shooterFor("sharpshooter") });
    expect(mugged.mock.calls).toHaveLength(hits);
  }
});

// --- At who sits in a car ---

/** Shoots at the front of a car that looks that way, whose nose is so many metres from the end of the gun. */
function atCar(
  way: number,
  door: number,
  more: Partial<Loose> = {},
  name = "merrow",
  kind = "officer",
) {
  const all = start();
  const { town, make, player } = all;
  const car = make(name, HERE, way, more);
  Object.assign(car, ahead(way, 0.6 + door + car.long / 2));
  const { guest, mugged } = player(car, { car });
  const shoots = () => {
    throws(town, SURE);
    town.shootsAt(FROM, guest, 1, "police", { gun: shooterFor(kind) });
    return mugged.mock.calls;
  };
  return { ...all, car, shoots };
}

test("a hit on a car costs that what the gun does and what its armour lets through, up to a hundred", () => {
  for (const [name, kind, had, has] of [
    ["merrow", "officer", 10, 13],
    ["merrow", "sharpshooter", 10, 22],
    ["patrol-van", "officer", 10, 11.5],
    ["patrol-van", "sharpshooter", 10, 16],
    ["merrow", "officer", 98, 100],
    ["merrow", "officer", 100, 100],
  ] as const) {
    const { car, shoots, flash } = atCar(0.6, 8, { damage: had }, name, kind);
    expect(shoots()).toEqual([]);
    expect(car.damage).toBeCloseTo(has, 6);
    expect(flash.mock.calls).toEqual(had < 100 ? [["glass", car.x, car.y]] : []);
  }
});

test("through the window only from close by, in a car that hardly moves, and never in a tank", () => {
  for (const way of TURNS) {
    for (const [door, v, hits] of [
      [5.95, 1.95, true],
      [6.05, 1.95, false],
      [5.95, 2, false],
      [5.95, 2.05, false],
      [6.05, 2.05, false],
    ] as const) {
      const { car, shoots } = atCar(way, door, { vx: v * 0.6, vy: v * -0.8 });
      expect(shoots()).toEqual(hits ? [[7, 0, 0, "police"]] : []);
      expect(car.damage).toBe(3);
    }
  }
  const tank = atCar(0.6, 3, {}, "army-tank");
  expect(tank.shoots()).toEqual([]);
  expect(tank.car.damage).toBeCloseTo(0.09, 6);
  // One that is a wreck already.
  expect(atCar(0.6, 3, { damage: 100 }).shoots()).toEqual([]);
});

test("something right against the car does not save it, and something before it does", () => {
  for (const way of TURNS) {
    for (const [gap, hits] of [
      [0.08, true],
      [0.12, false],
      [2, false],
    ] as const) {
      const { near, car, shoots, flash } = atCar(way, 5);
      near.wallsAt.mockReturnValue([box(ahead(way, 0.6 + 5 - gap + 0.02), way, 0.04, 3)]);
      expect(shoots()).toHaveLength(hits ? 1 : 0);
      expect([car.damage, flash.mock.calls.length]).toEqual(hits ? [3, 1] : [0, 0]);
    }
  }
});

test("who sits beside the driver is in that car as well, and who is to blame for that car stays the same one", () => {
  const { town, me, player, make } = start();
  for (const by of [me, null]) {
    const car = make("merrow", ahead(0.6, 6), 0.6, { by });
    const { guest, mugged } = player(HERE, { rides: car });
    throws(town, SURE);
    town.shootsAt(FROM, guest, 1, "police");
    expect(car.damage).toBe(3);
    expect(car.by).toBe(by);
    expect(mugged.mock.calls).toEqual([[7, 0, 0, "police"]]);
    town.loose.length = 0;
  }
});

test("in a shop they hit who sits in a car, and not the car", () => {
  const { town, player, make } = start();
  const car = make("merrow", ahead(0.6, 6), 0.6);
  const { guest, mugged } = player(car, { car });
  throws(town, SURE);
  town.shootsAt(FROM, guest, 1, "police", { floor: room(true) });
  expect(mugged.mock.calls).toEqual([[7, ...close(Math.cos(0.6), Math.sin(0.6)), "police"]]);
  expect(car.damage).toBe(0);
});

test("nobody asks on which floor your car is, and that stays so", () => {
  const { car, shoots } = atCar(0.6, 5, { h: 6 });
  expect(shoots()).toEqual([[7, 0, 0, "police"]]);
  expect(car.damage).toBe(3);
});

test("on a bike it is the bike that is hit, however much of you sticks out. Not by who stands over it", () => {
  for (const way of TURNS) {
    const { town, player, make } = start();
    const bike = make("zizzer", ahead(way, 5), way + Math.PI / 2);
    const { guest, mugged } = player(bike, { car: bike });
    const shoots = () => {
      throws(town, SURE);
      town.shootsAt(FROM, guest, 1, "police");
    };
    shoots();
    expect(mugged.mock.calls).toEqual([[7, 0, 0, "police"]]);
    expect(bike.damage).toBe(3);
    // The end of the gun is past it.
    Object.assign(bike, ahead(way, 0.1));
    Object.assign(guest.hero, ahead(way, 0.1));
    shoots();
    expect(mugged.mock.calls).toHaveLength(1);
    expect(bike.damage).toBe(3);
  }
});

test("whoever steers a container ship stands on its deck, and is hit there", () => {
  const { town, player, make } = start();
  const ship = make("merrow", ahead(0.6, 30, 12));
  Object.assign(ship, { vehicle: { ...ship.vehicle, name: SHIP.name }, vx: 5 });
  const { guest, mugged } = player(ahead(2.2, 9), { car: ship, v: 3 });
  const chance = chanceOf(0.9, 9, 3, false, OFFICER);
  throws(town, chance - 1e-6);
  town.shootsAt(FROM, guest, 0.9, "police");
  expect(mugged.mock.calls).toEqual([[7, ...close(Math.cos(2.2), Math.sin(2.2)), "police"]]);
  expect(ship.damage).toBe(0);
});
