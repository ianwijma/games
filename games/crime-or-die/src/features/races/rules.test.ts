/**
 * Every rule of a boat race, right at its edge, on a sea of paper: see `testrace.ts`. How it is to sail one in a real city is in
 * `sailing.test.ts`. `rules.json` has how the boats of the game sail: when that is another game, a line in there is another one.
 */
import { describe, expect, test, vi } from "vitest";
import { HANDS_OFF, STEP } from "../../drive/car";
import { FLEET, vehicleOf } from "../../drive/vehicles";
import { DRIVES } from "../../drive/vehicles/drives";
import { pinsIn } from "../../map/testpins";
import { skipper } from "../../play/riders";
import { lapsFor, mayRace, timesFor } from "./rules";
import { partOf, passes, RING } from "./rules-course";
import { LAP, paperSea, past } from "./testrace";
import type { Course, Mark, RaceAsk } from "./types";

const pinned = pinsIn(new URL("./rules.json", import.meta.url));
const round = (v: number, by = 100) => Math.round(v * by) / by;

/** Somebody alone who races, right after the start. With friends: those joined. */
function started(what: "race" | "clock" = "race", name = "splashback", friends = 0) {
  const sea = paperSea();
  const ann = sea.joins("ann", name);
  const others = Array.from({ length: friends }, (_, n) =>
    sea.joins(`friend${n}`, name, { x: 0, y: 4 * (n + 1) }),
  );
  expect(sea.races.asks(ann.guest, what)).toBe(true);
  for (const { guest } of others) expect(sea.races.asks(guest, "race")).toBe(true);
  expect(ann.sees()?.phase).toBe("counts");
  while (ann.sees()?.phase === "counts") sea.step();
  return { ...sea, ann, others };
}

describe("who can begin one", () => {
  test("lies in the ring, in a boat that is no wreck", () => {
    const { races, joins, lap } = paperSea();
    const { guest, boat, hero, lies } = joins("ann");
    const can = () => races.inRing(guest) === boat;
    expect(can()).toBe(true);
    lies({ x: 0, y: RING - 0.01 });
    expect(can()).toBe(true);
    boat.damage = 84.9;
    expect(can()).toBe(true);
    boat.damage = 85;
    expect(races.inRing(guest)).toBeNull();
    boat.damage = 0;
    lies({ x: 0, y: RING });
    expect(races.inRing(guest)).toBeNull();
    lies(LAP.start);
    boat.vehicle = vehicleOf("merrow");
    expect(races.inRing(guest)).toBeNull();
    expect(races.asks(guest, "race")).toBe(false);
    boat.vehicle = vehicleOf("splashback");
    hero.car = null;
    expect(races.inRing(guest)).toBeNull();
    hero.car = boat;
    expect(can()).toBe(true);
    lap.now = null;
    expect(races.inRing(guest)).toBeNull();
    expect(races.sight(guest)).toBeNull();
  });

  test("has a boat of at most seventeen metres. A fast one sails two laps", () => {
    const boat = vehicleOf("splashback");
    expect(mayRace({ ...boat, long: 17 })).toBe(true);
    expect(mayRace({ ...boat, long: 17.01 })).toBe(false);
    expect(mayRace(vehicleOf("merrow"))).toBe(false);
    const all = FLEET.filter(mayRace).map((v) => `${v.name} ${lapsFor(v)}`);
    pinned("who may race, and how many laps", all);
  });

  test("is after a time that follows from the lap and the speed of the boat", () => {
    for (const name of ["tunnel-vision", "splashback", "bobber"]) {
      pinned(`times with ${name}`, timesFor(vehicleOf(name), LAP));
    }
  });
});

