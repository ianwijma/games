/**
 * What a page holds of single features, between two messages of the owner's device: the cranes of the others, what lies on a deck, oil and
 * loose piers on the sea, the helicopter, the job and the casino. Every number stands where it just counts, and just does not.
 *
 * It looks at what a page shows and sends, and not at who holds it. So it stays as it is when that code moves.
 */
import { afterEach, describe, expect, test, vi } from "vitest";
import { STEP } from "../drive/car";
import { FLEET } from "../drive/vehicles";
import type { Flying } from "../features/helicopters/types";
import type { JobSight } from "../features/jobs/types";
import { hashText } from "../map/num";
import { withQuays } from "../map/quays";
import { FOLK } from "../people/folk";
import type { Kind } from "../people/look";
import type { Loose } from "../play/loose";
import type { Rider } from "../play/vessel";
import { Vessel } from "../play/vessel";
import type { Hook, Machine } from "../traffic/atwork";
import { car, carLook, folkLook, HERE, near, pierCity, quiet, walker } from "./testnear";
import { Page } from "./testroom";
import { type Near, type NearCrane, type NearOil, type NearRaft, packNear } from "./wire";

const city = withQuays(pierCity(HERE.x + 20, HERE.y));

afterEach(() => {
  vi.restoreAllMocks();
});

function must<T>(v: T | null | undefined): T {
  if (v === null || v === undefined) throw new Error("missing");
  return v;
}

/** The page of somebody out at sea at 100 seconds. From then on it hears exactly what a test says, without the rounding of the wire. */
function open(first: Partial<Near> = {}) {
  const page = new Page("ann", city);
  page.hears(100, 100, packNear(quiet(first)).text, "", []);
  const { mirror, me, flow } = page;
  const shows = (now: number) =>
    flow.advance(now, { x0: HERE.x, y0: HERE.y, x1: HERE.x, y1: HERE.y });
  shows(100);
  const hears = (t: number, more: Partial<Near> = {}) => mirror.hear(t, quiet(more));
  const says = () => mirror.controls([60, 40]);
  const numbered = (id: number) => must(mirror.numbered(id));
  return { page, mirror, me, flow, shows, hears, says, numbered };
}
type Own = ReturnType<typeof open>;

describe("the helicopter", () => {
  const FIRST: Flying = {
    ...{ ...near(0, 0), h: 9, dir: 1, lx: 100, ly: 200, sees: false, whole: 1, falls: false },
    ...{ army: false, gun: "aims", gx: 300, gy: 400 },
  };
  const NEXT: Flying = {
    ...{ ...near(10, -20), h: 5, dir: 2, lx: 140, ly: 260, sees: true, whole: 0.5, falls: true },
    ...{ army: true, gun: "fires", gx: 380, gy: 500 },
  };
  /** It is there, and a twentieth of a second later the page heard that. */
  function flies(first: Flying, next: Flying | null) {
    const own = open();
    own.hears(100.01, { air: first });
    own.shows(100.01);
    own.hears(100.02, { air: next });
    own.shows(100.06);
    return own;
  }

  test("it is there at once, as a copy of what the town said", () => {
    const { mirror, hears, shows } = open();
    expect(mirror.systems.helicopters.flying).toBeNull();
    const air = { ...FIRST };
    hears(100.01, { air });
    expect(mirror.systems.helicopters.flying).toBeNull();
    shows(100.01);
    expect(mirror.systems.helicopters.flying).toEqual(FIRST);
    expect(mirror.systems.helicopters.flying).not.toBe(air);
    hears(100.02, { air: null });
    shows(100.02);
    expect(mirror.systems.helicopters.flying).toBeNull();
  });

  test("it goes softly to where it is now, and its light and its gun too", () => {
    const air = must(flies(FIRST, NEXT).mirror.systems.helicopters.flying);
    const k = 1 - Math.exp(-0.05 * 9);
    expect(k).toBeGreaterThan(0.3);
    const [from, to] = [FIRST, NEXT];
    for (const key of ["x", "y", "h", "lx", "ly", "gx", "gy", "dir"] as const) {
      expect(air[key], key).toBeCloseTo(from[key] + (to[key] - from[key]) * k, 6);
    }
    const { sees, falls, whole, army, gun } = NEXT;
    expect(air).toMatchObject({ sees, falls, whole, army, gun });
  });

  test("a gun that was off begins where it points now", () => {
    const air = must(flies({ ...FIRST, gun: "off" }, NEXT).mirror.systems.helicopters.flying);
    expect([air.gx, air.gy]).toEqual([NEXT.gx, NEXT.gy]);
    expect(air.lx).toBeLessThan(NEXT.lx);
  });

  test("another one, more than 40 metres from there, is not the same one", () => {
    const slides = ([dx, dy]: readonly [number, number]) => {
      const next = { ...FIRST, x: FIRST.x + dx, y: FIRST.y + dy };
      const air = must(flies(FIRST, next).mirror.systems.helicopters.flying);
      return air.x !== next.x || air.y !== next.y;
    };
    expect(
      (
        [
          [39, 0],
          [41, 0],
          [0, 39],
          [0, -41],
        ] as const
      ).map(slides),
    ).toEqual([...[true, false, true, false]]);
  });

  test("whoever hits it sees the glass there at once, and the town hears no more than 100", () => {
    const { mirror, says } = flies(FIRST, NEXT);
    const { x, y } = must(mirror.systems.helicopters.flying);
    mirror.systems.helicopters.hit(30);
    mirror.systems.helicopters.hit(130);
    expect(mirror.effects).toMatchObject([
      { kind: "glass", x, y },
      { kind: "glass", x, y },
    ]);
    expect(says().r).toEqual([
      ["air", 30],
      ["air", 100],
    ]);
    const without = open();
    without.mirror.systems.helicopters.hit(30);
    expect(without.mirror.effects).toEqual([]);
    expect(without.says().r).toEqual([["air", 30]]);
  });
});

