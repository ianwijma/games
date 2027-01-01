/**
 * Blows at people on the street, on the town alone: who falls, who only staggers, what the police make of it, and what somebody does who
 * hits back or walks round a car to get at you. Everything stands right before or right behind the point where it begins to count. With a
 * whole fight and a second player: `room/temper.test.ts` and `features/ragdolls/together.test.ts`. Who shoots: `gunfire.test.ts`.
 */
import { expect, test, vi } from "vitest";
import { type Vehicle, vehicleOf } from "../../drive/vehicles";
import type { Tool } from "../../people/temper";
import type { State, Walker } from "../../traffic/walker";
import { detour } from "../detour";
import type { Kerb } from "../kerb";
import type { Loose } from "../loose";
import { boxOfKerb, pushOut } from "../nearby";
import { ahead, box, close, HERE, inOrder, NOW, start, TURNS } from "./testfoe";

vi.setConfig({ testTimeout: 60_000 });
const DOWN: State[] = ["fly", "lie"];

// --- Run down, or knocked over ---

test("somebody who is hit flies off, bleeds, and it pays: with who it was when they do not get up", () => {
  const { town, me, person, splash, crime, harms } = start();
  for (const [vx, vy, hurt] of [
    [3, 4, true],
    [2.9, 4, false],
  ] as const) {
    for (const spy of [splash, crime, harms]) spy.mockClear();
    const w = person("walker", 0, { low: 2 });
    expect(town.runDown(w, vx, vy, me)).toBe(true);
    expect([w.state, w.hurt]).toEqual(["fly", hurt]);
    expect(splash.mock.calls).toEqual([[HERE.x, HERE.y, vx, vy, 2]]);
    expect(crime.mock.calls).toEqual([[me, "blow", HERE.x, HERE.y, w]]);
    const pays = { what: "person", much: 25, ...(hurt ? { who: "walker" } : {}) };
    expect(harms.mock.calls).toEqual([[me, pays, HERE.x, HERE.y]]);
    // What the police make of it comes before what it pays, because that goes by how much they want you.
    inOrder(splash, crime, harms);
  }
});

test("a push does nothing, who lies there or flies already is not hit again, and the same one pays once", () => {
  const { town, me, person, splash, crime, harms } = start();
  expect(town.runDown(person(), 2, 2, me)).toBe(false);
  for (const state of DOWN) {
    const w = person("walker", 0, { state });
    expect(town.runDown(w, 14, 0, me, true)).toBe(false);
    expect([w.state, w.hurt]).toEqual([state, false]);
  }
  expect([splash, crime, harms].map((spy) => spy.mock.calls)).toEqual([[], [], []]);
  expect(town.runDown(person("walker", 0, { paid: 1 }), 14, 0, me)).toBe(false);
  expect([splash, crime, harms].map((spy) => spy.mock.calls.length)).toEqual([1, 1, 0]);
});

test("no car but a blow: however slow it is they fall, and it says whether they need an ambulance", () => {
  const { town, me, person, harms } = start();
  for (const hurts of [true, false]) {
    harms.mockClear();
    const w = person();
    expect(town.runDown(w, hurts ? 0.5 : 14, 0, me, hurts)).toBe(true);
    expect([w.state, w.hurt]).toEqual(["fly", hurts]);
    const [[, pays] = []] = harms.mock.calls;
    expect(pays).toEqual({ what: "person", much: 25, ...(hurts ? { who: "walker" } : {}) });
  }
});

test("an officer on duty: the police take that badly, and worse when they do not get up", () => {
  for (const [more, hurts, sees] of [
    [{ duty: true }, true, "enraged"],
    [{ duty: true }, false, "provoked"],
    [{ duty: true, hired: true }, true, "crime"],
    [{ duty: true, hired: true }, false, "crime"],
    [{ duty: false }, true, "crime"],
    [{ duty: false }, false, "crime"],
  ] as const) {
    const { town, me, person, crime, provoked, enraged } = start();
    const w = person("officer", 0, more);
    town.runDown(w, 4, 0, me, hurts);
    expect({
      ...{ crime: crime.mock.calls, provoked: provoked.mock.calls },
      enraged: enraged.mock.calls,
    }).toEqual({
      ...{ crime: [], provoked: [], enraged: [] },
      [sees]: [sees === "crime" ? [me, "blow", HERE.x, HERE.y, w] : [me]],
    });
  }
});

