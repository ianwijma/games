/**
 * Who plays here, on the town alone: who is closest by, who sits in which car and whether one more fits, and what somebody earns for what
 * they did or loses when they fall. The players are made by hand, always more than one, so it shows who of them it is about. Everything
 * stands right before or right behind the point where it begins to count. On a guest's page: `room/townpage.test.ts`.
 */
import { expect, test, vi } from "vitest";
import { seatsIn, vehicleOf } from "../../drive/vehicles";
import { makeCity } from "../../map/generate";
import { defaults } from "../../map/settings";
import type { Body } from "../../traffic/body";
import { TANK } from "../army";
import type { Hit } from "../combo";
import type { Drop } from "../drop";
import type { Garage } from "../garage";
import type { Guest } from "../guest";
import type { Loose } from "../loose";
import type { Nearby } from "../nearby";
import { CLOSE } from "../nearby/close";
import { PLAIN, testSpot } from "../testspot";
import { sameStreet } from "../teststreet";
import { PLAIN as STANDARD, type Tune } from "../tuning";

vi.setConfig({ testTimeout: 60_000 });
const city = makeCity({ ...defaults(), ...PLAIN });
const HERE = testSpot(city);
const NOW = 50;
/** Where something happens. Never where somebody stands. */
const [X, Y] = [HERE.x + 3, HERE.y + 4];
const street = sameStreet(city, HERE);

/** The first call of each of these came after that of the one before it. */
function inOrder(...spies: { mock: { invocationCallOrder: number[] } }[]) {
  const order = spies.map(({ mock }) => mock.invocationCallOrder[0] ?? Number.NaN);
  expect(order).toEqual([...order].sort((a, b) => a - b));
  expect(order).not.toContain(Number.NaN);
}

/** The town with nobody in it, and it only writes down what it shows. */
function start() {
  const { town, police, flow } = street();
  // Nobody looked round for an explosion yet.
  Object.assign(town, { now: NOW, friendlyFire: true, garage: null, shared: null, far: null });
  town.guests.length = 0;
  town.known.clear();
  const show = vi.spyOn(town, "show").mockImplementation(() => {});
  /** Somebody who plays, so many metres from the spot. */
  const player = (dx = 0, dy = 0, more: object = {}, body: object = {}) => {
    const at = { x: HERE.x + dx, y: HERE.y + dy };
    const spies = { earned: vi.fn(), gains: vi.fn(), kills: vi.fn() };
    const hero = { ...at, h: 0, car: null, rides: null, ...body };
    const guest = {
      ...{ hero, near: {}, shop: 0, away: false, focus: () => at, holds: () => false },
      ...{ ...spies, ...more },
    } as unknown as Guest;
    town.guests.push(guest);
    return { guest, hero: guest.hero, ...spies };
  };
  /** A loose car with nobody in it. */
  const make = (name = "merrow", more: Partial<Loose> = {}): Loose =>
    Object.assign(town.free(vehicleOf(name), [200, 60, 50], 0.5, X, Y, 0), more);
  return { town, police, flow, show, player, make };
}

// --- Who is close by ---

test("whoever looks at a spot from the closest by, the first of two that are as far, and how far that is", () => {
  const { town, player } = start();
  expect(town.closest(HERE.x, HERE.y)).toBe(null);
  const far = player(9, 12);
  expect(town.closest(HERE.x, HERE.y)).toEqual({ guest: far.guest, far: expect.closeTo(15, 6) });
  const first = player(-3, 4);
  player(4, -3);
  player(30, 0);
  const best = town.closest(HERE.x, HERE.y);
  expect(best?.guest).toBe(first.guest);
  expect(best?.far).toBeCloseTo(5, 6);
  // It goes by where they look, and not by where they stand.
  const crane = player(500, 500, { focus: () => ({ x: HERE.x + 1, y: HERE.y }) });
  expect(town.closest(HERE.x, HERE.y)?.guest).toBe(crane.guest);
});

test("what stands round a spot is what stands round whoever is closest, also for the police", () => {
  const { town, player } = start();
  expect([town.nearTo(X, Y), town.around(X, Y)]).toEqual([null, null]);
  player(40, 0, { near: { name: "far" } });
  const near = { name: "close" };
  player(1, 0, { near });
  expect([town.nearTo(X, Y), town.around(X, Y)].map((n) => n === (near as unknown))).toEqual([
    true,
    true,
  ]);
  const other = { x: X, y: Y } as Nearby;
  const { guest } = player(2, 0, { near: other });
  const closest = vi.spyOn(town, "closest").mockReturnValue({ guest, far: 9 });
  expect([town.nearTo(X, Y), town.roundOf(X, Y, 1)]).toEqual([other, other]);
  expect(closest.mock.calls).toEqual([
    [X, Y],
    [X, Y],
  ]);
  const asked = vi.spyOn(town, "nearTo").mockReturnValue(near as unknown as Nearby);
  expect(town.around(X, Y)).toBe(near);
  expect(asked.mock.calls).toEqual([[X, Y]]);
});

