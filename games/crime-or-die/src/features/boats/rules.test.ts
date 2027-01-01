/**
 * Loose boats, on the town alone: a wreck that goes down, one that lies still in the wind, who tied which one up, and one that sails and runs
 * into things. The sea is made by hand: see `play/town/testsea.ts`. How a boat moves by itself is in `drive/boat.test.ts` and `play/afloat.test.ts`:
 * here the same is done to a copy, and the town has to come to the same.
 */
import { expect, test, vi } from "vitest";
import {
  type Box,
  collide,
  HANDS_OFF,
  harm,
  inBox,
  ON_WATER,
  STEP,
  type Steering,
} from "../../drive/car";
import { drifts, LEE } from "../../drive/drift";
import { vehicleOf } from "../../drive/vehicles";
import { DRIVES } from "../../drive/vehicles/drives";
import { bank, boxOfRound, levelOf, rams, sail } from "../../play/afloat";
import type { Fire } from "../../play/effects";
import type { Kerb } from "../../play/kerb";
import type { Loose } from "../../play/loose";
import { boxOfKerb } from "../../play/nearby";
import { sinksFor, UNDER } from "../../play/sinking";
import { at, DIR, guest, type Raft, start } from "../../play/town/testsea";
import { BOATS, type Rounder } from "../../traffic/rounds";

vi.setConfig({ testTimeout: 60_000 });
const near6 = (n: number) => expect.closeTo(n, 6);
/** Somebody else, who had to do with a boat before. */
const OTHER = guest();
const TIED = { x: 0, y: 0, rope: 0 };
const moves = ({ x, y, dir, vx, vy, spin }: Box) => ({ x, y, dir, vx, vy, spin });
const copy = (c: Loose): Loose => ({ ...c, ...(c.float && { float: { ...c.float } }) });

// --- Going down ---

test("a wreck that is gone is taken away, with a splash where it was", () => {
  const { town, boat, log, listens } = start();
  listens(town, "flash");
  listens(town, "remove");
  const wreck = boat(20, 5, { damage: 100, fuse: -2, by: OTHER, moor: TIED });
  const step = STEP / sinksFor(wreck);
  wreck.sunk = 1 - step * 1.5;
  town.systems.boats.moored.set(OTHER, wreck);
  town.systems.boats.goesUnder(wreck);
  expect(log).toEqual([]);
  town.systems.boats.goesUnder(wreck);
  expect(log).toEqual([
    ["flash", "plunge", wreck.x, wreck.y],
    ["remove", wreck],
  ]);
  expect(wreck.doused).toBe(false);
  // Whose it was and how it was held, that is not asked here.
  expect([wreck.by, wreck.moor, town.systems.boats.moored.get(OTHER)]).toEqual([
    OTHER,
    TIED,
    wreck,
  ]);
});

test("the water puts its fire out once, and no other one", () => {
  const { town, boat } = start();
  const [wreck, next] = [boat(20, 5, { damage: 100, fuse: -2 }), boat(30, 5)];
  const burns = [next, wreck, wreck].map((car) => ({ car, left: 9 }) as Fire);
  const left = () => burns.map((f) => f.left);
  town.systems.fire.all.push(...burns);
  wreck.sunk = UNDER - (STEP / sinksFor(wreck)) * 1.5;
  town.systems.boats.goesUnder(wreck);
  expect([wreck.doused, left()]).toEqual([false, [9, 9, 9]]);
  town.systems.boats.goesUnder(wreck);
  expect([wreck.doused, left()]).toEqual([true, [9, 0, 0]]);
  // From there on nothing changes any more.
  Object.assign(wreck, { doused: false });
  for (const f of burns) f.left = 9;
  town.systems.boats.goesUnder(wreck);
  expect([wreck.doused, left()]).toEqual([false, [9, 9, 9]]);
});

// --- One that lies still ---

