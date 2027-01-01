/**
 * What the phone says to two who travel over lines on paper: see `testtransit.ts`. One walks away from a plan while the other follows
 * theirs, and they stand at two sides of one stop. On board, and with the ferry: `rules-plan-aboard.test.ts`. In a real city:
 * `planincity.test.ts` and `ferrytrip.test.ts`.
 */
import { describe, expect, test, vi } from "vitest";
import { type Journey, type Leg, leavingAt, type Ride } from "../../map/journey";
import { onMap } from "../../map/stations";
import type { Friend } from "../../people/health";
import { LINE, type Planning, planner, STOP, spotAt } from "./testtransit";
import { goalAt, rideOf, doing, until, waits, onTheWay } from "./testplans";


const { paper, transitOf, stopAt, goes } = onTheWay();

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
