/**
 * What the phone says to two who travel over lines on paper: see `testtransit.ts`. One walks away from a plan while the other follows
 * theirs, and they stand at two sides of one stop. In a real city: `planincity.test.ts` and `ferrytrip.test.ts`.
 */
import { describe, expect, test, vi } from "vitest";
import { type Journey, type Leg, leavingAt, type Ride } from "../../map/journey";
import { onMap } from "../../map/stations";
import type { Island, TransitStop } from "../../map/types";
import type { Friend } from "../../people/health";
import type { Goal } from "../../play/goal";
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

const paper = paperFerry();
const { city, rides, line: ferry, other } = paper;
const transitOf = (island: number) => (city.islands[island] as Island).transit;
const stopAt = (island: number, stop: number) => transitOf(island).stops[stop] as TransitStop;
const goalAt = (along: number, left: number, name = "Home"): Goal => {
  const [x, y] = spotAt(along, left);
  return { name, x, y };
};
const rideOf = ({ plan }: Planning): Ride => {
  const ride = plan.journey?.legs.find((l) => l.kind === "ride");
  if (ride?.kind !== "ride") throw new Error("There is no ride in the plan");
  return ride;
};
const doing = ({ plan }: Planning) => plan.step.do;

/** Places to go from and to, with the line that is the best way between them at some moment. */
const TRIPS = {
  M1: [150, 20, 1290, 30],
  E1: [150, 420, 1110, 430],
  T1: [205, 805, 1190, 830],
  "Bus B1": [230, 1215, 1280, 1230],
  Train: [150, 1620, 5200, 1620],
  Ferry: [1560, 300, 3990, 300],
} as const;
type Spot2 = readonly [along: number, left: number];
/** Somebody on their way with that line, one second after they asked. `from` and `to`: not the whole way of `TRIPS`. */
function goes(
  title: keyof typeof TRIPS,
  more: { back?: boolean; from?: Spot2; to?: Spot2 } = {},
): Planning {
  const [a, b, c, d] = TRIPS[title];
  const ends: readonly [Spot2, Spot2] = [more.from ?? [a, b], more.to ?? [c, d]];
  const [from, to] = more.back ? [ends[1], ends[0]] : ends;
  for (let now = 200.013; now < 1500; now += 5) {
    const who = planner(paper, now);
    who.puts(...spotAt(from[0], from[1]));
    who.plan.go(goalAt(to[0], to[1]));
    who.pass(1);
    const all = who.plan.journey?.legs.filter((l) => l.kind === "ride") ?? [];
    if (all.length === 1 && all[0]?.title === title) return who;
  }
  throw new Error(`Nobody takes ${title}`);
}
/** Does what it says until it says that. */
const until = (who: Planning, what: string, most = 900) => {
  for (let k = 0; k < most; k++) {
    if (doing(who) === what) return who;
    who.obeys();
  }
  throw new Error(`It never says ${what}, but ${doing(who)}`);
};
/** Lets the time pass in small steps, until it is so. */
const waits = (who: Planning, is: () => boolean, most = 900) => {
  for (let k = 0; k < most * 4; k++) {
    if (is()) return;
    who.pass(0.25);
  }
  throw new Error("That never comes");
};
/** As soon as its doors are open. */
const getsOff = (who: Planning) => {
  waits(who, () => who.world.choices().length > 0);
  const off = who.world.choices().find((c) => c.label === "Get off");
  if (!off) throw new Error("They cannot get off");
  off.act();
};

