/** What a page holds of what is at sea: what lies on a deck, oil and loose piers, and all of it after a break in the connection. See `pagepieces.test.ts`. */
import { afterEach, describe, expect, test, vi } from "vitest";
import { STEP } from "../drive/car";
import { FLEET } from "../drive/vehicles";
import type { Flying } from "../features/helicopters/types";
import { hashText } from "../map/num";
import { FOLK } from "../people/folk";
import type { Kind } from "../people/look";
import type { Loose } from "../play/loose";
import type { Rider } from "../play/vessel";
import { Vessel } from "../play/vessel";
import { car, carLook, folkLook, HERE, near, quiet, walker } from "./testnear";
import { must, onPage } from "./testpagepieces";
import type { NearOil, NearRaft } from "./wire";

const { open } = onPage();

afterEach(() => {
  vi.restoreAllMocks();
});
type Own = ReturnType<typeof open>;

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
    const over = vi.spyOn(own.mirror.systems.shells, "over");
    own.hears(100.1, { cars: [SHIP], drops: [drop], bags: [bag], pools: [pool] });
    const there = near(12, 4);
    expect(own.mirror.systems.finds.all).toEqual([
      { ...drop, ...there, much: 0, from: "", shop: 0 },
    ]);
    expect(own.mirror.systems.finds.marks).toEqual([{ ...bag, ...there }]);
    const { mine, ...fire } = pool;
    expect(own.mirror.systems.shells.pools).toEqual([{ ...fire, ...there, by: own.me, shop: 0 }]);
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
    mirror.systems.shells.pools.splice(0, 9, ...(pools as never[]));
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
