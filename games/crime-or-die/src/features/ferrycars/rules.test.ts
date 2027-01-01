/**
 * The cars that take the ferry, on a sea of paper: see `testferrycars.ts`. First whole stories, with in `rules.json` what happened and a
 * code of every number in every tick. Then each rule by itself, right before and right behind the point where it begins to count. What
 * has to be true of them in a real city is in `crossing.test.ts`.
 */
// biome-ignore-all lint/complexity/useLiteralKeys: what is private there, and this is how TypeScript lets a test in.
import { describe, expect, test, vi } from "vitest";
import { vehicleOf } from "../../drive/vehicles";
import type { ZoneName } from "../../map/settings";
import { pinsIn } from "../../map/testpins";
import { CREW, lookOf } from "../../people/folk";
import { LANES } from "../../play/decks";
import type { Loose } from "../../play/loose";
import { saveOf } from "../../room/saving";
import { Body } from "../../traffic/body";
import { CRAFT, LIES } from "../../traffic/ferries";
import { codeOf } from "../../traffic/testfilm";
import { Walker } from "../../traffic/walker";
import { aboardOf, lineOf, ROADLESS, type Sea, sea } from "./testferrycars";

const holds = pinsIn(new URL("./rules.json", import.meta.url));
type Place = ReturnType<typeof sea>;

/** Who waits in which lane and row (`!`: it drives on), who drives off (`<`: into the traffic), and where those on each ship get off. */
function sceneOf({ game }: Place, line: number): string {
  const own = lineOf(game, line);
  const sides = own.sides.map(({ near, queue, leaves }) => {
    if (!near) return "-";
    const waits = queue.map(({ slot, goes }) => `${slot.lane}${slot.row}${goes ? "!" : ""}`);
    return [...waits, ...leaves.map((v) => (v.goes ? "<" : "off"))].join(" ") || "nobody";
  });
  const ships = [...own.ships].map(([n, { trip, aboard }]) => {
    return `ship ${n}, ${trip || "no trip"}: ${aboard.map((o) => o.to ?? "-").join("") || "empty"}`;
  });
  return [...sides, ...ships].join(" | ");
}
/** Every number that the rules made or changed. */
function numbersOf({ game, flow, town }: Place, line: number) {
  const { sides, ships } = lineOf(game, line);
  const look = (v: { vehicle?: { name: string }; colour: readonly number[]; dice: number }) => [
    ...[v.vehicle?.name, v.colour, v.dice],
  ];
  return [
    sides.map((s) => [
      ...[s.next, s.gateway?.out, s.gateway?.back],
      s.queue.map((w) => [w.b.id, w.start, w.waits, w.foot, w.parks, w.top]),
      s.leaves.map((v) => [v.b.id, v.looks, v.clear, v.long, v.top]),
    ]),
    [...ships].map(([n, o]) => [n, o.trip, o.next, o.aboard.map((a) => [a.car.id, a.slot, a.to])]),
    flow.bodies.map((b) => [b.id, b.s, b.v, b.top, b.halt, b.x, b.y, b.h, ...look(b)]),
    town.loose.map((c) => [
      ...[c.id, c.x, c.y, c.h, c.dir, c.vx, c.vy, c.driven, ...look(c)],
      c.aboard.map((o) => [o.kind.name, o.dice]),
    ]),
  ];
}
/** To a millimetre: see `filmOf`. */
const rounded = (all: unknown): unknown =>
  JSON.parse(
    JSON.stringify(all, (_, v) => (typeof v === "number" ? Math.round(v * 1e3) / 1e3 : v)),
  );
/**
 * Two in one row of the deck stand exactly as far from the ramp, so which of them drives off first hangs on the last digit too. In a story
 * the one in the second lane stands a centimetre further on.
 */
function apart({ game, ship }: Place, line: number, known: WeakSet<object>) {
  for (const [n, { aboard }] of lineOf(game, line).ships) {
    for (const { car, slot } of aboard) {
      if (slot.lane === 0 || known.has(car)) continue;
      known.add(car);
      car.x += Math.cos(ship(n).dir) * 0.01;
      car.y += Math.sin(ship(n).dir) * 0.01;
    }
  }
}
/**
 * So many times ten seconds of it, and how it is after each, in words. Of the first ten also one code for all numbers in every tick.
 *
 * Not of what comes after that: the last digit of a sine and of a power is another one in another version of Node. That begins far below a
 * micrometre, but it grows, and one day a car brakes a tick later. In words nothing changes.
 */
function filmOf(place: Place, line: number, tens: number) {
  const known = new WeakSet<object>();
  return Array.from({ length: tens }, (_, k) => {
    const all: unknown[] = [];
    let tick = place.flow.now;
    place.run(10, () => {
      if (place.flow.now === tick) return;
      tick = place.flow.now;
      apart(place, line, known);
      if (k === 0) all.push([sceneOf(place, line), numbersOf(place, line)]);
    });
    const is = sceneOf(place, line);
    return k === 0 ? `${is} | ${codeOf(rounded(all))}` : is;
  });
}

describe("a story", () => {
  const story = (name: string, about: Sea, tens: number, first?: (place: Place) => void) =>
    test(name, () => {
      // Never exactly on a tick, or the last digit of a sine says in which tick a ramp is down.
      const place = sea({ ...about, before: (about.before ?? 5) + 0.037 });
      first?.(place);
      holds(name, filmOf(place, about.line ?? 0, tens));
    });
  story("somebody waits at a landing for a whole round", { turn: 2.4, cars: 25, before: 20 }, 9);
  story("at night on the other shore", { turn: -0.7, cars: 12, hour: 23, line: 2, end: 1 }, 7);
  story("on a road where nobody comes by", { turn: 0.5, cars: 0.5, before: 8 }, 6);
  story("somebody comes when it leaves soon", { turn: 4, cars: 25, before: 17 - LIES }, 6);
  story("somebody comes when it just came in", { turn: 1, cars: 25, before: -5 }, 4);
  story("somebody goes along", { turn: 5.3, cars: 25, before: 12 - LIES }, 7, (place) => {
    place.put(...place.onDeck(0, 22, 3.3), CRAFT.deck);
  });
  story("back again", { turn: 3.6, cars: 25, end: 1, before: 12 - LIES }, 8, (place) => {
    place.put(...place.onDeck(0, -22, -3.3), CRAFT.deck);
  });
});

// --- Each rule by itself ---

/** It is that moment, and only the cars of the ferry have their turn. */
function ticks(place: Place, now = place.flow.now) {
  Object.assign(place.flow, { now, time: now });
  place.game.tick();
}
/** So many metres from a spot, straight out to sea or away from it. */
const beyond = ({ landing }: Place, far: number): [number, number] => [
  landing.x + landing.dx * far,
  landing.y + landing.dy * far,
];
/** Somewhere that no ship and no landing is close to. */
const AWAY = [-9e4, -9e4] as const;