describe("alone", () => {
  test("nobody waits: it counts down at once, and four boats of the game line up behind", () => {
    const { races, joins, rivals, town } = paperSea();
    const { guest, boat, sees } = joins("ann");
    expect(sees()).toBeNull();
    boat.h = -1.1;
    expect(races.asks(guest, "race")).toBe(true);
    const medals = timesFor(boat.vehicle, LAP);
    expect(sees()).toEqual({
      ...{ phase: "counts", kind: "race", mine: true, by: "ann", time: 3.6 },
      ...{ lap: 1, laps: lapsFor(boat.vehicle), next: 0, place: 1, of: 5, medals, best: 0 },
      ...{ foes: rivals().map((c) => c.id), end: null },
    });
    expect(rivals()).toHaveLength(4);
    for (const c of rivals()) {
      expect(c).toMatchObject({ vehicle: boat.vehicle, driven: true, h: -1.1, dir: 0 });
      expect(c.aboard).toEqual([skipper(c.dice)]);
      expect(town.loose).toContain(c);
    }
    pinned(
      "the boats that line up",
      rivals().map((c) => [round(c.x), round(c.y), round(c.dice, 1e6), c.colour]),
    );
    // While it counts down nobody can ask for anything but to stop.
    for (const what of ["race", "clock", "go"] as const)
      expect(races.asks(guest, what)).toBe(false);
  });

  test("it counts down for 3.6 seconds. Until then the boats of the game hold still, and brake when they are pushed", () => {
    const { races, joins, run, rivals } = paperSea();
    const { guest, sees } = joins("ann");
    races.asks(guest, "race");
    run(1);
    expect(sees()).toMatchObject({ phase: "counts", time: 2.6 });
    const [one, two] = rivals();
    if (!one || !two) throw new Error("nobody lines up");
    [one.vx, two.vx] = [1.01, 1];
    run(0.1);
    expect(races.wishOf(one)).toEqual({ ...HANDS_OFF, brake: 1 });
    expect(races.wishOf(two)).toEqual(HANDS_OFF);
    expect(races.holds(guest)).toBe(true);
    run(2.4);
    expect(sees()).toMatchObject({ phase: "counts", time: 0.1 });
    run(0.2);
    expect(sees()?.phase).toBe("on");
    expect(sees()?.time).toBeLessThan(0.11);
    expect(races.holds(guest)).toBe(false);
    // Also while they race nobody can begin another one, not even in the ring.
    for (const what of ["race", "clock", "go"] as const)
      expect(races.asks(guest, what)).toBe(false);
    expect(sees()?.of).toBe(5);
  });

  test("whoever burns or sails past the first buoy before the start gets nothing for it", () => {
    const { races, joins, run } = paperSea();
    const { guest, boat, lies, sees } = joins("ann");
    races.asks(guest, "race");
    lies(past(0, 1));
    run(3.8);
    expect(sees()).toMatchObject({ phase: "on", next: 0 });
    races.asks(guest, "stop");
    lies(LAP.start);
    races.asks(guest, "race");
    run(1);
    boat.damage = 100;
    run(0.1);
    expect(sees()).toBeNull();
    // Also in the very last look before the start: then nothing begins, and there can be another one at once.
    boat.damage = 0;
    races.asks(guest, "race");
    run(3.55);
    expect(sees()?.phase).toBe("counts");
    boat.damage = 100;
    run(0.1);
    boat.damage = 0;
    expect(races.asks(guest, "race")).toBe(true);
  });

  test("against the clock no boat of the game comes along, and it is one lap", () => {
    const { ann, rivals } = started("clock", "tunnel-vision");
    expect(rivals()).toEqual([]);
    expect(ann.sees()).toMatchObject({ kind: "clock", of: 1, place: 1, laps: 1, foes: [] });
    expect(lapsFor(ann.boat.vehicle)).toBe(2);
  });
});

describe("with a friend", () => {
  test("one asks, and everybody hears of it. Fifteen seconds later it begins without the rest", () => {
    const { races, joins, run, rivals } = paperSea();
    const [ann, bob] = [joins("ann"), joins("bob", "splashback", { x: 0, y: 5 })];
    expect(races.asks(ann.guest, "race")).toBe(true);
    expect(ann.sees()).toMatchObject({
      phase: "asks",
      mine: true,
      by: "ann",
      time: 15,
      place: 1,
      of: 1,
    });
    expect(bob.sees()).toMatchObject({
      phase: "asks",
      mine: false,
      by: "ann",
      place: 0,
      of: 1,
      next: 0,
    });
    // Who is not in it cannot begin it or stop it, and who is in it cannot join again.
    expect(races.asks(bob.guest, "go")).toBe(false);
    expect(races.asks(bob.guest, "stop")).toBe(false);
    expect(races.asks(ann.guest, "race")).toBe(false);
    expect(races.holds(ann.guest)).toBe(false);
    run(14.9);
    expect(ann.sees()?.phase).toBe("asks");
    expect(rivals()).toEqual([]);
    run(0.2);
    expect(ann.sees()).toMatchObject({ phase: "counts", of: 5 });
    expect(bob.sees()).toBeNull();
    expect(races.holds(bob.guest)).toBe(false);
  });

  test("it begins at once when the last one joins, or when somebody in it does not want to wait", () => {
    const three = paperSea();
    const all = [0, 5, -5].map((y, n) => three.joins(`p${n}`, "splashback", { x: 0, y }));
    const [a, b, c] = all as [(typeof all)[0], (typeof all)[0], (typeof all)[0]];
    three.races.asks(a.guest, "race");
    // Also who asks for the clock joins the one that waits.
    expect(three.races.asks(b.guest, "clock")).toBe(true);
    expect(b.sees()).toMatchObject({ phase: "asks", kind: "race", mine: true, of: 2 });
    three.races.asks(c.guest, "race");
    expect(c.sees()).toMatchObject({ phase: "counts", mine: true, by: "p0", of: 5 });
    expect(c.sees()?.foes).toEqual([1, 2, 4, 5]);

    const two = paperSea();
    const [ann] = [two.joins("ann"), two.joins("bob", "splashback", { x: 0, y: 5 })];
    two.races.asks(ann.guest, "race");
    expect(two.races.asks(ann.guest, "go")).toBe(true);
    expect(ann.sees()).toMatchObject({ phase: "counts", of: 5 });
    expect(two.rivals()).toHaveLength(4);
  });

  test("the boat of who asked says how many laps, and what the game sails. A medal and a best time go by their own boat", () => {
    const { races, joins, rivals } = paperSea();
    const [ann, bob] = [joins("ann"), joins("bob", "bobber", { x: 0, y: 5 })];
    const boats = [ann.boat.vehicle, bob.boat.vehicle];
    expect(boats.map(lapsFor)).toEqual([2, 1]);
    for (const [n, who] of ["ann", "bob"].entries()) {
      races.best.set(`${who}|splashback`, 50 + n);
      races.best.set(`${who}|bobber`, 60 + n);
    }
    // Who only hears of it sees what the boat of who asked is worth.
    races.asks(ann.guest, "race");
    const [a, b] = boats.map((v) => timesFor(v, LAP));
    expect(a).not.toEqual(b);
    expect(bob.sees()).toMatchObject({ mine: false, laps: 2, medals: a, best: 51 });
    races.asks(bob.guest, "race");
    expect(ann.sees()).toMatchObject({ phase: "counts", laps: 2, medals: a, best: 50 });
    expect(bob.sees()).toMatchObject({ phase: "counts", laps: 2, medals: b, best: 61 });
    expect(rivals().map((c) => c.vehicle.name)).toEqual(Array(3).fill("splashback"));
  });

  test("whoever is against the clock is alone, also with friends around", () => {
    const { races, joins } = paperSea();
    const [ann, bob] = [joins("ann"), joins("bob", "splashback", { x: 0, y: 5 })];
    expect(races.asks(ann.guest, "clock")).toBe(true);
    expect(ann.sees()).toMatchObject({ phase: "counts", kind: "clock", of: 1 });
    expect(bob.sees()).toBeNull();
    expect(races.asks(bob.guest, "race")).toBe(false);
  });

  test("five boats start together, and at least two of them are of the game", () => {
    for (const [friends, theirs] of [
      [0, 4],
      [1, 3],
      [2, 2],
      [3, 2],
      [4, 2],
    ] as const) {
      const sea = paperSea();
      const all = Array.from({ length: friends + 1 }, (_, n) =>
        sea.joins(`p${n}`, "splashback", { x: 0, y: n * 3 - 6 }),
      );
      for (const { guest } of all) expect(sea.races.asks(guest, "race")).toBe(true);
      expect(sea.rivals(), `${friends} friends`).toHaveLength(theirs);
    }
  });

  test("whoever leaves the ring before it begins does not want to. Without anybody nothing is left of it", () => {
    const { races, joins, run } = paperSea();
    const three = [0, 5, -5].map((y, n) => joins(`p${n}`, "splashback", { x: 0, y }));
    const [a, b, c] = three as [(typeof three)[0], (typeof three)[0], (typeof three)[0]];
    races.asks(a.guest, "race");
    races.asks(b.guest, "race");
    a.lies({ x: 40, y: 0 });
    run(0.1);
    // Who began it is out, and the others still see who that was.
    expect(a.sees()).toMatchObject({ mine: false, of: 1 });
    expect(b.sees()).toMatchObject({ mine: true, by: "p0", of: 1 });
    b.lies({ x: 40, y: 0 });
    run(0.1);
    for (const { sees } of [a, b, c]) expect(sees()).toBeNull();
    // Then the next one can ask again.
    expect(races.asks(c.guest, "race")).toBe(true);
    expect(c.sees()).toMatchObject({ phase: "asks", by: "p2" });
  });
});

