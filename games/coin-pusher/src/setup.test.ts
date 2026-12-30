import { readFileSync } from "node:fs";
import { type Facts, LAMPS, loadEngine } from "@games/chip-pusher";
import { beforeAll, describe, expect, it } from "vitest";
import { cabinet, FLAP_LAMPS, LAMP, outline } from "./cabinet";
import { GIFTS, METER, type Rules, TOWER, VALUES } from "./game";
import { createLights, FULL, RUN } from "./lights";
import {
  beginOf,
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
    const { level, begin, ...parts } = SETUP;
    expect(SWITCHES.map(({ key }) => key).sort()).toEqual(Object.keys(parts).sort());
    expect([level, begin]).toEqual(["normal", "level"]);
    const [all, none] = [cabinet(factsOf(SETUP), SETUP), cabinet(factsOf(off), off)];
    expect(all.length).toBeGreaterThan(none.length + 60);
    // The half moon stands higher than the board without it.
    const top = (parts: typeof all) => Math.max(...parts.map(({ to }) => to[1]));
    expect(top(all)).toBeGreaterThan(top(cabinet(factsOf(SETUP), { ...SETUP, lamps: false })) + 3);
    expect(lampsOf(off)).toEqual([]);
    // A present is always known: a table that has one has to load.
    const { prizes, ...kit } = kitOf(off);
    expect(kit).toEqual({ tray: true, pins: 0, dispensers: [], lift: false, flaps: false });
    expect(prizes).toHaveLength(1);
  });

  it("give every value a chip that is bigger than the one before", () => {
    const { chip, chips } = factsOf(SETUP);
    const size = kitOf(SETUP).chips;
    const wide = VALUES.map((_, tag) => [chip, ...chips][size?.of(tag) ?? 0]?.radius as number);
    expect(wide.map((r) => Math.round(r * 20))).toEqual([20, 24, 28, 33, 39]);
    // Without sizes the board has more pins, as before.
    const pins = (setup: Setup) => new Set(factsOf(setup).pins?.at.map(({ up }) => up)).size;
    expect([pins(SETUP), pins({ ...SETUP, sizes: false })]).toEqual([4, 5]);
  });

  it("have a lamp for everything, each with a number of its own", () => {
    const lamps = lampsOf(SETUP);
    // The half moon, the lanes, the dispensers, the card, the cards for a tower, and both sides of the flaps.
    const lanes = lanesOf(factsOf(SETUP)).length;
    expect(lamps).toHaveLength(METER + lanes + 2 + 1 + TOWER.cards + 2 * FLAP_LAMPS);
    // Those at both sides are the same.
    expect(new Set(lamps).size).toBe(lamps.length - FLAP_LAMPS);
    expect(Math.max(...lamps)).toBeLessThan(LAMPS);
  });

  it("have a blue lamp wherever chips come, and those are in balance", () => {
    const blue = (setup: Setup) => {
      const colours = new Map<number, string>();
      for (const { material } of cabinet(factsOf(setup), setup)) {
        if (material.lamp !== undefined) colours.set(material.lamp, material.colour);
      }
      const first = colours.get(LAMP.meter);
      return Array.from({ length: METER }, (_, i) => i + 1).filter(
        (n) => colours.get(LAMP.meter + n - 1) !== first,
      );
    };
    expect(blue(SETUP)).toEqual(GIFTS);
    expect(blue({ ...SETUP, gifts: false })).toEqual([]);
    expect(GIFTS.map((n) => METER + 1 - n).reverse()).toEqual(GIFTS);
  });

  it("make sense in every mix", () => {
    // Every two of them together, on and off: there are too many mixes to try them all.
    const mixes = new Set([0, 2 ** SWITCHES.length - 1]);
    for (const [i] of SWITCHES.entries()) {
      for (let k = 0; k <= i; k++) {
        const two = (1 << i) | (1 << k);
        mixes.add(two).add((2 ** SWITCHES.length - 1) ^ two);
      }
    }
    for (const n of mixes) {
      const setup = { ...off };
      for (const [i, { key }] of SWITCHES.entries()) setup[key] = (n & (1 << i)) > 0;
      const facts = factsOf(setup);
      const parts = cabinet(facts, setup);
      const lamps = parts.flatMap(({ material }) => material.lamp ?? []);
      expect(lamps.includes(LAMP.meter)).toBe(setup.lamps);
      expect(lamps.includes(LAMP.card)).toBe(setup.lamps);
      expect(lamps.includes(LAMP.lane)).toBe(isOn(setup, "lane"));
      expect(lamps.includes(LAMP.dispenser.left)).toBe(setup.dispensers);
      expect(lamps.includes(LAMP.tower)).toBe(setup.towers);
      expect(lamps.includes(LAMP.flaps)).toBe(setup.flaps);
      // One question for all boxes: a hundred for each of the mixes is slow.
      const good = parts.every(({ from, to }) => to.every((v, k) => v > (from[k] as number)));
      expect(good).toBe(true);
      expect(outline(facts, setup).flat().every(Number.isFinite)).toBe(true);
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
    writeSetup({ ...SETUP, pins: false, level: "hard", begin: "tower" }, area);
    expect(readSetup(area)).toEqual({ ...SETUP, pins: false, level: "hard", begin: "tower" });
    const text = ['{"pins":"no","hat":true}', '{"level":"toString"}', '{"level":3,"begin":"now"}'];
    for (const bad of text) {
      for (const key of Object.keys(kept)) kept[key] = bad;
      expect(readSetup(area)).toEqual(SETUP);
    }
    for (const key of Object.keys(kept)) kept[key] = "{";
    expect(readSetup(area)).toEqual(SETUP);
  });
});