test("who did it is wanted and paid, and not whom they were angry at before. When nobody did it that is nobody", () => {
  for (const mine of [true, false]) {
    const { town, me, person, player, crime, harms, provoked, enraged } = start();
    const [by, other] = [mine ? me : null, player(HERE).guest];
    /** By name: two who play can look the same to a test. */
    const name = (g: unknown) => (g === me ? "me" : g === other ? "other" : g);
    const told = (kind: string, does: (w: Walker) => unknown) => {
      const spies = [crime, provoked, enraged, harms];
      for (const spy of spies) spy.mockClear();
      const w = person(kind, 0, { duty: kind === "officer", foe: other });
      does(w);
      return [...spies.map(({ mock }) => mock.calls.map(([g]) => name(g))), name(w.foe)];
    };
    const [did, after] = [name(by), mine ? "me" : "other"];
    const hit = (w: Walker) => town.runDown(w, 3, 4, by);
    expect(told("walker", hit)).toEqual([[did], [], [], [did], "other"]);
    expect(told("officer", hit)).toEqual([[], [], [did], [did], "other"]);
    const blow = (much: number, hurts: boolean) => (w: Walker) =>
      town.punch(w, much, 3, 4, by, hurts);
    expect(told("walker", blow(40, false))).toEqual([[did], [], [], [], after]);
    expect(told("officer", blow(40, false))).toEqual([[], [did], [], [], after]);
    // One blow is one crime, also when they go down of it.
    expect(told("walker", blow(140, false))).toEqual([[did], [], [], [did], after]);
    expect(told("officer", blow(140, false))).toEqual([[], [did], [], [did], after]);
    expect(told("officer", blow(140, true))).toEqual([[], [], [did], [did], after]);
    // And what just knocks them over is the work of nobody.
    const push = (w: Walker) => town.knockDown(w, 3, 4, false);
    for (const kind of ["walker", "officer"]) {
      expect(told(kind, push)).toEqual([[], [], [], [], "other"]);
    }
  }
});

test("knocked over by something else: they feel it longer the harder it was, and nobody is to blame", () => {
  const { town, person, splash, crime, harms } = start();
  for (const [had, has] of [
    [10, 50],
    [49, 89],
    [60, 90],
  ] as const) {
    splash.mockClear();
    const w = person("walker", 0, { low: 3, bruises: had });
    expect(town.knockDown(w, 3, -4, false)).toBe(true);
    expect(w).toMatchObject({ state: "fly", hurt: true, bruises: has, struck: NOW });
    expect(splash.mock.calls).toEqual([[HERE.x, HERE.y, 3, -4, 3]]);
  }
  const soft = person();
  expect(town.knockDown(soft, 9, 0, true)).toBe(true);
  expect(soft.hurt).toBe(false);
  splash.mockClear();
  for (const [state, v] of [["stand", 2.9] as const, ...DOWN.map((s) => [s, 9] as const)]) {
    const w = person("walker", 0, { state, bruises: 7, struck: 1 });
    expect(town.knockDown(w, v, 0, false)).toBe(false);
    expect(w).toMatchObject({ state, bruises: 7, struck: 1 });
  }
  expect([splash, crime, harms].map((spy) => spy.mock.calls)).toEqual([[], [], []]);
});

// --- A blow or a bullet ---