/** A crane as the page knows it from the map. */
const machine = (key: string): Machine => ({
  ...{ key, what: "crane", ...near(4, 5), dx: 1, dy: 0, floor: 0, dice: 0, phase: 0 },
  ...{ job: "alone", seed: 0, grab: false },
});
const hook = (more: Partial<Hook> = {}): Hook => ({
  ...{ turn: 0.5, out: 10, high: 12, load: null },
  ...more,
});
/** Somebody on this page works that crane. */
const works = ({ me }: Own, key: string) =>
  Object.assign(me.machines, { run: { machine: machine(key), hook: hook(), vx: 0, vy: 0 } });

describe("the cranes of the others", () => {
  const crane = (more: Partial<NearCrane> = {}): NearCrane => ({
    ...{ key: "spot:0:1", mine: false, turn: 1, out: 10, high: 20 },
    ...more,
  });
  const at = ({ flow }: Own, key = "spot:0:1") => flow.works.mine.get(key);

  test("the hook hangs between two messages, and goes on for one more after the last", () => {
    const own = open();
    own.hears(101, { cranes: [crane()] });
    own.shows(101);
    expect(at(own)).toEqual({ hook: { turn: 1, out: 10, high: 20, load: null }, left: null });
    own.hears(102, { cranes: [crane({ turn: 2, out: 14, high: 12 })] });
    own.shows(101.25);
    expect(at(own)).toEqual({ hook: { turn: 1.25, out: 11, high: 18, load: null }, left: null });
    own.shows(102.5);
    expect(at(own)?.hook).toMatchObject({ turn: 2.5, out: 16, high: 8 });
    own.shows(104);
    expect(at(own)?.hook).toMatchObject({ turn: 3, out: 18, high: 4 });
  });

  test("their own one they know best", () => {
    const own = open();
    own.hears(101, { cranes: [crane({ mine: true })] });
    own.shows(101);
    expect(at(own)).toBeUndefined();
  });

  test("when nobody works it any more it hangs there from that moment on", () => {
    const own = open();
    const other = crane({ key: "spot:0:2" });
    own.hears(101, { cranes: [crane(), other] });
    own.shows(101);
    own.hears(102, { cranes: [crane({ mine: true }), other] });
    expect(at(own)).toEqual({ hook: { turn: 1, out: 10, high: 20, load: null }, left: 102 });
    expect(at(own, "spot:0:2")?.left).toBeNull();
    // Nobody moves it any more, and a later message changes nothing about it.
    own.hears(103, { cranes: [other] });
    own.shows(103);
    expect(at(own)?.left).toBe(102);
  });

  test("when they get into it themselves it is theirs, and does not hang there", () => {
    const own = open();
    own.hears(101, { cranes: [crane(), crane({ key: "spot:0:2" })] });
    own.shows(101);
    works(own, "spot:0:1");
    own.hears(102, { cranes: [] });
    expect(at(own)?.left).toBeNull();
    expect(at(own, "spot:0:2")?.left).toBe(102);
  });

  test("one that never was on a picture leaves nothing behind", () => {
    const own = open();
    own.hears(101, { cranes: [crane()] });
    own.hears(102, { cranes: [] });
    expect(at(own)).toBeUndefined();
  });

  test("somebody else was in it first: then they get out", () => {
    const own = open();
    works(own, "spot:0:1");
    const stop = vi.spyOn(own.me.machines, "stop");
    own.hears(101, { cranes: [crane({ key: "spot:0:2" }), crane({ mine: true })] });
    expect(stop).not.toHaveBeenCalled();
    own.hears(102, { cranes: [crane()] });
    expect(stop).toHaveBeenCalledTimes(1);
    expect(own.me.machines.run).toBeNull();
  });

  test("after a break in the connection nothing is known of them", () => {
    const own = open();
    own.hears(101, { cranes: [crane()] });
    own.shows(101);
    own.mirror.forget();
    own.flow.works.mine.clear();
    own.shows(101.1);
    expect(at(own)).toBeUndefined();
  });
});