test("one that is tied up stays where it is, whatever comes by", () => {
  const { town, rafts, boat, sea } = start();
  sea.wind = [9, 4];
  const meets = vi.fn(() => 0);
  rafts.all.push({ meets } as unknown as Raft);
  const own = boat(50, 0, { moor: TIED, vx: 1, vy: 2, spin: 0.5, h: 7 });
  const next = boat(52, 1);
  const was = [own, next].map(moves);
  town.systems.boats.drifts(own);
  expect(moves(own)).toEqual({ ...was[0], vx: 0, vy: 0, spin: 0 });
  expect([own.h, moves(next), meets.mock.calls]).toEqual([7, was[1], []]);
});

test("without a rope it goes with the wind behind houses, and at anchor it stays close to that", () => {
  for (const moor of [undefined, null, { ...at(20, 0), rope: 25 }]) {
    const { town, boat, sea } = start();
    const windAt = vi.spyOn(sea, "windAt").mockReturnValue([7, -3]);
    const own = boat(50, 0, { vx: 1, h: 3, ...(moor !== undefined && { moor }) });
    const same = copy(own);
    drifts(same, [7, -3], STEP, moor ?? null);
    const { x, y } = own;
    town.systems.boats.drifts(own);
    expect(windAt.mock.calls).toEqual([[x, y, LEE]]);
    expect(moves(own)).toEqual(moves(same));
    expect(own.h).toBe(-1.1);
  }
});

test("then the shore, what sails its round and every raft push it, in that order", () => {
  const { town, flow, ground, rafts, boat, roundsAt } = start();
  const over = vi.spyOn(flow.decks, "over").mockReturnValue({} as never);
  // Half of it lies on land, and a tug comes from the other side.
  const own = boat(1, 0, { vx: -2 });
  roundsAt.mockReturnValue([round("tug", 8, 1)]);
  const seen: object[] = [];
  const meets = (n: number) => (b: Box) => {
    seen.push([n, moves(b)]);
    b.vx += n;
    return 0;
  };
  rafts.all.push(...([{ meets: meets(1) }, { meets: meets(2) }] as unknown as Raft[]));
  const same = copy(own);
  drifts(same, [0, 0], STEP, null);
  same.h = levelOf(same, flow.decks);
  expect(bank(ground.wet, same)).toBeGreaterThan(0);
  expect(rams(same, flow)).toBeGreaterThan(0);
  const [before, after] = [moves(same), { ...moves(same), vx: same.vx + 1 }];
  town.systems.boats.drifts(own);
  expect(seen).toEqual([
    [1, before],
    [2, after],
  ]);
  expect([own.vx, own.h]).toEqual([before.vx + 3, -3]);
  expect(over).toHaveBeenCalled();
});

/** A boat that goes its round, on its way to the shore. */
const round = (boat: string | null, a: number, b: number, v = 5) => {
  const { x, y } = at(a, b);
  const way = { dx: -Math.cos(DIR), dy: -Math.sin(DIR) };
  return { id: `${boat}:${a}`, x, y, ...way, v, dice: 0.5, tractor: null, boat } as Rounder;
};

