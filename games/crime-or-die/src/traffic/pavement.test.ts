/**
 * Who walks on which pavement, and who comes there from somewhere else, as it was on the day somebody stored it. All of it follows from
 * the seed, so everybody in a room finds the same people. Red here means that two versions of the game fill the same street with others.
 */
import { describe, expect, test, vi } from "vitest";
import type { BlockAt } from "../map/finder";
import { makeCity } from "../map/generate";
import { defaults, type ZoneName } from "../map/settings";
import { pinsIn } from "../map/testpins";
import { FOLK, lookOf } from "../people/folk";
import type { Kind } from "../people/look";
import { PLAIN, testSpot } from "../play/testspot";
import { alleysOf } from "./alleys";
import type { Area } from "./areas";
import { Flow } from "./flow";
import { briskOf, outside } from "./pavement";
import { codeOf, filmOf, stateOf } from "./testfilm";
import type { Walker } from "./walker";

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
    const { flow, people } = nobody();
    for (const [k, { x, y }] of doors.entries()) {
      for (const seconds of [1, 6, 25, 40, 70]) {
        people.walkers = [];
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
    expect(people.comes(5e4, 5e4, look(1), 30)).toBeNull();
    holds("comes", codeOf(own));
  });

  /** All blocks, from the shortest way round to the longest, with somebody who sees none of them. */
  const everyBlock = () => {
    const { flow, people } = nobody();
    const blocks = [...flow.finder.blocksIn(-1e5, -1e5, 1e5, 1e5)];
    const long = (b: BlockAt) => people["ringOf"](b, 1).line.long;
    blocks.sort((a, b) => long(a) - long(b) || a.island - b.island || a.block - b.block);
    flow.view = [round({ x: 5e4, y: 5e4 })];
    // People can come everywhere.
    people["area"] = [round({ x: 0, y: 0 }, 1e5)];
    const at = (b: BlockAt): Spot => {
      const { line } = people["ringOf"](b, 1);
      const to = { x: 0, y: 0 };
      line.locate(line.long * 0.2, to);
      return to;
    };
    return { flow, people, blocks, long, at };
  };

  test("at which zebras they cross, round every block there is", () => {
    const { people, blocks } = everyBlock();
    expect(new Set(blocks.map((b) => b.island)).size).toBeGreaterThan(1);
    const all = blocks.map((b) => {
      const { line, zebras } = people["ringOf"](b, 1);
      return [line.long, ...zebras.map((z) => [z.at, z.line.x, z.line.y, z.to.island, z.to.block])];
    });
    holds("every zebra", `${blocks.length} ${codeOf(all)}`);
  });

  test("round a small block there is no room for a beat, and no way that is long enough", () => {
    const { people, blocks, long, at } = everyBlock();
    // Those at the edge: thirty and sixty metres round, and what is a bit more.
    const near = blocks.filter((b) => long(b) < 90).concat(blocks.slice(0, 12));
    const own = near.map((b) => {
      const { x, y } = at(b);
      const both = people.pair(x, y, [look(1), look(2)], { x: x + 9, y: y + 9 });
      const came = [0.9, 1.1, 1.2, 2, 8, 14, 17, 20, 23, 26, 30, 60].map(
        (s) => people.comes(x, y, look(3), s) !== null,
      );
      return [long(b), both !== null, came];
    });
    expect(own.flat(2)).toContain(true);
    holds("small", codeOf(own));
    const shortest = long(blocks[0] as BlockAt);
    const tiny = near.slice(0, 8).map((b) => looks(at(b), { walkers: 2500 }, 15).people.walkers);
    const all = tiny.map((walkers) => walkers.map((w) => [w.id, w.lane, w.ring.line.long]));
    expect(all.flat().length).toBeGreaterThan(20);
    holds("tiny", `${Math.round(shortest)} ${codeOf(all)}`);
  });

  test("how far they look for a pavement", () => {
    const { flow, people } = nobody();
    const asked: unknown[] = [];
    const own = people as unknown as { blockBy(x: number, y: number, far: number): unknown };
    vi.spyOn(own, "blockBy").mockImplementation((_x, _y, far) => {
      asked.push(far);
      return null;
    });
    const [a, b] = [look(1), look(2)];
    people.pair(0, 0, [a, b], { x: 1, y: 1 });
    people.lands({ x: 0, y: 0 } as Walker);
    people.bursts(0, 0, a, 1, 0, 0);
    people.turnOff(0, 0);
    people.comes(0, 0, a, 20);
    // Somebody at work belongs further away than that.
    const crane = flow.works.machines.find((one) => one.what === "crane") as Spot;
    flow.walkers = 0.001;
    flow.hour = 10;
    flow.advance(flow.now + 0.05, round(crane));
    expect([...new Set(asked)]).toEqual([30, 500, 40, 600]);
  });

  test("the short way round the block, from wherever they are on it", () => {
    const { flow, people } = nobody();
    const w = people.join(spot.x, spot.y, look(5)) as Walker;
    const { line } = w.ring;
    const own: unknown[] = [];
    for (let k = 0; k < 24; k++) {
      w.s = (k / 24) * line.long;
      for (const way of [1, -1] as const) {
        w.way = way;
        people.sends(w, spot.x, spot.y, () => {});
        own.push([w.way, w.errand?.s, people.reaches(w, spot.x, spot.y)]);
      }
    }
    // Whoever looks sees more and more of the street: then nobody can appear so close by.
    for (const far of [8, 14, 20, 26, 29, 32, 38, 44]) {
      flow.view = [round(spot, far)];
      for (const seconds of [14, 20, 26, 32]) {
        const one = people.comes(spot.x, spot.y, look(4), seconds);
        own.push(one && [one.x, one.y, one.s, one.way]);
      }
    }
    holds("short way", codeOf(own));
  });

  test("off a few metres that way, and then on over the pavement", () => {
    const own = ["walker", "wheelchair", "cane"].map((name, k) => {
      const { flow, people } = nobody();
      const w = people.join(spot.x, spot.y, look(k + 1, name)) as Walker;
      w.round = true;
      people.away(w, 0.6, 0.8, 1.2);
      return [stateOf(w), filmOf(flow, 25)];
    });
    holds("away", codeOf(own));
  });
});