describe("where the boats of the game line up", () => {
  test("there is free water, with a metre round them", () => {
    const at = (sea: ReturnType<typeof paperSea>) => {
      const { guest } = sea.joins("ann");
      sea.races.asks(guest, "race");
      return sea.rivals().map((c) => [round(c.x), round(c.y)]);
    };
    const usual = at(paperSea());
    const [first] = usual as [[number, number]];
    const long = vehicleOf("splashback").long;

    const dry = paperSea();
    dry.land.push({ x: first[0], y: first[1] + long / 2 + 1, r: 0.1 });
    expect(at(dry)).not.toContainEqual(first);
    // A bit further it is not in their way any more.
    const wet = paperSea();
    wet.land.push({ x: first[0], y: first[1] + long / 2 + 1.2, r: 0.1 });
    expect(at(wet)).toEqual(usual);
    // They look in eight ways.
    for (let k = 0; k < 8; k++) {
      const [c, s] = [Math.cos((k * Math.PI) / 4), Math.sin((k * Math.PI) / 4)];
      const sea = paperSea();
      const r = long / 2 + 1;
      sea.land.push({ x: first[0] + c * r, y: first[1] + s * r, r: 0.1 });
      expect(at(sea), `way ${k}`).not.toContainEqual(first);
    }

    const near = (off: number) => {
      const sea = paperSea();
      const other = sea.town.free(
        vehicleOf("splashback"),
        [1, 2, 3],
        0.5,
        first[0] - off,
        first[1],
        0,
      );
      expect(other.long).toBe(long);
      return at(sea);
    };
    expect(near(long + 0.99)).not.toContainEqual(first);
    expect(near(long + 1.01)).toContainEqual(first);

    const sails = paperSea();
    sails.rounds.push({ boat: "speedboat", x: first[0], y: first[1], dx: 1, dy: 0, v: 5 });
    expect(at(sails)).not.toContainEqual(first);
  });

  test("is behind the line, whichever way that looks", () => {
    const sea = paperSea();
    sea.lap.now = { ...LAP, start: { x: 7, y: -3 }, dx: 0.6, dy: 0.8 };
    const { guest } = sea.joins("ann", "splashback", { x: 7, y: -3 });
    expect(sea.races.asks(guest, "race")).toBe(true);
    // Two beside each other, 18 metres back, and the second row is a boat further. In the middle there is no room.
    const at = (back: number, side: number) => [
      round(7 - 0.6 * back - 0.8 * side),
      round(-3 - 0.8 * back + 0.6 * side),
      round(Math.atan2(0.8, 0.6)),
    ];
    const [row, beside] = [vehicleOf("splashback").long + 5, vehicleOf("splashback").wide + 2.6];
    expect(sea.rivals().map((c) => [round(c.x), round(c.y), round(c.dir)])).toEqual([
      ...[at(RING + 3, -beside), at(RING + 3, beside)],
      ...[at(RING + 3 + row, -beside), at(RING + 3 + row, beside)],
    ]);
  });

  test("where there is none at all they stay away", () => {
    const sea = paperSea();
    sea.land.push({ x: -60, y: 0, r: 45 });
    const { guest, sees } = sea.joins("ann");
    sea.races.asks(guest, "race");
    expect(sea.rivals()).toEqual([]);
    expect(sees()).toMatchObject({ phase: "counts", of: 1, foes: [] });
  });
});