test("other loose boats give way like two hulls do, and one that is tied up does not", () => {
  const tries = (a: number, b: number, more: Partial<Loose> = {}, name = "splashback") => {
    const { town, boat } = start();
    const own = boat(50, 0, { vx: 3 });
    // First one that is no boat, then the one that it is about, and then one that always counts.
    boat(52, 1, {}, "merrow");
    const o = boat(50 + a, b, more, name);
    // What is driven has somebody at the wheel who plays. That is no reason to stay where it is.
    vi.spyOn(town, "driverOf").mockImplementation((c) => (c === o && c.driven ? OTHER : null));
    const last = boat(47, -1.5);
    const [me, it, end] = [own, o, last].map(copy) as [Loose, Loose, Loose];
    drifts(me, [0, 0], STEP, null);
    const still = moves(it);
    const wall = { ...it, vx: 0, vy: 0, spin: 0, mass: 0 };
    const hit = collide(me, o.moor?.rope === 0 ? wall : it, ON_WATER);
    const alone = copy(own);
    drifts(alone, [0, 0], STEP, null);
    collide(alone, copy(last), ON_WATER);
    collide(me, end, ON_WATER);
    town.systems.boats.drifts(own);
    // Whether it counted: then both are where two hulls would be.
    const counts = JSON.stringify(moves(own)) === JSON.stringify(moves(me));
    if (!counts) expect(moves(own)).toEqual(moves(alone));
    expect(moves(o)).toEqual(counts && o.moor?.rope !== 0 ? moves(it) : still);
    expect(hit).toBeGreaterThanOrEqual(0);
    return counts;
  };
  expect(tries(3, 1)).toBe(true);
  expect(tries(3, 1, { moor: TIED })).toBe(true);
  // Bow to stern, so their speed counts. That of one that is tied up does not.
  const speed = { vx: 1, vy: -0.5, spin: 0.3 };
  expect([tries(6.6, 0.3, speed), tries(6.6, 0.3, { ...speed, moor: TIED })]).toEqual([true, true]);
  expect(tries(6.6, 0.3, { ...speed, driven: true })).toBe(true);
  expect(tries(3, 1, { moor: { ...TIED, rope: 5 } })).toBe(true);
  expect(tries(3, 1, { sunk: UNDER + 0.01 })).toBe(false);
  expect(tries(3, 1, { sunk: UNDER })).toBe(true);
  // Corner to corner two of seven metres touch up to 7.4 metres. They only count up to seven.
  expect([tries(6.6, 2), tries(6.8, 2)]).toEqual([true, false]);
  expect([tries(5.6, 1.9, {}, "bobber"), tries(5.75, 1.9, {}, "bobber")]).toEqual([true, false]);
});

test("one that hangs on a hook, and a wreck that goes down itself, push nobody", () => {
  const { town, boat } = start();
  const [own, held, next] = [boat(50, 0, { vx: 3 }), boat(52, 1), boat(52, -1)];
  vi.spyOn(town, "isHeld").mockImplementation((c) => c === held);
  const was = [held, next].map(moves);
  town.systems.boats.drifts(own);
  expect(moves(held)).toEqual(was[0]);
  expect(moves(next)).not.toEqual(was[1]);
  Object.assign(next, was[1]);
  Object.assign(own, at(50, 0), { sunk: UNDER + 0.01 });
  town.systems.boats.drifts(own);
  expect(moves(next)).toEqual(was[1]);
});

test("the boats that still lie at a pier are walls, when they are about as high", () => {
  const tries = (a: number, b: number, more: Partial<Kerb> = {}, taken = false) => {
    const { town, stands, boat, lays, kerbsNear } = start();
    const own = boat(50, 0, { vx: 3 });
    const parked = { what: "car", name: "splashback", h: 0 } as const;
    lays(52, 1, { what: "tree", name: "splashback", h: 0 });
    const k = lays(50 + a, b, { ...parked, ...more });
    if (taken) stands.taken.add(k.key);
    const last = lays(47, -1.5, parked);
    const [me, alone] = [copy(own), copy(own)];
    for (const c of [me, alone]) drifts(c, [0, 0], STEP, null);
    const { x, y } = me;
    const wall = (o: Kerb) => ({ ...boxOfKerb(o, stands.vehicleAt(o)), mass: 0 });
    collide(me, wall(k));
    for (const c of [me, alone]) collide(c, wall(last));
    town.systems.boats.drifts(own);
    expect(kerbsNear.mock.calls).toEqual([[x, y]]);
    const counts = JSON.stringify(moves(own)) === JSON.stringify(moves(me));
    if (!counts) expect(moves(own)).toEqual(moves(alone));
    return counts;
  };
  expect([tries(3, 1), tries(3, 1, {}, true)]).toEqual([true, false]);
  expect([0.39, 0.41, -2.59, -2.61].map((h) => tries(3, 1, { h }))).toEqual([
    ...[true, false, true, false],
  ]);
  expect([tries(6.6, 2), tries(6.8, 2)]).toEqual([true, false]);
  expect([tries(5.6, 1.9, { name: "bobber" }), tries(5.75, 1.9, { name: "bobber" })]).toEqual([
    ...[true, false],
  ]);
});