describe("the levels", () => {
  it("get harder: fewer cards on a new table, and more chips for the next one", () => {
    const [easy, normal, hard] = (["easy", "normal", "hard"] as const).map((level) =>
      rulesOf({ ...SETUP, level }),
    ) as [Rules, Rules, Rules];
    for (const [a, b] of [
      [easy, normal],
      [normal, hard],
    ] as const) {
      expect(b.each).toBeGreaterThan(a.each);
      expect(b.start).toBeLessThan(a.start);
    }
    expect(rulesOf({ ...SETUP, lamps: false }).counts).toBe("drops");
    expect(rulesOf({ ...SETUP, gifts: false }).gifts).toBe(false);
  });

  it("say how a new table begins, unless somebody chose that", () => {
    const by = (level: Setup["level"], more: Partial<Setup> = {}) =>
      beginOf({ ...SETUP, level, ...more });
    expect([by("easy"), by("normal"), by("hard")]).toEqual(["tower", "near", "empty"]);
    expect(by("hard", { begin: "tower" })).toBe("tower");
    expect(by("easy", { towers: false })).toBe("empty");
  });
});

describe("the ways out of the pins", () => {
  it("cover the whole width, next to each other", () => {
    const facts = factsOf(SETUP);
    const lanes = lanesOf(facts);
    // Wider ways for the biggest chip, so fewer than the eight for usual chips.
    expect(lanes).toHaveLength(5);
    expect(lanesOf(factsOf({ ...SETUP, sizes: false }))).toHaveLength(8);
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

  it("show how many cards count for a tower", () => {
    const { all } = shown(60, { lit: 0, full: null, lane: null, cards: 2 });
    expect(all.slice(LAMP.tower, LAMP.tower + TOWER.cards).map(Math.round)).toEqual([1, 1, 0]);
  });

  it("count down how long the side flaps stay closed", () => {
    const flaps = (left: number) =>
      shown(60, { lit: 0, full: null, lane: null, flaps: left })
        .all.slice(LAMP.flaps, LAMP.flaps + FLAP_LAMPS)
        .map(Math.round);
    expect([flaps(1), flaps(0.6), flaps(0)]).toEqual([
      [1, 1, 1, 1, 1],
      [1, 1, 1, 0, 0],
      [0, 0, 0, 0, 0],
    ]);
  });

  it("show how far the next card is", () => {
    const { all } = shown(60, { lit: 5, full: null, lane: 2 });
    expect(all.slice(0, METER).map(Math.round)).toEqual([
      ...Array(5).fill(1),
      ...Array(METER - 5).fill(0),
    ]);
    // Halfway to the next lamp, that one is half on.
    expect(shown(60, { lit: 5.5, full: null, lane: null }).all[5]).toBeCloseTo(0.5);
    expect(all[LAMP.lane + 2]).toBeGreaterThan(0.5);
    expect(all[LAMP.lane + 3]).toBeCloseTo(0);
    expect(all[LAMP.card]).toBeCloseTo(0);
  });

  it("run to the side of the card when all are on, and are out when it comes", () => {
    const full = (steps: number, from: "left" | "right") =>
      shown(60, { lit: METER, full: { steps, from }, lane: null }).all;
    expect(full(0, "left")[0]).toBeCloseTo(1);
    expect(full(0, "left")[METER - 1]).toBeCloseTo(1);
    expect(full(0, "left")[LAMP.card]).toBeCloseTo(1);
    const [left, right] = [full(FULL + RUN / 2, "left"), full(FULL + RUN / 2, "right")];
    expect([left[0], left[METER - 1]].map((n) => Math.round(n as number))).toEqual([1, 0]);
    expect([right[0], right[METER - 1]].map((n) => Math.round(n as number))).toEqual([0, 1]);
    for (const from of ["left", "right"] as const) {
      expect(Math.max(...full(FULL + RUN, from).slice(0, METER))).toBeCloseTo(0);
    }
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