test("round an explosion that reaches further than they see, somebody else looks", () => {
  const { town, player } = start();
  expect(town.roundOf(0, 0, 1)).toBe(null);
  const near = { x: 18, y: -24 } as Nearby;
  // Where they look is not where that was made.
  player(0, 0, { near });
  // It is 30 metres from there.
  expect(town.roundOf(0, 0, CLOSE - 30.5)).toBe(near);
  const far = town.roundOf(0, 0, CLOSE - 30);
  expect(far).not.toBe(near);
  expect(far).toMatchObject({ x: 0, y: 0 });
  // One for all of them, that goes along to where it is.
  const watch = vi.spyOn(town.stands, "watch");
  const next = town.roundOf(HERE.x, HERE.y, 5);
  expect(next).toBe(far);
  expect(next).toMatchObject(HERE);
  expect(watch).not.toHaveBeenCalled();
});

// --- Which car it is ---

test("a loose car by what it was, by its number and by its name", () => {
  const { town, make } = start();
  const [one, two] = [make("merrow", { from: "b:7" }), make("merrow", { from: "" })];
  const body = { id: 3 } as Body;
  const asked = vi.spyOn(town, "refOf").mockReturnValue("b:7");
  expect(town.looseFrom(body)).toBe(null);
  town.known.set("b:7", two);
  expect(town.looseFrom(body)).toBe(two);
  expect(asked.mock.calls).toEqual([[body], [body]]);
  expect([town.numbered(one.id), town.numbered(two.id)]).toEqual([one, two]);
  expect(town.numbered(two.id)).toBe(two);
  expect(town.numbered(-5)).toBe(null);
  expect([town.cameFrom(one, "b:7"), town.cameFrom(two, "b:7")]).toEqual([true, false]);
});

test("who drives a car, who sits beside them, and who only plays", () => {
  const { town, player, make } = start();
  const [car, other, empty] = [make(), make(), make()];
  player();
  player(1, 0, {}, { rides: car });
  const driver = player(2, 0, {}, { car });
  player(3, 0, {}, { car: other });
  expect(town.driverOf(car)).toBe(driver.guest);
  expect([town.driverOf(empty), town.driverOf(other)?.hero.car]).toEqual([null, other]);
  expect([car, other, empty].map((c) => town.hasPassenger(c))).toEqual([true, false, false]);
  expect([car, empty].map((c) => town.tellsWhere(c))).toEqual([true, false]);
  const asked = vi.spyOn(town, "driverOf").mockReturnValue(null);
  expect(town.tellsWhere(car)).toBe(false);
  expect(asked.mock.calls).toEqual([[car]]);
});

test("one more fits until every seat is taken, the wheel counted too", () => {
  const { town, player, make } = start();
  const [car, other] = [make(), make()];
  const seats = seatsIn(car.vehicle);
  expect(seats).toBeGreaterThan(2);
  player(0, 0, {}, { car });
  // These sit somewhere else.
  player(0, 0, {}, { car: other });
  player(0, 0, {}, { rides: other });
  player();
  for (let taken = 1; taken < seats; taken++) {
    expect(town.hasSeat(car)).toBe(true);
    player(0, 0, {}, { rides: car });
  }
  expect([town.hasSeat(car), town.hasSeat(other)]).toEqual([false, true]);
});

test("nobody gets in with the police, but a tank has a hatch, and a car of the job is locked", () => {
  const { town, police, make } = start();
  const [car, tank] = [make(), make(TANK)];
  expect([town.hasSeat(car), town.hasSeat(tank)]).toEqual([true, true]);
  const has = vi.spyOn(police, "has").mockReturnValue(true);
  expect([town.hasSeat(car), town.hasSeat(tank)]).toEqual([false, true]);
  expect(has.mock.calls).toEqual([[car], [tank]]);
  has.mockReturnValue(false);
  const job = vi.spyOn(town.systems.jobs, "has").mockReturnValue(true);
  expect([town.hasSeat(car), town.hasSeat(tank)]).toEqual([false, false]);
  has.mockReturnValue(true);
  expect(town.hasSeat(tank)).toBe(false);
  has.mockReturnValue(false);
  job.mockReturnValue(false);
  const locked = vi.spyOn(town.systems.jobs, "locked", "get").mockReturnValue(car.id);
  expect([town.hasSeat(car), town.hasSeat(tank)]).toEqual([false, true]);
  // No car is locked: then number 0 is not one of them, and number 1 is.
  car.id = 0;
  locked.mockReturnValue(0);
  expect(town.hasSeat(car)).toBe(true);
  car.id = 1;
  locked.mockReturnValue(1);
  expect(town.hasSeat(car)).toBe(false);
});