test("whoever ties a boat up has that one, and only who had it lets go of it", () => {
  const { town, boat } = start();
  const [first, second] = [boat(5, 5), boat(9, 9)];
  const [me, other] = [guest(), guest()];
  const anchor = { x: 1, y: 2, rope: 25 };
  town.moors(me, first, TIED);
  town.moors(other, second, anchor);
  expect([first.moor, second.moor]).toEqual([TIED, anchor]);
  expect([...town.systems.boats.moored]).toEqual([
    [me, first],
    [other, second],
  ]);
  // Somebody lets go of a boat that is not the last one they had.
  town.moors(me, second, null);
  expect([second.moor, [...town.systems.boats.moored.keys()]]).toEqual([null, [me, other]]);
  town.moors(me, first, null);
  expect([first.moor, [...town.systems.boats.moored.keys()]]).toEqual([null, [other]]);
  town.moors(other, first, anchor);
  expect([...town.systems.boats.moored]).toEqual([[other, first]]);
});

test("a second boat does not let go of the first, and one that two of them tied up is of both", () => {
  const { town, boat } = start();
  const [first, second] = [boat(5, 5), boat(9, 9)];
  const [me, other] = [guest(), guest()];
  town.moors(me, first, TIED);
  town.moors(other, first, TIED);
  expect([...town.systems.boats.moored]).toEqual([
    [me, first],
    [other, first],
  ]);
  town.moors(me, second, TIED);
  expect([first.moor, second.moor]).toEqual([TIED, TIED]);
  expect([...town.systems.boats.moored]).toEqual([
    [me, second],
    [other, first],
  ]);
});

test("a boat that slips is nobody's any more, and all others stay tied up", () => {
  const { town, boat } = start();
  const tied = { x: 1, y: 2, rope: 0 };
  const [own, next] = [boat(5, 5, { moor: tied }), boat(9, 9, { moor: tied })];
  const [a, b, c] = [guest(), guest(), guest()];
  for (const [who, car] of [
    [a, own],
    [b, next],
    [c, own],
  ] as const) {
    town.systems.boats.moored.set(who, car);
  }
  town.slips(own);
  expect([...town.systems.boats.moored]).toEqual([[b, next]]);
  expect([own.moor, next.moor]).toEqual([null, tied]);
  // One that is on nobody's list, because whoever tied it up has another one by now.
  const first = boat(12, 12, { moor: tied });
  town.slips(first);
  expect([first.moor, [...town.systems.boats.moored]]).toEqual([null, [[b, next]]]);
});

// --- One that sails ---

const GAS: Steering = { ...HANDS_OFF, gas: 1, turn: 0.4 };
const MASS = 1800;
/** A boat on open water with somebody at the wheel, and all that the town asks for while it sails one step. */
function sailing(more: Partial<Loose> = {}, name = "splashback") {
  const sea = start();
  const { town, boat, log, listens, ground, me } = sea;
  Object.assign(ground, { wet: () => true });
  const car = boat(300, 40, { vx: 4, vy: 1, mass: MASS, by: OTHER, ...more }, name);
  me.hero.car = car;
  const driver = guest();
  const driverOf = vi.spyOn(town, "driverOf").mockReturnValue(driver);
  listens(town.systems.rafts, "ploughs");
  for (const what of ["crash", "flash", "offRound"]) listens(town, what);
  listens(town.systems.ships, "bumped");
  listens(driver, "bumped");
  /** Runs into a raft that is so hard. */
  const hits = (...all: number[]) => {
    const meets = (n: number) => () => {
      log.push(["meets", n]);
      return n;
    };
    const rafts = all.map((n) => ({ meets: meets(n) }) as unknown as Raft);
    sea.rafts.all.splice(0, 9, ...rafts);
  };
  const waters = { ground, decks: sea.flow.decks, sea: sea.sea };
  return { ...sea, car, driver, driverOf, hits, waters };
}