describe("only just", () => {
  test("how many people are out, at every hour in every zone", () => {
    const hours = Array.from({ length: 97 }, (_, k) => k / 4);
    const all = ZONES.map(([zone]) => hours.map((hour) => outside(hour, zone as ZoneName)));
    holds("outside", codeOf(all));
  });

  test("how fast each kind is off the road", () => {
    holds("brisk", codeOf(FOLK.map((kind) => [kind.name, briskOf(kind)])));
  });

  test("out at sea they still find the closest pavement, and too far out they do not", () => {
    const { people } = looks(spot, { walkers: 1e-9 });
    const w = people.join(spot.x, spot.y, lookOf(kindOf("walker"), 7919)) as Walker;
    const all = city.islands.flatMap(({ shore }) => {
      // Straight to the west of the westernmost point.
      let k = 0;
      for (let i = 2; i < shore.length; i += 2) {
        if ((shore[i] as number) < (shore[k] as number)) k = i;
      }
      return [30, 120, 230, 300, 380, 460, 560].map((far) => {
        Object.assign(w, { x: (shore[k] as number) - far, y: shore[k + 1], s: -1 });
        people.lands(w);
        return w.s < 0 ? null : [w.block.island, w.block.block, w.s];
      });
    });
    expect(all).toContain(null);
    holds("sea", codeOf(all));
  });

  test("other islands have people of their own", () => {
    const { finder } = new Flow(city);
    const blocks = [...finder.blocksIn(-1e5, -1e5, 1e5, 1e5)];
    const own = city.islands.map((_, island) => {
      const { shape } = blocks.find((b) => b.island === island) ?? {};
      if (!shape) return null;
      const at = { x: shape.x[0] as number, y: shape.y[0] as number };
      return looks(at, { walkers: 200 }).people.walkers.map(whoOf);
    });
    expect(own.filter((list) => (list?.length ?? 0) > 0).length).toBeGreaterThan(1);
    holds("islands", codeOf(own));
  });

  test("who went home while it was full, a few seconds later", () => {
    const at = ZONES.find(([zone]) => zone === "parks")?.[1] as Spot;
    const { flow, people } = looks(at, { walkers: 2600 }, 100);
    const before = people.walkers.length;
    // Which part of everybody there is room for, and the same counted again while it is still that full.
    const shares = [people["thin"]];
    people["ticks"] = 99;
    filmOf(flow, 1);
    shares.push(people["thin"]);
    expect(Math.max(...shares)).toBeLessThan(0.9);
    holds("shares", codeOf(shares));
    people["ticks"] = 0;
    flow.hour = 3;
    flow.view = [round(at, 20)];
    for (let k = 0; k < 101; k++) {
      // Nobody moves: that is in other stories, and it takes long with so many.
      if (k < 99) people["ticks"]++;
      else filmOf(flow, 1);
    }
    expect(before).toBeGreaterThan(1000);
    expect(people.walkers.length).toBeLessThan(before);
    holds(
      "fuller",
      `${before} ${people.walkers.length} ${codeOf(people.walkers.map((w) => w.id))}`,
    );
  });

  test("who works down in a quarry, and nobody twice when somebody looks there again", () => {
    const { flow, people } = looks(spot, { walkers: 0.001, hour: 10 });
    const { works } = flow;
    for (const _ of works.work());
    const deep = works.crew.find((c) => c.floor < -1 && c.day);
    if (!deep) throw new Error("Nobody works down there");
    const own: unknown[] = [];
    for (const dx of [0, 40, 300, 40, 0]) {
      flow.advance(flow.now + 0.05, round({ x: deep.x + dx, y: deep.y }));
      const all = people.walkers.filter((w) => w.hangs);
      expect(new Set(all.map((w) => w.id)).size).toBe(all.length);
      own.push(all.map((w) => [w.id, w.x, w.y, w.low]));
    }
    expect(own[0]).not.toEqual([]);
    holds("quarry", codeOf(own));
  });

  test("where they look before they take a few steps", () => {
    const { flow, people } = looks(spot, { walkers: 1e-9 });
    people.walkers = [];
    const w = people.join(spot.x, spot.y, lookOf(kindOf("walker"), 7919)) as Walker;
    const asked: unknown[] = [];
    let blocked = -1;
    vi.spyOn(flow.works, "isClear").mockImplementation((x, y, r) => {
      asked.push([x, y, r]);
      return asked.length % 5 !== blocked;
    });
    const under = vi.spyOn(flow.hollows, "at");
    for (const roams of [true, false]) {
      for (const [low, z] of [
        [0, 0],
        [0, -0.45],
        [0, -0.55],
        [0, -0.6],
        [-5, -5],
        [-5, -4.4],
        [-5, 0],
      ] as const) {
        for (blocked of [-1, 0, 2]) {
          const home = { x: w.x + 1, y: w.y, dx: 1, dy: 0, tx: w.x, ty: w.y, roams };
          under.mockReturnValue(z === 0 ? null : ({ z } as never));
          Object.assign(w, { state: "stand", left: 0, low, home, indoors: {} });
          asked.push(filmOf(flow, 1));
        }
      }
    }
    holds("steps", codeOf(asked));
  });
});