test("others sit in it: somebody does, and not this one", () => {
  const { town, player, make } = start();
  const [car, other] = [make(), make()];
  const me = player();
  expect(town.holdsOthers(car, me.guest)).toBe(false);
  const bob = player(1, 0, {}, { car });
  player(2, 0, {}, { car: other });
  expect(town.holdsOthers(car, me.guest)).toBe(true);
  expect(town.holdsOthers(car, bob.guest)).toBe(false);
  me.hero.rides = car;
  expect(town.holdsOthers(car, me.guest)).toBe(false);
  expect(town.holdsOthers(car, bob.guest)).toBe(false);
});

test("a car with others in it is spared, as long as what they do to each other does not count", () => {
  const { town, player, make } = start();
  const [me, car] = [player().guest, make()];
  const holds = vi.spyOn(town, "holdsOthers").mockReturnValue(true);
  const spares = (friendlyFire: boolean, by: Guest | null, others: boolean) => {
    town.friendlyFire = friendlyFire;
    holds.mockReturnValue(others);
    return town.spares(car, by);
  };
  expect(spares(false, me, true)).toBe(true);
  expect(holds.mock.calls).toEqual([[car, me]]);
  expect(spares(true, me, true)).toBe(false);
  expect(spares(false, null, true)).toBe(false);
  expect(spares(false, me, false)).toBe(false);
});

test("they sit down beside who drives, and everybody gets out of a car that is gone, but not of another one", () => {
  const { town, player, make } = start();
  const [car, other] = [make(), make()];
  const [one, two, three, four] = [player(), player(), player(), player()];
  town.rideAlong(one.guest, car);
  expect(town.guests.map((g) => g.hero.rides)).toEqual([car, null, null, null]);
  town.rideAlong(two.guest, other);
  town.rideAlong(three.guest, car);
  four.hero.car = car;
  town.putOut(car);
  expect(town.guests.map((g) => g.hero.rides)).toEqual([null, other, null, null]);
  expect(four.hero.car).toBe(car);
});

test("a car hangs on a hook, or somebody buys it", () => {
  const { town, player, make } = start();
  const car = make();
  const bought = vi.spyOn(town.systems.dealers, "holds").mockReturnValue(false);
  player();
  expect(town.isHeld(car)).toBe(false);
  bought.mockReturnValue(true);
  expect(town.isHeld(car)).toBe(true);
  expect(bought.mock.calls).toEqual([[car], [car]]);
  bought.mockReturnValue(false);
  const holds = vi.fn(() => true);
  player(0, 0, { holds });
  expect(town.isHeld(car)).toBe(true);
  expect(holds.mock.calls).toEqual([[car]]);
});

// --- Money ---

test("money goes to who did it, to the cent, and flies up there", () => {
  const { town, player, show } = start();
  const [ann, bob] = [player(), player()];
  town.earn(bob.guest, 300.4, X, Y);
  expect(bob.earned.mock.calls).toEqual([[300.4, false]]);
  expect(show.mock.calls).toEqual([[{ kind: "money", x: X, y: Y, h: 0, size: 300.4 }]]);
  inOrder(bob.earned, show);
  town.earn(bob.guest, 7, X, Y, true);
  expect(bob.earned).toHaveBeenLastCalledWith(7, true);
  // Nobody knows who of the two it was.
  town.earn(null, 7, X, Y);
  expect([ann.earned.mock.calls.length, bob.earned.mock.calls.length]).toEqual([0, 2]);
  expect(show).toHaveBeenCalledTimes(2);
});

test("when there is only one it was them, and with nobody it is nobody's", () => {
  const { town, player, show } = start();
  town.earn(null, 5, X, Y);
  expect(show).not.toHaveBeenCalled();
  const ann = player();
  town.earn(null, 5, X, Y);
  expect(ann.earned.mock.calls).toEqual([[5, false]]);
});