test("one step on the water, as whoever steers it wants and with its nitro", () => {
  for (const [wish, boost] of [
    [GAS, null],
    [GAS, { pull: 2, top: 1.5 }],
    [HANDS_OFF, null],
    [{ ...HANDS_OFF }, undefined],
  ] as const) {
    const { town, car, driver, waters, log, sea } = sailing();
    sea.wind = [6, 9];
    const same = copy(car);
    // Only nobody's wish is that very one. Somebody who does nothing still holds the wheel.
    const manned = wish !== HANDS_OFF;
    sail(same, wish, { ...waters, manned, boost: boost ?? null });
    const floaters = vi.spyOn(town, "floaters");
    town.systems.boats.sails(car, wish, boost);
    // It looks round where it is now, and not where it was.
    expect(floaters.mock.calls).toEqual([[same.x, same.y]]);
    expect(moves(car)).toEqual(moves(same));
    expect([...town.systems.boats.sailed]).toEqual([car]);
    expect(log).toEqual([...(manned ? [["ploughs", car, driver]] : []), ["crash", car]]);
    expect([car.damage, driver.shake, car.by]).toEqual([0, 0, OTHER]);
  }
});

test("a rope does not stop one that sails, and stays on it", () => {
  const ends = [TIED, null].map((moor) => {
    const { town, car } = sailing({ moor });
    town.systems.boats.sails(car, GAS);
    expect(car.moor).toBe(moor);
    return moves(car);
  });
  expect(ends[0]).toEqual(ends[1]);
});

test("a wave takes a boat along only when somebody holds the wheel", () => {
  const ends = [HANDS_OFF, { ...HANDS_OFF }].map((wish) => {
    const { town, car, sea } = sailing();
    sea.wind = [6, 9];
    town.systems.boats.sails(car, wish);
    return moves(car);
  });
  expect(ends[0]).not.toEqual(ends[1]);
});

test("nobody at the wheel and a container ship break no pier. All others do that before they move", () => {
  const { town, car, driverOf, log } = sailing();
  const was = { x: car.x, y: car.y };
  vi.mocked(town.systems.rafts.ploughs).mockImplementation(() => {
    log.push(["ploughs", car.x, car.y]);
  });
  town.systems.boats.sails(car, GAS);
  expect(log).toEqual([
    ["ploughs", was.x, was.y],
    ["crash", car],
  ]);
  log.length = 0;
  driverOf.mockReturnValue(null);
  town.systems.boats.sails(car, GAS);
  expect(log).toEqual([["crash", car]]);
  const ship = sailing({}, "debtor");
  ship.town.systems.boats.sails(ship.car, GAS);
  expect(ship.log).toEqual([["crash", ship.car]]);
});

test("one that goes over backwards has a dent of fourteen, and whoever is in it shouts", () => {
  const tries = (loops: number[], damage = 0) => {
    const { town, car, log } = sailing({ damage });
    town.systems.boats.sails(car, GAS);
    const { float } = car;
    if (!float) throw new Error("no float");
    log.length = 0;
    // What it says before the step, and then after it.
    const says = [...loops];
    Object.defineProperty(float, "loops", { get: () => says.shift(), set() {} });
    town.systems.boats.sails(car, GAS);
    const { x, y } = car;
    expect(log.filter(([name]) => name === "flash")).toEqual(
      car.damage > damage ? [["flash", "shout", x, y]] : [],
    );
    return car.damage;
  };
  expect([tries([0, 1]), tries([2, 3]), tries([1, 1]), tries([2, 1])]).toEqual([14, 14, 0, 0]);
  expect(tries([0, 1], 95)).toBe(100);
  // Its very first step.
  const { town, car, log } = sailing();
  town.systems.boats.sails(car, GAS);
  expect([car.float?.loops, car.damage, log.length]).toEqual([0, 0, 2]);
  // And when it goes over in that one already.
  const first = sailing();
  const float = { ...car.float, loops: 1 };
  let asked = 0;
  Object.defineProperty(first.car, "float", { get: () => (asked++ > 0 ? float : undefined) });
  first.town.systems.boats.sails(first.car, GAS);
  expect(first.car.damage).toBe(14);
});

