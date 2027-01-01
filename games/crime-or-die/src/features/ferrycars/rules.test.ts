// biome-ignore-all lint/complexity/useLiteralKeys: what is private there, and this is how TypeScript lets a test in.
/**
 * The cars that take the ferry, on a sea of paper: see `testferrycars.ts`. First whole stories, with in `rules.json` what happened and a
 * code of every number in every tick. Then who is close enough, and the dice, right before and right behind the point where it begins to
 * count. Their ways on the road: `rules-road.test.ts`. On board: `rules-aboard.test.ts`. What has to be true of them in a real city is in
 * `crossing.test.ts`.
 */
import { describe, expect, test, vi } from "vitest";
import type { ZoneName } from "../../map/settings";
import { pinsIn } from "../../map/testpins";
import { CRAFT, LIES } from "../../traffic/ferries";
import { codeOf } from "../../traffic/testfilm";
import { aboardOf, lineOf, ROADLESS, type Sea, sea } from "./testferrycars";
import { type Place, ticks, AWAY, gate } from "./testferryturn";


const holds = pinsIn(new URL("./rules.json", import.meta.url));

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
/** So many metres from a spot, straight out to sea or away from it. */
const beyond = ({ landing }: Place, far: number): [number, number] => [
  landing.x + landing.dx * far,
  landing.y + landing.dy * far,
];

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
