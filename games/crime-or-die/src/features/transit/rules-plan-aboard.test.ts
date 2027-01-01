/** What the phone says to somebody on board, and on a trip with the ferry. See `rules-plan.test.ts`. */
import { describe, expect, test, vi } from "vitest";
import type { Leg, Ride } from "../../map/journey";
import { onMap } from "../../map/stations";
import type { TransitStop } from "../../map/types";
import type { Friend } from "../../people/health";
import { doing, goalAt, onTheWay, rideOf, type TRIPS, until, waits } from "./testplans";
import {
  LINE,
  momentOf,
  NAMES,
  PIERS,
  type Planning,
  paperFerry,
  planner,
  STOP,
  spotAt,
  turned,
} from "./testtransit";

const { paper, rides, ferry, other, transitOf, stopAt, goes } = onTheWay();
/** As soon as its doors are open. */
const getsOff = (who: Planning) => {
  waits(who, () => who.world.choices().length > 0);
  const off = who.world.choices().find((c) => c.label === "Get off");
  if (!off) throw new Error("They cannot get off");
  off.act();
};

describe("on board", () => {
  /** Somebody in the train of their plan, right after they got on. */
  const rides2 = (title: keyof typeof TRIPS, more = {}) => until(goes(title, more), "ride");

  test("it counts the stops, each in their own train, and says it when theirs is there", () => {
    const [ann, bob] = [rides2("T1"), rides2("T1", { back: true })];
    for (const who of [ann, bob]) {
      const counts: number[] = [];
      for (let k = 0; k < 1600; k++) {
        const { step } = who.plan;
        if (step.do !== "ride") throw new Error(`It says ${step.do}`);
        if (counts.at(-1) !== step.stops) counts.push(step.stops);
        if (step.stops === 0) break;
        who.pass(0.25);
      }
      expect(counts).toEqual([3, 2, 1, 0]);
      const to = rideOf(who).to;
      const stop = stopAt(to.island, to.stop);
      expect(Math.hypot(who.hero.x - stop.x, who.hero.y - stop.y)).toBeLessThan(60);
      expect([who.plan.at, who.guide.goal]).toEqual([1, null]);
      getsOff(who);
      who.pass(0.2);
      expect([doing(who), who.plan.at]).toEqual(["last", 2]);
    }
  });

  test("who rides past their stop gets another plan from the next one, and the other goes on with theirs", () => {
    const short = { to: [760, 30] } as const;
    const [ann, bob] = [rides2("M1", short), rides2("M1", short)];
    for (const who of [ann, bob]) {
      waits(who, () => who.plan.step.do === "ride" && who.plan.step.stops === 0);
    }
    const old = ann.plan.journey;
    getsOff(bob);
    bob.pass(0.2);
    // As long as it stands there it goes on saying that this is the one.
    waits(ann, () => ann.world.choices().length > 0);
    while (ann.world.choices().length > 0) {
      expect(ann.plan.step).toMatchObject({ do: "ride", stops: 0 });
      expect(ann.plan.journey).toBe(old);
      ann.pass(0.25);
    }
    waits(ann, () => ann.plan.journey !== old);
    expect(ann.travels.now?.kind).toBe("ride");
    const next = ann.travels.ahead(ann.clock.now)[0]?.name;
    expect(next).toBe("Alder South");
    const { x, y } = stopAt(0, STOP.south);
    expect(ann.plan.journey?.legs[0]?.from).toMatchObject({ x, y });
    // The same plan until they are at that stop.
    const { journey } = ann.plan;
    ann.pass(1);
    expect(ann.plan.journey).toBe(journey);
    expect(["off", "ride"]).toContain(doing(ann));
    expect([doing(bob), bob.plan.goal?.name]).toEqual(["last", "Home"]);
  });

  /** In the train from Market to North, a few seconds after it left. */
  const northbound = (who: Planning, island = 0) => {
    const s = who.travels.walkOf(island, STOP.market).stations[0];
    const line = transitOf(island).lines[LINE.m1];
    if (!s || !line) throw new Error("no station");
    const [x, y] = onMap(s, 28, -3.7);
    const on = (t: number) => {
      const it = rides.standing(x, y, 2, t, ["metro"]);
      return it?.towards === `${NAMES[island]} North` && it.line === LINE.m1 ? it : null;
    };
    const time = momentOf((t) => on(t) !== null, who.clock.now);
    const id = on(time)?.id;
    if (!id) throw new Error("no train");
    who.travels.now = { kind: "ride", id, title: "M1", system: "metro", line };
    const asks = vi.spyOn(who.travels.trips, "plan");
    who.pass(time + 16 - who.clock.now);
    expect(who.travels.ahead(who.clock.now)[0]?.name).toBe(`${NAMES[island]} North`);
    return asks;
  };

  test("on the other island it knows the stops of that one", () => {
    const who = planner(paper);
    who.puts(...spotAt(4740, 30));
    who.plan.go(goalAt(4300, 200));
    who.pass(1);
    const asks = northbound(who, 1);
    const north = stopAt(1, STOP.north);
    expect(asks.mock.lastCall?.[0]).toMatchObject({ x: north.x, y: north.y });
    expect(who.plan.step).toEqual({ do: "off", at: "Birch North" });
  });

  test("who gets in the wrong one again is told so again, with a plan of then", () => {
    const who = planner(paper);
    who.puts(...spotAt(740, 30));
    who.plan.go(goalAt(300, 200));
    who.pass(1);
    const asks = northbound(who);
    expect(asks).toHaveBeenCalledTimes(1);
    const { now } = who.travels;
    who.puts(...spotAt(400, 30));
    who.pass(0.2);
    expect(asks).toHaveBeenCalledTimes(1);
    who.travels.now = now;
    who.pass(0.2);
    expect(asks).toHaveBeenCalledTimes(2);
    expect(who.plan.step).toEqual({ do: "off", at: "Alder North" });
    // And when nothing says where it goes, it still says to get off.
    vi.spyOn(who.travels, "ahead").mockReturnValue([]);
    who.pass(0.2);
    expect(who.plan.step).toEqual({ do: "off", at: "" });
    expect(asks).toHaveBeenCalledTimes(2);
  });

  test("another line that also comes to their stop is another one", () => {
    const who = goes("M1", { to: [760, 30] });
    const line = transitOf(0).lines[LINE.m2];
    const s = who.travels.walkOf(0, STOP.deep).stations[0];
    if (!s || !line) throw new Error("no station");
    const [x, y] = onMap(s, 0, -5.7);
    const time = momentOf((t) => rides.standing(x, y, 9, t, ["metro"]) !== null, who.clock.now);
    const it = rides.standing(x, y, 9, time, ["metro"]);
    if (!it) throw new Error("no train");
    who.travels.now = { kind: "ride", id: it.id, title: "M2", system: "metro", line };
    const asks = vi.spyOn(who.travels.trips, "plan");
    who.pass(time + 30 - who.clock.now);
    expect(who.travels.ahead(who.clock.now)[0]?.name).toBe("Alder Market");
    expect(asks).toHaveBeenCalledTimes(1);
    expect(who.plan.step).toEqual({ do: "off", at: "Alder Market" });
  });

  test("when another line is best from the next stop they get off, also when this one comes there too", () => {
    const who = planner(paper);
    who.puts(...spotAt(740, 30));
    who.plan.go(goalAt(1290, 30));
    who.pass(1);
    const own = rideOf(goes("M1"));
    const at = (stop: number): Ride["to"] => {
      const { name, x, y } = stopAt(0, stop);
      return { name, x, y, island: 0, stop };
    };
    // From North with the second line, to a stop that this train comes to as well.
    const [from, to] = [at(STOP.north), at(STOP.market)];
    const walk: Leg = {
      ...{ kind: "walk", from, to: from, metres: 0, seconds: 0, path: new Float32Array() },
    };
    const says = (line: number) => {
      who.plan.journey = null;
      const ride: Ride = { ...own, line, from, to, stops: 1 };
      const legs = [walk, ride, { ...walk, from: to, to }];
      const plan = vi.spyOn(who.travels.trips, "plan").mockClear();
      plan.mockReturnValue({ seconds: 9, onFoot: null, legs });
      const asks = northbound(who);
      expect(asks).toHaveBeenCalledTimes(1);
      return who.plan.step;
    };
    expect(says(LINE.m2)).toEqual({ do: "off", at: "Alder North" });
    expect(says(LINE.m1)).toMatchObject({ do: "ride", stops: 2 });
  });

  test("where the lines have other numbers it still knows its own, on both islands", () => {
    const own = paperFerry(turned);
    for (const [n, name] of NAMES.entries()) {
      const far = 4000 * n;
      const who = planner(own);
      who.puts(...spotAt(far + 150, 20));
      who.plan.go(goalAt(far + 1290, 30));
      who.pass(1);
      expect(who.plan.step).toEqual({ do: "walk", to: `${name} North`, exit: "A" });
      until(who, "ride");
      const line = own.city.islands[n]?.transit.lines[rideOf(who).line];
      expect(who.travels.now, name).toMatchObject({ kind: "ride", title: "M1", line });
      until(who, "last");
      who.obeys();
      who.pass(1);
      expect(who.plan.news, name).toEqual({ name: "Home", why: "there" });
    }
  });

  test("it never sends them the long way round in the one they are in", () => {
    const who = rides2("T1");
    const back = rideOf(goes("T1", { back: true }));
    const [elm, cross] = [stopAt(0, STOP.elm), stopAt(0, STOP.cross)];
    waits(who, () => who.travels.ahead(who.clock.now)[0]?.name === "Alder Cross");
    // From the next stop the best is now one stop back. This one gets there too, but only after the end of its line.
    const at = (s: TransitStop, stop: number) => ({
      name: s.name,
      x: s.x,
      y: s.y,
      island: 0,
      stop,
    });
    const ride: Ride = { ...back, from: at(cross, STOP.cross), to: at(elm, STOP.elm), stops: 1 };
    const walk = { kind: "walk", from: ride.from, to: ride.from, metres: 0, seconds: 0 } as const;
    const first: Leg = { ...walk, path: new Float32Array() };
    vi.spyOn(who.travels.trips, "plan").mockReturnValue({
      ...{
        seconds: 1,
        onFoot: null,
        legs: [first, ride, { ...first, from: ride.to, to: ride.to }],
      },
    });
    who.plan.journey = null;
    who.pass(0.25);
    expect(who.plan.step).toEqual({ do: "off", at: "Alder Cross" });
    expect([who.plan.at, rideOf(who).stops]).toEqual([0, 1]);
  });

  test("where they got off: by the station they are in, and on the street by how close it is", () => {
    const ends = () => rides2("M1", { to: [760, 30] });
    const inside = (island: number, stop: number) => {
      const who = ends();
      const old = who.plan.journey;
      const s = stopAt(0, STOP.market);
      // So close to their stop that only the station tells the two apart.
      const walk = who.travels.walkOf(island, stop);
      const [station] = walk.stations;
      if (!station) throw new Error("no station");
      const on = { kind: "floor", station, floor: 1 } as const;
      who.puts(s.x, s.y);
      who.travels.now = { kind: "station", island, stop, walk, at: { on, z: 0 } };
      who.plan.look(who.clock.now);
      return who.plan.journey === old;
    };
    expect([inside(0, STOP.market), inside(0, STOP.south), inside(1, STOP.market)]).toEqual([
      ...[true, false, false],
    ]);
    const street = (along: number) => {
      const who = ends();
      const old = who.plan.journey;
      who.puts(...spotAt(along, 0));
      who.plan.look(who.clock.now);
      return who.plan.journey === old;
    };
    // The exit lies 27 metres further than the middle of the stop. Close to one of the two is enough.
    expect([689.5, 690.5, 750, 836, 838].map(street)).toEqual([false, true, true, true, false]);
  });

  test("the wrong one: off at the next stop, or on when that one goes there too in the end", () => {
    const [ann, bob] = [goes("M1", { from: [740, 30] }), planner(paper)];
    bob.puts(...spotAt(740, 30));
    bob.plan.go(goalAt(300, 200));
    bob.pass(1);
    const north = stopAt(0, STOP.north);
    for (const who of [ann, bob]) {
      const asks = northbound(who);
      const [next] = who.travels.ahead(who.clock.now);
      // What is best from there, at the moment when they are there. And that is asked once.
      const [from, , then] = asks.mock.lastCall ?? [];
      expect([from?.x, from?.y]).toEqual([north.x, north.y]);
      expect(then).toBeCloseTo(who.clock.now + (next?.seconds ?? 0), 9);
      if (who === ann) {
        // North, Market and then South.
        expect(ann.plan.step).toEqual({ do: "ride", ride: rideOf(ann), stops: 3 });
        expect([ann.plan.at, rideOf(ann).stops]).toEqual([1, 3]);
      }
      who.pass(1);
      expect(asks).toHaveBeenCalledTimes(1);
      expect(who.guide.goal).toBeNull();
    }
    // From the second look on it does not count the stop where it turns round.
    const ride = rideOf(ann);
    expect(ride).toMatchObject({ from: { name: "Alder North" }, to: { name: "Alder South" } });
    expect(ann.plan.step).toEqual({ do: "ride", ride, stops: 2 });
    expect(bob.plan.step).toEqual({ do: "off", at: "Alder North" });
  });

  test("the right line before it turned round at its first stop is the right one already", () => {
    const who = goes("M1");
    const asks = northbound(who);
    // It still comes to North, where they wanted to get on, and that stop does not count.
    expect(who.plan.step).toEqual({ do: "ride", ride: rideOf(who), stops: 2 });
    expect(asks).not.toHaveBeenCalled();
  });

  test("who gets off somewhere else gets a new plan from there, and who gets off right goes on with the old one", () => {
    const [ann, bob] = [rides2("T1"), rides2("T1")];
    const old = ann.plan.journey;
    waits(ann, () => ann.plan.step.do === "ride" && ann.plan.step.stops < 3);
    waits(ann, () => ann.world.choices().length > 0);
    getsOff(ann);
    ann.pass(1.1);
    expect(ann.plan.journey).not.toBe(old);
    expect(ann.plan.at).toBe(0);
    expect(["walk", "wait", "platform", "last"]).toContain(doing(ann));
    const same = bob.plan.journey;
    waits(bob, () => bob.plan.step.do === "ride" && bob.plan.step.stops === 0);
    getsOff(bob);
    bob.pass(1.1);
    expect([bob.plan.journey === same, bob.plan.at, doing(bob)]).toEqual([true, 2, "last"]);
  });
});