describe("what hangs on their hook", () => {
  const cars = [7, 8].map((id) => car(id, { look: carLook({ was: id, aboard: 0 }) }));
  /** So many messages, each of which says that the town has this on their hook. */
  const doubts = (own: Own, many: number, load = 0) => {
    for (let k = 0; k < many; k++) own.hears(101 + k / 100, { cars, load });
  };
  const holds = (own: Own, id: number) => {
    own.me.machines.holds = own.numbered(id);
    return own.numbered(id);
  };

  test("the town may disagree 29 messages in a row, and at the 30th it is gone", () => {
    const own = open({ cars });
    const held = holds(own, 7);
    doubts(own, 29);
    expect(own.me.machines.holds).toBe(held);
    doubts(own, 1);
    expect(own.me.machines.holds).toBeNull();
    // From there it counts from the start again.
    holds(own, 7);
    doubts(own, 29);
    expect(own.me.machines.holds).toBe(held);
  });

  test("one that agrees in between begins it again, and so does a break in the connection", () => {
    for (const between of [
      (own: Own) => doubts(own, 1, 7),
      ({ mirror }: Own) => mirror.forget(),
      (own: Own) => {
        own.me.machines.holds = null;
        doubts(own, 1);
        holds(own, 7);
      },
    ]) {
      const own = open({ cars });
      const held = holds(own, 7);
      doubts(own, 29);
      between(own);
      doubts(own, 29);
      expect(own.me.machines.holds).toBe(held);
      doubts(own, 1);
      expect(own.me.machines.holds).toBeNull();
    }
  });

  test("another load than the town has, or one without a number there, is as wrong as none", () => {
    const own = open({ cars });
    holds(own, 7);
    doubts(own, 30, 8);
    expect(own.me.machines.holds).toBeNull();
    // It just came loose here, and the town has nothing on their hook either.
    const loose = own.mirror.free(must(FLEET[0]), [1, 2, 3], 0.5, HERE.x, HERE.y, 0);
    own.me.machines.holds = loose;
    doubts(own, 30, 0);
    expect(own.me.machines.holds).toBeNull();
  });

  test("with nothing on it there is nothing to disagree about", () => {
    const own = open({ cars });
    doubts(own, 40, 7);
    const held = holds(own, 7);
    doubts(own, 29);
    expect(own.me.machines.holds).toBe(held);
  });

  test("the town hears which crane it is, where its hook hangs and what is on it", () => {
    const own = open({ cars });
    expect(own.says().k).toBeNull();
    const held = holds(own, 7);
    const load = { ref: "c:7", x: 1, y: 2, h: 3, dir: 71.681, vx: 5, vy: 6 };
    // It went round more often than fits in there: 700 less a hundred times round.
    Object.assign(held, { x: 1, y: 2, h: 3, dir: 700, vx: 5, vy: 6 });
    // A forklift: there is no crane.
    expect(own.says().k).toEqual({ crane: "", turn: 0, out: 0, high: 0, x: 0, y: 0, load });
    works(own, "spot:0:1");
    Object.assign(must(own.me.machines.run).hook, { turn: 700, out: 7, high: 8 });
    vi.spyOn(own.me.machines, "spot").mockReturnValue([11, 12]);
    const run = { crane: "spot:0:1", turn: 71.681, out: 7, high: 8, x: 11, y: 12 };
    expect(own.says().k).toEqual({ ...run, load });
    own.me.machines.holds = null;
    expect(own.says().k).toEqual({ ...run, load: null });
  });

  test("a feature asks the page for the number and the name of a car, also when only this page knows of it", () => {
    const own = open({ cars: [car(1, { look: carLook({ was: 1, aboard: 0 }) })] });
    const { mirror } = own;
    const first = own.numbered(1);
    expect([mirror.numberOf(first), mirror.refTo(first)]).toEqual([1, "c:1"]);
    const loose = mirror.free(must(FLEET[0]), [1, 2, 3], 0.5, HERE.x, HERE.y, 0, "thing:3");
    expect([mirror.numberOf(loose), mirror.refTo(loose)]).toEqual([0, "thing:3"]);
    // One that is gone goes nowhere by itself.
    mirror.remove(loose);
    mirror.releases(loose, 2);
    expect([mirror.numberOf(loose), mirror.cars.has(loose)]).toEqual([0, false]);
  });

  /** Which cars move by themselves in a step at that moment. */
  const rolls = (own: Own, now: number) => {
    own.shows(now);
    const roll = vi.spyOn(own.mirror, "roll").mockImplementation(() => {});
    own.mirror.step();
    const all = roll.mock.calls.map(([c]) => c);
    roll.mockRestore();
    return all;
  };
  test("what they let go of falls here by itself for 2.2 seconds, and not longer", () => {
    const own = open({ cars });
    const held = holds(own, 7);
    expect(rolls(own, 100.1)).toEqual([]);
    // Still on it, or another one: only the first one falls.
    holds(own, 8);
    expect(rolls(own, 100.2)).toEqual([held]);
    // As long as it does it is not on anybody's hook, whatever the town says.
    own.hears(100.3, { cars: cars.map((c) => ({ ...c, held: true })) });
    expect(own.mirror.isHeld(held)).toBe(false);
    expect(rolls(own, 102.35)).toEqual([held]);
    own.hears(102.4, { cars });
    expect(rolls(own, 102.45)).toEqual([]);
  });
  test("with nothing on the hook after it, it goes to where the town has it when those seconds are over", () => {
    const own = open({ cars });
    const held = holds(own, 7);
    own.mirror.step();
    own.me.machines.holds = null;
    expect(rolls(own, 100.2)).toEqual([held]);
    const further = cars.map((c) => ({ ...c, x: c.x + 20 }));
    for (const t of [102.3, 102.4, 102.5]) own.hears(t, { cars: further });
    expect(rolls(own, 102.35)).toEqual([held]);
    expect(rolls(own, 102.45)).toEqual([]);
    // From there it slides, for a moment.
    own.hears(103, { cars: further });
    expect(rolls(own, 103)).toEqual([]);
    expect(held.x).toBeCloseTo((cars[0]?.x ?? 0) + 20, 1);
  });

  /** A crate, and a lorry of somebody else whose trailer stands right there and gets a crate on it. Whether the first one is still here. */
  const crateStays = (letsGo: boolean) => {
    const crate = car(7, {
      look: carLook({ vehicle: FLEET.findIndex((v) => v.name === "steelbox1"), was: 7, aboard: 0 }),
    });
    const lorry = (trailer: "low" | "box") =>
      car(8, { trailer: { ...near(4, 4), dir: 0 }, look: carLook({ was: 8, trailer }) });
    const own = open({ cars: [crate, lorry("low")] });
    const held = holds(own, 7);
    for (let k = 0; k < 2; k++) own.mirror.step();
    const { x, y } = must(own.numbered(8).trailer);
    Object.assign(held, { x, y });
    if (letsGo) own.me.machines.holds = null;
    own.mirror.step();
    own.hears(100.1, { cars: [crate, lorry("box")] });
    return own.mirror.loose.includes(held);
  };
  test("what still hangs on it is not what somebody put on a trailer below it", () => {
    expect(crateStays(false)).toBe(true);
    // But when they let it go there it is on the trailer now, and not here twice.
    expect(crateStays(true)).toBe(false);
  });

  test("one that the town had on their hook is free at that moment", () => {
    const held = cars.map((c) => ({ ...c, held: true }));
    const own = open({ cars: held });
    const load = holds(own, 7);
    own.mirror.step();
    expect(own.mirror.isHeld(load)).toBe(true);
    own.me.machines.holds = null;
    own.mirror.step();
    expect(own.mirror.isHeld(load)).toBe(false);
  });
  test("what is gone when they let go does not fall, and after a night neither", () => {
    const own = open({ cars });
    const held = holds(own, 7);
    own.mirror.step();
    own.mirror.remove(held);
    own.me.machines.holds = null;
    expect(rolls(own, 100.1)).toEqual([]);
    const next = open({ cars });
    holds(next, 7);
    next.mirror.step();
    next.me.machines.holds = null;
    next.mirror.dawn();
    // The numbers of the new day are those of other cars.
    next.hears(100.2, { cars });
    expect(rolls(next, 100.2)).toEqual([]);
  });
  test("what was on it before a night is not something that they let go of after it", () => {
    const own = open({ cars });
    const held = holds(own, 7);
    own.mirror.step();
    own.mirror.dawn();
    own.shows(200);
    own.me.machines.holds = null;
    own.mirror.step();
    // It would come to rest after 2.2 seconds otherwise.
    expect(rolls(own, 203)).toEqual([held]);
  });
});

