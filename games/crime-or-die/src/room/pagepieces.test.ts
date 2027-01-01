/**
 * What a page holds of single features, between two messages of the owner's device: the helicopter, the cranes of the others, the job and the
 * casino. What lies on a deck, oil and loose piers, and a break in the connection: `pagepieces-sea.test.ts`. Every number stands where it just
 * counts, and just does not.
 *
 * It looks at what a page shows and sends, and not at who holds it. So it stays as it is when that code moves.
 */
import { afterEach, describe, expect, test, vi } from "vitest";
import { FLEET } from "../drive/vehicles";
import type { Flying } from "../features/helicopters/types";
import type { JobSight } from "../features/jobs/types";
import type { Hook, Machine } from "../traffic/atwork";
import { car, carLook, HERE, near } from "./testnear";
import type { NearCrane } from "./wire";
import { must, onPage } from "./testpagepieces";


const { open } = onPage();

afterEach(() => {
  vi.restoreAllMocks();
});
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
