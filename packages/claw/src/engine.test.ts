import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import * as animals from "./animals";
import { type Box, canPlay, type Engine, loadEngine, type ToyShape } from "./engine";
import { createMotion, PLACE } from "./motion";

const ANIMALS = Object.values(animals);
const shapes = ANIMALS.map((a) => a.shape);
const toys = Array.from({ length: 30 }, (_, i) => ({ kind: i % shapes.length, tag: 100 + i }));

let engine: Engine;
beforeAll(async () => {
  expect(canPlay()).toBe(true);
  engine = await loadEngine(
    new Uint8Array(readFileSync(new URL("./engine.wasm", import.meta.url))),
  );
});
const steps = (box: Box, count: number, each = () => {}) => {
  for (let i = 0; i < count; i++) {
    box.step();
    each();
  }
};
/** One round of the claw, wherever it is. */
const play = (box: Box, each = () => {}) => {
  expect(box.drop()).toBe(true);
  let count = 0;
  do {
    box.step();
    each();
  } while (box.phase !== "steer" && ++count < 1500);
  expect(box.phase).toBe("steer");
};

describe("the box", () => {
  it("pours the toys in, and waits for that", () => {
    const box = engine.open({ seed: 1, shapes, toys });
    expect(box.pouring).toBe(true);
    expect(box.drop()).toBe(false);
    steps(box, 400);
    expect(box.pouring).toBe(false);
    expect(box.left).toBe(30);
    expect(box.overlap()).toBeLessThan(0.2);
  });

  it("says its measures", () => {
    const { facts } = engine.open({ seed: 1, shapes, toys: [] });
    expect(facts).toMatchObject({ halfWidth: 28, halfDepth: 21, rail: 58 });
    expect(facts.home.x).toBeLessThan(facts.hole.x);
    expect(facts.home.z).toBeGreaterThan(facts.hole.z);
    expect(facts.claw.map((limbs) => limbs.length)).toEqual([2, 4, 4, 4]);
  });

  it("is the same for the same seed and the same calls, and another one for another seed", () => {
    const run = (seed: number) => {
      const box = engine.open({ seed, shapes, toys, full: true });
      box.stick(1, -0.5);
      steps(box, 60);
      box.stick(0, 0);
      play(box);
      return box.hash();
    };
    expect(run(5)).toBe(run(5));
    expect(run(5)).not.toBe(run(6));
  });

  it("goes where the stick says, and not through the glass", () => {
    const box = engine.open({ seed: 1, shapes, toys: [] });
    const rail = () => Array.from(box.poses().subarray(0, 3));
    const { home, reach } = box.facts;
    expect(rail()).toEqual([home.x, box.facts.rail, home.z]);
    box.stick(1, -1);
    steps(box, 300);
    expect(rail()[0]).toBeCloseTo(reach.x, 1);
    expect(rail()[2]).toBeCloseTo(reach.back, 1);
  });

  it("wins a toy: it says which one, and has it no more", () => {
    // A duck alone, straight below the claw.
    const duck = ANIMALS.indexOf(animals.DUCK);
    let won = 0;
    for (let seed = 1; seed <= 6 && won === 0; seed++) {
      const box = engine.open({ seed, shapes, toys: [{ kind: duck, tag: 7 }] });
      steps(box, 200);
      const at = () => {
        const all = box.poses();
        return [all[8 + 4 * 9] as number, all[8 + 4 * 9 + 2] as number] as const;
      };
      for (let i = 0; i < 200; i++) {
        const [x = 0, , z = 0] = box.poses();
        const [tx, tz] = at();
        box.stick(Math.max(-1, Math.min(1, (tx - x) / 4)), Math.max(-1, Math.min(1, (tz - z) / 4)));
        box.step();
      }
      box.stick(0, 0);
      let held = false;
      play(box, () => {
        held ||= box.holds;
        for (const { kind, tag } of box.fallen) {
          expect([kind, tag]).toEqual([duck, 7]);
          won++;
        }
      });
      if (won > 0) {
        expect(held).toBe(true);
        expect(box.left).toBe(0);
      }
    }
    expect(won).toBe(1);
  });

  it("knows flat sides: a box lies on one of them, also when it leans in its own shape", () => {
    const size = [10, 6, 4] as const;
    const box = (lean: number): ToyShape => ({
      ...{ limbs: [], blocks: [{ at: [0, 0, 0], size, r: 0.6, lean }] },
      ...{ weight: 90, grip: 0.5, rolls: 0.05 },
    });
    for (const [seed, lean] of [0, 0, 0.5, 0.5].entries()) {
      const one = engine.open({ seed, shapes: [box(lean)], toys: [{ kind: 0, tag: 1 }] });
      steps(one, 400);
      const height = one.poses()[8 + 4 * 9 + 1] as number;
      const near = Math.min(...size.map((s) => Math.abs(height - s / 2)));
      expect(near).toBeLessThan(0.05);
      expect(one.overlap()).toBeLessThan(0.1);
    }
  });

  it("goes faster and grabs harder when the game says so, also in a saved box", () => {
    const far = (claw?: { grab?: number; pace?: number }, box?: Box) => {
      const one = box ?? engine.open({ seed: 1, shapes, toys: [], claw });
      one.stick(1, 0);
      steps(one, 40);
      return (one.poses()[0] as number) - one.facts.home.x;
    };
    expect(far({ pace: 1 })).toBe(far());
    expect(far({ pace: 1.5 })).toBeCloseTo(far() * 1.5, 0);
    const saved = engine.open({ seed: 1, shapes, toys: [] }).save();
    const again = engine.load(saved, { seed: 1, shapes, claw: { pace: 1.5 } }) as Box;
    expect(far({}, again)).toBe(far({ pace: 1.5 }));
    // A claw without any strength lifts nothing.
    const wins = (grab: number) => {
      let won = 0;
      for (let seed = 1; seed <= 6; seed++) {
        const box = engine.open({ seed, shapes, toys, full: true, claw: { grab } });
        box.stick(1, -0.6);
        steps(box, 70);
        box.stick(0, 0);
        play(box, () => {
          won += box.fallen.length;
        });
      }
      return won;
    };
    expect(wins(0)).toBe(0);
    expect(wins(2)).toBeGreaterThan(0);
  });

  it("gets a ball out of a corner, and wins nothing by it", () => {
    let corners = 0;
    // A bear stays where it is put, a ball rolls. The corner in front on the left is the hole.
    for (const animal of [animals.BALL, animals.BEAR]) {
      for (const [x, z] of [
        [23, -16],
        [-23, -16],
        [23, 16],
      ] as const) {
        // One toy in a save, as `engine/src/save.rs` writes it.
        const saved = new Uint8Array(33);
        saved.set([1, ANIMALS.indexOf(animal), 1, 0, 1]);
        const at = new DataView(saved.buffer);
        for (const [i, v] of [x, 6, z, 0, 0, 0, 1].entries()) at.setFloat32(5 + i * 4, v, true);
        const box = engine.load(saved, { seed: 1, shapes }) as Box;
        const { reach } = box.facts;
        const place = () => Array.from(box.poses().subarray(8 + 4 * 9, 8 + 4 * 9 + 3));
        const out = () => {
          const [x = 0, , z = 0] = place();
          return Math.max(Math.abs(x) - reach.x, reach.back - z, z - reach.front);
        };
        steps(box, 120);
        // Some come out by themselves.
        if (out() > 2.5) corners++;
        // Nobody asked for one within reach: nothing hops.
        const [, low = 0] = place();
        box.nudge(0);
        steps(box, 10);
        expect(place()[1]).toBeCloseTo(low, 1);
        let times = 0;
        // It may take a few, or roll into the next corner: a game does it after every play.
        while (out() > 2.5 && times++ < 4) {
          box.nudge(1);
          steps(box, 240, () => expect(box.fallen).toHaveLength(0));
        }
        expect(out()).toBeLessThan(2.5);
        // What lies within reach stays there.
        steps(box, 300);
        const [, high = 0] = place();
        box.nudge(5);
        steps(box, 10);
        expect(place()[1]).toBeCloseTo(high, 1);
      }
    }
    expect(corners).toBeGreaterThan(3);
  });

  it("takes more toys from above, and none in the hole", () => {
    const box = engine.open({ seed: 3, shapes, toys: toys.slice(0, 20), full: true });
    box.pour(toys.slice(20));
    let fell = 0;
    steps(box, 300, () => {
      fell += box.fallen.length;
    });
    expect([box.left, fell]).toEqual([30, 0]);
  });

  it("saves every toy with its number, and opens it again", () => {
    const box = engine.open({ seed: 4, shapes, toys, full: true });
    const again = engine.load(box.save(), { seed: 9, shapes });
    expect(again?.left).toBe(30);
    const poses = (b: Box) =>
      Array.from({ length: b.places }, (_, i) =>
        Array.from(b.poses().subarray(8 + (4 + i) * 9, 8 + (5 + i) * 9)),
      )
        .sort((p, q) => (p[8] as number) - (q[8] as number))
        .flat();
    const [before, after] = [poses(box), poses(again as Box)];
    for (const [i, v] of before.entries()) expect(after[i]).toBeCloseTo(v, 3);
  });

  it("opens a saved box without the toys that went since", () => {
    const box = engine.open({ seed: 4, shapes, toys: toys.slice(0, 12), full: true });
    // Two of them are still on their way when it is saved.
    box.pour(toys.slice(12, 14));
    const gone = [103, 104, 113];
    const only = ({ tag }: { tag: number }) => !gone.includes(tag);
    const again = engine.load(box.save(), { seed: 9, shapes, only });
    expect(again?.left).toBe(11);
    steps(again as Box, 200);
    const all = (again as Box).poses();
    const tags = Array.from({ length: again?.places ?? 0 }, (_, i) => all[8 + (4 + i) * 9 + 8]);
    expect(tags.sort()).toEqual([100, 101, 102, 105, 106, 107, 108, 109, 110, 111, 112]);
  });

  it("does not open what is broken, or what has toys that are gone", () => {
    const bytes = engine.open({ seed: 4, shapes, toys, full: true }).save();
    const load = (b: Uint8Array, s: readonly ToyShape[] = shapes) =>
      engine.load(b, { seed: 1, shapes: s });
    expect(load(new Uint8Array(0))).toBeNull();
    expect(load(bytes.subarray(0, 50))).toBeNull();
    expect(load(Uint8Array.from([99, ...bytes.subarray(1)]))).toBeNull();
    expect(load(bytes, shapes.slice(0, 2))).toBeNull();
  });

  it("tells what hits what while toys fall in", () => {
    const box = engine.open({ seed: 2, shapes, toys });
    const on = new Set<string>();
    steps(box, 300, () => {
      for (const knock of box.knocks) {
        on.add(knock.on);
        expect(knock.speed).toBeGreaterThan(10);
      }
    });
    expect([...on]).toEqual(expect.arrayContaining(["toy", "floor"]));
  });
});

describe("motion", () => {
  it("glides from one step to the next, and a new toy has no past", () => {
    const box = engine.open({ seed: 1, shapes, toys });
    const motion = createMotion();
    motion.keep(box);
    const height = (part: number) =>
      motion.between(part).toys.flatMap(({ data, count }) => (count > 0 ? [data[1]] : []))[0];
    steps(box, 5, () => motion.keep(box));
    expect(height(0)).toBe(height(1));
    steps(box, 1, () => motion.keep(box));
    const [a, b, c] = [height(0), height(0.5), height(1)] as [number, number, number];
    expect(c).toBeLessThan(a);
    expect(b).toBeCloseTo((a + c) / 2, 3);
    expect(motion.between(1).claw).toHaveLength(4 * PLACE);
  });
});