describe("what lies on a deck", () => {
  const SHIP = car(7, {
    ...{ ...near(0, 0), dir: 0 },
    look: carLook({ vehicle: FLEET.findIndex((v) => v.name === "tax-haven"), was: 0 }),
  });
  /** That yacht, and here it is 10 metres further by now. */
  function sails() {
    const own = open({ cars: [SHIP] });
    const boat = own.numbered(7);
    const vessel = new Vessel(boat);
    vi.spyOn(own.mirror.systems.ships, "all", "get").mockReturnValue([vessel]);
    Object.assign(boat, near(10, 3));
    return own;
  }
  const drop = { id: 1, what: "health" as const, ...near(2, 1), h: 3.66 };
  const bag = { id: 2, ...near(2, 1), much: 50, mine: true };
  const pool = { ...near(2, 1), h: 3.66, left: 3, wide: 2.6, mine: true };

  test("a fire, a bag and what somebody dropped are on the same spot of it here", () => {
    const own = sails();
    const over = vi.spyOn(own.mirror.shells, "over");
    own.hears(100.1, { cars: [SHIP], drops: [drop], bags: [bag], pools: [pool] });
    const there = near(12, 4);
    expect(own.mirror.systems.finds.all).toEqual([
      { ...drop, ...there, much: 0, from: "", shop: 0 },
    ]);
    expect(own.mirror.systems.finds.marks).toEqual([{ ...bag, ...there }]);
    const { mine, ...fire } = pool;
    expect(own.mirror.shells.pools).toEqual([{ ...fire, ...there, by: own.me, shop: 0 }]);
    expect(over.mock.calls).toEqual([[there.x, there.y, 2]]);
  });

  test("also when the ship gets its number in that same message, and the decks are looked at once", () => {
    const own = open();
    // They took it loose themselves, and here it is somewhere else than the town says.
    const yacht = FLEET.findIndex((v) => v.name === "tax-haven");
    const boat = own.mirror.free(must(FLEET[yacht]), [1, 2, 3], 0.5, 0, 0, 0, "thing:9");
    Object.assign(boat, near(10, 3));
    const all = vi
      .spyOn(own.mirror.systems.ships, "all", "get")
      .mockReturnValue([new Vessel(boat)]);
    const ship = { ...SHIP, look: carLook({ vehicle: yacht, was: hashText("thing:9") }) };
    own.hears(100.1, { cars: [ship], drops: [drop], bags: [bag], pools: [pool] });
    expect(own.numbered(7)).toBe(boat);
    const there = near(12, 4);
    const { shells, systems } = own.mirror;
    const { all: drops, marks } = systems.finds;
    expect([drops, marks, shells.pools]).toMatchObject([[there], [there], [there]]);
    expect(all).toHaveBeenCalledTimes(1);
  });

  test("on the street below it, or beside it, they stay where the message says", () => {
    const own = sails();
    const drops = [
      { ...drop, h: 0 },
      { ...drop, id: 3, ...near(2, 30) },
    ];
    own.hears(100.1, { cars: [SHIP], drops });
    expect(own.mirror.systems.finds.all).toMatchObject(drops);
  });

  test("a ship that is not in the message, or that has no number yet, moves nothing", () => {
    for (const [cars, id] of [
      [[], 7],
      [[{ ...SHIP, id: 9 }], 7],
      [[{ ...SHIP, id: 0 }], 0],
    ] as const) {
      const own = sails();
      const inner = own.mirror as unknown as { cars: Map<Loose, { id: number }> };
      must(inner.cars.get(own.numbered(7))).id = id;
      own.hears(100.1, { cars: [...cars], drops: [drop] });
      expect(own.mirror.systems.finds.all).toMatchObject([drop]);
    }
  });

  test("of a ferry the clock says where it was and where it is", () => {
    const own = open();
    const shift = vi.spyOn(own.flow.ferries, "shift").mockReturnValue({ x: 1, y: 2, turned: 0 });
    own.mirror.systems.ships.clock = null;
    own.mirror.now = 55;
    own.hears(100.1, { drops: [drop], bags: [bag] });
    expect(own.mirror.systems.finds.all).toMatchObject([{ id: 1, x: 1, y: 2 }]);
    expect(own.mirror.systems.finds.marks).toEqual([{ ...bag, x: 1, y: 2 }]);
    own.mirror.systems.ships.clock = 99.5;
    own.hears(100.2, { drops: [drop] });
    // A bag says nothing about how high it lies: then it is the deck.
    expect(shift.mock.calls).toEqual([
      [drop.x, drop.y, 3.66, 100.1, 55],
      [bag.x, bag.y, expect.any(Number), 100.1, 55],
      [drop.x, drop.y, 3.66, 100.2, 99.5],
    ]);
    expect(shift.mock.calls[1]?.[2]).toBeGreaterThan(0.5);
  });

  test("cars and people on a ferry too, and those are worked out for every picture", () => {
    const look = { look: folkLook(FOLK[0] as Kind), hangs: false };
    const cars = [car(7, { look: carLook() })];
    const own = open({ cars, walkers: [walker(3, { look })] });
    const { ships } = own.mirror.systems;
    const asked: [unknown, number][] = [];
    vi.spyOn(own.flow.ferries, "sailed").mockImplementation((s, to) => {
      asked.push([s, to]);
      return { ...s, x: 5, y: 6, dir: 2 };
    });
    ships.clock = null;
    own.shows(100.01);
    expect(asked.map(([, to]) => to)).toEqual([100.01, 100.01, 100.01, 100.01]);
    expect(own.numbered(7)).toMatchObject({ x: 5, y: 6 });
    const [w] = own.flow.people.walkers;
    expect(w).toMatchObject({ x: 5, y: 6 });
    // The deck turned, and they with it.
    expect(w?.dx).toBeCloseTo(Math.cos(2), 6);
    // Of when that was, where, how high, and which way they looked.
    const [first] = asked.map(([s]) => s as Record<string, number>);
    expect(Object.keys(first ?? {})).toEqual(["t", "x", "y", "h", "dir"]);
    expect([first?.t, first?.x, first?.y, first?.h].map((v) => v?.toFixed(2))).toEqual([
      ...["100.00", (HERE.x - 3).toFixed(2), (HERE.y + 3).toFixed(2), "0.00"],
    ]);
    asked.length = 0;
    ships.clock = 99;
    own.shows(100.02);
    expect(asked.map(([, to]) => to)).toEqual([99, 99, 99, 99]);
  });
});