describe("past a mark", () => {
  const [buoy, line] = [LAP.marks[0] as Mark, LAP.marks[3] as Mark];
  /** From so far before it to so far behind it, and how far on its outside they are at both ends. */
  const goes = (
    n: number,
    from: [metres: number, out: number],
    to: [metres: number, out: number],
  ) => passes(LAP, LAP.marks[n] as Mark, past(n, ...from), past(n, ...to));

  test("counts from the moment they are behind it, and not when they come back", () => {
    expect(goes(0, [-1, 5], [0.5, 5])).toBe(true);
    expect(goes(0, [-1, 5], [-0.1, 5])).toBe(false);
    expect(goes(0, [0.1, 5], [3, 5])).toBe(false);
    expect(goes(0, [1, 5], [-1, 5])).toBe(false);
  });
  test("counts up to 130 metres on the outside of a buoy and 34 beside the line. On the inside it is 14 and 40", () => {
    const at = (n: number, out: number) => goes(n, [-1, out], [1, out]);
    expect([at(0, 129), at(0, 131), at(0, -13), at(0, -15)]).toEqual([true, false, true, false]);
    expect([at(3, 33), at(3, 35), at(3, -39), at(3, -41)]).toEqual([true, false, true, false]);
  });
  test("asks where they really cross it, also when they go there at an angle", () => {
    // A quarter of the way they are 20 metres inside, and three quarters of the way right beside it.
    expect(goes(0, [-1, -30], [3, 10])).toBe(false);
    expect(goes(0, [-3, -30], [1, 10])).toBe(true);
    expect(goes(0, [-1, 0], [3, -30])).toBe(true);
    expect(goes(0, [-3, 10], [1, -30])).toBe(false);
  });
  test("the way to the next one is a part from nothing to nearly all", () => {
    expect(partOf(buoy, { x: 0, y: 0 })).toBe(0);
    expect(partOf(buoy, { x: 50, y: 0 })).toBeCloseTo(0.25, 9);
    expect(partOf(buoy, { x: 200, y: 0 })).toBe(0.999);
    expect(partOf(buoy, { x: -300, y: 0 })).toBe(0);
    expect(partOf({ ...line, long: 0 }, { x: 0.5, y: 0 })).toBe(0.5);
  });
});

describe("the way round", () => {
  test("goes past every mark in its order, and the line is the last one of a lap", () => {
    const { ann, run } = started("race", "tunnel-vision");
    const says = () => {
      const { lap, next } = ann.sees() ?? {};
      return `${lap}:${next}`;
    };
    expect(says()).toBe("1:0");
    // The second buoy does not count before the first one.
    ann.lies(past(1, -1));
    run(0.1);
    ann.lies(past(1, 1));
    run(0.1);
    expect(says()).toBe("1:0");
    const seen: string[] = [];
    for (let k = 0; k < 7; k++) {
      ann.lies(past(k, -1));
      run(0.1);
      ann.lies(past(k, 1));
      run(0.1);
      seen.push(says());
    }
    expect(seen).toEqual(["1:1", "1:2", "1:3", "2:0", "2:1", "2:2", "2:3"]);
    expect(ann.sees()?.end).toBeNull();
    ann.lies(past(3, -1));
    run(0.1);
    ann.lies(past(3, 1));
    run(0.1);
    expect(ann.sees()?.end).toMatchObject({ place: 1 });
    // It stays the last lap, also when they are there.
    expect(says()).toBe("2:0");
  });

  test("somebody who plays may cut a buoy by fourteen metres, and a boat of the game that was pushed by 45", () => {
    const { ann, run, rivals, races } = started();
    const [rival] = rivals();
    if (!rival) throw new Error("nobody races");
    const passed = () =>
      (races as unknown as { racers: { car: unknown; passed: number }[] }).racers.find(
        (r) => r.car === rival,
      )?.passed;
    const goes = (out: number) => {
      for (const metres of [-1, 1]) {
        const at = past(0, metres, out);
        ann.lies(at);
        Object.assign(rival, at);
        run(0.1);
      }
    };
    goes(-46);
    expect([ann.sees()?.next, passed()]).toEqual([0, 0]);
    goes(-44);
    expect([ann.sees()?.next, passed()]).toEqual([0, 1]);
    goes(-15);
    expect([ann.sees()?.next, passed()]).toEqual([0, 1]);
    goes(-13);
    expect([ann.sees()?.next, passed()]).toEqual([1, 1]);
  });

  test("who is ahead follows from the marks behind them, and then from how close the next one is", () => {
    const { ann, others, run, passes } = started("race", "splashback", 1);
    const [bob] = others as [(typeof others)[0]];
    const places = () => [ann.sees()?.place, bob.sees()?.place];
    ann.lies({ x: 100, y: 0 });
    bob.lies({ x: 101, y: 0 });
    run(0.1);
    expect(places()).toEqual([2, 1]);
    ann.lies({ x: 102, y: 0 });
    run(0.1);
    expect(places()).toEqual([1, 2]);
    // Right behind a mark is more than right before it.
    passes(bob, 1);
    ann.lies(past(0, -1));
    run(0.1);
    expect(places()).toEqual([2, 1]);
  });
});

