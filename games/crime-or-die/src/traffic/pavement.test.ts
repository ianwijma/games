/**
 * Who walks on which pavement, and who comes there from somewhere else, as it was on the day somebody stored it. All of it follows from
 * the seed, so everybody in a room finds the same people. Red here means that two versions of the game fill the same street with others.
 */
import { describe, expect, test, vi } from "vitest";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import { pinsIn } from "../map/testpins";
import { FOLK, type Kind, lookOf } from "../people/folk";
import { PLAIN, testSpot } from "../play/testspot";
import { alleysOf } from "./alleys";
import type { Area } from "./areas";
import { Flow } from "./flow";
import type { Walker } from "./people";
import { codeOf, filmOf, stateOf } from "./testfilm";

vi.setConfig({ testTimeout: 60_000 });
const holds = pinsIn(new URL("./pavement.json", import.meta.url));
const city = makeCity({ ...defaults(), ...PLAIN });
const spot = testSpot(city);
const kindOf = (name: string) => FOLK.find((k) => k.name === name) as Kind;
type Spot = { x: number; y: number };
const round = ({ x, y }: Spot, far = 45): Area => ({
  ...{ x0: x - far, y0: y - far, x1: x + far, y1: y + far },
});

/** Somebody looks at a street, with so many people for each kilometre of it. */
function looks(at: Spot, more: { walkers?: number; hour?: number; wet?: number } = {}, far = 45) {
  const { walkers = 60, hour = 14, wet = 0 } = more;
  const flow = new Flow(city);
  Object.assign(flow, { cars: 0, walkers, hour });
  flow.people.wet = wet;
  flow.advance(100, round(at, far));
  return { flow, people: flow.people };
}
/** Who they are, too: that follows from the same seed. */
const whoOf = (w: Walker) => [stateOf(w), w.kind.name, w.look.dice, w.look.head, w.look.item];
/** The zebras of everybody's block, each once. */
const zebrasOf = (walkers: readonly Walker[]) =>
  [...new Set(walkers.map((w) => w.ring))].map(({ line, zebras }) => [
    line.long,
    ...zebras.map((z) => [z.at, z.line.x, z.line.y, z.to.island, z.to.block]),
  ]);

/** A block of every zone that has streets, in the middle of it. */
const ZONES = (() => {
  const { finder } = new Flow(city);
  const found = new Map<string, Spot>();
  for (const { x, y } of city.islands) {
    for (let r = 0; r < 2600; r += 90) {
      for (let k = 0; k < 24; k++) {
        const turn = (k / 24) * Math.PI * 2;
        const at = { x: x + Math.cos(turn) * r, y: y + Math.sin(turn) * r };
        const zone = finder.blockAt(at.x, at.y)?.zone;
        if (zone && !found.has(zone)) found.set(zone, at);
      }
    }
  }
  return [...found];
})();

describe("who belongs on a pavement", () => {
  test("in every zone, and at which zebras they cross", () => {
    expect(ZONES.length).toBeGreaterThan(8);
    holds(
      "zones",
      ZONES.map(([zone, at]) => {
        const { walkers } = looks(at, { walkers: 120 }).people;
        return `${zone} ${walkers.length} ${codeOf([walkers.map(whoOf), zebrasOf(walkers)])}`;
      }),
    );
  });

  test("at every hour, in the dry and in the rain", () => {
    const at = ZONES.find(([zone]) => zone === "downtown")?.[1] as Spot;
    holds(
      "hours",
      [0, 3, 6, 7.5, 9, 12.5, 16, 19.5, 21, 23].map((hour) => {
        const all = [0, 1].map((wet) => looks(at, { walkers: 25, hour, wet }).people.walkers);
        return `${hour} ${all.map((list) => list.length)} ${codeOf(all.map((l) => l.map(whoOf)))}`;
      }),
    );
  });

  test("no more than there is room for: then every place gets fewer", () => {
    const at = ZONES.find(([zone]) => zone === "downtown")?.[1] as Spot;
    const { walkers } = looks(at, { walkers: 900 }, 110).people;
    expect(walkers.length).toBeLessThanOrEqual(1110);
    holds("full", `${walkers.length} ${codeOf(walkers.map(whoOf))}`);
  });

  test("where somebody looks next only new ones come, out of sight", () => {
    const { flow, people } = looks(spot, { walkers: 90 });
    const own: unknown[] = [people.walkers.map((w) => w.id)];
    for (const dx of [8, 40, 75, 20]) {
      flow.advance(flow.now + 0.05, round({ x: spot.x + dx, y: spot.y + dx / 3 }));
      own.push(people.walkers.map(stateOf));
    }
    holds("next", codeOf(own));
  });

  test("as it gets late they go home, and in the morning others come, never before your eyes", () => {
    const { flow, people } = looks(spot, { walkers: 90 });
    const film: unknown[] = [];
    for (const [hour, steps] of [
      [14, 45],
      [3.5, 210],
      [8.5, 60],
    ] as const) {
      flow.hour = hour;
      film.push(filmOf(flow, steps), people.walkers.length);
    }
    holds("late", codeOf(film));
  });
});