test("a blow they can take: a step back, a bit of blood, the police hear of it, and they know who it was", () => {
  const { town, me, flow, person, nick, crime } = start();
  const stagger = vi.spyOn(flow.people, "stagger");
  const fell = vi.spyOn(town, "runDown");
  const w = person("walker", 0, { low: 2, bruises: 9, struck: NOW - 1 });
  expect(town.punch(w, 40, 6, -8, me, true)).toBe(false);
  expect(w).toMatchObject({ bruises: 49, struck: NOW, foe: me, state: "stand", dazed: true });
  expect(stagger.mock.calls).toEqual([[w, 0.6, -0.8, 0.5]]);
  // It is where they stand after that step.
  const at = close(HERE.x + 0.6 * 0.18, HERE.y - 0.8 * 0.18);
  expect(nick.mock.calls).toEqual([[...at, 6, -8, 2]]);
  expect(crime.mock.calls).toEqual([[me, "blow", ...at, w]]);
  inOrder(stagger, nick, crime);
  expect(fell).not.toHaveBeenCalled();
  // Without any speed there is no way it came from.
  town.punch(w, 1, 0, 0, me, true);
  expect(stagger).toHaveBeenLastCalledWith(w, 0, 0, 0.5);
});

test("nobody did it: then they stay angry at who they were angry at", () => {
  const { town, me, person } = start();
  const w = person("walker", 0, { foe: me });
  town.punch(w, 5, 1, 0, null, false);
  expect(w.foe).toBe(me);
});

test("an officer who can take it is provoked", () => {
  const { town, me, person, crime, provoked } = start();
  town.punch(person("officer", 0, { duty: true }), 5, 1, 0, me, false);
  expect([crime.mock.calls, provoked.mock.calls]).toEqual([[], [[me]]]);
});

test("after six seconds they have forgotten the last one", () => {
  const { town, me, person } = start();
  for (const [ago, has] of [
    [5.95, 70],
    [6, 70],
    [6.05, 40],
    [7.5, 40],
  ] as const) {
    const w = person("walker", 0, { bruises: 30, struck: NOW - ago });
    town.punch(w, 40, 1, 0, me, false);
    expect(w.bruises).toBe(has);
  }
});

test("what a soldier wears stops half of it", () => {
  const { town, me, person } = start();
  const w = person("soldier", 0, { bruises: 10, struck: NOW });
  town.punch(w, 40, 1, 0, me, false);
  expect(w.bruises).toBe(30);
});

test("at a hundred they go down, and begin again at nothing", () => {
  const { town, me, person, nick, crime } = start();
  const fell = vi.spyOn(town, "runDown");
  expect(town.punch(person("walker", 0, { bruises: 60, struck: NOW }), 39.5, 3, 4, me, false)).toBe(
    false,
  );
  expect(fell).not.toHaveBeenCalled();
  // What is over a hundred is gone too.
  for (const much of [40, 75]) {
    for (const spy of [nick, crime, fell]) spy.mockClear();
    const w = person("walker", 0, { bruises: 60, struck: NOW });
    expect(town.punch(w, much, 3, 4, me, false)).toBe(true);
    expect(fell.mock.calls).toEqual([[w, 3, 4, me, false]]);
    expect(w).toMatchObject({ state: "fly", hurt: false, bruises: 0, floored: NOW, foe: me });
    expect(nick).not.toHaveBeenCalled();
    expect(crime).toHaveBeenCalledTimes(1);
  }
});

test("twice within 45 seconds only an ambulance helps, and so it does when the blow was that bad", () => {
  const { town, me, person } = start();
  const fell = vi.spyOn(town, "runDown").mockReturnValue(true);
  for (const [ago, hurts, needs] of [
    [44.9, false, true],
    [45, false, false],
    [45.1, false, false],
    [44.9, true, true],
    [60, true, true],
  ] as const) {
    const w = person("walker", 0, { floored: NOW - ago });
    town.punch(w, 100, 3, 0, me, hurts);
    expect(fell).toHaveBeenLastCalledWith(w, 3, 0, me, needs);
    expect(w.floored).toBe(NOW);
  }
});