describe("who is close enough", () => {
  test("a landing wakes up within 190 metres, and forgets who was there when they go", () => {
    const place = sea({ cars: 0.5 });
    const [side] = lineOf(place.game, 0, true).sides;
    const near = (far: number) => {
      // Who stood there before is in nobody's way.
      place.flow.bodies = [];
      place.flow.mark();
      place.put(...beyond(place, far));
      ticks(place);
      return side.near;
    };
    expect([near(-189.9), near(-190.1), near(189.9)]).toEqual([true, false, true]);
    const { gateway } = side;
    expect([gateway !== null, side.queue.length > 0]).toEqual([true, true]);
    const gone = { b: side.queue[0]?.b } as never;
    side.leaves.push(gone);
    near(-190.1);
    expect([side.queue, side.leaves]).toEqual([[], []]);
    near(-189.9);
    expect(side.gateway).not.toBe(gateway);
    const again = side.gateway;
    near(-189);
    expect(side.gateway).toBe(again);
  });

  test("without traffic in the city there are none, and with a little there are", () => {
    for (const [cars, isThere] of [
      [0, false],
      [0.5, true],
    ] as const) {
      const place = sea({ cars, before: -25 });
      ticks(place);
      expect(lineOf(place.game, 0).sides[0].near).toBe(isThere);
      expect(aboardOf(place.game, 0, 0).length > 0).toBe(isThere);
      place.flow.cars = 0;
      ticks(place);
      expect(aboardOf(place.game, 0, 0)).toEqual([]);
      expect(place.town.loose).toEqual([]);
    }
  });

  test("a ship at sea gets its cars within 280 metres, and is empty again from 340 on", () => {
    // It just left, and the other ship of its line is still on the other side.
    const place = sea({ cars: 25, before: -LIES - 9 });
    const { x, y, dir } = place.ship(0);
    const many = (far: number) => {
      // On the side where no other line is.
      place.put(x + Math.sin(dir) * far, y - Math.cos(dir) * far);
      ticks(place);
      expect(place.town.loose).toHaveLength(aboardOf(place.game, 0, 0).length);
      return aboardOf(place.game, 0, 0).length;
    };
    expect(many(280.1)).toBe(0);
    const full = many(279.9);
    expect(full).toBeGreaterThan(1);
    expect([many(339.9), many(340.1), many(339.9), many(279.9)]).toEqual([full, 0, 0, full]);
  });

  test("only on a line with a road at both ends, and not in a city without a ferry", () => {
    const place = sea({ cars: 25, line: ROADLESS });
    place.run(1);
    expect(place.game.counts).toEqual({ waits: [0, 0], aboard: [0, 0] });
    const landings = place.game["known"]?.lines.map((l) => l["line"]);
    expect(landings).toEqual(place.lines.filter((_, n) => n !== ROADLESS));
    const dry = sea({ cars: 25 });
    Object.assign(dry.flow.ferries, { lines: [], many: 0 });
    dry.game.tick();
    expect(dry.game["known"]).toBeNull();
    expect(dry.game.counts).toEqual({ waits: [0, 0], aboard: [] });
  });

  test("with two players, one on each shore, it is about whoever is closest, and not about the first one", () => {
    const place = sea({ cars: 25, before: -25 });
    const { sides } = lineOf(place.game, 0, true);
    const other = place.joins(...beyond(place, 720));
    // The traffic is there round both of them, as in a room.
    const views = [place.hero, other.hero].map(({ x, y }) => {
      return { x0: x - 60, y0: y - 40, x1: x + 60, y1: y + 40 };
    });
    place.flow.advance(place.flow.now, views);
    const near = () => {
      ticks(place);
      return [sides[0].near, sides[1].near];
    };
    expect(near()).toEqual([true, true]);
    expect(sides[0].queue.length).toBeGreaterThan(0);
    expect(sides[1].gateway).not.toBeNull();
    const many = aboardOf(place.game, 0, 0).length;
    expect(many).toBeGreaterThan(1);
    // The first one leaves: that side goes to sleep and its ship is empty. The other one still sees theirs.
    place.put(...AWAY);
    expect(near()).toEqual([false, true]);
    expect(aboardOf(place.game, 0, 0)).toEqual([]);
    // And the other way round.
    place.put(...beyond(place, -20));
    Object.assign(other.hero, { x: AWAY[0], y: AWAY[1] });
    expect(near()).toEqual([true, false]);
  });

  test("the same lines are kept, and how many wait and sail is counted", () => {
    const place = sea({ cars: 25, before: -25 });
    // Nobody looks at the lanes, so they fill up.
    place.flow.view = [];
    ticks(place);
    const known = place.game["known"];
    ticks(place);
    expect(place.game["known"]).toBe(known);
    const { sides, ships } = lineOf(place.game, 0);
    expect(place.game.counts).toEqual({
      waits: [sides[0].queue.length, 0],
      aboard: [...ships.values()].map((s) => s.aboard.length),
    });
    expect(place.game.counts.aboard[0]).toBeGreaterThan(1);
    expect(place.game.counts.waits[0]).toBeGreaterThan(1);
  });
});