describe("oil on the sea", () => {
  const slick = (more: Partial<NearOil> = {}): NearOil => ({
    ...{ id: 6, ...near(-9, 9), wide: 5, old: 10, lit: -1, burns: 50 },
    ...more,
  });
  const all = ({ mirror }: Own) => mirror.systems.oil.all;

  test("new oil comes as the town said, and it is of nobody", () => {
    const own = open();
    own.hears(100.1, { oil: [slick(), slick({ id: 7, lit: 3 })] });
    expect(all(own)).toEqual([
      { ...slick(), stamp: 0, by: null },
      { ...slick({ id: 7, lit: 3 }), stamp: 0, by: null },
    ]);
  });

  test("news of it goes to the same patch, and it never gets younger here", () => {
    const own = open();
    own.hears(100.1, { oil: [slick({ lit: 4 }), slick({ id: 7 })] });
    const [first] = all(own);
    own.hears(100.2, { oil: [slick({ lit: 3, old: 9, wide: 8, burns: 60 })] });
    expect(all(own)).toHaveLength(2);
    expect(all(own)[0]).toBe(first);
    expect(first).toMatchObject({ lit: 4, old: 10, wide: 8, burns: 60 });
    own.hears(100.3, { oil: [slick({ lit: 5, old: 11 })] });
    expect(first).toMatchObject({ lit: 5, old: 11 });
    // It only just began to burn there, and here it does for longer already.
    own.hears(100.4, { oil: [slick({ lit: 0.5, old: 11 })] });
    expect(first?.lit).toBe(5);
    // But when it does not burn there it does not burn here.
    own.hears(100.5, { oil: [slick({ lit: -1, old: 11 })] });
    expect(first?.lit).toBe(-1);
  });

  test("nine seconds without a word about it, and it is not there any more", () => {
    const own = open();
    /** What is left of it with a message at that moment on the clock of this page. */
    const left = (now: number, oil: NearOil[] = []) => {
      own.mirror.now = now;
      own.hears(100 + now, { oil });
      return all(own).map((p) => p.id);
    };
    expect(left(50, [slick(), slick({ id: 7 })])).toEqual([6, 7]);
    expect(left(55, [slick({ id: 7 })])).toEqual([6, 7]);
    expect(left(58.9)).toEqual([6, 7]);
    expect(left(59.1)).toEqual([7]);
    expect(left(63.9)).toEqual([7]);
    expect(left(64.1)).toEqual([]);
  });

  test("oil that only this page knows goes with a message, when the page is there for nine seconds", () => {
    const own = open();
    own.mirror.systems.oil.spill(HERE.x, HERE.y, 4);
    own.mirror.now = 8.9;
    own.hears(100.1);
    expect(all(own)).toHaveLength(1);
    own.mirror.now = 9.5;
    own.hears(100.2);
    expect(all(own)).toEqual([]);
  });
});