test("who is on the ground already feels nothing of it", () => {
  const { town, me, person, nick, crime } = start();
  const fell = vi.spyOn(town, "runDown");
  for (const state of DOWN) {
    const w = person("walker", 0, { state, bruises: 60, struck: 1, floored: 2 });
    expect(town.punch(w, 200, 3, 0, me, true)).toBe(false);
    expect(w).toMatchObject({ state, bruises: 60, struck: 1, floored: 2, foe: null });
  }
  expect([fell, nick, crime].map((spy) => spy.mock.calls)).toEqual([[], [], []]);
});

// --- Somebody hits back ---

test("somebody hits back with what they have, the way they look", () => {
  for (const way of TURNS) {
    for (const [tool, hurts, push] of [
      ["fists", 5, 2],
      ["cane", 3, 1.5],
      ["bat", 13, 2.6],
      ["knife", 9, 1],
    ] as const) {
      const { town, flow, bang, crack, fighter, player } = start();
      const shoots = vi.spyOn(town, "shootsAt");
      const { guest, mugged } = player(ahead(way, 1));
      flow.people.onBlow?.(fighter(tool, way), guest);
      const speed = close(Math.cos(way) * push, Math.sin(way) * push);
      expect(mugged.mock.calls).toEqual([[hurts, ...speed, "street"]]);
      expect([shoots, bang, crack].map((spy) => spy.mock.calls)).toEqual([[], [], []]);
    }
  }
});

test("a driver who got out goes for your car: what each of them does to it, and never more than 70", () => {
  for (const [tool, much, looks] of [
    ["fists", 1.5, "shout"],
    ["cane", 1.5, "shout"],
    ["knife", 1, "shout"],
    ["bat", 6, "glass"],
  ] as const) {
    for (const [had, has] of [
      [10, 10 + much],
      [69.5, 70],
      [70, 70],
      [80, 80],
    ] as const) {
      const { flow, flash, fighter, player, make } = start();
      const [way] = TURNS as [number];
      const car = make("merrow", ahead(way, 3), way, { damage: had });
      const { guest, mugged } = player(car, {}, { sitsIn: car });
      flow.people.onBlow?.(fighter(tool), guest);
      expect(car.damage).toBe(has);
      expect(car.flat === true).toBe(tool === "knife");
      // On the side of the car where they stand, also when it does nothing more to it.
      const side = ahead(way, 3 - car.long / 2);
      expect(flash.mock.calls).toEqual([[looks, ...close(side.x, side.y)]]);
      expect(mugged).not.toHaveBeenCalled();
    }
  }
});

test("a knife does not go into the tracks of a tank", () => {
  const { flow, fighter, player, make } = start();
  const tank = make("army-tank", ahead(0, 4));
  flow.people.onBlow?.(fighter("knife"), player(tank, {}, { sitsIn: tank }).guest);
  expect([tank.damage, tank.flat === true]).toEqual([1, false]);
});

test("with a gun they shoot at who sits in a car", () => {
  for (const [tool, aims] of [["pistol", 0.55] as const, ["shotgun", 0.6] as const]) {
    const { town, flow, flash, fighter, player, make } = start();
    const shoots = vi.spyOn(town, "shootsAt").mockImplementation(() => {});
    const car = make("merrow", ahead(0.6, 5));
    const { guest, mugged } = player(car, {}, { sitsIn: car });
    flow.people.onBlow?.(fighter(tool as Tool, 0.6, { low: 2 }), guest);
    expect(shoots.mock.calls).toEqual([[{ x: HERE.x, y: HERE.y, h: 2 }, guest, aims, "street"]]);
    expect([car.damage, flash.mock.calls, mugged.mock.calls]).toEqual([0, [], []]);
  }
});

// --- Pushed aside ---