describe("the dice", () => {
  test("how many want to go with each crossing, by day and at night", () => {
    const place = sea();
    const own = lineOf(place.game, 0, true);
    const many = (hour: number) => {
      place.flow.hour = hour;
      const trips = Array.from({ length: 40 }, (_, k) => own.wants(`0:${k % 2}:${k}`));
      return trips.join("");
    };
    const [day, night] = [many(12), many(3)];
    expect([many(5.99), many(6), many(21.99), many(22), many(0)]).toEqual([
      ...[night, day, day, night, night],
    ]);
    expect([...new Set(day)].sort()).toEqual(["2", "3", "4", "5", "6"]);
    expect([...new Set(night)].sort()).toEqual(["1", "2"]);
    holds("wants", [day, night]);
  });

  test("they are cars of the part of the city where the first landing is, on both shores", () => {
    const place = sea();
    const own = lineOf(place.game, 0, true);
    const [first, second] = place.own.ferry.landings;
    const zoneAt = vi.spyOn(place.flow.finder, "zoneAt");
    const cars = (here: ZoneName | null, there: ZoneName | null) => {
      zoneAt.mockImplementation((x, y) => {
        if (x === first.gate[0] && y === first.gate[1]) return here;
        return x === second.gate[0] && y === second.gate[1] ? there : null;
      });
      return Array.from({ length: 30 }, (_, k) => own.somebody(`0:0:${k}`, k % 6).vehicle.name);
    };
    const works = cars("industry", "industry");
    expect(cars("industry", "ultra-rich")).toEqual(works);
    expect(cars("ultra-rich", "industry")).not.toEqual(works);
    // Where nobody knows what it is, those of the suburbs.
    const suburbs = cars("suburbs", "industry");
    expect(suburbs).not.toEqual(works);
    expect(cars(null, "industry")).toEqual(suburbs);
  });

  test("whoever waits for a crossing, lies there for it and sails is one and the same trip", () => {
    for (const [line, wide] of [
      [0, 700],
      [2, 700],
      // So far that one leaves while the one before it is still on its way, as on most lines of a real city.
      [0, 2600],
    ] as const) {
      const place = sea({ line, wide });
      const { own } = place;
      if (wide > 700) expect(own.takes).toBeGreaterThan(own.every);
      const cars = lineOf(place.game, line, true);
      const seen = new Set<string>();
      for (let t = 0; t < own.cycle * 2; t += 0.5) {
        const now = own.cycle * 4 + t + 0.01;
        place.flow.now = now;
        for (const s of own.all(now)) {
          // Of one that lies there: the crossing that it leaves for.
          const sails = s.at === null ? s : own.at(s.n, now + s.left + 2);
          const later = s.at === null ? now : now + s.left + 2;
          expect(cars.tripOf(s)).toBe(cars.tripOf(sails, later));
          if (s.at === null) {
            seen.add(cars.tripOf(s));
            continue;
          }
          const isLate = s.left <= 12;
          if (own.leaves(s.at, now)[0] === s.left) {
            expect(cars.nextTrip(s.at) === cars.tripOf(s), `${line} ${t}`).toBe(!isLate);
          }
        }
        for (const e of [0, 1] as const) {
          const [first, next] = own.leaves(e, now);
          const then = now + (first > 12 ? first : next) + 1;
          const [ship] = own
            .all(then)
            .filter((s) => s.at === null && s.to !== e)
            .sort((a, b) => b.left - a.left);
          expect(cars.nextTrip(e)).toBe(ship && cars.tripOf(ship, then));
        }
      }
      if (wide === 700) holds(`trips of line ${line}`, [...seen]);
    }
  });
  test("when somebody took every ship of a line nobody waits for one that never comes", () => {
    const place = gate();
    for (const n of [0, 1]) place.flow.ferries.taken.add(n);
    ticks(place.place);
    expect(place.own.nextTrip(0)).toBe("");
    expect(place.own.wants("")).toBe(6);
    expect(place.own.ships.size).toBe(2);
  });

  /** They hang on the crossing and on who is the how manieth, not on a row that counts on. The number of a car does count on. */
  test("which line has its turn first makes no difference for who is there, only for the number that they get", () => {
    const play = (isTurned: boolean) => {
      const place = sea({ cars: 25, before: -20 });
      // Both lines sail at the same moment, so in the middle both are close.
      const [x, y] = [0, 2].reduce(
        ([px, py], k) => {
          const { landings } = (place.lines[k] as Place["own"]).ferry;
          return [px + landings[0].x / 2, py + landings[0].y / 2];
        },
        [0, 0],
      );
      place.put(x, y);
      const own = place.game;
      lineOf(own, 0, true);
      if (isTurned) (own["lines"] as unknown[]).reverse();
      own.tick();
      const all = [0, 2].map((k) => [
        ...aboardOf(own, k, (place.lines[k] as Place["own"]).first).map((o) => o.car),
        ...lineOf(own, k).sides[0].queue.map((w) => w.b),
      ]);
      return {
        looks: all.map((list) => list.map((c) => [c.vehicle?.name, c.colour, c.dice, c.x, c.y])),
        numbers: all.map((list) => list.map((c) => c.id)),
      };
    };
    const [one, other] = [play(false), play(true)];
    for (const list of one.looks) expect(list.length).toBeGreaterThan(3);
    expect(other.looks).toEqual(one.looks);
    expect(other.numbers).not.toEqual(one.numbers);
  });
});

/** A place in the lanes with room for one more, a road without traffic, and nobody who waits yet. */
function gate(more: Sea = {}) {
  const place = sea({ cars: 0.5, before: 30, ...more });
  ticks(place);
  const own = lineOf(place.game, more.line ?? 0);
  const side = own.sides[more.end ?? 0];
  const { gateway } = side;
  if (!gateway) throw new Error("There is no road there");
  const empty = () => {
    place.flow.bodies = [];
    place.flow.mark();
    side.queue = [];
    side.next = 0;
  };
  empty();
  vi.spyOn(own, "wants").mockReturnValue(6);
  return { ...place, place, own, side, gateway, empty };
}

