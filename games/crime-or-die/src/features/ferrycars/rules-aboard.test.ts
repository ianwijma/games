// biome-ignore-all lint/complexity/useLiteralKeys: what is private there, and this is how TypeScript lets a test in.
/** The cars that take the ferry, on board: where each stands, whose it is, and a ship that somebody took. See `rules.test.ts`. */
import { describe, expect, test, vi } from "vitest";
import { vehicleOf } from "../../drive/vehicles";
import { CREW, lookOf } from "../../people/folk";
import { LANES } from "../../play/decks";
import type { Loose } from "../../play/loose";
import { saveOf } from "../../room/saving";
import { Body } from "../../traffic/body";
import { CRAFT, LIES } from "../../traffic/ferries";
import { Walker } from "../../traffic/walker";
import { aboardOf, lineOf, type Sea, sea } from "./testferrycars";
import { AWAY, gate, type Place, ticks } from "./testferryturn";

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
    () => vi.spyOn(town.systems.drivers, "has").mockReturnValue(true),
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
