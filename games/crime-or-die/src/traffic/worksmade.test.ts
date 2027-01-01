/**
 * All that is at work in one city, to the millimetre, as it was on the day somebody stored it: which cranes and diggers there are, who
 * belongs there, where the tractors and the dumpers drive, what hangs on a hook, and where there is room for something.
 *
 * `works.test.ts` says what has to be true of it. This one sees that it is still the same. Red here means that every city has other work,
 * or the same at another moment, and two devices of another version do not agree any more.
 */
import { createHash } from "node:crypto";
import { describe, expect, test, vi } from "vitest";
import { Finder } from "../map/finder";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import { pinsIn } from "../map/testpins";
import type { Machine } from "./atwork";
import { Hollows } from "./hollows";
import { boxDice, CYCLE, digging } from "./hooks";
import { Works } from "./works";

vi.setConfig({ testTimeout: 60_000 });
const city = makeCity({ ...defaults(), "downtown-place": "centre", "more-centres": "none" });
const finder = new Finder(city);
/** A copy of a city begins from nothing: those of one city share what was worked out. */
const fresh = () => {
  const own = { ...city };
  return new Works(own, finder, new Hollows(own));
};
const holds = pinsIn(new URL("./worksmade.json", import.meta.url));
const FAR = 1e5;
const EVERYWHERE = [-FAR, -FAR, FAR, FAR] as const;

/** Rounded to a thousandth of a millimetre, so the last digit of a sine is no difference. */
const codeOf = (v: unknown) =>
  createHash("sha256")
    .update(
      JSON.stringify(v, (_, o) => (typeof o === "number" ? Math.round(o * 1e6) / 1e6 + 0 : o)),
    )
    .digest("hex")
    .slice(0, 12);
/** One line for each sort: how many there are, and one code for all of them in their order. */
function sorted<T>(all: readonly T[], sortOf: (one: T) => string): string[] {
  const by = new Map<string, T[]>();
  for (const one of all) by.set(sortOf(one), [...(by.get(sortOf(one)) ?? []), one]);
  return [...by].map(([sort, list]) => `${sort} ${list.length} ${codeOf(list)}`).sort();
}

/** With everything worked out, in the order in which the game does that when nobody comes near. */
const done = () => {
  const own = fresh();
  for (const _ of own.work());
  return own;
};
/** To find something in. What a test is about, it makes itself: a city remembers its answers. */
const works = done();
const sortOf = (m: Machine) => `${m.what} ${m.job}${m.grab ? " grab" : ""}`;
/** Some of each sort. */
const some = (() => {
  const by = new Map<string, Machine[]>();
  for (const m of works.machines) by.set(sortOf(m), [...(by.get(sortOf(m)) ?? []), m]);
  return [...by].map(([sort, list]) => ({ sort, list: list.slice(0, 2) }));
})();
const HOOKS = ["crane", "gantry", "strider"];
const crane = works.machines.find((m) => m.what === "crane") as Machine;