describe("off the road, into the lanes", () => {
  const kindly = (more: object) =>
    Object.assign(new Body(7, "car", 4.5, 1.8, 0.5), { vehicle: vehicleOf("merrow"), ...more });

  test("only an ordinary car of the traffic that is not too long and has nothing else to do", () => {
    const { place, flow, side } = gate();
    const turnOff = vi.spyOn(flow, "turnOff").mockReturnValue(null);
    vi.spyOn(flow, "unseen").mockReturnValue(false);
    const fits = (kind: "car" | "heavy", long: number, more = {}, id = 7) => {
      turnOff.mockClear();
      flow.bodies = [
        Object.assign(new Body(id, kind, long, 1.8, 0.5), {
          ...{ vehicle: vehicleOf("merrow") },
          ...more,
        }),
      ];
      ticks(place);
      return turnOff.mock.calls.length === 1;
    };
    expect([fits("car", 4), fits("car", 5.6), fits("car", 4, {}, 0)]).toEqual([true, true, true]);
    expect([fits("heavy", 4), fits("car", 5.61), fits("car", 4, {}, -1)]).toEqual([
      ...[false, false, false],
    ]);
    const busy = [{ vehicle: undefined }, { trailer: "box" }, { stop: 0 }, { halt: 0 }];
    expect(busy.map((more) => fits("car", 4, more))).toEqual([false, false, false, false]);
    expect(side.queue).toEqual([]);
  });

  test("the first one that can still turn in gets the first free place, and then nobody for 2.5 seconds", () => {
    const { place, flow, side, gateway } = gate();
    const [late, first, second] = [kindly({}), kindly({ top: 13 }), kindly({})];
    flow.bodies = [late, first, second];
    const turnOff = vi.spyOn(flow, "turnOff").mockImplementation((b) => (b === late ? null : 50));
    ticks(place);
    const own = gateway.on.find(({ slot }) => slot.lane === 0 && slot.row === 0);
    expect(turnOff.mock.calls.map(([b]) => b)).toEqual([late, first]);
    expect(turnOff).toHaveBeenLastCalledWith(first, gateway.lane, gateway.out, own?.line);
    expect(side.queue).toEqual([
      {
        ...{ b: first, slot: { lane: 0, row: 0 }, start: 50, top: 13, goes: false },
        ...{ waits: 50 + (own?.waits ?? 0), foot: 50 + (own?.foot ?? 0) },
        parks: 50 + (own?.parks ?? 0),
      },
    ]);
    const { now } = flow;
    expect(side.next).toBe(now + 2.5);
    ticks(place, now + 2.49);
    expect(side.queue).toHaveLength(1);
    ticks(place, now + 2.51);
    expect(side.queue.map((w) => [w.slot.lane, w.slot.row])).toEqual([
      [0, 0],
      [1, 0],
    ]);
  });

  test("when nobody comes by for four seconds one is sent, from the closest spot that nobody sees", () => {
    const { place, flow, side, gateway } = gate();
    const at = gateway.out - 40;
    const unseen = vi.spyOn(flow, "unseen").mockImplementation((_, s) => s < at - 30);
    const turnOff = vi.spyOn(flow, "turnOff").mockReturnValue(33);
    side.next = flow.now - 3.9;
    ticks(place);
    expect([unseen.mock.calls.length, side.queue.length]).toEqual([0, 0]);
    side.next = flow.now - 4.1;
    ticks(place);
    const spots = [at, at - 12, at - 24, at - 36];
    expect(unseen.mock.calls).toEqual(spots.map((s) => [gateway.lane, s, 5]));
    const [b] = flow.bodies;
    expect(b).toMatchObject({ s: at - 36, v: 6 });
    expect(side.queue).toMatchObject([{ b, start: 33 }]);
    // It drives there, but it cannot turn in any more.
    side.queue = [];
    side.next = flow.now - 4.1;
    flow.bodies = [];
    turnOff.mockReturnValue(null);
    ticks(place);
    expect([flow.bodies.length, side.queue.length]).toEqual([1, 0]);
  });

  test("and nobody is sent from the first metres of the road", () => {
    const { place, flow, side, gateway } = gate();
    const unseen = vi.spyOn(flow, "unseen").mockReturnValue(false);
    side.next = flow.now - 5;
    ticks(place);
    const spots = unseen.mock.calls.map(([, s]) => s);
    expect(Math.min(...spots)).toBeGreaterThan(8);
    expect(Math.min(...spots)).toBeLessThanOrEqual(20);
    expect(spots[0]).toBe(gateway.out - 40);
    expect(flow.bodies).toEqual([]);
  });

  test("out of the picture they stand there at once, one in every tick, unless somebody is in the way", () => {
    const { place, flow, side, gateway } = gate();
    const own = gateway.on[0];
    if (!own) throw new Error("no lane");
    const { x, y } = own.line.locate(own.waits, { x: 0, y: 0 });
    /** The picture ends so many metres before the place where the first one waits. */
    const sees = (far: number) => {
      flow.view = [{ x0: x + far, x1: x + far + 50, y0: y - 50, y1: y + 50 }];
      side.next = Infinity;
      ticks(place);
      return side.queue.length;
    };
    expect(sees(39.9)).toBe(0);
    expect(sees(40.1)).toBe(1);
    expect(side.queue).toMatchObject([{ start: 0, waits: own.waits, b: { s: own.waits } }]);
    expect(side.queue[0]?.b.pieces[0]?.line).toBe(own.line);
    // Somebody stands there: a spot in the crowd, so many metres before or behind it.
    const isFree = vi.spyOn(flow, "isFree").mockReturnValue(false);
    side.queue = [];
    expect(sees(60)).toBe(0);
    expect(isFree.mock.calls).toEqual([[null, own.line, own.waits - 3, own.waits + 3]]);
  });

  test("when somebody comes along two stand there at once, and then one more in every tick, as many as want to go", () => {
    const { place, side, own, empty, flow } = gate();
    for (const many of [0, 1, 4, 6]) {
      empty();
      side.near = false;
      flow.view = [];
      vi.spyOn(own, "wants").mockReturnValue(many);
      for (const now of [2, 3, 4, 5, 6, 6]) {
        ticks(place);
        const all = side.queue.map((w) => `${w.slot.lane}${w.slot.row}`);
        expect(all).toEqual(["00", "10", "01", "11", "02", "12"].slice(0, Math.min(many, now)));
      }
    }
  });
  test("in the picture only the first one is there when somebody comes along", () => {
    const { place, side } = gate();
    side.near = false;
    ticks(place);
    expect(side.queue).toHaveLength(1);
    side.next = Infinity;
    ticks(place);
    expect(side.queue).toHaveLength(1);
  });

  test("who comes later stands behind the others, never in a hole before them", () => {
    const { place, side, flow } = gate();
    const { view } = flow;
    flow.view = [];
    for (let k = 0; k < 6; k++) ticks(place);
    expect(side.queue).toHaveLength(6);
    flow.view = view;
    vi.spyOn(flow, "turnOff").mockReturnValue(50);
    const without = (...gone: string[]) => {
      const was = side.queue;
      const stay = was.filter((w) => !gone.includes(`${w.slot.lane}${w.slot.row}`));
      side.queue = stay;
      side.next = 0;
      flow.bodies = [...stay.map((w) => w.b), kindly({ id: 3 })];
      ticks(place);
      const { slot } = side.queue.at(-1) ?? {};
      const isNew = side.queue.length > stay.length;
      side.queue = was;
      return isNew ? `${slot?.lane}${slot?.row}` : "none";
    };
    expect(without("12")).toBe("12");
    expect(without("02")).toBe("02");
    expect(without("02", "12")).toBe("02");
    expect(without("01", "02", "12")).toBe("01");
    // The first of a lane is gone, and the two behind it are still there.
    expect(without("00")).toBe("none");
    expect(without("00", "12")).toBe("12");
    expect(without("00", "02")).toBe("none");
    // Who drives on does not count: behind them is room again.
    const first = side.queue[0];
    if (first) first.goes = true;
    expect(without("01", "02")).toBe("00");
  });

  test("who is not in the traffic any more does not wait and does not leave either", () => {
    const { place, side, flow } = gate();
    const { view } = flow;
    flow.view = [];
    for (let k = 0; k < 3; k++) ticks(place);
    flow.view = view;
    const [gone, ...others] = side.queue;
    expect(others).toHaveLength(2);
    flow.bodies = flow.bodies.filter((b) => b !== gone?.b);
    const leaves = (b: Body) => ({ b, looks: 90, clear: 9, long: 99, top: 9, goes: false });
    const [a, b] = [kindly({}), kindly({})];
    flow.bodies.push(a);
    side.leaves = [leaves(a), leaves(b)];
    vi.spyOn(flow, "turnOff").mockReturnValue(null);
    side.next = Infinity;
    ticks(place);
    expect(side.queue).toEqual(others);
    expect(side.leaves.map((v) => v.b)).toEqual([a]);
  });

  test("slowly in the drive, and from the road on just so fast that they can brake for it", () => {
    const { place, side, flow } = gate();
    const b = kindly({ s: 10, long: 4 });
    flow.bodies = [b];
    const slot = { lane: 0, row: 0 } as const;
    const w = { b, slot, start: 40, waits: 70, foot: 80, parks: 120, top: 14, goes: false };
    side.queue = [w];
    side.next = Infinity;
    const at = (s: number) => {
      b.s = s;
      ticks(place);
      return b.top;
    };
    // The nose is there half a car sooner.
    expect(at(28)).toBeCloseTo(Math.sqrt(7.4 ** 2 + 2 * 1.8 * 10), 9);
    expect([at(38), at(39), at(60)]).toEqual([7.4, 7.4, 7.4]);
    expect(at(-60)).toBe(14);
    expect(b.halt).toBe(70);
    w.goes = true;
    ticks(place);
    expect(b.halt).toBe(120);
  });
});

