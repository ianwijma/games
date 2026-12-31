/** "Uncanny" in an arcade: which shelves come, what they bring, what it pays, and that nobody makes up a score. */
import { readFileSync } from "node:fs";
import { type Engine, loadEngine } from "@games/tumble";
import { canFire, createStall, fire, GUNS, KINDS, layoutOf, SHELVES } from "@games/tumble/cans";
import { beforeAll, describe, expect, test } from "vitest";
import { Rng } from "../map/num";
import {
  CAN,
  Cans,
  endsWith,
  fell,
  GOAL,
  goesOn,
  LADDER,
  mostPoints,
  newRun,
  PLAY,
  PRICE,
  RECORD,
  SHELF,
} from "./cans";
import { type CansName, MACHINES } from "./cansmachines";
import type { CansView } from "./cansview";
import { prizesIn } from "./prizes";

const NAMES = Object.keys(MACHINES) as CansName[];
const RICH = 1000;

describe("a play", () => {
  test("goes over all thirty shelves, from the table to the fence and the fair", () => {
    const all = LADDER.flat();
    expect([...all].sort()).toEqual(SHELVES.map(({ name }) => name).sort());
    const places = LADDER.map((names) =>
      names.map((name) => SHELVES.find((shelf) => shelf.name === name)?.place.id),
    );
    expect(places.map((ids) => [...new Set(ids)].join())).toEqual([
      ...["table", "table", "table", "fence", "fence", "fence", "fair", "fair", "fair"],
    ]);
  });
  test("has the same shelves for the same seed, and never one twice in a row", () => {
    const walk = (seed: number) => {
      const run = newRun("gunbooth", seed);
      const names = [run.shelf.name];
      for (let k = 0; k < 20; k++) {
        goesOn(run);
        names.push(run.shelf.name);
      }
      return names;
    };
    expect(walk(5)).toEqual(walk(5));
    expect(walk(5)).not.toEqual(walk(6));
    for (let seed = 1; seed < 40; seed++) {
      const names = walk(seed);
      for (const [k, name] of names.entries()) expect(name).not.toBe(names[k + 1]);
    }
  });
  test("brings turns with every shelf, and what was left goes along", () => {
    for (const machine of NAMES) {
      const run = newRun(machine, 3);
      expect(run.turns).toBeGreaterThan(run.shelf.best);
      const tool = KINDS[MACHINES[machine].tools[0]];
      fire(run, tool);
      const { turns, shots } = run;
      fell(run, 6);
      goesOn(run);
      expect(run).toMatchObject({ points: 6 * CAN + SHELF, done: 1, shots });
      expect(run.turns).toBeGreaterThan(turns);
      // Far on there is less than somebody needs, but always something.
      for (let k = 0; k < 30; k++) {
        const had = run.turns;
        goesOn(run);
        expect(run.turns).toBeGreaterThan(had);
      }
    }
  });
  test("is over at some time, also for somebody who clears every shelf as well as it can be done", () => {
    for (const machine of NAMES) {
      for (let seed = 1; seed < 40; seed++) {
        const run = newRun(machine, seed);
        // `best` is proven for every shelf. In the first version of the booth nobody who did this was ever done.
        while (run.turns >= run.shelf.best && run.done < 100) {
          run.turns -= run.shelf.best;
          goesOn(run);
        }
        expect(run.done, `${machine} ${seed}`).toBeLessThan(40);
        expect(run.done, `${machine} ${seed}`).toBeGreaterThan(5);
      }
    }
  });
});

const machine = (name: CansName = "lightgun", seed = 1) => {
  const c = new Cans(name, "bright", new Rng(seed, 2, 3));
  c.sit(0);
  return c;
};
const view = (c: Cans) => c.view(0) as CansView;
/** Somebody plays for so many seconds, and their page says that they have so many points. */
function earns(c: Cans, seconds: number, points: number) {
  expect(c.ask(0, PLAY, PRICE, RICH)).toBe(PRICE);
  const paid = [];
  for (let t = 0; t < seconds; t += 0.1) paid.push(...c.step(0.1));
  for (const what of endsWith(points)) expect(c.ask(0, what, 0, 0)).toBe(0);
  paid.push(...c.step(0.1));
  return paid;
}

describe("a machine with Uncanny", () => {
  test("lets something fall out for enough points, and nothing for less", () => {
    const c = machine();
    expect(earns(c, 60, GOAL - 10)).toEqual([]);
    expect(view(c)).toMatchObject({ phase: "idle", score: GOAL - 10, got: null });
    const [prize, ...more] = earns(c, 60, GOAL);
    expect(more).toEqual([]);
    expect(prize).toMatchObject({ seat: 0, much: 0, bet: PRICE });
    expect(prizesIn("bright")).toContain(view(c).got);
  });
  test("pays for the record once", () => {
    const c = machine();
    const { best } = view(c);
    expect(best).toBeGreaterThanOrEqual(1800);
    expect(best).toBeLessThanOrEqual(2700);
    const money = (paid: ReturnType<typeof earns>) => paid.reduce((sum, p) => sum + p.much, 0);
    expect(money(earns(c, 90, best))).toBe(0);
    expect(money(earns(c, 90, best + 10))).toBe(RECORD);
    expect(view(c)).toMatchObject({ best: best + 10, beaten: true, paid: RECORD });
    expect(money(earns(c, 90, best + 500))).toBe(0);
  });
  test("waits for somebody who thinks for a long while", () => {
    const c = machine();
    earns(c, 900, 700);
    expect(view(c).score).toBe(700);
  });
  test("does not believe what cannot be true", () => {
    const c = machine();
    expect(earns(c, 1, 999_999)).toHaveLength(1);
    expect(view(c).score).toBeLessThan(2000);
  });
});

describe("somebody who really plays", () => {
  let engine: Engine;
  beforeAll(async () => {
    const file = new URL("../../../../packages/tumble/src/engine.wasm", import.meta.url);
    engine = await loadEngine(new Uint8Array(readFileSync(file)));
  });
  /** Throws the first thing of the machine at a can that stands, one after the other and as quickly as the game lets them. */
  test.each(NAMES)("has points that are believed at every moment: %s", (name) => {
    const run = newRun(name, 7);
    const tool = MACHINES[name].tools[0];
    let time = 0;
    // Real physics take a while to work out, so only the first moments. That there is an end to it follows from the rules: see above.
    while (time < 20 && canFire(run)) {
      const stall = createStall(engine, layoutOf(run.shelf));
      while (stall.left > 0 && time < 20 && fire(run, KINDS[tool])) {
        const before = stall.left;
        const n = stall.items.findIndex((item) => item.can && !item.down);
        const [x = 0, y = 0, z = 0] = stall.poses().subarray(n * 13, n * 13 + 3);
        if (tool === "leather") stall.throwBall(tool, [x, y, z + 4]);
        else stall.shoot(GUNS[tool], [0, 25, 220], [x, y + 4, z]);
        for (let k = 0; k < (canFire(run) ? 40 : 200) && stall.left > 0; k++) {
          stall.step();
          time += 1 / 60;
        }
        fell(run, before - stall.left);
        expect(run.points).toBeLessThanOrEqual(mostPoints(time));
      }
      if (stall.left === 0) goesOn(run);
    }
    expect(run.points).toBeGreaterThan(SHELF);
  });
});