test("a boat on its round that feels a bump comes off it, unless it is much bigger. The bump itself comes later", () => {
  const tries = (boats: Rounder[], more: Partial<Loose> = {}, name = "splashback") => {
    const { town, car, log, waters } = sailing({ vx: 0, vy: 0, ...more }, name);
    const floaters = vi.spyOn(town, "floaters").mockReturnValue(boats);
    const same = copy(car);
    sail(same, HANDS_OFF, { ...waters, manned: false });
    town.systems.boats.sails(car, HANDS_OFF);
    expect(floaters.mock.calls).toEqual([[same.x, same.y]]);
    // What it runs into there does not move it yet.
    expect(moves(car)).toEqual(moves(same));
    return log.filter(([what]) => what === "offRound").map(([, r]) => boats.indexOf(r as Rounder));
  };
  // Bow to bow, half a metre into each other.
  const comes = (boat: "tug" | "speedboat" | null, v = 5) =>
    round(boat, 303 + BOATS[boat ?? "speedboat"].long / 2, 40.5, v);
  const far = round("speedboat", 390, 40);
  // One that is too far away or too big does not end the list.
  expect(tries([far, comes("tug"), comes("speedboat"), comes(null)])).toEqual([2, 3]);
  const heavy = DRIVES[vehicleOf("pushover").drive].mass;
  expect(tries([comes("tug")], { mass: heavy / 15 + 1 })).toEqual([0]);
  expect(tries([comes("tug"), comes("speedboat")], { mass: heavy / 15 - 1 })).toEqual([1]);
  // One without a name counts as a motorboat.
  const plain = DRIVES[vehicleOf("splashback").drive].mass;
  expect(tries([comes(null)], { mass: plain / 15 + 1 })).toEqual([0]);
  expect(tries([comes(null)], { mass: plain / 15 - 1 })).toEqual([]);
  // How hard that is for a copy says how soft a bump they do not feel.
  const hard = (v: number) => {
    const { car, waters } = sailing({ vx: 0, vy: 0 });
    sail(car, HANDS_OFF, { ...waters, manned: false });
    return collide(car, boxOfRound(comes("speedboat", v)));
  };
  const speed = 1.5 / hard(1);
  expect([hard(speed * 1.01) > 1.5, hard(speed * 0.99) > 1.5]).toEqual([true, false]);
  expect(tries([comes("speedboat", speed * 1.01)])).toEqual([0]);
  expect(tries([comes("speedboat", speed * 0.99)])).toEqual([]);
});

test("the hardest of the shore, of what sails there and of every raft is what counts", () => {
  const tries = (rafts: number[], prepare: (o: ReturnType<typeof sailing>) => void = () => {}) => {
    const o = sailing();
    o.hits(...rafts);
    prepare(o);
    o.town.systems.boats.sails(o.car, GAS);
    const { calls } = vi.mocked(o.driver.bumped).mock;
    expect(calls.length).toBeLessThan(2);
    return calls[0]?.[0] ?? 0;
  };
  expect([tries([1, 1.99]), tries([2])]).toEqual([0, near6(1.4)]);
  expect([tries([5, 3]), tries([3, 5])]).toEqual([near6(3.5), near6(3.5)]);
  const shore = (o: ReturnType<typeof sailing>) => {
    Object.assign(o.car, { vx: Math.cos(DIR) * 12, vy: Math.sin(DIR) * 12 });
    Object.assign(o.ground, {
      wet: (x: number, y: number) => !inBox({ ...wall, ...at(305, 40) }, x, y),
    });
  };
  const wall = { dir: DIR, long: 4, wide: 9, vx: 0, vy: 0, spin: 0, mass: 0 };
  expect(tries([], shore)).toBeGreaterThan(3);
  const ship = (o: ReturnType<typeof sailing>) => {
    vi.spyOn(o.town, "floaters").mockReturnValue([]);
    o.roundsAt.mockReturnValue([round("ferry", 319, 40, 6)]);
  };
  expect(tries([], ship)).toBeGreaterThan(3);
});