describe("loose parts of a pier", () => {
  const [ONE, TWO, THREE] = ["pier:0:0:0:0", "pier:0:0:1:0", "pier:0:0:2:0"] as const;
  const float = (more: Partial<NearRaft> = {}): NearRaft => ({
    ...{ id: 5, ...near(23, 1.5), dir: 0.5, vx: 0, vy: 0, spin: 0 },
    look: { stamp: 9, keys: [ONE, TWO] },
    ...more,
  });
  const rafts = ({ mirror }: Own) => mirror.systems.rafts.all;
  const made = (own: Own) => rafts(own).map((r) => [r.id, r.stamp, [...r.planks.keys()]]);

  test("one comes with its pieces, and only those that are a pier here", () => {
    const own = open();
    own.hears(100.1, {
      rafts: [float({ look: { stamp: 9, keys: [ONE, "pier:9:9:9:9", TWO] } })],
    });
    expect(made(own)).toEqual([[5, 9, [ONE, TWO]]]);
    expect(rafts(own)[0]).toMatchObject({ ...near(23, 1.5), dir: 0.5 });
    // Nothing of this one is known here, and of that one not what it is made of.
    own.hears(100.2, {
      rafts: [
        float({ id: 8, look: { stamp: 3, keys: ["pier:9:9:9:9"] } }),
        float({ id: 9, look: null }),
        float({ look: null }),
      ],
    });
    expect(made(own)).toEqual([[5, 9, [ONE, TWO]]]);
  });

  test("news of the same one only says how it goes, and another stamp makes it again", () => {
    const own = open();
    own.hears(100.1, { rafts: [float()] });
    const [first] = rafts(own);
    const later = float({ x: HERE.x + 30, vx: 1, vy: 2, spin: 0.1 });
    own.hears(100.2, { rafts: [later] });
    expect(rafts(own)).toEqual([first]);
    expect(rafts(own)[0]).toBe(first);
    // It goes there slowly, and not at once.
    expect(first).toMatchObject({ x: HERE.x + 23, vx: 1, vy: 2, spin: 0.1 });
    own.hears(100.3, { rafts: [{ ...later, look: { stamp: 10, keys: [ONE] } }] });
    expect(made(own)).toEqual([[5, 10, [ONE]]]);
    expect(rafts(own)[0]).toMatchObject({ x: HERE.x + 30 });
  });

  test("after a break it is made again from the same news, and stays where it is until then", () => {
    const own = open();
    own.hears(100.1, { rafts: [float()] });
    const [first] = rafts(own);
    own.mirror.forget();
    expect(rafts(own)).toEqual([first]);
    own.hears(100.2, { rafts: null });
    expect(rafts(own)[0]).toBe(first);
    own.hears(100.3, { rafts: [float()] });
    expect(made(own)).toEqual([[5, 9, [ONE, TWO]]]);
    expect(rafts(own)[0]).not.toBe(first);
  });

  test("one that is close and not in the list fell apart, and one that is far may still be there", () => {
    const at = (dx: number, dy: number) => {
      const own = open();
      own.me.hero.car = null;
      const { x, y } = own.me.focus();
      own.hears(100.1, { rafts: [float({ x: x + dx, y: y + dy })] });
      own.hears(100.2, { rafts: [] });
      return rafts(own).length;
    };
    expect([at(149, 0), at(151, 0), at(0, 149), at(0, -151)]).toEqual([0, 1, 0, 1]);
  });

  test("with eight or more in it the list may not be all of them", () => {
    const left = (many: number) => {
      const own = open();
      own.hears(100.1, { rafts: [float()] });
      const others = Array.from({ length: many }, (_, k) => float({ id: 20 + k, look: null }));
      own.hears(100.2, { rafts: others });
      return rafts(own).length;
    };
    expect([left(7), left(8), left(9)]).toEqual([0, 1, 1]);
  });

  test("the one beside it in the list stays, and one that is gone here is not moved any more", () => {
    const own = open();
    const other = float({ id: 6, ...near(30, 1.5), look: { stamp: 4, keys: [THREE] } });
    own.hears(100.1, { rafts: [float(), other] });
    own.hears(100.2, { rafts: [{ ...other, look: null }] });
    expect(made(own)).toEqual([[6, 4, [THREE]]]);
    const [raft] = rafts(own);
    own.mirror.systems.rafts.drop(must(raft));
    own.hears(100.3, { rafts: null });
    const place = vi.spyOn(must(raft), "place");
    own.mirror.step();
    // Without a list nobody looks which ones are gone.
    expect(place).toHaveBeenCalledTimes(1);
    // So many that this may not be all of them, and nothing of them is known here.
    const many = Array.from({ length: 8 }, (_, k) => float({ id: 20 + k, look: null }));
    own.hears(100.4, { rafts: many });
    own.mirror.step();
    expect(place).toHaveBeenCalledTimes(1);
  });

  test("one that fell apart is not moved any more", () => {
    const own = open();
    own.hears(100.1, { rafts: [float()] });
    const place = vi.spyOn(must(rafts(own)[0]), "place");
    own.hears(100.2, { rafts: [] });
    own.mirror.step();
    expect(place).not.toHaveBeenCalled();
  });

  test("it goes on as it was told, and a bit every step to where it really is", () => {
    const own = open();
    own.hears(100.1, { rafts: [float()] });
    const [raft] = rafts(own);
    const told = { x: HERE.x + 26, y: HERE.y + 3.5, dir: 0.9, vx: 3, vy: -6, spin: 0.6 };
    own.hears(100.2, { rafts: [float({ ...told, look: null })] });
    const at = { x: HERE.x + 23, y: HERE.y + 1.5, dir: 0.5 };
    const goal = { ...told };
    for (let k = 0; k < 3; k++) {
      own.mirror.step();
      goal.x += 3 * STEP;
      goal.y += -6 * STEP;
      goal.dir += 0.6 * STEP;
      at.x += (goal.x - at.x) * 0.06;
      at.y += (goal.y - at.y) * 0.06;
      at.dir += (goal.dir - at.dir) * 0.06;
      expect(raft?.x).toBeCloseTo(at.x, 8);
      expect(raft?.y).toBeCloseTo(at.y, 8);
      expect(raft?.dir).toBeCloseTo(at.dir, 8);
    }
  });

  test("what lies on it goes along: blood, fire, what somebody dropped, and bodies", () => {
    const own = open();
    own.hears(100.1, { rafts: [float({ dir: 0.25 })] });
    const raft = must(rafts(own)[0]);
    const { mirror } = own;
    const on = { x: raft.x + 1, y: raft.y, h: 0.55 };
    const things = () => [
      { ...on },
      { ...on, x: raft.x - 1 },
      // As high as somebody who stands on a quay beside it, below it, and in the water beside it.
      { ...on, h: 0.62 },
      { ...on, h: -0.62 },
      { ...on, y: raft.y + 9 },
    ];
    const [stains, pools, drops] = [things(), things(), things()];
    const told = { x: raft.x + 5, y: raft.y, dir: 0.65 };
    own.mirror.hear(100.2, quiet({ rafts: [float({ ...told, look: null })] }));
    mirror.mess.stains.splice(0, 9, ...(stains as never[]));
    mirror.shells.pools.splice(0, 9, ...(pools as never[]));
    mirror.systems.finds.all.splice(0, 9, ...(drops as never[]));

    const bodies: Rider[] = [{ x: raft.x - 1, y: raft.y }];
    const [before] = bodies.map((b) => ({ ...b }));
    let turned = Number.NaN;
    vi.spyOn(mirror.systems.ragdolls, "rides").mockImplementation((isOn, carry) => {
      const { x, y } = raft;
      expect([isOn(x, y, 0.5), isOn(x, y, 0.7), isOn(x, y, -0.7), isOn(x, y + 9, 0)]).toEqual([
        ...[true, false, false, false],
      ]);
      turned = carry(bodies);
      return turned;
    });
    const was = { x: raft.x, y: raft.y };
    mirror.step();
    expect(turned).toBeCloseTo(0.4 * 0.06, 8);
    expect(raft.dir).toBeCloseTo(0.25 + turned, 8);
    /** Where something is now that lay so far to the east of its middle. */
    const now = (dx: number) => [raft.x + Math.cos(turned) * dx, raft.y + Math.sin(turned) * dx];
    expect(raft.x - was.x).toBeCloseTo(0.3, 8);
    for (const [first, second, ...rest] of [stains, pools, drops]) {
      expect(first?.x).toBeCloseTo(now(1)[0] as number, 8);
      expect(first?.y).toBeCloseTo(now(1)[1] as number, 8);
      expect(second?.x).toBeCloseTo(now(-1)[0] as number, 8);
      expect(second?.y).toBeCloseTo(now(-1)[1] as number, 8);
      expect(rest).toEqual(
        things()
          .slice(2)
          .map((o, k) => ({ ...o, x: was.x + 1, y: was.y + (k === 2 ? 9 : 0) })),
      );
    }
    expect(before?.x).toBe(was.x - 1);
    expect(bodies[0]?.x).toBeCloseTo(now(-1)[0] as number, 8);
    expect(bodies[0]?.y).toBeCloseTo(now(-1)[1] as number, 8);
  });
});