test("the arm of a digger pushes a car aside: the lighter it is the more, up to a point", () => {
  for (const [mass, push] of [
    [3000, 0.5],
    [1500 / 0.79, 0.79],
    [1500, 0.8],
  ] as const) {
    const { town, me, make } = start();
    const car = make("merrow", HERE, 0.6, { mass, vx: 1, vy: 2, spin: 0.25, damage: 10 });
    town.shove(car, 3, -4, me);
    const [vx, vy, spin, damage] = close(
      1 + 3 * push,
      2 - 4 * push,
      0.25 + push * 2,
      10 + 14 * push,
    );
    expect(car).toMatchObject({ vx, vy, spin, damage, by: me });
    car.damage = 97;
    town.shove(car, 0, 0, null);
    expect([car.damage, car.by]).toEqual([100, null]);
  }
});

// --- Round what is in the way ---

const parkedCar = (at: { x: number; y: number }, way: number): Kerb =>
  ({ what: "car", ...at, dx: Math.cos(way), dy: Math.sin(way), h: 0 }) as unknown as Kerb;
/** So far away that all of it together is this much along the two sides of the map. */
const along = (way: number, much: number) =>
  much / (Math.abs(Math.cos(way)) + Math.abs(Math.sin(way)));

test("they ask for the way round with what stands round who they are after, and not round their car", () => {
  const { town, flow, near, person, player, make } = start();
  const spot = { x: 1, y: 2 };
  const asks = vi.spyOn(town, "wayRound").mockReturnValue(spot);
  const w = person("walker", 0, { foe: player(ahead(0, 9)).guest });
  const [to, car] = [ahead(0, 9), make("merrow", ahead(0, 9))];
  expect(flow.people.detour?.(w, to, car)).toBe(spot);
  expect(asks.mock.calls).toEqual([[w, to, near, car]]);
  w.foe = null;
  flow.people.detour?.(w, to, null);
  expect(asks).toHaveBeenLastCalledWith(w, to, null, null);
});

test("a car in between: to the corner of it, and straight on when there is none or nobody knows", () => {
  for (const way of TURNS) {
    const { town, near, person, make } = start();
    const [w, to] = [person(), ahead(way, 20)];
    const around = near as never;
    expect(town.wayRound(w, to, around)).toBeNull();
    const car = make("merrow", ahead(way, 8), way + 1.1);
    const by = town.wayRound(w, to, around);
    expect(by).toEqual(detour(w, to, [car], 0.35));
    const corner = Math.hypot(car.long / 2 + 0.4, car.wide / 2 + 0.4);
    expect(Math.hypot((by?.x ?? 0) - car.x, (by?.y ?? 0) - car.y)).toBeCloseTo(corner, 6);
    expect(town.wayRound(w, to, around, car)).toBeNull();
    expect(town.wayRound(w, to, null)).toBeNull();
    // The second one counts too, behind one that does not.
    const second = make("merrow", ahead(way, 14), way + 1.1);
    expect(town.wayRound(w, to, around, car)).toEqual(detour(w, to, [second], 0.35));
  }
});

test("only cars at their own height, and not further than 24 metres along the map", () => {
  for (const way of TURNS) {
    const { town, near, person, make } = start();
    const [w, to] = [person("walker", 0, { low: 5 }), ahead(way, 45)];
    const around = near as never;
    const car = make("merrow", ahead(way, 8), way + 1.1);
    for (const [h, counts] of [
      [5.95, true],
      [6, false],
      [6.05, false],
      [6.2, false],
      [4.05, true],
      [3.95, false],
    ] as const) {
      car.h = h;
      expect(town.wayRound(w, to, around) !== null).toBe(counts);
    }
    car.h = 5;
    for (const [much, counts] of [
      [23.9, true],
      [24.1, false],
      [30, false],
    ] as const) {
      Object.assign(car, ahead(way, along(way, much)));
      expect(town.wayRound(w, to, around) !== null).toBe(counts);
    }
  }
});