describe("whoever does what it says", () => {
  test("gets there with every line, two at a time, each to where they want to be", () => {
    for (const title of ["M1", "E1", "T1", "Bus B1", "Train"] as const) {
      const both = [goes(title), goes(title, { back: true })];
      const said = both.map((): string[] => []);
      for (let k = 0; k < 1200 && both.some((w) => w.plan.goal); k++) {
        both.forEach((who, n) => {
          if (!who.plan.goal) return;
          const own = said[n] as string[];
          if (own.at(-1) !== doing(who)) own.push(doing(who));
          who.obeys();
        });
      }
      const way = ["walk", "wait", "ride", "last"];
      expect(said, title).toEqual([way, way]);
      for (const { plan, guide } of both) {
        expect(plan.news, title).toEqual({ name: "Home", why: "there" });
        expect([plan.goal, plan.journey, plan.at, doing({ plan } as Planning)]).toEqual([
          ...[null, null, 0, "nothing"],
        ]);
        expect(guide.goal).toBeNull();
      }
    }
  });

  test("on foot when nothing that drives is quicker, and a goal of their own stays as it was", () => {
    const [ann, bob] = [planner(paper), planner(paper)];
    ann.puts(...spotAt(750, 650));
    const to = goalAt(760, 820, "Bar");
    ann.plan.go(to);
    expect([ann.plan.goal, ann.plan.goal === to]).toEqual([to, false]);
    ann.pass(1);
    expect(ann.plan.journey?.legs.map((l) => l.kind)).toEqual(["walk"]);
    expect([doing(ann), ann.guide.goal?.name]).toEqual(["last", "Bar"]);
    expect([doing(bob), bob.plan.goal, bob.guide.goal]).toEqual(["nothing", null, null]);
    ann.obeys();
    ann.pass(1);
    expect(ann.plan.news).toEqual({ name: "Bar", why: "there" });
    // The next trip begins without the news of the last one.
    ann.plan.go(goalAt(200, 30, "Hotel"));
    expect([ann.plan.news, ann.plan.goal?.name]).toEqual([null, "Hotel"]);
    ann.plan.stop();
    expect([ann.plan.goal, ann.plan.news, doing(ann)]).toEqual([null, null, "nothing"]);
  });

  test("with a change on the way: each leg in its turn, and the other line is not taken for this one", () => {
    const both: Planning[] = [];
    for (let now = 200.013; both.length < 2 && now < 2500; now += 5) {
      const who = planner(paper, now);
      who.puts(...spotAt(150, 20));
      who.plan.go(goalAt(740, 620));
      who.pass(1);
      const legs = who.plan.journey?.legs.flatMap((l) => (l.kind === "ride" ? [l.title] : []));
      if (legs?.join(" ") === "M1 M2") both.push(who);
    }
    expect(both).toHaveLength(2);
    const said = both.map((): string[] => []);
    const first = both.map((who) => who.plan.journey);
    for (let k = 0; k < 900 && both.some((w) => w.plan.goal); k++) {
      both.forEach((who, n) => {
        // The second one begins a while later, so they are in different legs.
        if (!who.plan.goal || k < n * 90) return;
        const own = said[n] as string[];
        const now = `${doing(who)} ${who.plan.at}`;
        if (own.at(-1) !== now) own.push(now);
        if (who.plan.journey) expect(who.plan.journey).toBe(first[n]);
        who.obeys();
      });
    }
    const all = ["walk 0", "wait 0", "ride 1", "wait 2", "ride 3", "last 4"];
    expect(said[0]).toEqual(all);
    expect(said[1]?.at(-1)).toBe("last 4");
    expect(both.map((w) => w.plan.news?.why)).toEqual(["there", "there"]);
  });

  test("another trip at once gets a plan at once, and stopping takes the guide along", () => {
    const who = planner(paper);
    const asks = vi.spyOn(who.travels.trips, "plan");
    who.plan.go(goalAt(300, 200));
    who.pass(0.1);
    expect([asks.mock.calls.length, who.guide.goal?.name]).toEqual([1, "Home"]);
    who.plan.go(goalAt(300, 400, "Bar"));
    expect(who.guide.goal).toBeNull();
    who.pass(0.1);
    expect([asks.mock.calls.length, who.guide.goal?.name]).toEqual([2, "Bar"]);
    who.plan.stop();
    expect(who.guide.goal).toBeNull();
  });

  test("the guide is sent once to one place, also after a friend who walks on", () => {
    const [ann, bob] = [goes("M1"), planner(paper)];
    const [x, y] = spotAt(300, 200);
    const bo: Friend = { id: "b", name: "Bo", x, y, h: 0, shop: 0, state: "walk" };
    bob.world.friends = [bo];
    bob.plan.go({ name: "Bo", friend: "b", x, y });
    bob.pass(1);
    const sent = [ann, bob].map((who) => vi.spyOn(who.guide, "go"));
    for (let k = 0; k < 6; k++) {
      bo.x += 3;
      for (const who of [ann, bob]) who.pass(0.25);
    }
    expect(sent.map((s) => s.mock.calls.length)).toEqual([0, 0]);
    expect([ann.guide.goal?.name, bob.guide.goal?.friend]).toEqual(["Alder North", "b"]);
  });

  test("without a goal or without trains it says nothing", () => {
    const ann = planner(paper);
    ann.pass(5);
    expect([doing(ann), ann.plan.journey]).toEqual(["nothing", null]);
    ann.plan.go(goalAt(1290, 30));
    Object.assign(ann.world, { travels: null });
    ann.plan.look(300);
    expect([doing(ann), ann.plan.journey]).toEqual(["nothing", null]);
  });

  test("where no way goes it says so, and asks again a second later and not before", () => {
    const who = planner(paper);
    const asks = vi.spyOn(who.travels.trips, "plan").mockReturnValue(null);
    who.guide.go(goalAt(300, 0));
    who.plan.go(goalAt(1290, 30));
    who.pass(0.5);
    expect([doing(who), who.guide.goal, asks.mock.calls.length]).toEqual(["nothing", null, 1]);
    who.pass(0.9);
    expect(asks).toHaveBeenCalledTimes(1);
    who.pass(0.2);
    expect(asks).toHaveBeenCalledTimes(2);
    const { hero, clock } = who;
    const [from, to, time] = asks.mock.lastCall ?? [];
    expect([from, to?.x, time]).toEqual([hero, who.plan.goal?.x, clock.now]);
  });

  test("from the sea or to it the trip goes by the closest stop", () => {
    const who = planner(paper);
    const asks = vi.spyOn(who.travels.trips, "plan");
    who.puts(...spotAt(2000, -400));
    who.plan.go(goalAt(3000, 2400));
    who.pass(1);
    const [from, to] = asks.mock.lastCall ?? [];
    const near = (o: { x: number; y: number }) =>
      [0, 1]
        .flatMap((i) => transitOf(i).stops)
        .sort((p, q) => Math.hypot(p.x - o.x, p.y - o.y) - Math.hypot(q.x - o.x, q.y - o.y))[0];
    const [a, b] = [near(who.hero), near(goalAt(3000, 2400))];
    expect([from, to]).toEqual([
      { x: a?.x, y: a?.y },
      { x: b?.x, y: b?.y },
    ]);
    expect(from).not.toEqual(to);
  });
});