describe("somebody is not in it any more", () => {
  /** They race, and then this happens. After how many seconds are they out? */
  const outAfter = (happens: (all: ReturnType<typeof started>) => void, most = 10) => {
    const all = started("race", "splashback", 1);
    const [bob] = all.others as [(typeof all.others)[0]];
    happens(all);
    let t = 0;
    for (; t < most && all.ann.sees(); t += STEP) all.step();
    expect(bob.sees()?.of, "the other one still races").toBe(all.ann.sees() ? 5 : 4);
    return all.ann.sees() ? null : round(t, 10);
  };

  test("when they are out of their boat for seven seconds, but not when they get in again", () => {
    expect(outAfter(({ ann }) => (ann.hero.car = null))).toBeCloseTo(7, 0);
    const { ann, run } = started();
    ann.hero.car = null;
    run(6.8);
    expect(ann.sees()).not.toBeNull();
    ann.hero.car = ann.boat;
    run(0.2);
    ann.hero.car = null;
    run(6.8);
    expect(ann.sees()).not.toBeNull();
    run(0.4);
    expect(ann.sees()).toBeNull();
  });

  test("at once when their boat burns or is gone, or when they leave the game", () => {
    expect(outAfter(({ ann }) => (ann.boat.damage = 99.9), 2)).toBeNull();
    expect(outAfter(({ ann }) => (ann.boat.damage = 100))).toBeLessThan(0.2);
    expect(outAfter(({ ann, loose }) => loose.splice(loose.indexOf(ann.boat), 1))).toBeLessThan(
      0.2,
    );
    expect(outAfter(({ ann, guests }) => guests.splice(guests.indexOf(ann.guest), 1))).toBeLessThan(
      0.2,
    );
  });

  test("when they are over 420 metres from every mark, but only once they race", () => {
    expect(outAfter(({ ann }) => ann.lies({ x: -419, y: 0 }), 2)).toBeNull();
    expect(outAfter(({ ann }) => ann.lies({ x: -421, y: 0 }))).toBeLessThan(0.2);
    const { races, joins, run } = paperSea();
    const { guest, lies, sees } = joins("ann");
    races.asks(guest, "race");
    lies({ x: -900, y: 0 });
    run(3);
    expect(sees()?.phase).toBe("counts");
    run(0.8);
    expect(sees()).toBeNull();
  });

  test("when they give up. Without anybody who plays it is over, and at the end there is nothing to give up", () => {
    const { ann, others, races, passes, run } = started("race", "splashback", 1);
    const [bob] = others as [(typeof others)[0]];
    expect(races.asks(ann.guest, "stop")).toBe(true);
    expect(ann.sees()).toBeNull();
    expect(bob.sees()).toMatchObject({ phase: "on", of: 4 });
    expect(races.asks(ann.guest, "stop")).toBe(false);
    passes(bob, 4 * lapsFor(bob.boat.vehicle));
    run(0.1);
    expect(bob.sees()?.phase).toBe("over");
    expect(races.asks(bob.guest, "stop")).toBe(false);
    expect(bob.sees()?.phase).toBe("over");
  });

  test("a boat of the game is out as soon as nobody of the game steers it", () => {
    for (const happens of [
      ({ rivals }: ReturnType<typeof started>) =>
        Object.assign(rivals()[0] as object, { driven: false }),
      ({ rivals, ann }: ReturnType<typeof started>) =>
        Object.assign(ann.hero, { car: rivals()[0] ?? null }),
    ]) {
      const all = started();
      const [rival] = all.rivals();
      happens(all);
      all.run(0.45);
      expect(all.rivals()).toContain(rival);
      all.run(0.17);
      // It is a boat as any other from now on: nobody takes it away.
      expect(all.rivals()).toHaveLength(3);
      expect(all.rivals()).not.toContain(rival);
      expect(all.loose).toContain(rival);
      expect(all.races.wishOf(rival as never)).toBe(HANDS_OFF);
    }
  });
});