describe("off the ship, into the traffic", () => {
  test("they stop where they can look, wait for a gap, and then they are gone", () => {
    const { place, side, flow, gateway } = gate();
    const b = new Body(-5, "car", 4, 1.8, 0.5);
    flow.bodies = [b];
    b.top = 12;
    const v = { b, looks: 60, clear: 20, long: 80, top: 12, goes: false };
    side.leaves = [v];
    side.next = Infinity;
    const isFree = vi.spyOn(flow, "isFree").mockReturnValue(false);
    const at = (s: number) => {
      b.s = s;
      ticks(place);
      return [b.top, b.halt, v.goes, side.leaves.length];
    };
    expect(at(56.4)).toEqual([7.4, 58, false, 1]);
    expect(isFree).not.toHaveBeenCalled();
    expect(at(56.6)).toEqual([7.4, 58, false, 1]);
    const { lane, back } = gateway;
    expect(isFree.mock.calls).toEqual([[b, lane.line, back - 30, back + 8]]);
    isFree.mockReturnValue(true);
    expect(at(56.4)).toEqual([7.4, 58, false, 1]);
    expect(at(56.6)).toEqual([7.4, null, true, 1]);
    isFree.mockClear();
    expect(at(83.9)).toEqual([7.4, null, true, 1]);
    expect(isFree).not.toHaveBeenCalled();
    expect(at(84.1)).toEqual([12, null, true, 0]);
  });
  test("a slow one does not go faster there", () => {
    const { place, side, flow } = gate();
    const b = new Body(-5, "car", 4, 1.8, 0.5);
    flow.bodies = [b];
    side.leaves = [{ b, looks: 60, clear: 20, long: 80, top: 5, goes: false }];
    side.next = Infinity;
    ticks(place);
    expect(b.top).toBe(5);
  });
});

/** A ship that lies at the first landing and leaves in so many seconds, with the cars that were on it already. */
function lying(left: number, more: Sea = {}) {
  const all = gate({ before: left - LIES, ...more });
  const { place, own, side } = all;
  const n = place.own.first;
  const ship = own.ships.get(n);
  if (!ship) throw new Error("There is no ship");
  for (const { car } of ship.aboard) place.town.remove(car);
  Object.assign(ship, { aboard: [], trip: "somewhere", next: 0 });
  side.next = Infinity;
  /** A car of the traffic on its way over the line of that slot, so many metres before its place on deck. */
  const drives = (lane: 0 | 1, row: 0 | 1 | 2, before: number, goes = true) => {
    const line = side.gateway?.on.find((o) => o.slot.lane === lane && o.slot.row === row);
    if (!line) throw new Error("There is no such lane");
    const { waits, foot, parks } = line;
    const at = (goes ? parks : waits) - before;
    const merrow = { vehicle: vehicleOf("merrow"), dice: 0.5 };
    const b = place.flow.joins({ ...merrow, colour: [9, 9, 9] }, line.line, at, null);
    const w = { b, slot: line.slot, start: 0, waits, foot, parks, top: b.top, goes };
    side.queue.push(w);
    return w;
  };
  /** A loose car with its driver in it, that stands on deck at a slot and gets off at that landing. */
  const stands = (a: number, b: number, to: 0 | 1 | null, lane: 0 | 1 = 0, row: 0 | 1 | 2 = 0) => {
    const car = place.parks(n, a, b);
    Object.assign(car, { aboard: [lookOf(CREW.driver, 7)], driven: true });
    const o = { car, slot: { lane, row }, to };
    ship.aboard.push(o);
    return o;
  };
  /** The same moment again, with so many seconds left. */
  const at = (seconds: number) => {
    const now = place.flow.now + place.own.at(n, place.flow.now).left - seconds;
    ticks(place, now);
  };
  return { ...all, n, ship, drives, stands, at };
}