describe("the job", () => {
  const job = { carries: false, can: "take", part: 0.5 } as unknown as JobSight;

  test("it is what the town said last", () => {
    const own = open();
    expect(own.mirror.systems.jobs.sight()).toBeNull();
    own.hears(100.1, { job });
    expect(own.mirror.systems.jobs.sight()).toBe(job);
    own.hears(100.2);
    expect(own.mirror.systems.jobs.sight()).toBeNull();
  });

  test("what they take or put down is in their hands at once, and work is not", () => {
    const own = open();
    const does = (...given: [Parameters<typeof own.mirror.systems.jobs.does>[1], boolean?]) => {
      own.hears(100.1, { job: { ...job, carries: given[0] !== "take" } });
      own.mirror.systems.jobs.does(own.me, ...given);
      const { carries, can, part } = must(own.mirror.systems.jobs.sight());
      return [carries, can, part];
    };
    expect(does("take")).toEqual([true, "none", 0.5]);
    expect(does("work")).toEqual([true, "take", 0.5]);
    expect(does("work", false)).toEqual([true, "take", 0.5]);
    expect(does("put")).toEqual([false, "none", 0.5]);
    expect(own.says().r.map(([, , on]) => on)).toEqual([true, true, false, true]);
  });

  test("without a job there is nothing in their hands", () => {
    const own = open();
    own.mirror.systems.jobs.does(own.me, "take");
    expect(own.mirror.systems.jobs.sight()).toBeNull();
  });

  test("nobody gets into the car that is locked because of it", () => {
    const cars = [7, 8].map((id) => car(id, { look: carLook({ was: id }) }));
    const own = open({ cars });
    const seats = () => [7, 8].map((id) => own.mirror.hasSeat(own.numbered(id)));
    expect(seats()).toEqual([true, true]);
    own.hears(100.1, { cars, locked: 8 });
    expect(seats()).toEqual([true, false]);
    own.hears(100.2, { cars });
    expect(seats()).toEqual([true, true]);
    // One without a number is not the car with number 0.
    expect(own.mirror.hasSeat(own.mirror.free(must(FLEET[0]), [1, 2, 3], 0.5, 1, 2, 0))).toBe(true);
  });

  test("the very first car of a town can be the one that is locked", () => {
    const cars = [car(1, { look: carLook({ was: 1 }) })];
    const own = open({ cars });
    expect(own.mirror.hasSeat(own.numbered(1))).toBe(true);
    own.hears(100.1, { cars, locked: 1 });
    expect(own.mirror.hasSeat(own.numbered(1))).toBe(false);
  });
});