describe("with the ferry", () => {
  /** Somebody beside their landing, and a ship under them when the test says so. */
  const sailor = (more = {}) => {
    const who = goes("Ferry", more);
    let on: number | null = null;
    // Of whichever line: the city knows which one a ship belongs to.
    vi.spyOn(who.world, "ferry").mockImplementation(() =>
      on === null ? null : who.flow.ferries.at(on, who.world.time),
    );
    const sails = (n: number | null) => {
      on = n;
    };
    return { ...who, sails };
  };
  /** A moment when this ship is like that. */
  const shipAt = (from: number, is: (s: ReturnType<typeof ferry.at>) => boolean) =>
    momentOf((t) => is(ferry.at(0, t)), from);

  test("to its landing, and there it says when it leaves or when it comes", () => {
    const who = sailor();
    expect(who.plan.step).toEqual({ do: "walk", to: "Alder landing" });
    const ride = rideOf(who);
    expect(ride.system).toBe("ferry");
    who.puts(ride.from.x, ride.from.y);
    who.pass(0.2);
    who.pass(0.2);
    const seen = new Set<boolean>();
    for (let k = 0; k < 200; k++) {
      who.pass(1);
      const next = ferry.next(0, who.clock.now);
      expect(who.plan.step).toEqual({ do: "board", ride, here: next.here, seconds: next.seconds });
      seen.add(next.here);
    }
    expect(seen).toEqual(new Set([true, false]));
  });

  test("on its deck: how long until it is there, from before it leaves until it lies at the other side", () => {
    const who = sailor();
    const ride = rideOf(who);
    // On board before the guide says that they are there.
    expect(who.guide.goal?.name).toBe("Alder landing");
    who.sails(0);
    const at = (t: number) => {
      who.pass(t - who.clock.now);
      return who.plan.step;
    };
    const lies = shipAt(who.clock.now, (s) => s.at === 0 && s.left < 30 && s.left > 5);
    expect(at(lies)).toEqual({
      ...{ do: "sail", ride },
      seconds: ferry.at(0, lies).left + ferry.takes,
    });
    expect([who.plan.at, who.guide.goal]).toEqual([1, null]);
    const sea = shipAt(lies, (s) => s.at === null);
    expect(at(sea + 20)).toEqual({ do: "sail", ride, seconds: ferry.at(0, sea + 20).left });
    const there = shipAt(sea, (s) => s.at === 1);
    expect(at(there)).toEqual({ do: "sail", ride, seconds: 0 });
    who.sails(null);
    who.puts(...spotAt(...PIERS[1]));
    who.pass(0.2);
    expect([doing(who), who.plan.at]).toEqual(["last", 2]);
  });

  test("one that is not in the plan: as long as it lies there they can walk off, and at sea it says where it goes", () => {
    const who = sailor();
    const asks = vi.spyOn(who.travels.trips, "plan");
    // The one that goes back, from the other side, and a goal on the land where it lies: so the ferry is in no plan.
    who.clock.now = shipAt(who.clock.now, (s) => s.at === 1 && s.left < 30);
    who.sails(0);
    who.puts(...spotAt(4050, 300));
    who.plan.go(goalAt(4100, 320, "Bar"));
    who.pass(0.2);
    expect(who.plan.journey?.legs.some((l) => l.kind === "ride")).toBe(false);
    expect([doing(who), who.guide.goal?.name]).toEqual(["last", "Bar"]);
    const sea = shipAt(who.clock.now, (s) => s.at === null);
    asks.mockClear();
    who.pass(sea + 3 - who.clock.now);
    expect(who.plan.step).toEqual({ do: "off", at: "Alder landing" });
    const [from, , then] = asks.mock.lastCall ?? [];
    const ship = ferry.at(0, who.clock.now);
    expect(from).toEqual(ferry.ends[0]);
    expect(then).toBeCloseTo(who.clock.now + ship.left, 9);
    // That is asked once for a crossing, and then the way back is in the plan.
    who.pass(1);
    expect(asks).toHaveBeenCalledTimes(1);
    expect(who.plan.journey?.legs.some((l) => l.kind === "ride" && l.system === "ferry")).toBe(
      true,
    );
    expect(who.guide.goal).toBeNull();
  });

  test("a friend who moves far while they are at sea makes another plan from the other side, each time", () => {
    const who = sailor();
    const [x, y] = spotAt(3990, 300);
    const bo: Friend = { id: "b", name: "Bo", x, y, h: 0, shop: 0, state: "walk" };
    who.world.friends = [bo];
    who.plan.go({ name: "Bo", friend: "b", x, y });
    who.pass(0.2);
    who.sails(0);
    const sea = shipAt(who.clock.now, (s) => s.at === null && s.to === 1);
    who.pass(sea + 2 - who.clock.now);
    expect(doing(who)).toBe("sail");
    const asks = vi.spyOn(who.travels.trips, "plan").mockReturnValue(null);
    for (const [k, along] of [4600, 5200].entries()) {
      const [fx, fy] = spotAt(along, 300);
      Object.assign(bo, { x: fx, y: fy });
      who.pass(8.1);
      expect(asks, `${along}`).toHaveBeenCalledTimes(k + 1);
      expect(asks.mock.lastCall?.slice(0, 2)).toMatchObject([ferry.ends[1], { x: fx, y: fy }]);
      expect(who.plan.step).toEqual({ do: "off", at: "Birch landing" });
    }
  });

  test("a ship of another line is the wrong one: nothing to say while it lies there, and at sea where it really goes", () => {
    const wrong = other.first;
    const shipOf = (from: number, is: (s: ReturnType<typeof other.at>) => boolean) =>
      momentOf((t) => is(other.at(wrong, t)), from);
    // At both of its landings, so it goes to each of the two islands.
    for (const end of [0, 1] as const) {
      const who = sailor();
      const old = who.plan.journey;
      const lies = shipOf(who.clock.now, (s) => s.at === end && s.left < 30 && s.left > 5);
      // Who stands on its deck goes on with their own plan: to the landing of the other one. Nothing better turns up meanwhile.
      const nothing = vi.spyOn(who.travels.trips, "plan").mockReturnValue(null);
      who.sails(wrong);
      who.pass(lies - who.clock.now);
      expect(who.plan.step, `${end}`).toEqual({ do: "walk", to: "Alder landing" });
      expect([who.plan.at, who.plan.journey === old]).toEqual([0, true]);
      nothing.mockRestore();
      const sea = shipOf(lies, (s) => s.at === null);
      who.pass(sea + 2 - who.clock.now);
      const to = other.ends[end === 0 ? 1 : 0];
      expect(who.plan.step).toEqual({ do: "off", at: to.name });
      expect(to.name).toBe(end === 0 ? "Alder quay" : "Birch quay");
      // And from there on: from that landing, and not from that of the line in the plan.
      expect(who.plan.journey?.legs[0]?.from).toMatchObject({ x: to.x, y: to.y });
    }
  });

  test("with two ferries in the plan it is the one that they are at now", () => {
    const who = sailor();
    const there = rideOf(who);
    const walk = (at: Ride["to"]): Leg => ({
      ...{ kind: "walk", from: at, to: at, metres: 0, seconds: 0, path: new Float32Array() },
    });
    const back: Ride = { ...there, from: there.to, to: there.from, towards: "Alder" };
    const legs = [walk(there.from), there, walk(there.to), back, walk(back.to)];
    vi.spyOn(who.travels.trips, "plan").mockReturnValue({ seconds: 900, onFoot: null, legs });
    who.plan.go(goalAt(1400, 300));
    who.pass(0.1);
    who.plan.at = 2;
    who.sails(0);
    const lies = shipAt(who.clock.now, (s) => s.at === 1 && s.left < 30);
    who.world.time = who.clock.now = lies;
    who.plan.look(who.clock.now);
    const seconds = ferry.at(0, lies).left + ferry.takes;
    expect([who.plan.step, who.plan.at]).toEqual([{ do: "sail", ride: back, seconds }, 3]);
  });

  test("a friend who leaves the city while they are at sea ends the trip right there", () => {
    const who = sailor();
    const [x, y] = spotAt(3990, 300);
    const bo: Friend = { id: "b", name: "Bo", x, y, h: 0, shop: 0, state: "walk" };
    const cy: Friend = { ...bo, id: "c", name: "Cy" };
    who.world.friends = [cy, bo];
    who.plan.go({ name: "Bo", friend: "b", x, y });
    who.pass(0.2);
    who.sails(0);
    const sea = shipAt(who.clock.now, (s) => s.at === null && s.to === 1);
    who.pass(sea + 2 - who.clock.now);
    expect(doing(who)).toBe("sail");
    who.world.friends = [cy];
    who.pass(0.2);
    expect([doing(who), who.plan.goal, who.plan.news]).toEqual([
      ...["nothing", null, { name: "Bo", why: "gone" }],
    ]);
  });

  test("when its line is gone from the city it still leads to where it was", () => {
    const who = sailor();
    const ride = rideOf(who);
    vi.spyOn(who.flow.ferries, "called").mockReturnValue(null);
    who.puts(ride.from.x, ride.from.y);
    who.pass(0.2);
    who.pass(0.2);
    expect(who.plan.step).toEqual({ do: "board", ride, here: false, seconds: 0 });
  });
});