describe("before they get on", () => {
  test("it leads to the exit of the station, and counts down there until the train comes", () => {
    const who = goes("M1");
    const ride = rideOf(who);
    const to = who.plan.journey?.legs[0]?.to;
    expect(who.plan.step).toEqual({ do: "walk", to: "Alder North", exit: "A" });
    expect(who.guide.goal).toEqual({ name: "Alder North", x: to?.x, y: to?.y });
    // First before its stairs, and then down on the platform.
    until(who, "wait").obeys();
    const { step } = who.plan;
    if (step.do !== "wait") throw new Error("It does not say to wait");
    expect(who.travels.now?.kind).toBe("station");
    expect(step).toMatchObject({ ride, towards: "Alder South", over: false });
    const line = transitOf(0).lines[LINE.m1];
    expect(line?.name).toBe("M1");
    const sign = who.world.board()?.list.find((d) => d.towards === "Alder South");
    expect(step.seconds).toBe(sign?.in);
    expect(who.guide.goal).toBeNull();
    // Down to nothing, when it stands before them.
    waits(who, () => who.world.choices().some((c) => c.label === "Get on M1 to Alder South"));
    expect(who.plan.step).toEqual({
      ...{ do: "wait", ride, towards: "Alder South", seconds: 0, over: false },
    });
  });

  test("before the stairs it goes by the timetable, and on the wrong platform it says so", () => {
    const [ann, bob] = [goes("M1"), goes("M1")];
    const s = ann.travels.walkOf(0, STOP.north).stations[0];
    if (!s) throw new Error("no station");
    // At the place where the guide brings them, but on the street. There the sign is about the whole stop.
    ann.obeys();
    expect(ann.plan.step).toMatchObject({ do: "wait", over: false });
    const signs = [1, 2].map((floor) => {
      const walk = bob.travels.walkOf(0, STOP.north);
      const free = walk.onPlatform(s, floor, ...onMap(s, 5, floor === 1 ? 6 : -6));
      bob.puts(free.x, free.y);
      bob.travels.now = { kind: "station", island: 0, stop: STOP.north, walk, at: free.at };
      bob.plan.look(bob.clock.now);
      const { step } = bob.plan;
      return step.do === "wait" ? [step.over, step.seconds] : null;
    });
    // By the timetable, when the sign here does not have it.
    const [leg] = leavingAt({ legs: [rideOf(bob)], onFoot: null }, bob.clock.now).legs;
    expect(signs.map((o) => o?.[0]).sort()).toEqual([false, true]);
    expect(signs.find((o) => o?.[0] === true)?.[1]).toBeCloseTo((leg as Ride).wait, 9);
  });

  test("in another station, or at a stop of another kind with the same name, they are not there", () => {
    const who = goes("M1");
    const at = (island: number, stop: number) => {
      const walk = who.travels.walkOf(island, stop);
      const [s] = walk.stations;
      if (!s) throw new Error("no station");
      const free = walk.onPlatform(s, 1, ...onMap(s, 5, 6));
      who.puts(free.x, free.y);
      who.travels.now = { kind: "station", island, stop, walk, at: free.at };
      who.plan.look(who.clock.now);
      return doing(who);
    };
    expect([at(0, STOP.north), at(0, STOP.south), at(1, STOP.north)]).toEqual([
      ...["wait", "walk", "walk"],
    ]);
    // A bus that calls itself the same: nothing of the metro is on its sign.
    vi.spyOn(who.world, "board").mockReturnValue({ name: "Alder North", list: [] });
    vi.spyOn(who.world, "choices").mockReturnValue([]);
    who.puts(...spotAt(600, 200));
    who.plan.look(who.clock.now);
    expect(doing(who)).toBe("walk");
  });

  test("of a tram: first to the road, then onto its platform, on the side where it stops", () => {
    for (const back of [false, true]) {
      const who = goes("T1", { back });
      const spot = vi.spyOn(who.travels, "tramSpot");
      who.pass(0.2);
      const ride = rideOf(who);
      const towards = back ? "Alder Elm" : "Alder Kerb";
      // It was asked once before this spy, and never again for the same ride.
      for (let k = 0; k < 4; k++) who.pass(0.2);
      expect(spot).not.toHaveBeenCalled();
      const own = who.travels.tramSpot(0, ride.from.stop, "T1", towards, who.clock.now);
      expect(who.guide.goal).toMatchObject({ name: ride.from.name, x: own?.x, y: own?.y });
      // There, as far as the guide goes. But with one foot beside the platform.
      const at = { x: own?.x ?? 0, y: own?.y ?? 0 };
      who.puts(at.x + 4 * 0.8, at.y + 4 * 0.6);
      // Not while one stands there: that they could take from here as well.
      waits(who, () => doing(who) === "platform");
      expect(who.plan.step).toEqual({ do: "platform", ride, towards });
      who.puts(at.x, at.y);
      who.pass(0.2);
      expect(who.plan.step).toMatchObject({ do: "wait", ride, towards, over: false });
    }
  });

  test("right down on the platform the guide has nothing to do any more, and nobody asks for a ship there", () => {
    const who = goes("M1");
    const ship = vi.spyOn(who.world, "ferry");
    expect(who.guide.goal?.name).toBe("Alder North");
    expect(who.boards(rideOf(who))).toBe(true);
    ship.mockClear();
    who.pass(0.2);
    expect([doing(who), who.guide.goal]).toEqual(["wait", null]);
    expect(ship).not.toHaveBeenCalled();
    who.puts(who.hero.x, who.hero.y);
    who.pass(0.2);
    expect(ship).toHaveBeenCalled();
  });

  test("a tram that stops across the road: it says that they stand on the wrong side", () => {
    // Both from a stop in the middle, each to another end.
    const [ann, bob] = [
      goes("T1", { from: [540, 815] }),
      goes("T1", { from: [845, 815], to: [205, 830] }),
    ];
    for (const [who, stop, towards, spots] of [
      [ann, STOP.cross, "Alder Kerb", [4.4, -4.4]],
      [bob, STOP.oak, "Alder Elm", [2, -1]],
    ] as const) {
      const sides = spots.map((b) => {
        who.puts(...onMap(stopAt(0, stop), 3, b));
        who.plan.look(who.clock.now);
        const { step } = who.plan;
        if (step.do !== "wait") throw new Error(`It says ${step.do}`);
        expect(step.towards).toBe(towards);
        return step.over;
      });
      expect(sides, towards).toEqual(who === ann ? [false, true] : [true, false]);
    }
  });

  test("the railway on one island goes to its last stop there, and not to the other one", () => {
    const who = goes("Train", { from: [905, 1620], to: [150, 1620] });
    until(who, "wait");
    expect(who.plan.step).toMatchObject({ towards: "Alder Central" });
  });

  test("over the water it says the name of the other island, as the train does", () => {
    const who = until(goes("Train"), "wait");
    expect(who.plan.step).toMatchObject({ towards: "Birch", over: false });
    expect(rideOf(who).to.island).toBe(1);
    until(who, "ride");
    expect(who.travels.now).toMatchObject({ kind: "ride", title: "Train" });
  });

  test("who walks away from the stop is led there again, and who stands a bit beside it is not", () => {
    const who = goes("M1");
    const { x = 0, y = 0 } = who.guide.goal ?? {};
    const beside = (far: number) => {
      // Back along the line.
      who.puts(x - 0.6 * far, y + 0.8 * far);
      who.pass(0.2);
      return [doing(who), who.guide.goal?.name ?? null];
    };
    // So far from the stairs that there is no sign yet, and for the guide they are there.
    beside(7.5);
    expect(beside(7.5)).toEqual(["wait", null]);
    expect(who.world.board()).toBeNull();
    const [leg] = leavingAt({ legs: [rideOf(who)], onFoot: null }, who.clock.now).legs;
    expect(who.plan.step).toEqual({
      ...{ do: "wait", ride: rideOf(who), towards: "Alder South", over: false },
      seconds: (leg as Ride).wait,
    });
    expect(beside(59)).toEqual(["wait", null]);
    expect(beside(61)).toEqual(["walk", "Alder North"]);
  });
});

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