test("a trailer is in the way as well, also of a car that is too far to look at", () => {
  for (const way of TURNS) {
    const { town, near, person, make } = start();
    const [w, to] = [person(), ahead(way, 45)];
    const behind = box(ahead(way, 8), way + 1.1, 6, 2.4);
    const car = make("merrow", ahead(way, 8, 40), way);
    car.trailer = behind as Loose["trailer"];
    expect(town.wayRound(w, to, near as never)).toEqual(detour(w, to, [behind], 0.35));
    Object.assign(behind, ahead(way, along(way, 24.1)));
    expect(town.wayRound(w, to, near as never)).toBeNull();
    // The car itself still counts when its trailer does not.
    Object.assign(car, ahead(way, 8));
    expect(town.wayRound(w, to, near as never)).toEqual(detour(w, to, [car], 0.35));
  }
});

test("a parked car counts too, and nothing else on the pavement does", () => {
  for (const way of TURNS) {
    const { town, near, person, make } = start();
    const merrow = vehicleOf("merrow");
    vi.spyOn(town.stands, "vehicleAt").mockReturnValue(merrow);
    const [w, to] = [person(), ahead(way, 45)];
    const around = near as never;
    const [car, far] = [
      parkedCar(ahead(way, 8), way + 1.1),
      parkedCar(ahead(way, along(way, 24.1)), way + 1.1),
    ];
    near.kerbs.push({ ...car, what: "lamp" } as unknown as Kerb, far);
    expect(town.wayRound(w, to, around)).toBeNull();
    near.kerbs.push(car);
    const parked = boxOfKerb(car, merrow);
    expect(town.wayRound(w, to, around)).toEqual(detour(w, to, [parked], 0.35));
    const loose = make("merrow", ahead(way, 12.5, 1), way + 0.4);
    const both = town.wayRound(w, to, around);
    expect(both).toEqual(detour(w, to, [loose, parked], 0.35));
    Object.assign(far, ahead(way, along(way, 23.9)));
    const all = [loose, boxOfKerb(far, merrow), parked];
    expect(town.wayRound(w, to, around)).toEqual(detour(w, to, all, 0.35));
  }
});

test("nobody goes to a corner in a wall", () => {
  for (const way of TURNS) {
    const { town, near, person, make } = start();
    const [w, to] = [person("walker", 0, { low: 2 }), ahead(way, 20)];
    make("merrow", ahead(way, 8), way + 1.1, { h: 2 });
    const corner = town.wayRound(w, to, near as never);
    if (!corner) throw new Error("Nothing in the way");
    const wall = box(corner, 0, 0.01, 0.01);
    near.wallsAt.mockReturnValue([box(ahead(way, 60), 0, 1, 1), wall]);
    // Half of that wall, and most of how wide somebody is: 28 centimetres.
    for (const [gap, free] of [
      [0.29, true],
      [0.28, false],
    ] as const) {
      wall.x = corner.x + gap;
      const by = town.wayRound(w, to, near as never);
      expect(by).not.toBeNull();
      expect(Math.hypot((by?.x ?? 0) - corner.x, (by?.y ?? 0) - corner.y) < 0.01).toBe(free);
    }
    expect(near.wallsAt).toHaveBeenLastCalledWith(2);
  }
});

test("out of a wall, a parked car and a loose one, one after the other", () => {
  for (const way of TURNS) {
    const { town, flow, near, person, player, make } = start();
    const w = person("walker", 0, { foe: player(ahead(way, 9)).guest, low: 2 });
    const merrow = vehicleOf("merrow");
    vi.spyOn(town.stands, "vehicleAt").mockReturnValue(merrow);
    const wall = box(ahead(way, 0.4, 0.3), way, 3, 1);
    const kerb = parkedCar(ahead(way, -2, -0.6), way + 0.3);
    const car = make("merrow", ahead(way, 2.2, -1.2), way - 0.2, { h: 2 });
    near.wallsAt.mockReturnValue([box(ahead(way, 60), 0, 1, 1), wall]);
    const lamp = { ...kerb, what: "lamp", ...HERE } as unknown as Kerb;
    near.kerbs.push(lamp, parkedCar(ahead(way, 50), way), kerb);
    const steps: [number, number][] = [];
    let at: [number, number] = [HERE.x, HERE.y];
    for (const b of [wall, boxOfKerb(kerb, merrow), car]) {
      at = pushOut(b, ...at, 0.35);
      steps.push(at);
    }
    // Each of them moves them once more, or this says nothing about it.
    expect(new Set([`${HERE.x} ${HERE.y}`, ...steps.map((s) => s.join(" "))]).size).toBe(4);
    flow.people.keepOut?.(w);
    expect([w.x, w.y]).toEqual(close(...at));
    expect(near.wallsAt).toHaveBeenLastCalledWith(2);
  }
});