describe("all that is at work in a city", () => {
  test("the machines, who belongs there, and everything that goes round at any moment", () => {
    const own = done();
    holds("machines", sorted(own.machines, sortOf));
    holds(
      "crew",
      sorted(own.crew, (c) => c.who),
    );
    const moments = [0, 9.3, 17.3, 41, 59.9, 60, 77, 95, 131, 400, 5000];
    holds(
      "haulers",
      moments.flatMap((now) =>
        sorted(own.haulers(now, ...EVERYWHERE), (h) => `at ${now}: ${h.vehicle}`),
      ),
    );
  });

  test("only those in the rectangle, up to its edge", () => {
    const all = works.haulers(77, ...EVERYWHERE);
    for (const { id, x, y } of all.filter((_, i) => i % 9 === 0)) {
      const sees = (x0: number, y0: number, x1: number, y1: number) =>
        works.haulers(77, x0, y0, x1, y1).some((h) => h.id === id);
      expect(sees(x, y, x, y)).toBe(true);
      expect(sees(x - 5, y - 5, x - 0.01, y + 5)).toBe(false);
      expect(sees(x + 0.01, y - 5, x + 5, y + 5)).toBe(false);
      expect(sees(x - 5, y - 5, x + 5, y - 0.01)).toBe(false);
      expect(sees(x - 5, y + 0.01, x + 5, y + 5)).toBe(false);
    }
  });

  test("a new one after four minutes, and none is gone before somebody took it", () => {
    const own = fresh();
    const [first] = own.haulers(1000, ...EVERYWHERE);
    if (!first) throw new Error("Nobody drives here");
    own.taken.set(first.id, 1000);
    const there = (now: number) => own.haulers(now, ...EVERYWHERE).some((h) => h.id === first.id);
    expect([999.9, 1000, 1239.9, 1240, 1300].map(there)).toEqual([true, false, false, true, true]);
  });

  test("where a hook is and what hangs on it, awake and asleep", () => {
    const at = Array.from({ length: 150 }, (_, k) => 3000 + k * 1.3);
    holds(
      "hooks",
      some
        .filter(({ list }) => HOOKS.includes(list[0]?.what ?? ""))
        .map(({ sort, list }) => {
          const all = list.map((m) =>
            [0, 0.1, 0.2, 0.6, 1].map((rest) => at.map((now) => works.hookOf(m, now, rest))),
          );
          return `${sort} ${codeOf(all)}`;
        })
        .sort(),
    );
  });

  test("a box changes hands at the very second: on the ship, at the trailer and at the stack", () => {
    const loads = (m: Machine, t: number) =>
      works.hookOf(m, m.phase + 40 * CYCLE + t).load !== null;
    const at = (what: string, job: string) =>
      works.machines.find((m) => m.what === what && m.job === job) as Machine;
    const ends = [0.01, 1.99, 2.01, 34.99, 35.01, 59.9];
    const [on, off] = [true, false];
    const all = (m: Machine) => ends.map((t) => loads(m, t));
    expect(all(at("gantry", "import"))).toEqual([off, off, on, on, off, off]);
    expect(all(at("gantry", "export"))).toEqual([on, on, off, off, on, on]);
    const yard = [4.99, 5.01, 17.99, 18.01, 29.99, 30.01];
    const stack = (m: Machine) => yard.map((t) => loads(m, t));
    expect(stack(at("strider", "import"))).toEqual([off, on, on, off, off, off]);
    expect(stack(at("strider", "export"))).toEqual([off, on, on, on, on, off]);
  });

  test("how a digger swings", () => {
    // Those who only just go to the one side or the other.
    const off = (m: Machine) => Math.abs(m.dice - 0.5);
    const all = works.machines.filter((m) => m.what === "digger");
    const diggers = all.sort((a, b) => off(a) - off(b)).slice(0, 4);
    expect(new Set(diggers.map((m) => m.dice < 0.5)).size).toBe(2);
    const at = Array.from({ length: 190 }, (_, k) => k * 0.1);
    holds("digging", codeOf(diggers.map((m) => at.map((now) => digging(m, now)))));
  });

  test("a crane that somebody let go of finds its own work again", () => {
    const own = fresh();
    const hook = { turn: 1, out: 20, high: 9, load: 0.4 };
    own.mine.set(crane.key, { hook, left: null });
    expect(own.hookOf(crane, 500)).toBe(hook);
    own.mine.set(crane.key, { hook, left: 500 });
    expect(own.hookOf(crane, 506)).toEqual({ ...hook, load: null });
    const back = [506.5, 508, 510.5, 513, 514.9].map((now) => own.hookOf(crane, now));
    holds("let go", codeOf(back));
    expect(back.every((h) => h.load === null)).toBe(true);
    expect(own.mine.has(crane.key)).toBe(true);
    expect(own.hookOf(crane, 515)).toEqual(works.hookOf(crane, 515));
    expect(own.mine.has(crane.key)).toBe(false);
  });

  test("the dice of a box are those of its crane, its visit and its way", () => {
    const all = [1, 77].flatMap((seed) =>
      [0, 1, 2].flatMap((visit) => [0, 1].map((way) => boxDice(seed, visit, way))),
    );
    expect(new Set(all).size).toBe(all.length);
    holds("boxes", codeOf(all));
  });
});

