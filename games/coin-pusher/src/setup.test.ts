import { readFileSync } from "node:fs";
import { type Facts, LAMPS, loadEngine } from "@games/chip-pusher";
import { beforeAll, describe, expect, it } from "vitest";
import { cabinet, LAMP, outline } from "./cabinet";
import { METER, type Rules } from "./game";
import { createLights, FULL, RUN } from "./lights";
import {
  isOn,
  kitOf,
  lanesOf,
  readSetup,
  rulesOf,
  SETUP,
  type Setup,
  SWITCHES,
  sweepAt,
  writeSetup,
} from "./setup";

let factsOf: (setup: Setup) => Facts;
beforeAll(async () => {
  const file = new URL("../../../packages/chip-pusher/src/engine.wasm", import.meta.url);
  const engine = await loadEngine(new Uint8Array(readFileSync(file)));
  factsOf = (setup) => engine.open({ seed: 1, chips: [], kit: kitOf(setup) }).facts;
});
const off: Setup = { ...SETUP, ...Object.fromEntries(SWITCHES.map(({ key }) => [key, false])) };
/** The numbers of the lamps that are drawn. */
const lampsOf = (setup: Setup) =>
  cabinet(factsOf(setup), setup).flatMap(({ material }) => material.lamp ?? []);

describe("the parts of the machine", () => {
  it("are all there, and everything can be off", () => {
    const { level, ...parts } = SETUP;
    expect(SWITCHES.map(({ key }) => key).sort()).toEqual(Object.keys(parts).sort());
    expect(level).toBe("normal");
    const [all, none] = [cabinet(factsOf(SETUP), SETUP), cabinet(factsOf(off), off)];
    expect(all.length).toBeGreaterThan(none.length + 60);
    expect(lampsOf(off)).toEqual([]);
    expect(kitOf(off)).toEqual({ tray: true, pins: 0, dispensers: [] });
  });

  it("have a lamp for everything, each with a number of its own", () => {
    const lamps = lampsOf(SETUP);
    expect(lamps).toHaveLength(METER + 8 + 2);
    expect(new Set(lamps).size).toBe(lamps.length);
    expect(Math.max(...lamps)).toBeLessThan(LAMPS);
  });

  it("make sense in every mix", () => {
    for (let n = 0; n < 2 ** SWITCHES.length; n++) {
      const setup = { ...off };
      for (const [i, { key }] of SWITCHES.entries()) setup[key] = (n & (1 << i)) > 0;
      const facts = factsOf(setup);
      const lamps = lampsOf(setup);
      expect(lamps.includes(LAMP.meter)).toBe(setup.lamps);
      expect(lamps.includes(LAMP.lane)).toBe(isOn(setup, "lane"));
      expect(lamps.includes(LAMP.dispenser.left)).toBe(setup.dispensers);
      for (const { from, to } of cabinet(facts, setup)) {
        for (const k of [0, 1, 2] as const) expect(to[k]).toBeGreaterThan(from[k]);
      }
      expect(outline(facts).flat().every(Number.isFinite)).toBe(true);
    }
  });

  it("remember what you chose, and only that", () => {
    const kept: Record<string, string> = {};
    const area = {
      getItem: (key: string) => kept[key] ?? null,
      setItem: (key: string, value: string) => {
        kept[key] = value;
      },
    };
    expect(readSetup(area)).toEqual(SETUP);
    writeSetup({ ...SETUP, pins: false, level: "hard" }, area);
    expect(readSetup(area)).toEqual({ ...SETUP, pins: false, level: "hard" });
    for (const bad of ['{"pins":"no","hat":true}', '{"level":"toString"}', '{"level":3}']) {
      for (const key of Object.keys(kept)) kept[key] = bad;
      expect(readSetup(area)).toEqual(SETUP);
    }
    for (const key of Object.keys(kept)) kept[key] = "{";
    expect(readSetup(area)).toEqual(SETUP);
  });
});

describe("the levels", () => {
  it("get harder: fewer cards on the table, and more chips for the next prize", () => {
    const [easy, normal, hard] = (["easy", "normal", "hard"] as const).map((level) =>
      rulesOf({ ...SETUP, level }),
    ) as [Rules, Rules, Rules];
    for (const [a, b] of [
      [easy, normal],
      [normal, hard],
    ] as const) {
      expect(b.most).toBeLessThan(a.most);
      expect(b.each).toBeGreaterThan(a.each);
      expect(b.start).toBeLessThan(a.start);
    }
    for (const { start, most } of [easy, normal, hard]) expect(start).toBeLessThanOrEqual(most);
    expect(rulesOf({ ...SETUP, lamps: false }).counts).toBe("drops");
  });
});

describe("the ways out of the pins", () => {
  it("cover the whole width, next to each other", () => {
    const facts = factsOf(SETUP);
    const lanes = lanesOf(facts);
    expect(lanes).toHaveLength(8);
    expect(lanes[0]?.from).toBeCloseTo(-facts.halfWidth);
    expect(lanes.at(-1)?.to).toBeCloseTo(facts.halfWidth);
    for (const [i, { from }] of lanes.slice(1).entries()) expect(from).toBe(lanes[i]?.to);
    expect(lanesOf(factsOf(off))).toEqual([]);
  });
});

describe("the slot", () => {
  it("goes all the way to both sides and never stands still for long", () => {
    const at = Array.from({ length: 600 }, (_, i) => sweepAt(i));
    expect(Math.max(...at)).toBeCloseTo(1, 2);
    expect(Math.min(...at)).toBeCloseTo(-1, 2);
    expect(sweepAt(0)).toBe(0);
  });
});

describe("the lights", () => {
  const shown = (steps: number, now: Parameters<ReturnType<typeof createLights>["step"]>[0]) => {
    const lights = createLights();
    for (let i = 0; i < steps; i++) lights.step(now);
    return lights;
  };

  it("show how far the next prize is", () => {
    const { all } = shown(60, { lit: 5, full: null, lane: 2 });
    expect(all.slice(0, METER).map(Math.round)).toEqual([
      ...Array(5).fill(1),
      ...Array(19).fill(0),
    ]);
    // A lamp that needs two chips is half on after the first.
    expect(shown(60, { lit: 5.5, full: null, lane: null }).all[5]).toBeCloseTo(0.5);
    expect(all[LAMP.lane + 2]).toBeGreaterThan(0.5);
    expect(all[LAMP.lane + 3]).toBeCloseTo(0);
  });

  it("run down when all are on, and are out when the prize comes", () => {
    expect(shown(60, { lit: METER, full: 0, lane: null }).all[0]).toBeCloseTo(1);
    const half = shown(60, { lit: METER, full: FULL + RUN / 2, lane: null }).all;
    expect(half[0]).toBeCloseTo(0);
    expect(half[METER - 1]).toBeCloseTo(1);
    const end = shown(60, { lit: METER, full: FULL + RUN, lane: null }).all;
    expect(Math.max(...end.slice(0, METER))).toBeCloseTo(0);
  });

  it("light the dispenser that gives something, for a while", () => {
    const lights = createLights();
    lights.call("right");
    const now = { lit: 0, full: null, lane: null };
    for (let i = 0; i < 40; i++) lights.step(now);
    expect(lights.all[LAMP.dispenser.right]).toBeCloseTo(1);
    expect(lights.all[LAMP.dispenser.left]).toBe(0);
    for (let i = 0; i < 100; i++) lights.step(now);
    expect(lights.all[LAMP.dispenser.right]).toBeCloseTo(0);
  });
});