describe("the end", () => {
  test("pays by place, a part of what the day asks for, and less after every time that it paid", () => {
    const sea = started("race", "bobber", 3);
    const { races, earned, passes, run } = sea;
    // As much as a first day alone asks for, until the game says what it is.
    expect(races.base).toBe(5000);
    races.base = 7510;
    const all = [sea.ann, ...sea.others];
    for (const one of all) passes(one, 4);
    const ends = all.map((one) => one.sees()?.end);
    expect(ends.map((e) => [e?.place, e?.pay, e?.medal, e?.record])).toEqual([
      [1, 680, "none", false],
      [2, 380, "none", false],
      [3, 190, "none", false],
      [4, 0, "none", false],
    ]);
    expect(earned.map((e) => [e.who, e.pay])).toEqual([
      ["ann", 680],
      ["friend0", 380],
      ["friend1", 190],
    ]);
    expect(earned[0]?.at).toEqual([sea.ann.boat.x, sea.ann.boat.y]);
    // Again, in the other order. Who was paid gets 60% of the usual, and who was not gets all of it.
    run(0.1);
    expect(sea.ann.sees()?.phase).toBe("over");
    earned.length = 0;
    for (const one of all) one.lies({ x: 0, y: 3 * all.indexOf(one) });
    for (const one of all) expect(races.asks(one.guest, "race")).toBe(true);
    while (sea.ann.sees()?.phase === "counts") sea.step();
    for (const one of [...all].reverse()) passes(one, 4);
    expect(earned.map((e) => [e.who, e.pay])).toEqual([
      ["friend2", 680],
      ["friend1", 230],
      ["friend0", 110],
    ]);
  });

  test("their time stands still, and is by the hundredth of a second", () => {
    const { ann, passes, run, town, others } = started("race", "bobber", 1);
    const from = town.now - (ann.sees()?.time ?? 0);
    run(1.234);
    const before = ann.sees()?.time ?? 0;
    expect(before).toBe(round(town.now - from));
    passes(ann, 4);
    const { end, time, phase } = ann.sees() ?? {};
    expect(phase).toBe("on");
    expect(time).toBe(end?.time);
    expect(end?.time).toBe(round(end?.time ?? 0));
    run(3);
    expect(ann.sees()?.time).toBe(time);
    expect(others[0]?.sees()?.time).toBeGreaterThan((time ?? 0) + 2.9);
    // Who is there can do what they want: out of their boat, far away, or with a boat that burns.
    ann.hero.car = null;
    ann.lies({ x: -900, y: 0 });
    ann.boat.damage = 100;
    run(10);
    expect(ann.sees()).toMatchObject({ phase: "on", place: 1, time });
  });

  test("waits forty seconds for the rest, stays for nine, and then nothing is left", () => {
    const { ann, others, passes, run, races, town } = started("race", "bobber", 1);
    const [bob] = others as [(typeof others)[0]];
    passes(ann, 4);
    run(39.7);
    expect(ann.sees()?.phase).toBe("on");
    run(0.4);
    expect(ann.sees()?.phase).toBe("over");
    expect(bob.sees()).toMatchObject({ phase: "over", end: null });
    expect(bob.sees()?.time).toBeCloseTo(9, 0);
    run(8.7);
    expect(ann.sees()?.phase).toBe("over");
    run(0.4);
    expect(ann.sees()).toBeNull();
    expect(town.loose).toContain(ann.boat);
    ann.lies(LAP.start);
    expect(races.asks(ann.guest, "race")).toBe(true);
  });

  test("waits from the first one who is there, and not from the second", () => {
    const { ann, others, passes, run } = started("race", "bobber", 2);
    const [bob] = others as [(typeof others)[0]];
    passes(bob, 4);
    run(20);
    passes(ann, 4);
    run(18.5);
    expect(ann.sees()?.phase).toBe("on");
    run(2);
    expect(ann.sees()?.phase).toBe("over");
    expect([bob.sees()?.place, ann.sees()?.place]).toEqual([1, 2]);
  });

  test("comes after 420 seconds, also when nobody is there", () => {
    const { ann, run } = started();
    run(419.7);
    expect(ann.sees()?.phase).toBe("on");
    run(0.4);
    expect(ann.sees()).toMatchObject({ phase: "over", end: null });
  });

  test("another one can begin while the end is still on the screen, and the old boats sail off", () => {
    const { ann, passes, run, races, rivals } = started("race", "bobber");
    const old = rivals();
    passes(ann, 4);
    run(0.1);
    expect(ann.sees()?.phase).toBe("over");
    ann.lies(LAP.start);
    expect(races.asks(ann.guest, "race")).toBe(true);
    expect(ann.sees()).toMatchObject({ phase: "counts", of: 5, end: null });
    expect(rivals()).toHaveLength(8);
    for (const c of old) expect(ann.sees()?.foes).not.toContain(c.id);
  });
});