test("a hard one hurts the boat and shakes who steers it, and above seven something breaks", () => {
  const tries = (hard: number, more: Partial<Loose> = {}, shake = 0) => {
    const { town, car, driver, hits, log } = sailing(more);
    hits(hard);
    driver.shake = shake;
    town.systems.boats.sails(car, GAS);
    const { x, y } = car;
    const glass = log.filter(([name]) => name === "flash");
    expect(glass).toEqual(hard > 7 ? [["flash", "glass", x, y]] : []);
    expect(car.by).toBe(OTHER);
    return [car.damage, driver.shake];
  };
  expect(tries(5)).toEqual([0, near6(0.07)]);
  expect(tries(7)).toEqual([near6(harm(4.9, MASS, 0)), near6(0.098)]);
  expect(tries(7.01, {}, 0.1)).toEqual([near6(harm(4.907, MASS, 0)), near6(0.19814)]);
  expect(tries(12, { damage: 3 }, 0.3)).toEqual([near6(3 + harm(8.4, MASS, 0)), 0.35]);
  expect(tries(20, { damage: 95 })[0]).toBe(100);
});

test("a ship that hits something can lose its load. And what others hit does not end it for them", () => {
  const { town, car, hits, log, listens, driver } = sailing({}, "debtor");
  hits(4, 9);
  const dents: number[] = [];
  listens(driver, "bumped", () => dents.push(car.damage));
  town.systems.boats.sails(car, GAS);
  expect(log).toEqual([
    ["meets", 4],
    ["meets", 9],
    ["crash", car],
    ["bumped", car, 9],
    ["bumped", near6(6.3)],
    ["flash", "glass", car.x, car.y],
  ]);
  expect(driver.shake).toBeCloseTo(0.126, 9);
  // Whoever steers it feels it first, and only then it has a dent.
  expect([dents, car.damage]).toEqual([[0], near6(harm(6.3, MASS, 0))]);
  hits(1.9);
  log.length = 0;
  town.systems.boats.sails(car, GAS);
  expect(log).toEqual([
    ["meets", 1.9],
    ["crash", car],
  ]);
});

test("whoever is thrown off by the crash feels nothing of the bump after it", () => {
  const { town, car, driver, driverOf, hits, log, listens } = sailing();
  hits(12);
  listens(town, "crash", () => driverOf.mockReturnValue(null));
  town.systems.boats.sails(car, GAS);
  expect(log.map(([name]) => name)).toEqual(["ploughs", "meets", "crash", "flash"]);
  expect([driver.shake, car.damage]).toEqual([0, near6(harm(8.4, MASS, 0))]);
});

test("back on the water after a jump it shakes, by how hard that was", () => {
  const tries = (slam: number, shake = 0, driven = true) => {
    const { town, car, driver, driverOf } = sailing();
    town.systems.boats.sails(car, GAS);
    if (!driven) driverOf.mockReturnValue(null);
    driver.shake = shake;
    Object.defineProperty(car.float, "slam", { get: () => slam, set() {} });
    town.systems.boats.sails(car, GAS);
    return driver.shake;
  };
  expect([1, 1.01, 4, 7].map((slam) => tries(slam))).toEqual([
    ...[0, near6(0.0505), near6(0.2), 0.3],
  ]);
  expect([tries(4, 0.25), tries(4, 0.1), tries(4, 0, false)]).toEqual([0.25, near6(0.2), 0]);
});