describe("on board", () => {
  test("who stands on their place stands still there, and goes along to the other side", () => {
    for (const end of [0, 1] as const) {
      const { place, side, ship, drives, at, town } = lying(20, { end, turn: 2.4 });
      const w = drives(0, 0, 0.6);
      at(20);
      expect(ship.aboard).toEqual([]);
      w.b.s = w.parks - 0.4;
      w.b.v = 0.31;
      at(19.9);
      expect(ship.aboard).toEqual([]);
      w.b.v = 0.29;
      const isOnWay = drives(1, 0, 30);
      const waits = drives(0, 1, 0, false);
      place.flow.mark();
      at(19.8);
      const [o] = ship.aboard;
      expect(ship.aboard).toHaveLength(1);
      expect(o).toMatchObject({ slot: { lane: 0, row: 0 }, to: 1 - end });
      expect(o?.car).toMatchObject({ vx: 0, vy: 0, h: CRAFT.deck });
      expect(town.loose).toEqual([o?.car]);
      expect(side.queue).toEqual([isOnWay, waits]);
    }
  });

  test("nothing is settled as long as the ramp comes down", () => {
    const { ship, drives, at } = lying(LIES - 2);
    drives(0, 0, 0);
    at(LIES - 2.9);
    expect(ship.aboard).toEqual([]);
    at(LIES - 3.1);
    expect(ship.aboard).toHaveLength(1);
  });

  test("when the ramp goes up who is on deck goes along, and the others wait before it", () => {
    const { side, ship, drives, stands, at, place } = lying(5);
    vi.spyOn(place.flow, "isFree").mockReturnValue(false);
    const on = drives(0, 0, 3);
    // Half a car before the edge of the deck.
    const edge = (w: ReturnType<typeof drives>, more: number) => {
      const middle = w.parks - (12.8 - 6.4 * w.slot.row);
      w.b.s = middle - (31 - w.b.long / 2) + more;
      Object.assign(w.b, w.b.locate(w.b.s, { x: 0, y: 0 }));
    };
    const [inside, outside] = [drives(1, 0, 3), drives(1, 1, 3)];
    edge(inside, 0.1);
    edge(outside, -0.1);
    const waits = drives(0, 1, 0, false);
    const [late, other, stays] = [stands(-20, 3.3, 0), stands(-10, 3.3, 1), stands(0, 3.3, null)];
    at(4.1);
    expect([on.goes, inside.goes, outside.goes]).toEqual([true, true, true]);
    expect(late.to).toBe(0);
    expect(ship.trip).toBe("somewhere");
    at(3.9);
    expect(side.queue).toEqual([outside, waits]);
    expect(outside).toMatchObject({ goes: false, waits: outside.foot });
    expect(waits.waits).not.toBe(waits.foot);
    expect(ship.aboard.map((o) => o.to)).toEqual([null, 1, null, 1, 1]);
    expect([late.to, other.to, stays.to]).toEqual([null, 1, null]);
    expect(ship.trip).toBe(lineOf(place.game, 0).tripOf(place.ship(0)));
  });

  test("when the clock jumps over that, who is on deck at sea goes along just as well", () => {
    for (const end of [0, 1] as const) {
      const { side, ship, drives, at } = lying(20, { end, turn: 2.4 });
      drives(0, 0, 3);
      const waits = drives(0, 1, 0, false);
      at(20);
      expect(ship.aboard).toEqual([]);
      at(-0.5);
      expect(ship.aboard.map((o) => o.to)).toEqual([1 - end]);
      expect(side.queue).toEqual([waits]);
    }
  });

  test("a place that one of them has already is not given out twice", () => {
    const { ship, stands, at } = lying(20);
    // Pushed away from it, so there is room.
    const own = stands(-25, 0, 1);
    ship.trip = "";
    at(-1);
    expect(ship.aboard[0]).toBe(own);
    expect(ship.aboard.map((o) => `${o.slot.lane}${o.slot.row}`)).toEqual([
      ...["00", "10", "01", "11", "02", "12"],
    ]);
  });

  test("somebody who cannot come loose is out of the queue, and not on board", () => {
    const { side, ship, drives, at, town } = lying(20);
    vi.spyOn(town, "outOfTraffic").mockReturnValue(null);
    drives(0, 0, 0);
    at(20);
    expect([side.queue.length, ship.aboard.length]).toEqual([0, 0]);
  });

  test("they drive on when everybody is off, each lane in its order, and only to a place that is free", () => {
    const { place, flow, side, drives, at } = lying(30);
    const isFree = vi.spyOn(flow, "isFree").mockReturnValue(true);
    const first = drives(0, 0, 1.1, false);
    const [second, other] = [drives(0, 1, 0, false), drives(1, 0, 1.3, false)];
    const { parks } = first;
    const b = new Body(-5, "car", 4, 1.8, 0.5);
    flow.bodies.push(b);
    side.leaves = [{ b, looks: 90, clear: 40, long: 200, top: 9, goes: true }];
    b.s = 41.9;
    at(29);
    expect([first.goes, second.goes, other.goes]).toEqual([false, false, false]);
    b.s = 42.1;
    isFree.mockClear();
    isFree.mockReturnValue(false);
    at(28.9);
    const line = side.gateway?.on[0]?.line;
    expect(isFree.mock.calls[0]).toEqual([first.b, line, parks - 30, parks + 3]);
    expect(first.goes).toBe(false);
    isFree.mockReturnValue(true);
    at(28.8);
    // The one behind it sees that it goes, in the same tick.
    expect([first.goes, second.goes, other.goes]).toEqual([true, true, false]);
    expect(first.parks).toBe(parks);
    other.b.s = other.waits - 1.1;
    at(28.7);
    expect(other.goes).toBe(true);
    expect(place.town.loose).toEqual([]);
  });

  test("the one behind waits for the one before it in its own lane, also when that one is not there yet", () => {
    const { flow, drives, at } = lying(30);
    vi.spyOn(flow, "isFree").mockReturnValue(true);
    const behind = drives(0, 1, 0, false);
    const [before, other] = [drives(0, 0, 9, false), drives(1, 1, 0, false)];
    at(30);
    expect([behind.goes, before.goes, other.goes]).toEqual([false, false, true]);
  });

  test("with little time left they park further back, and then nobody drives on any more", () => {
    const { flow, drives, at } = lying(30);
    const isFree = vi.spyOn(flow, "isFree").mockReturnValue(true);
    const went = (left: number) => {
      const w = drives(0, 0, 0, false);
      const { parks } = w;
      w.b.s = w.waits;
      isFree.mockClear();
      at(left);
      const back = Math.round((parks - w.parks) * 100) / 100;
      return [w.goes, back, isFree.mock.calls.length];
    };
    expect(went(14.6)).toEqual([true, 0, 1]);
    const late = lying(30);
    const own = vi.spyOn(late.flow, "isFree").mockReturnValue(true);
    const w = late.drives(0, 0, 0, false);
    const { parks } = w;
    Object.assign(w, { start: 5, waits: w.waits + 5, parks: parks + 5 });
    w.b.s += 5;
    late.at(14.4);
    expect(w).toMatchObject({ goes: true, parks: parks + 5 - 19.2 });
    expect(own.mock.calls[0]?.slice(2)).toEqual([
      expect.closeTo(parks - 19.2 - 30, 9),
      expect.closeTo(parks - 19.2 + 3, 9),
    ]);
    const gone = lying(30);
    vi.spyOn(gone.flow, "isFree").mockReturnValue(true);
    const [a, b] = [gone.drives(0, 0, 0, false), gone.drives(1, 0, 0, false)];
    b.b.s = b.waits - 9;
    gone.at(12.1);
    expect(a.goes).toBe(true);
    b.b.s = b.waits;
    gone.at(11.9);
    expect(b.goes).toBe(false);
  });

  test("on the other side the one closest to the ramp goes first, and the next one 1.3 seconds later", () => {
    const { flow, side, ship, stands, at, town, gateway } = lying(30);
    // The second lane stays on the ship: nobody there gets off here.
    const far = stands(10, 3.3, 0, 0, 2);
    const [close, other] = [stands(-12.8, 3.3, 0), stands(0, 0, 1, 1)];
    Object.assign(close.car, { dice: 0.7, colour: [1, 2, 3] });
    at(30);
    expect(ship.aboard).toEqual([far, other]);
    expect(town.loose).toEqual([far.car, other.car]);
    const [v] = side.leaves;
    const way = gateway.off[0];
    expect(v).toMatchObject({ looks: way?.looks, clear: way?.clear, long: way?.line.long });
    expect(v).toMatchObject({ goes: false, top: v?.b.top });
    expect(v?.b).toMatchObject({ dice: 0.7, colour: [1, 2, 3], vehicle: close.car.vehicle });
    expect(v?.b.s).toBeCloseTo(way?.line.nearest(close.car.x, close.car.y).s ?? 0, 6);
    expect(v?.b.pieces.map((p) => [p.line === way?.line, p.skip])[1]?.[1]).toBe(gateway.back);
    expect(ship.next).toBe(flow.now + 1.3);
    at(28.71);
    expect(ship.aboard).toHaveLength(2);
    at(28.69);
    expect(ship.aboard).toEqual([other]);
    expect(side.leaves).toHaveLength(2);
  });

  test("seven seconds before it leaves nobody drives off any more", () => {
    const { ship, stands, at } = lying(30);
    stands(-12.8, 3.3, 0);
    at(6.9);
    expect(ship.aboard).toHaveLength(1);
    at(7.1);
    expect(ship.aboard).toHaveLength(0);
  });

  test("who was pushed aside stays where it is, and the others go", () => {
    const { ship, stands, at } = lying(30);
    const [aside, fine] = [stands(-12.8, 3.3 + 1.25, 0), stands(0, 3.3 + 1.15, 0)];
    at(30);
    expect([aside.to, fine.to]).toEqual([null, 0]);
    expect(ship.aboard).toHaveLength(2);
    at(29.9);
    expect(ship.aboard).toEqual([aside]);
  });

  test("nobody does anything there without somebody close, or without a road", () => {
    const { place, own, side, ship, stands, at, landing } = lying(30);
    stands(-12.8, 3.3, 0);
    Object.assign(ship, { trip: "" });
    // So far from the landing, and closer to the ship.
    place.put(landing.x + landing.dx * 200, landing.y + landing.dy * 200);
    at(30);
    expect([side.near, ship.aboard.length, ship.trip]).toEqual([false, 1, ""]);
    place.put(landing.x, landing.y);
    vi.spyOn(own, "lines").mockImplementation(() => {});
    at(29.9);
    expect([side.near, side.gateway, ship.trip]).toEqual([true, null, ""]);
    expect(ship.aboard).toHaveLength(1);
  });

  test("somebody comes along while it lies there: only when it leaves soon they are on it by now", () => {
    for (const [left, many] of [
      [18.6, 0],
      [18.4, 6],
    ] as const) {
      const { place, own, ship, at } = lying(30);
      Object.assign(ship, { trip: "" });
      at(left);
      expect(ship.aboard).toHaveLength(many);
      expect(ship.trip).toBe(own.tripOf(place.ship(0)));
      // And not once more.
      for (const { car } of ship.aboard) place.town.remove(car);
      at(left - 0.1);
      expect(ship.aboard).toHaveLength(0);
    }
  });
});