describe("after a break in the connection", () => {
  test("the helicopter, the job, the table and who watches them are still there until there is news", () => {
    const own = open();
    const { mirror, me } = own;
    const air: Flying = {
      ...{ ...near(0, 0), h: 9, dir: 1, lx: 1, ly: 2, sees: true, whole: 1, falls: false },
      ...{ army: false, gun: "off", gx: 3, gy: 4 },
    };
    const [job, table] = [{ part: 0.5 }, { game: "one" }] as never[];
    const watched = { nerves: 1, blind: false, card: null, told: false } as const;
    me.seat = { place: {} } as never;
    own.hears(100.1, { air, job: must(job), table: must(table), watched, barred: [4] });
    own.shows(100.1);
    mirror.forget();
    const all = () => [
      mirror.systems.jobs.sight(),
      mirror.systems.casinos.view(),
      mirror.systems.casinos.watched(),
      mirror.systems.casinos.barred(),
    ];
    expect([mirror.systems.helicopters.flying, ...all()]).toEqual([air, job, table, watched, [4]]);
    own.shows(100.2);
    expect([mirror.systems.helicopters.flying, ...all()]).toEqual([air, job, table, watched, [4]]);
  });

  test("the car that is locked is still that one, for who sits in it", () => {
    const cars = [car(8, { look: carLook({ aboard: 0 }) })];
    const own = open({ cars });
    own.hears(100.1, { cars, locked: 8 });
    const locked = own.numbered(8);
    own.me.hero.rides = locked;
    own.mirror.forget();
    expect(own.mirror.hasSeat(locked)).toBe(false);
  });
  test("news from before they sat down is still old", () => {
    const own = open();
    own.mirror.pay(1);
    own.me.seat = { place: {} } as never;
    own.mirror.systems.casinos.sit(own.me, {} as never, 3, 2);
    own.hears(100.1, { ack: 1 });
    own.mirror.forget();
    own.hears(100.2, { ack: 1, table: { game: "one" } as never });
    expect(own.mirror.systems.casinos.view()).toBeNull();
  });
  test("what they let go of right after it falls as always, and then goes to where the town has it", () => {
    const cars = [car(7, { look: carLook({ aboard: 0 }) })];
    const own = open({ cars });
    const held = own.numbered(7);
    own.me.machines.holds = held;
    own.mirror.step();
    own.mirror.forget();
    own.shows(200);
    own.me.machines.holds = null;
    own.mirror.step();
    const roll = vi.spyOn(own.mirror, "roll").mockImplementation(() => {});
    own.hears(202, { cars });
    own.shows(202);
    own.mirror.step();
    expect(roll.mock.calls).toEqual([[held]]);
    own.hears(202.3, { cars });
    own.shows(202.3);
    own.mirror.step();
    expect(roll).toHaveBeenCalledTimes(1);
  });

  const bag = { id: 5, what: "cash" as const, ...near(1, 1), h: 0 };
  const lies = ({ mirror }: Own) => mirror.systems.finds.all.map((d) => d.id);
  test("a bag that they took lies there again when the town begins again from before that", () => {
    const own = open();
    own.mirror.pay(1);
    own.mirror.pay(2);
    own.hears(100.1, { ack: 2, drops: [bag] });
    own.mirror.systems.finds.picksUp(own.me, must(own.mirror.systems.finds.all[0]));
    own.hears(100.2, { ack: 2, drops: [bag] });
    expect(lies(own)).toEqual([]);
    own.mirror.forget();
    own.hears(100.3, { ack: 0, drops: [bag] });
    expect(lies(own)).toEqual([5]);
  });
  test("a bag that they took a moment before a short break stays away until the town knows", () => {
    const own = open();
    own.hears(100.1, { drops: [bag] });
    own.mirror.systems.finds.picksUp(own.me, must(own.mirror.systems.finds.all[0]));
    own.mirror.forget();
    own.hears(100.2, { drops: [bag] });
    expect(lies(own)).toEqual([]);
    own.hears(100.3, { ack: 1, drops: [bag] });
    expect(lies(own)).toEqual([5]);
  });
  test("a bag that they took stays away until the town knows, also when that counted further", () => {
    const own = open();
    own.hears(100.1, { drops: [bag] });
    own.mirror.systems.finds.picksUp(own.me, must(own.mirror.systems.finds.all[0]));
    // What they took is number 51 now.
    own.hears(100.2, { ack: 50, drops: [bag] });
    expect(lies(own)).toEqual([]);
    own.hears(100.3, { ack: 51, drops: [bag] });
    expect(lies(own)).toEqual([5]);
  });
});

describe("in a casino", () => {
  const [ONE, TWO] = [{ game: "one" }, { game: "two" }] as never[];
  /** They sit there, on this page. */
  const sits = ({ mirror, me }: Own, stool = 2) => {
    me.seat = { place: {} } as never;
    mirror.systems.casinos.sit(me, {} as never, 3, stool);
  };

  test("the table comes with the first message that knows they sit there", () => {
    const own = open();
    const { mirror, me } = own;
    own.hears(100.1, { table: must(ONE) });
    // They do not sit there.
    expect(mirror.systems.casinos.view()).toBeNull();
    me.seat = {} as never;
    own.hears(100.2, { table: must(ONE) });
    expect(mirror.systems.casinos.view()).toBe(ONE);
    mirror.pay(1);
    sits(own);
    expect(mirror.systems.casinos.view()).toBeNull();
    // It is still about where they were before.
    own.hears(100.3, { table: must(ONE), ack: 1 });
    expect(mirror.systems.casinos.view()).toBeNull();
    own.hears(100.4, { table: must(TWO), ack: 2 });
    expect(mirror.systems.casinos.view()).toBe(TWO);
    mirror.systems.casinos.stand();
    expect(mirror.systems.casinos.view()).toBeNull();
  });

  test("a town that begins again counts from the start, and so does the seat", () => {
    const own = open();
    own.mirror.pay(1);
    own.mirror.pay(2);
    sits(own);
    own.hears(100.1, { ack: 3 });
    own.mirror.forget();
    own.hears(100.2, { ack: 0, table: must(ONE) });
    expect(own.mirror.systems.casinos.view()).toBe(ONE);
  });

  test("they say where they sit, and in which shop", () => {
    const own = open();
    sits(own);
    Object.defineProperty(own.me, "shop", { value: 77 });
    sits(own, 4);
    expect(own.says().r).toEqual([
      ["sit", 0, 3, 2],
      ["sit", 77, 3, 4],
    ]);
  });

  test("what they bet is gone at once, and old news does not bring it back", () => {
    const own = open();
    const { mirror, me } = own;
    me.score = 100;
    mirror.pay(1);
    mirror.systems.casinos.ask(me, 5, 30);
    expect(me.score).toBe(70);
    own.hears(100.1, { ack: 1, money: 99 });
    expect(me.score).toBe(70);
    own.hears(100.2, { ack: 2, money: 69 });
    expect(me.score).toBe(69);
    // What they won comes with the answer to this.
    mirror.systems.casinos.stand();
    own.hears(100.3, { ack: 2, money: 1 });
    expect(me.score).toBe(69);
    own.hears(100.4, { ack: 3, money: 80 });
    expect(me.score).toBe(80);
  });

  test("who watches them, and who does not let them in, is what the town said last", () => {
    const own = open();
    const { casinos } = own.mirror.systems;
    expect([casinos.watched(), casinos.barred()]).toEqual([null, []]);
    const watched = { nerves: 1, blind: false, card: 5, told: false } as const;
    own.hears(100.1, { watched, barred: [4, 5] });
    expect([casinos.watched(), casinos.barred()]).toEqual([watched, [4, 5]]);
    casinos.cough();
    // At once, or they would cough twice.
    expect(casinos.watched()).toEqual({ ...watched, told: true });
    own.hears(100.2);
    expect([casinos.watched(), casinos.barred()]).toEqual([null, []]);
    casinos.cough();
    expect(casinos.watched()).toBeNull();
    expect(own.says().r).toEqual([["cough"], ["cough"]]);
  });
});