describe("against the clock", () => {
  /** One lap that takes so many seconds. */
  const laps = (sea: ReturnType<typeof started>, seconds: number) => {
    const { ann, run, races } = sea;
    if (ann.sees()?.phase !== "on") {
      ann.lies(LAP.start);
      expect(races.asks(ann.guest, "clock")).toBe(true);
      while (ann.sees()?.phase === "counts") sea.step();
    }
    const begin = sea.town.now - (ann.sees()?.time ?? 0);
    for (let k = 0; k < 3; k++) {
      ann.lies(past(k, -1));
      run(0.1);
      ann.lies(past(k, 1));
      run(0.1);
    }
    ann.lies(past(3, -1));
    while (sea.town.now - begin < seconds - 0.02) sea.step();
    ann.lies(past(3, 1));
    run(0.12);
    const end = ann.sees()?.end;
    if (!end) throw new Error("never there");
    run(9.3);
    expect(ann.sees()).toBeNull();
    return end;
  };

  test("every medal pays once a day, and gold at once pays the others too", () => {
    const sea = started("clock", "bobber");
    sea.races.base = 10_000;
    const [gold, silver, bronze] = timesFor(vehicleOf("bobber"), LAP);
    const says = (seconds: number) => {
      const { medal, pay, record, place } = laps(sea, seconds);
      expect(place).toBe(1);
      return [medal, pay, record];
    };
    expect(says(bronze + 1)).toEqual(["none", 0, true]);
    expect(says(bronze - 1)).toEqual(["bronze", 200, true]);
    expect(says(bronze - 0.5)).toEqual(["bronze", 0, false]);
    expect(says(gold - 1)).toEqual(["gold", 950, true]);
    expect(says(silver - 1)).toEqual(["silver", 0, false]);
    expect(says(gold - 1.5)).toEqual(["gold", 0, true]);
    expect(sea.earned.map((e) => e.pay)).toEqual([200, 950]);
  });

  test("the next day knows the best times of the last one, and pays every medal and every win as at first", () => {
    const [gold] = timesFor(vehicleOf("bobber"), LAP);
    /** What somebody gets who wins against the boats of the game. */
    const wins = (sea: ReturnType<typeof started>) => {
      sea.ann.lies(LAP.start);
      expect(sea.races.asks(sea.ann.guest, "race")).toBe(true);
      while (sea.ann.sees()?.phase === "counts") sea.step();
      sea.passes(sea.ann, 4);
      return sea.ann.sees()?.end?.pay;
    };
    const day = started("clock", "bobber");
    const first = laps(day, gold - 1);
    expect(first).toMatchObject({ medal: "gold", record: true });
    expect(first.pay).toBeGreaterThan(0);
    expect(laps(day, gold - 0.5)).toMatchObject({ medal: "gold", pay: 0, record: false });
    const won = [wins(day), wins(day)];
    expect(won).toEqual([450, 270]);

    const sea = paperSea();
    const next = { ...sea, ann: sea.joins("ann", "bobber"), others: [] };
    next.races.inherits(day.races);
    expect([...next.races.best]).toEqual([["ann|bobber", first.time]]);
    expect(laps(next, gold - 0.5)).toMatchObject({ medal: "gold", pay: first.pay, record: false });
    expect(wins(next)).toBe(450);
  });

  test("the best time is that of one kind of boat, and everybody has their own", () => {
    const sea = started("clock", "bobber");
    const { time } = laps(sea, 60);
    expect([...sea.races.best]).toEqual([["ann|bobber", time]]);
    laps(sea, 70);
    expect([...sea.races.best.values()]).toEqual([time]);
    sea.ann.lies(LAP.start);
    sea.races.asks(sea.ann.guest, "clock");
    expect(sea.ann.sees()?.best).toBe(time);
    sea.races.asks(sea.ann.guest, "stop");
    sea.ann.boat.vehicle = vehicleOf("splashback");
    sea.races.asks(sea.ann.guest, "clock");
    expect(sea.ann.sees()?.best).toBe(0);
  });

  test("a time that is exactly worth a medal is", () => {
    const { ann, races, town, run } = started("clock", "bobber");
    const [gold] = timesFor(vehicleOf("bobber"), LAP);
    for (let k = 0; k < 3; k++) {
      ann.lies(past(k, -1));
      run(0.1);
      ann.lies(past(k, 1));
      run(0.1);
    }
    ann.lies(past(3, -1));
    run(0.1);
    ann.lies(past(3, 1));
    // The very next look is at that time.
    Object.assign(races, { wait: 0, since: town.now + STEP - gold });
    run(STEP);
    expect(ann.sees()?.end).toMatchObject({ time: gold, medal: "gold" });
  });
});

describe("the day ends", () => {
  test("no race goes on, and its boats are gone. Those of who plays stay", () => {
    const { ann, passes, run, races, rivals, loose } = started("race", "bobber");
    races.stop();
    expect(ann.sees()).toBeNull();
    expect(loose).toEqual([ann.boat]);
    expect(rivals()).toEqual([]);
    // Also those that sail off already.
    ann.lies(LAP.start);
    races.asks(ann.guest, "race");
    races.asks(ann.guest, "stop");
    expect(rivals()).toHaveLength(4);
    races.stop();
    expect(loose).toEqual([ann.boat]);
    ann.lies(LAP.start);
    expect(races.asks(ann.guest, "race")).toBe(true);
    run(4);
    passes(ann, 1);
    expect(ann.sees()?.next).toBe(1);
  });

  test("also the very last boat that still sails off is gone", () => {
    const { ann, races, rivals, loose, run } = started();
    races.asks(ann.guest, "stop");
    for (const c of rivals().slice(1)) loose.splice(loose.indexOf(c), 1);
    run(0.1);
    expect(rivals()).toHaveLength(1);
    races.stop();
    expect(loose).toEqual([ann.boat]);
  });

  test("without a race there is nothing to end", () => {
    const { races, joins, loose, town } = paperSea();
    joins("ann");
    const gone = vi.spyOn(town, "remove");
    races.stop();
    expect(gone).not.toHaveBeenCalled();
    expect(loose).toHaveLength(1);
  });
});