describe("its cars were on it all along", () => {
  test("each on its own place, with its nose to where it sails, and nobody where somebody parked", () => {
    for (const [line, back] of [
      [0, false],
      [2, true],
    ] as const) {
      const place = sea({ turn: 2.4, cars: 25, line, before: 30 });
      const own = lineOf(place.game, line, true);
      vi.spyOn(own, "wants").mockReturnValue(6);
      const { first, cycle, takes } = place.own;
      const now = cycle * 4 + (back ? cycle / 2 : 0) + LIES + takes / 2;
      Object.assign(place.flow, { now, time: now });
      const ship = place.ship(first);
      expect([ship.at, ship.to]).toEqual([null, back ? 0 : 1]);
      place.put(ship.x, ship.y);
      const way = back ? -1 : 1;
      const spotOf = (k: number) =>
        [way * (12.8 - 6.4 * Math.floor(k / 2)), way * (k % 2 ? 0 : -3.3)] as const;
      const [a, b] = spotOf(0);
      const [p, q] = spotOf(5);
      place.parks(first, a + 2.7, b);
      place.parks(first, p, q + way * 2.9);
      place.game.tick();
      const all = aboardOf(place.game, line, first);
      expect(all.map((o) => o.slot.row * 2 + o.slot.lane)).toEqual([1, 2, 3, 4, 5]);
      for (const { car, slot, to } of all) {
        const [x, y] = place.deckOf(first, car);
        const [u, v] = spotOf(slot.row * 2 + slot.lane);
        expect([x, y]).toEqual([expect.closeTo(u, 6), expect.closeTo(v, 6)]);
        expect(to).toBe(back ? 0 : 1);
        expect(car.h).toBe(CRAFT.deck);
        expect(car.aboard.length).toBeGreaterThan(0);
        expect(Math.cos(car.dir - ship.dir)).toBeCloseTo(way, 9);
      }
    }
  });
});

test("whoever took one, hit it hard or pulled somebody out has an ordinary car, and nobody else", () => {
  const all = lying(30);
  const { place, own, town, stands } = all;
  const keeps = (more: Partial<Loose>) => {
    const { car } = stands(0, 0, 1, 1);
    Object.assign(car, more);
    const is = [place.game.keeps(car), own.keeps(car)];
    // The town never tidies that one up.
    expect(town.stays(car)).toBe(is[0]);
    town.remove(car);
    expect(place.game.keeps(car)).toBe(false);
    expect(is[0]).toBe(is[1]);
    return is[0];
  };
  expect(keeps({})).toBe(true);
  expect([keeps({ damage: 30 }), keeps({ damage: 30.1 })]).toEqual([true, false]);
  const bad = [{ driven: false }, { aboard: [] }, { fuse: 4 }, { flat: true }, { scared: true }];
  expect(bad.map(keeps)).toEqual([false, false, false, false, false]);
  expect(keeps({ aboard: [lookOf(CREW.driver, 1), lookOf(CREW.driver, 2)] })).toBe(true);
  const spies = [
    () => vi.spyOn(town, "driverOf").mockReturnValue(place.world),
    () => vi.spyOn(town, "isHeld").mockReturnValue(true),
    () => vi.spyOn(town.drivers, "has").mockReturnValue(true),
  ];
  for (const says of spies) {
    const spy = says();
    expect(keeps({})).toBe(false);
    spy.mockRestore();
  }
  // One of somebody else on the same deck, with a driver in it just as well.
  const other = Object.assign(place.parks(0, 9, 0), { driven: true });
  other.aboard = [lookOf(CREW.driver, 1)];
  expect(place.game.keeps(other)).toBe(false);
});

test("a save has every car on deck but these: they are there again by themselves", () => {
  const { place, town, flow, stands } = lying(30);
  const [ours, robbed] = [stands(0, 0, 1, 1), stands(-9, 0, 1, 1, 1)];
  robbed.car.driven = false;
  const other = place.parks(0, 9, 0);
  const none = { guests: new Map(), log: [], gone: new Map(), back: new Set<string>() };
  const keep = () => {
    throw new Error("Nobody is here");
  };
  const { cars } = saveOf({ ...none, time: flow.now, town, flow, keep });
  expect(cars.map((c) => c.id)).toEqual([robbed.car.id, other.id]);
  expect(town.loose).toContain(ours.car);
});

test("who is not one of them any more is let go of, and the others stay", () => {
  const { ship, stands, at } = lying(30);
  const [one, two] = [stands(0, 0, 1, 1), stands(-9, 0, 1, 1, 1)];
  one.car.damage = 31;
  at(29);
  expect(ship.aboard).toEqual([two]);
});

describe("a ship that somebody took", () => {
  function taken(more: Partial<Loose> = {}) {
    const all = lying(30);
    const { place, n, town, flow } = all;
    const [near, far] = [all.stands(0, 0, 1, 1), all.stands(-9, 0, 1, 1, 1)];
    Object.assign(near.car, { dice: 0.25, next: 9 });
    const { x, y, dir } = place.ship(n);
    const it = town.free(vehicleOf(CRAFT.name), [255, 255, 255], 0.5, x, y, dir);
    Object.assign(it, more);
    const found = vi.spyOn(town.systems.ships, "stolenOne").mockReturnValue(it);
    flow.ferries.taken.add(n);
    /** Somebody on its deck, or beside it. */
    const people: Walker[] = [];
    const on = (a: number, b: number, low: number = CRAFT.deck, hurt = false) => {
      const w = somebody(place, a, b, low);
      w.hurt = hurt;
      people.push(w);
      return w;
    };
    return { ...all, it, near, far, found, people, on };
  }
  test("its cars stay on it, and it has no crossing any more", () => {
    const { place, ship, near, far, town } = taken();
    ticks(place);
    expect([ship.trip, ship.aboard]).toEqual(["", [near, far]]);
    expect([near.car.scared, near.car.next]).toEqual([false, 9]);
    far.car.damage = 31;
    ticks(place);
    expect(ship.aboard).toEqual([near]);
    expect(town.loose).toContain(far.car);
  });
  test("as long as nobody knows where it is they are gone, and the other ships sail on", () => {
    const { place, ship, near, far, town, found } = taken();
    found.mockReturnValue(null);
    ticks(place);
    expect(ship.aboard).toEqual([]);
    expect(town.loose).not.toContain(near.car);
    expect(town.loose).not.toContain(far.car);
  });
  test("a number of another line is about somebody else", () => {
    const { place, own, flow } = taken();
    const stolen = vi.spyOn(own, "stolen").mockImplementation(() => {});
    flow.ferries.taken.add((place.lines[2] as Place["own"]).first);
    ticks(place);
    expect(stolen.mock.calls).toEqual([[0]]);
  });
  test("one that no car ever was on", () => {
    const { place, own, found } = taken();
    own.ships.clear();
    found.mockClear();
    ticks(place);
    expect(found).not.toHaveBeenCalled();
  });
  test("when it burns they want out, each in their own time", () => {
    for (const [more, isScared] of [
      [{ damage: 99.9 }, false],
      [{ damage: 100 }, true],
      [{ damage: 5, fuse: 3 }, true],
    ] as const) {
      const { place, near, on, flow, town } = taken(more);
      const w = on(3, 3);
      const flash = vi.spyOn(town, "flash");
      ticks(place);
      expect(near.car.scared).toBe(isScared);
      expect(near.car.next).toBe(isScared ? 0.45 : 9);
      // There still is a deck.
      expect(flow.people.walkers).toContain(w);
      expect(flash).not.toHaveBeenCalled();
    }
  });
  test("when it goes down whoever stands on it jumps, and nobody else", () => {
    const { place, on, flow, town } = taken({ damage: 100, fuse: -2 });
    const [a, b] = [CRAFT.long / 2, CRAFT.wide / 2];
    const gone = [
      on(0, 0),
      on(a - 0.1, 0),
      on(1 - a, 0),
      on(0, b - 0.1),
      on(0, 1 - b),
      on(0, 0, 0.5),
    ];
    const stay = [
      ...[on(a + 0.1, 0), on(-a - 1, 0), on(0, b + 0.1), on(0, -b - 1), on(0, 0, 0.4)],
      on(0, 0, CRAFT.deck, true),
    ];
    const flash = vi.spyOn(town, "flash");
    ticks(place);
    expect(flow.people.walkers).toEqual(stay);
    expect(flash.mock.calls).toEqual(gone.map((w) => ["plunge", w.x, w.y]));
  });
});