describe("when it thinks again", () => {
  /** A walk of so many seconds to where they want to be. */
  const walk = (seconds: number): Journey => {
    const place = { name: "x", x: 0, y: 0, island: 0, stop: -1 };
    const legs: Leg[] = [
      {
        ...{ kind: "walk", from: place, to: { ...place, name: "On foot" } },
        ...{ metres: seconds * 4, seconds, path: new Float32Array() },
      },
    ];
    return { seconds, onFoot: seconds, legs };
  };
  /** What is left of their plan now: the walk, with the stairs at its end, and then the ride. */
  const leftOf = ({ plan, guide, world }: Planning) => {
    const [first, ...rest] = plan.journey?.legs ?? [];
    if (first?.kind !== "walk") throw new Error("They do not walk");
    const seconds = guide.metres / 4 + Math.max(0, first.seconds - first.metres / 4);
    return leavingAt({ legs: [{ ...first, seconds }, ...rest], onFoot: null }, world.time).seconds;
  };

  test("on the way to a stop: after eight seconds, and only for what wins enough", () => {
    for (const [wins, takes] of [
      [24, false],
      [26, true],
    ] as const) {
      const who = goes("M1");
      const old = who.plan.journey;
      const asks = vi.spyOn(who.travels.trips, "plan").mockReturnValue(null);
      who.pass(7.9);
      expect(asks).not.toHaveBeenCalled();
      who.world.time = who.clock.now += 0.2;
      who.guide.look(who.clock.now);
      const better = walk(leftOf(who) - wins);
      asks.mockReturnValue(better);
      who.plan.look(who.clock.now);
      expect(asks.mock.calls, `${wins}`).toEqual([
        [who.hero, expect.objectContaining({ x: who.plan.goal?.x }), who.clock.now],
      ]);
      expect(who.plan.journey === better, `${wins}`).toBe(takes);
      expect(who.plan.journey === old, `${wins}`).toBe(!takes);
      // And again eight seconds after that.
      who.pass(7.9);
      expect(asks).toHaveBeenCalledTimes(1);
    }
  });

  test("the stairs at the end of the walk count, also when the train leaves just before they are down", () => {
    let seen = 0;
    for (let metres = 0; metres < 400 && seen < 2; metres += 5) {
      const who = goes("M1", { from: [150 - metres / 5, 20 + metres] });
      const asks = vi.spyOn(who.travels.trips, "plan").mockReturnValue(null);
      who.world.time = who.clock.now += 8.1;
      who.guide.look(who.clock.now);
      const [first, ...rest] = who.plan.journey?.legs ?? [];
      if (first?.kind !== "walk") throw new Error("They do not walk");
      const bare = { ...first, seconds: who.guide.metres / 4 };
      const without = leavingAt({ legs: [bare, ...rest], onFoot: null }, who.world.time).seconds;
      const left = leftOf(who);
      // Only when those eight seconds decide which train they get.
      if (left - without < 30) continue;
      seen++;
      const better = walk(left - 26);
      asks.mockReturnValue(better);
      who.plan.look(who.clock.now);
      expect(who.plan.journey).toBe(better);
    }
    expect(seen).toBe(2);
  });

  test("not for who waits, who walks the last bit, or when there is nothing else", () => {
    const [ann, bob, cleo] = [until(goes("M1"), "wait"), until(goes("M1"), "last"), goes("M1")];
    const spies = [ann, bob, cleo].map((who) =>
      vi.spyOn(who.travels.trips, "plan").mockReturnValue(null),
    );
    const old = [ann, bob, cleo].map((who) => who.plan.journey);
    bob.puts(...spotAt(1250, 100));
    for (const who of [ann, bob, cleo]) who.pass(9);
    expect(spies.map((s) => s.mock.calls.length)).toEqual([0, 0, 1]);
    expect([ann, bob, cleo].map((who, n) => who.plan.journey === old[n])).toEqual([
      ...[true, true, true],
    ]);
  });

  const friendAt = (id: string, along: number, left: number): Friend => {
    const [x, y] = spotAt(along, left);
    return { id, name: id === "b" ? "Bo" : "Cy", x, y, h: 0, shop: 0, state: "walk" };
  };

  test("a friend who goes far makes another trip, and not at once. One who leaves ends it", () => {
    const who = planner(paper, 200.013);
    who.puts(...spotAt(150, 20));
    const [bo, cy] = [friendAt("b", 1290, 30), friendAt("c", 300, 500)];
    who.world.friends = [cy, bo];
    who.plan.go({ name: "Bo", friend: "b", x: bo.x, y: bo.y });
    who.pass(1);
    const old = who.plan.journey;
    const moves = (along: number, left: number) => {
      const [x, y] = spotAt(along, left);
      Object.assign(bo, { x, y });
    };
    const asks = vi.spyOn(who.travels.trips, "plan");
    asks.mockReturnValue(old);
    // Within the same part of the city.
    moves(1290 - 440, 30);
    who.pass(9);
    const calls = asks.mock.calls.length;
    expect(who.plan.journey).toBe(old);
    const far = walk(900);
    asks.mockReturnValue(far);
    moves(1290 - 460, 30);
    who.pass(7.9);
    expect(who.plan.journey).toBe(old);
    expect(asks).toHaveBeenCalledTimes(calls);
    who.pass(0.3);
    expect(who.plan.journey).toBe(far);
    expect(asks.mock.lastCall?.[1]).toMatchObject({ x: bo.x, y: bo.y });
    // Where nothing goes, nobody leads them on.
    expect(who.guide.goal?.friend).toBe("b");
    asks.mockReturnValue(null);
    moves(1290, 600);
    who.pass(8.2);
    expect([who.plan.step, who.guide.goal]).toEqual([{ do: "nothing" }, null]);
    who.world.friends = [cy];
    who.pass(0.2);
    expect([who.plan.goal, who.plan.news]).toEqual([null, { name: "Bo", why: "gone" }]);
  });

  test("close to a friend it is not over: it goes on following them", () => {
    const who = planner(paper);
    who.puts(...spotAt(150, 20));
    const bo = friendAt("b", 160, 22);
    who.world.friends = [bo];
    who.plan.go({ name: "Bo", friend: "b", x: bo.x, y: bo.y });
    for (let k = 0; k < 5; k++) who.pass(1);
    expect([doing(who), who.plan.goal?.friend, who.plan.news, who.guide.goal?.friend]).toEqual([
      ...["last", "b", null, "b"],
    ]);
  });

  test("on board a friend who moves far makes another plan from the next stop", () => {
    const who = goes("M1");
    const bo = friendAt("b", 1290, 30);
    who.world.friends = [bo];
    who.plan.go({ name: "Bo", friend: "b", x: bo.x, y: bo.y });
    until(who, "ride");
    const old = who.plan.journey;
    who.pass(20);
    const asks = vi.spyOn(who.travels.trips, "plan").mockReturnValue(null);
    const [next] = who.travels.ahead(who.clock.now);
    // Twice before the same stop.
    for (const [k, along] of [300, 900].entries()) {
      const [x, y] = spotAt(along, 700);
      Object.assign(bo, { x, y });
      who.pass(8.1 - 8 * (1 - k));
      expect(asks.mock.calls.length, `${along}`).toBe(k + 1);
      expect(asks.mock.lastCall?.[1]).toMatchObject({ x, y });
      expect(who.plan.journey).not.toBe(old);
      asks.mockReturnValue(walk(100));
    }
    expect(who.travels.ahead(who.clock.now)[0]?.name).toBe(next?.name);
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