describe("the boats of the game", () => {
  /** Where all of them are every five seconds, with how far each is and what its hands do. */
  const story = (sea: ReturnType<typeof started>, seconds: number) => {
    const all = sea.rivals();
    const rows: string[] = [];
    for (let t = 0; t < seconds; t += 5) {
      sea.run(5, true);
      const at = all.map((c) => {
        const { gas, turn } = sea.races.wishOf(c);
        return `${round(c.x, 10)},${round(c.y, 10)} ${round(gas)}/${round(turn)}`;
      });
      rows.push(`${sea.ann.sees()?.phase ?? "-"}: ${at.join(" | ")}`);
    }
    return rows;
  };

  test("sail round, each on a line of its own", () => {
    // Whoever plays lies still, so they are always far ahead.
    pinned("sail round", story(started(), 90));
  });
  test("sail faster when who plays is far ahead", () => {
    const sea = started();
    sea.passes(sea.ann, 3);
    pinned("sail after somebody", story(sea, 30));
  });
  test("go round an island, a wreck, a boat at its pier and one that sails there", () => {
    const sea = started();
    const { land, moored, taken, rounds, town } = sea;
    land.push({ x: 70, y: -10, r: 12 }, { x: 214, y: 110, r: 9 });
    town.free(vehicleOf("bobber"), [1, 2, 3], 0.5, 130, 4, 1);
    const pier = { dx: 0, dy: 1, dice: 0.5, name: "aquaholic" };
    moored.push(
      { ...pier, key: "a", x: 160, y: 212 } as never,
      { ...pier, key: "b", x: 90, y: 212 } as never,
    );
    taken.set("b", 0);
    rounds.push({ boat: "speedboat", x: 60, y: 208, dx: 1, dy: 0, v: 5 });
    pinned("sail round what lies there", story(sea, 70));
  });
  test("turn round at a dead end", () => {
    const sea = started();
    sea.land.push({ x: 60, y: 0, r: 25 }, { x: 40, y: 34, r: 14 }, { x: 40, y: -34, r: 14 });
    pinned("a dead end", story(sea, 20));
  });

  test("sail on round the lap when they are there, half as fast, and then until the end is gone", () => {
    const sea = started("race", "bobber");
    const rows = story(sea, 100);
    // The time of who is there stays what it was, also when they come by again.
    const { racers } = sea.races as unknown as { racers: { done: number | null }[] };
    const times = racers.map((r) => r.done);
    expect(times.filter((t) => t !== null)).toHaveLength(4);
    sea.run(60, true);
    expect(racers.map((r) => r.done)).toEqual(times);
    sea.passes(sea.ann, 4);
    expect(sea.ann.sees()?.end?.place).toBe(5);
    pinned("are there first", [...rows.slice(-5), ...story(sea, 10)]);
  });

  test("sail off, away from whoever is closest, and are gone when that is over 95 metres away", () => {
    const sea = started("race", "splashback", 1);
    const { ann, races, rivals, loose, asked } = sea;
    const [bob] = sea.others as [(typeof sea.others)[0]];
    bob.lies({ x: 0, y: 500 });
    races.asks(bob.guest, "stop");
    races.asks(ann.guest, "stop");
    const [one, two] = rivals();
    if (!one || !two) throw new Error("nobody races");
    for (const c of rivals()) if (c !== one && c !== two) loose.splice(loose.indexOf(c), 1);
    Object.assign(one, { x: 94.9, y: 0, vx: 0, vy: 0 });
    Object.assign(two, { x: 0, y: 95.1 });
    asked.length = 0;
    sea.run(0.1);
    expect(asked[0]).toEqual({ x: 94.9, y: 0 });
    expect(rivals()).toEqual([one]);
    expect(loose).not.toContain(two);
    // Straight on, and at 60% of its speed at most. From the other side it would turn round.
    expect(races.wishOf(one)).toEqual({ ...HANDS_OFF, gas: 1, turn: 0 });
    const { top } = DRIVES[one.vehicle.drive];
    one.vx = top * 0.6;
    sea.run(0.1);
    expect(races.wishOf(one).gas).toBeCloseTo(0.25, 5);
    Object.assign(one, { x: -50, y: 1, vx: 0 });
    sea.run(0.1);
    expect(races.wishOf(one)).toMatchObject({ turn: 1 });
    // With its bow right away from them it goes straight on.
    ann.lies({ x: 20, y: 10 });
    Object.assign(one, { x: 50, y: 50, dir: Math.atan2(40, 30) });
    sea.run(0.1);
    expect(races.wishOf(one).turn).toBeCloseTo(0, 9);
    expect(rivals()).toEqual([one]);
    // Somebody takes it: then it stays.
    ann.hero.car = one;
    sea.run(0.8);
    expect(rivals()).toEqual([]);
    expect(loose).toContain(one);
  });

  test("are gone at once when nobody plays any more", () => {
    const { races, ann, guests, run, loose, rivals } = started();
    races.asks(ann.guest, "stop");
    expect(rivals()).toHaveLength(4);
    guests.length = 0;
    run(0.1);
    expect(loose).toEqual([ann.boat]);
  });

  test("do nothing in a city without a harbour for them", () => {
    const { races, lap, run, ann } = started();
    lap.now = null as Course | null;
    run(1);
    expect(ann.sees()).toBeNull();
    for (const what of ["race", "clock"] as RaceAsk[])
      expect(races.asks(ann.guest, what)).toBe(false);
  });
});