/** Somebody on the deck of the first ship, or as high as that beside it. */
function somebody(place: Place, a: number, b: number, low: number = CRAFT.deck): Walker {
  const n = place.own.first;
  const [x, y] = place.onDeck(n, a, b);
  const look = lookOf(CREW.driver, 7);
  const made = new Walker(1, look, {} as never, 0, null, 0, {} as never);
  place.flow.people.walkers.push(Object.assign(made, { x, y, low, state: "stand", left: 5, v: 1 }));
  return made;
}
describe("who was thrown out of their car on deck", () => {
  const [EDGE, SIDE] = [CRAFT.long / 2 - 0.8, LANES.half];
  /** After one tick, with the ship at sea or at a landing. */
  const tickOf = (
    at: "sea" | 0 | 1,
    [a, b]: readonly [number, number],
    more: Partial<Walker> = {},
    downs?: [number, number],
  ) => {
    const before = at === "sea" ? -LIES - 19 : -17;
    const place = sea({ turn: 2.4, before, end: at === 1 ? 1 : 0 });
    place.town.systems.ships.begin();
    const w = Object.assign(somebody(place, a, b, more.low), more);
    const was = { x: w.x, y: w.y };
    if (downs) vi.spyOn(place.town.systems.ships, "downs").mockReturnValue(downs);
    const lands = vi.spyOn(place.flow.people, "lands").mockImplementation(() => {});
    place.game.tick();
    const [p, q] = place.deckOf(place.own.first, w);
    const isSame = w.x === was.x && w.y === was.y;
    return { w, spot: [p, q], isSame, lands: lands.mock.calls.length };
  };
  const waits = { state: "stand", left: 2e6, v: 0 };

  test("at sea they stand still and wait", () => {
    for (const state of ["back", "walk", "wait", "cross", "stand"] as const) {
      const { w, isSame, lands } = tickOf("sea", [3, 2], { state });
      expect(w).toMatchObject(waits);
      expect([isSame, lands]).toEqual([true, 0]);
    }
    for (const state of ["flee", "fight", "call"] as const) {
      expect(tickOf("sea", [3, 2], { state }).w).toMatchObject({ state, left: 5, v: 1 });
    }
    // Only who stands there waits already, and not who walks for as long.
    expect(tickOf("sea", [3, 2], { state: "walk", left: 1.5e6 }).w).toMatchObject(waits);
    expect(tickOf(0, [3, 2], { state: "walk", left: 1.5e6 }).lands).toBe(0);
    const still = tickOf("sea", [3, 2], { state: "stand", left: 1.5e6 });
    expect(still.w).toMatchObject({ state: "stand", left: 1.5e6, v: 1 });
  });
  test("they do not fall off it, but who flies or lies there does", () => {
    const spots = [
      [EDGE + 0.7, 2],
      [-EDGE - 0.7, 2],
      [3, SIDE + 0.5],
      [3, -SIDE - 0.5],
    ] as const;
    const kept = spots.map((at) => tickOf("sea", at));
    for (const o of kept) expect(o.isSame).toBe(false);
    const { spot } = kept[0] as (typeof kept)[number];
    expect(spot).toEqual([expect.closeTo(EDGE, 6), expect.closeTo(2, 6)]);
    expect(kept[1]?.spot).toEqual([expect.closeTo(-EDGE, 6), expect.closeTo(2, 6)]);
    // On both sides as far as the railing of the car deck, and not a metre less.
    expect(kept[2]?.spot).toEqual([expect.closeTo(3, 6), expect.closeTo(SIDE, 6)]);
    expect(kept[3]?.spot).toEqual([expect.closeTo(3, 6), expect.closeTo(-SIDE, 6)]);
    for (const state of ["fly", "lie"] as const) {
      const o = tickOf("sea", [EDGE + 0.7, 2], { state });
      expect([o.isSame, o.w.state, o.w.left]).toEqual([true, state, 5]);
    }
  });
  test("at a landing they walk off, over the ramp on that side only", () => {
    const off = { state: "stand", left: 2e6 } as const;
    for (const at of [0, 1] as const) {
      const way = at === 0 ? -1 : 1;
      const open = tickOf(at, [way * (EDGE + 0.7), 2], off);
      expect([open.isSame, open.lands]).toEqual([true, 1]);
      const shut = tickOf(at, [-way * (EDGE + 0.7), 2], off);
      expect([shut.isSame, shut.lands]).toEqual([false, 1]);
      // Who walks there already needs no help.
      const walks = tickOf(at, [3, 2], { state: "walk", left: 5 });
      expect([walks.lands, walks.w.state, walks.w.left]).toEqual([0, "walk", 5]);
    }
  });
  test("a ramp counts when it is nearly down", () => {
    const off = { state: "stand", left: 2e6 } as const;
    expect(tickOf(0, [3, 2], off, [0.91, 0]).lands).toBe(1);
    expect(tickOf(0, [3, 2], off, [0.89, 0.89]).lands).toBe(0);
    expect(tickOf(0, [3, 2], off, [0, 0.91]).lands).toBe(1);
  });
  test("it is not about who stands on the street, nor on another ship", () => {
    const place = sea({ before: -LIES - 19 });
    const onFerry = vi.spyOn(place.town.systems.ships, "onFerry").mockReturnValue(null);
    const [low, high] = [somebody(place, 3, 2, 1), somebody(place, 3, 2, 1.1)];
    place.game.tick();
    expect(onFerry.mock.calls).toEqual([[high.x, high.y, 1.1]]);
    for (const w of [low, high]) expect(w).toMatchObject({ state: "stand", left: 5, v: 1 });
  });
});

test("nobody close: everything there is asleep", () => {
  const place = sea({ cars: 25, before: -20 });
  place.put(...AWAY);
  ticks(place);
  expect(place.game.counts).toEqual({ waits: [0, 0], aboard: [0, 0] });
  expect(place.town.loose).toEqual([]);
});