describe("who comes near", () => {
  test("finds who works there, and those of a yard that lies just outside", () => {
    // Those closest to the edge of a square: some of them belong to a yard in the next one. Each in a city where nobody looked yet.
    const inside = (v: number) => Math.abs((((v % 120) + 120) % 120) - 60);
    const edge = (c: { x: number; y: number }) => Math.max(inside(c.x), inside(c.y));
    for (const c of [...works.crew].sort((a, b) => edge(b) - edge(a)).slice(0, 5)) {
      const { crew } = fresh().near(c.x - 0.5, c.y - 0.5, c.x + 0.5, c.y + 0.5);
      expect(
        crew.map((o) => o.id),
        c.who,
      ).toContain(c.id);
    }
  });

  test("sees nobody from high up, until somebody came down there", () => {
    const own = fresh();
    const { x, y } = crane;
    const high = (wide: number) => own.near(x - wide / 2, y - 600, x + wide / 2, y + 600);
    const lashers = high(2200).crew;
    // Only who loosens the boxes at a ship, and the people on a quay, are there from the beginning.
    expect(new Set(lashers.map((c) => c.who)).has("builder")).toBe(false);
    expect(high(2199).crew.length).toBeGreaterThan(lashers.length);
    expect(high(2200).crew.length).toBeGreaterThan(lashers.length);
  });

  test("a machine on the edge of a rectangle is not in it", () => {
    const { x, y, key } = crane;
    const sees = (x0: number, y0: number, x1: number, y1: number) =>
      works.near(x0, y0, x1, y1).machines.some((m) => m.key === key);
    expect(sees(x - 0.01, y - 0.01, x + 0.01, y + 0.01)).toBe(true);
    expect(sees(x, y - 1, x + 1, y + 1)).toBe(false);
    expect(sees(x - 1, y - 1, x, y + 1)).toBe(false);
    expect(sees(x - 1, y, x + 1, y + 1)).toBe(false);
    expect(sees(x - 1, y - 1, x + 1, y)).toBe(false);
  });
});

describe("where there is room", () => {
  /** What has a size of its own there, and a tree for all that has none. Scrap has one too, but this city has no scrap. */
  const NAMES = [
    ...["barge", "bigtank", "boulder", "bucketwheel", "coal", "container", "conveyor", "crane"],
    ...["digger", "gantry", "gate", "goliath", "gravel", "hall", "loco", "newcars", "ore", "ship"],
    ...["trawler", "tree", "truck", "wagon"],
  ];
  const spots = [...works["spots"].values()].flat();
  const things = NAMES.map((name) => ({
    name,
    list: spots.filter((s) => s.name === name).slice(0, 2),
  }));

  test("beside everything that stands on the map, along it and across it", () => {
    // Close by in small steps, because most things are small. The longest is a ship of 106 metres.
    const small = Array.from({ length: 28 }, (_, k) => k / 3);
    const big = Array.from({ length: 23 }, (_, k) => 10 + k * 2.3);
    const steps = [...small, ...big].flatMap((d) => [d, -d]);
    for (const { name, list } of things) expect(list.length, name).toBeGreaterThan(0);
    const own = fresh();
    holds(
      "beside",
      things.map(({ name, list }) => {
        const all = list.map((s) =>
          steps.map((d) => [
            own.isClear(s.x + s.dx * d, s.y + s.dy * d, 0.6),
            own.isClear(s.x - s.dy * d, s.y + s.dx * d, 0.6),
            own.isClear(s.x + s.dx * d, s.y + s.dy * d, 1.7, s),
          ]),
        );
        return `${name} ${codeOf(all)}`;
      }),
    );
  });

  test("in the harbour, along the coast, and beside the houses", () => {
    const shores = city.islands.map(({ shore }) => Array.from(shore));
    const xs = shores.flatMap((shore) => shore.filter((_, i) => i % 2 === 0));
    const ys = shores.flatMap((shore) => shore.filter((_, i) => i % 2 === 1));
    const least = (list: number[]) => list.reduce((a, b) => Math.min(a, b), Infinity);
    const most = (list: number[]) => list.reduce((a, b) => Math.max(a, b), -Infinity);
    const own = fresh();
    const rows: string[] = [];
    for (let y = least(ys) - 40; y < most(ys) + 40; y += 123) {
      let row = "";
      for (let x = least(xs) - 40; x < most(xs) + 40; x += 121) {
        row += own.isClear(x, y, 1.1) ? "." : "#";
      }
      rows.push(row);
    }
    expect(rows.join("")).toMatch(/\.#|#\./);
    holds("ground", `${rows.length} rows ${codeOf(rows)}`);
  });

  test("a round of a tractor takes two boxes' time", () => {
    const tractor = (now: number) =>
      works.haulers(now, ...EVERYWHERE).find((h) => h.vehicle === "quayhopper");
    const [a, b] = [tractor(100), tractor(100 + 2 * CYCLE)];
    expect(a?.x).toBeCloseTo(b?.x as number, 6);
    expect(a?.y).toBeCloseTo(b?.y as number, 6);
  });
});