test("an officer earns nothing, and neither does who lies there", () => {
  for (const more of [{ police: true }, { helpless: true }]) {
    const { town, player, show } = start();
    const { guest, earned, kills, gains } = player(0, 0, more);
    const pays = vi.spyOn(town.combos, "pays");
    for (const who of [guest, null]) {
      town.earn(who, 5, X, Y);
      town.harms(who, { what: "person", much: 25, who: "walker" }, X, Y);
    }
    for (const spy of [earned, show, kills, gains, pays]) expect(spy).not.toHaveBeenCalled();
  }
});

test("what only counts for who keeps count of all of them does nothing here", () => {
  const { town, player, show } = start();
  const { guest, earned } = player();
  const before = JSON.stringify([town.wallet, town.garage, town.systems.finds.bags]);
  town.pay(5);
  town.lose(5);
  town.ends("car");
  town.systems.finds.rob("bob");
  town.systems.banks.deposit();
  town.spends(5);
  town.deals(1, { what: "buy", stock: 2 });
  expect(town.betters("cars", 1)).toBe(false);
  expect([show.mock.calls, earned.mock.calls, town.guests]).toEqual([[], [], [guest]]);
  expect(JSON.stringify([town.wallet, town.garage, town.systems.finds.bags])).toBe(before);
});

test("what they had falls there in a bag, with whose it is, and on a train it ends up on the pavement", () => {
  const { town, player } = start();
  const drop = vi.spyOn(town.systems.finds, "drop").mockImplementation(() => {});
  const pavement = vi.spyOn(town.ground, "pavement").mockReturnValue({ x: 1, y: 2 });
  player();
  const falls = (more: object, much = 300.4) => {
    drop.mockClear();
    const { guest } = player(0, 0, { id: "bob", ...more }, { h: 6 });
    town.systems.finds.leaveBag(guest, much, X, Y, true);
    return { guest, calls: drop.mock.calls };
  };
  for (const [more, at] of [
    [
      { away: false, shop: 0 },
      { x: X, y: Y, h: 6 },
    ],
    [
      { away: false, shop: 1 },
      { x: X, y: Y, h: 6 },
    ],
    [
      { away: true, shop: 1 },
      { x: X, y: Y, h: 6 },
    ],
    [
      { away: true, shop: 0 },
      { x: 1, y: 2, h: 0 },
    ],
  ] as const) {
    pavement.mockClear();
    const { guest, calls } = falls(more);
    const own = { much: 300.4, shop: more.shop, of: guest, whose: "bob" };
    expect(calls).toEqual([["cash", at, own]]);
    expect(calls[0]?.[2]?.of).toBe(guest);
    if (at.h === 0) expect(pavement.mock.calls).toEqual([[X, Y]]);
  }
  expect([0, -5, 0.5, 1].map((much) => falls({}, much).calls.length)).toEqual([0, 0, 1, 1]);
});

test("a bag is picked up by its number, and the first who plays here sees which are theirs", () => {
  const { town, player } = start();
  const grab = vi.spyOn(town.systems.finds, "grab").mockReturnValue(true);
  const marks = [{ id: 4, x: 1, y: 2, much: 3, mine: true }];
  const bags = vi.spyOn(town.systems.finds, "bagsFor").mockReturnValue(marks);
  expect(town.systems.finds.marks).toBe(marks);
  const [ann, bob] = [player().guest, player().guest];
  expect(town.systems.finds.marks).toBe(marks);
  expect(bags.mock.calls).toEqual([[undefined], [ann]]);
  expect(bags.mock.calls[1]?.[0]).toBe(ann);
  town.systems.finds.picksUp(bob, { id: 4 } as Drop);
  expect(grab.mock.calls).toEqual([[bob, 4]]);
  expect(grab.mock.calls[0]?.[0]).toBe(bob);
});

test("what was built into a car goes by its place in the garage, and any other car has nothing", () => {
  const { town, make } = start();
  const tuned = (nitro: number): Tune => ({ ...STANDARD, nitro });
  const cars = ["own:0", "own:1", "own:2", "c:1"].map((from) => make("merrow", { from }));
  const tunes = () => cars.map((c) => town.tuneOf(c));
  expect(tunes()).toEqual([STANDARD, STANDARD, STANDARD, STANDARD]);
  const own = { name: "mulligan", colour: [1, 2, 3], stands: "out" };
  const places = [{ ...own, tune: tuned(1) }, { ...own, tune: tuned(2) }, null];
  town.garage = { places: places as unknown as Garage, day: true };
  expect(tunes()).toEqual([tuned(1), tuned(2), STANDARD, STANDARD]);
});