test("out of a loose car only at their own height, and nobody moves who is after nobody", () => {
  const { flow, person, player, make } = start();
  const foe = player(ahead(0, 9)).guest;
  const w = person("walker", 0, { low: 5, foe });
  const car = make("merrow", ahead(0.6, 0.3), 0.6);
  for (const [h, moves] of [
    [5.95, true],
    [6, false],
    [6.05, false],
    [6.2, false],
    [4.05, true],
    [3.95, false],
  ] as const) {
    Object.assign(w, HERE);
    car.h = h;
    flow.people.keepOut?.(w);
    expect(w.x !== HERE.x).toBe(moves);
  }
  car.h = 5;
  Object.assign(w, HERE, { foe: null });
  flow.people.keepOut?.(w);
  expect([w.x, w.y]).toEqual([HERE.x, HERE.y]);
});

test("a parked car is looked at when its middle is within nine metres along the map", () => {
  // Longer than any there is, or its end would never be that far from its middle.
  const long = { ...vehicleOf("merrow"), long: 30 } as Vehicle;
  for (const way of TURNS) {
    const { town, flow, near, person, player } = start();
    vi.spyOn(town.stands, "vehicleAt").mockReturnValue(long);
    const w = person("walker", 0, { foe: player(ahead(way, 9)).guest });
    for (const [much, moves] of [
      [8.95, true],
      [9.05, false],
      [11, false],
    ] as const) {
      Object.assign(w, HERE);
      near.kerbs.length = 0;
      near.kerbs.push(parkedCar(ahead(way, along(way, much)), way));
      flow.people.keepOut?.(w);
      expect(w.x !== HERE.x).toBe(moves);
    }
  }
});

test("nobody asks on which floor a parked car stands, and that stays so", () => {
  const { town, flow, near, person, player } = start();
  vi.spyOn(town.stands, "vehicleAt").mockReturnValue(vehicleOf("merrow"));
  const w = person("walker", 0, { foe: player(ahead(0.6, 9)).guest });
  near.kerbs.push(Object.assign(parkedCar(ahead(0.6, 8), 1.7), { h: 6 }));
  expect(town.wayRound(w, ahead(0.6, 20), near as never)).not.toBeNull();
  near.kerbs.push(Object.assign(parkedCar(ahead(0.6, 0.3), 0.6), { h: 6 }));
  flow.people.keepOut?.(w);
  expect(w.x).not.toBe(HERE.x);
});

test("exactly 24 metres is too far to walk round, and exactly nine is close enough to be pushed out", () => {
  const { town, flow, near, person, player, make } = start();
  // Whole numbers, or it is never exactly that.
  const at = { x: 1000, y: 1000 };
  const w = person("walker", 0, { ...at, foe: player(at).guest });
  const car = make("merrow", { x: 1024, y: 1000 });
  expect(town.wayRound(w, { x: 1045, y: 1000 }, near as never)).toBeNull();
  car.x = 1023.9;
  expect(town.wayRound(w, { x: 1045, y: 1000 }, near as never)).not.toBeNull();
  const long = { ...vehicleOf("merrow"), long: 30 } as Vehicle;
  vi.spyOn(town.stands, "vehicleAt").mockReturnValue(long);
  near.kerbs.push(parkedCar({ x: 1009, y: 1000 }, 0));
  flow.people.keepOut?.(w);
  expect([w.x, w.y]).not.toEqual([1000, 1000]);
});