describe("who hangs about, and who is at work", () => {
  test("in the alleys and in the yards, by day and by night", () => {
    const { works } = new Flow(city);
    const alley = alleysOf(city).near(spot.x - 900, spot.y - 900, spot.x + 900, spot.y + 900);
    const yards = (["gantry", "crane", "digger", "gate"] as const).map((what) => {
      const m = works.machines.find((one) => one.what === what);
      if (!m) throw new Error(`No ${what} here`);
      return m;
    });
    const places: Spot[] = [alley.people[0] as Spot, alley.people[7] as Spot, ...yards];
    const own = places.flatMap((at) =>
      [6.9, 7, 18.9, 19].map((hour) => {
        const { people } = looks(at, { walkers: 0.001, hour });
        return people.walkers.filter((w) => w.hangs).map((w) => [whoOf(w)]);
      }),
    );
    // At night some yards are empty.
    expect(own.filter((list) => list.length > 0).length).toBeGreaterThan(own.length / 2);
    holds("at work", codeOf(own));
  });

  test("they walk about there, where nothing stands in the way", () => {
    const { works } = new Flow(city);
    const own = (["gantry", "digger"] as const).map((what) => {
      const m = works.machines.find((one) => one.what === what) as Spot;
      const { flow, people } = looks(m, { walkers: 0.001, hour: 10 }, 30);
      const at = people.walkers.map((w) => people.at(w.id));
      return [at, filmOf(flow, 160)];
    });
    holds("strolls", codeOf(own));
  });
});

describe("who was not on the pavement", () => {
  const look = (k: number, name = "walker") => lookOf(kindOf(name), k * 7919);
  const nobody = () => {
    // Enough for a street with people, and too few for anybody to come by.
    const all = looks(spot, { walkers: 1e-9 });
    all.people.walkers = [];
    return all;
  };

  test("two officers on their beat, out of sight, on the way to somewhere", () => {
    const own: unknown[] = [];
    for (const [dx, dy] of [
      [90, 0],
      [0, 90],
      [-70, 60],
      [30, 0],
      [52, 10],
      [400, -300],
      [9000, 9000],
    ] as const) {
      for (const to of [-500, 500]) {
        const { flow, people } = nobody();
        const at = { x: spot.x + dx, y: spot.y + dy };
        const both = people.pair(at.x, at.y, [look(1), look(2)], {
          x: at.x + to,
          y: at.y + to / 3,
        });
        own.push(
          both?.map(stateOf) ?? null,
          both?.map((w) => w.leader?.id),
          filmOf(flow, 12),
        );
      }
    }
    expect(own).toContain(null);
    holds("pair", codeOf(own));
  });

  test("off a ship, and out of a door", () => {
    const { flow, people } = nobody();
    const own: unknown[] = [];
    [3, 45, 160, 420].forEach((far, k) => {
      const w = people.join(spot.x, spot.y, look(k + 1));
      if (!w) throw new Error("No pavement here");
      Object.assign(w, { x: spot.x + far, y: spot.y - far / 2 });
      people.lands(w);
      own.push(stateOf(w), [w.block.island, w.block.block]);
      const out = people.bursts(spot.x + far, spot.y, look(k + 9), 0.6, 0.8, k * 2);
      own.push(out && stateOf(out));
    });
    const lost = people.walkers[0] as Walker;
    const before = lost.block;
    Object.assign(lost, { x: 5e4, y: 5e4 });
    people.lands(lost);
    expect(lost.block).toBe(before);
    expect(people.bursts(5e4, 5e4, look(3), 1, 0, 0)).toBeNull();
    holds("lands", codeOf([own, filmOf(flow, 30)]));
  });

  /** Spots beside the road that are more and more metres from the pavement. */
  const doors = Array.from({ length: 24 }, (_, k) => ({
    x: spot.x + Math.cos(k * 1.1) * (6 + k * 3),
    y: spot.y + Math.sin(k * 1.1) * (6 + k * 3),
  }));

  test("how long it takes to a door, and where they turn off to it", () => {
    const { people } = nobody();
    const kinds = ["walker", "wheelchair", "jogger"];
    const all = kinds.map((name, k) => people.join(spot.x, spot.y, look(k + 1, name)) as Walker);
    const own = doors.map(({ x, y }) => [
      people.turnOff(x, y),
      all.map((w) => people.reaches(w, x, y)),
    ]);
    expect(own.flat(3)).toContain(null);
    expect(people.turnOff(5e4, 5e4)).toBeNull();
    holds("doors", codeOf(own));
  });

  test("on the way to a door from where nobody sees them, and in it on time", () => {
    const own: unknown[] = [];
    let came = 0;
    for (const [k, { x, y }] of doors.entries()) {
      for (const seconds of [1, 6, 25, 40, 70]) {
        const { flow, people } = nobody();
        // Whoever looks sees only the door.
        flow.view = [round({ x, y }, 12)];
        const w = people.comes(x, y, look(k), seconds);
        own.push(w && stateOf(w));
        if (!w) continue;
        came++;
        let there = false;
        people.sends(w, x, y, () => {
          there = true;
        });
        own.push([w.way, w.errand?.s]);
        if (came % 6 !== 0) continue;
        const film = filmOf(flow, Math.ceil(seconds * 10) + 25);
        expect(there, `${x} ${y} ${seconds}`).toBe(true);
        own.push(film);
      }
    }
    expect(came).toBeGreaterThan(10);
    const { people } = nobody();
    expect(people.comes(5e4, 5e4, look(1), 30)).toBeNull();
    holds("comes", codeOf(own));
  });
});