// --- What damage pays ---

/** What the combo makes of it is a number that nothing else here is. */
function pays(much = 40) {
  const all = start();
  const gain = { much, times: 1.5, left: 4, bored: false };
  const combo = vi.spyOn(all.town.combos, "pays").mockReturnValue(gain);
  const area = { name: "Dockside", zone: "downtown", island: "Main" } as const;
  const where = vi.spyOn(all.flow.finder, "areaAt").mockReturnValue(area);
  const earn = vi.spyOn(all.town, "earn").mockImplementation(() => {});
  return { ...all, gain, combo, where, earn };
}
const BIN: Hit = { what: "small", much: 4 };
const WALKER: Hit = { what: "person", much: 25, who: "walker" };
const OFFICER: Hit = { what: "person", much: 25, who: "officer" };

test("all they did at once is one amount, for who did it, by where it was and how much the police want them", () => {
  const { town, player, gain, combo, where, earn } = pays();
  const ann = player();
  const bob = player(0, 0, { law: { heat: 3 } });
  // One that nobody falls of stands between them.
  const hits = [WALKER, BIN, OFFICER];
  town.harms(bob.guest, hits, X, Y);
  expect(where.mock.calls).toEqual([[X, Y]]);
  expect(combo.mock.calls).toEqual([[bob.guest, hits, NOW, 3, "Main Dockside"]]);
  expect(combo.mock.calls[0]?.[0]).toBe(bob.guest);
  expect(bob.kills.mock.calls).toEqual([["walker"], ["officer"]]);
  expect(earn.mock.calls).toEqual([[bob.guest, 40, X, Y]]);
  expect(earn.mock.calls[0]?.[0]).toBe(bob.guest);
  expect(bob.gains.mock.calls).toEqual([[gain, X, Y]]);
  inOrder(bob.kills, combo, earn, bob.gains);
  for (const spy of [ann.kills, ann.gains, ann.earned]) expect(spy).not.toHaveBeenCalled();
});

test("one thing is as good as a list of one, and somebody without a file or a street has none", () => {
  const { town, player, combo, where } = pays();
  player();
  const bob = player(0, 0, { gains: undefined, kills: undefined });
  where.mockReturnValue(null);
  town.harms(bob.guest, WALKER, X, Y);
  expect(combo.mock.calls).toEqual([[bob.guest, [WALKER], NOW, 0, ""]]);
});

test("nobody did it: then it was the only one who plays, and nobody of two", () => {
  const { town, player, combo, earn } = pays();
  town.harms(null, BIN, X, Y);
  expect(combo).not.toHaveBeenCalled();
  const ann = player();
  town.harms(null, BIN, X, Y);
  expect(earn.mock.calls).toEqual([[ann.guest, 40, X, Y]]);
  player();
  town.harms(null, BIN, X, Y);
  expect([combo.mock.calls.length, earn.mock.calls.length]).toEqual([1, 1]);
});

test("the team gets more for damage once they paid for that, and it shows what they really got", () => {
  const { town, player, gain, earn } = pays();
  const { guest, gains } = player();
  town.shared = { cars: 1, jobs: 3, damage: 2 };
  town.harms(guest, BIN, X, Y);
  expect(earn.mock.calls).toEqual([[guest, 48, X, Y]]);
  expect(gains.mock.calls).toEqual([[{ ...gain, much: 48 }, X, Y]]);
});

test("a dollar counts, and nothing at all is not shown: but who fell because of them still counts", () => {
  for (const [much, times] of [
    [1, 1],
    [0, 0],
  ] as const) {
    const { town, player, earn } = pays(much);
    const { guest, gains, kills } = player();
    town.harms(guest, WALKER, X, Y);
    expect([earn, gains, kills].map((spy) => spy.mock.calls.length)).toEqual([times, times, 1]);
  }
});

test("a jump pays from half a second on, there where their car came down", () => {
  const { town, player } = start();
  const harms = vi.spyOn(town, "harms").mockImplementation(() => {});
  player();
  const { guest } = player(7, 8);
  town.jumped(guest, 0.49);
  expect(harms).not.toHaveBeenCalled();
  town.jumped(guest, 0.5);
  town.jumped(guest, 1.6);
  expect(harms.mock.calls).toEqual([
    [guest, { what: "jump", much: 20 }, HERE.x + 7, HERE.y + 8],
    [guest, { what: "jump", much: 60 }, HERE.x + 7, HERE.y + 8],
  ]);
});
