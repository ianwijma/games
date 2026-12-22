/**
 * The three price modes (spec 3A, "Price modes"): fixed, random in a band with the step order, and
 * demand with its recovery over three nights. Prices are worked by hand in the comments; none is
 * taken from the code under test.
 */
import { createRandom, GameError, type Random } from "@games/game";
import { describe, expect, it } from "vitest";
import { applyDay, dayEvent } from "./day";
import { game } from "./game";
import { pitCentre } from "./gen";
import type { ItemId } from "./items";
import { M } from "./messages";
import { checkConfig, normaliseConfig, validConfig } from "./parse";
import { dayPrices, emptyMarket } from "./prices";
import { finishDay } from "./saves.fixtures";
import { createRig, type Rig } from "./testing";
import { MONEY_MAX } from "./tuning";
import type { Config, Head } from "./types";
import { invOf } from "./worldstate";

/** The fixed list: the pit values of recipes.md. */
const FIXED: Record<string, number> = {
  "iron-ore": 100,
  "copper-ore": 100,
  coal: 100,
  stone: 100,
  wood: 100,
  plank: 200,
  "iron-plate": 400,
  "copper-plate": 400,
  brick: 300,
  gear: 500,
  wire: 1000,
  crate: 1200,
  motor: 4000,
  "machine-kit": 12000,
};

const ORDER = Object.keys(FIXED);

/** The "Step" column of recipes.md. */
const STEP: Record<string, number> = {
  "iron-ore": 0,
  "copper-ore": 0,
  coal: 0,
  stone: 0,
  wood: 0,
  plank: 1,
  "iron-plate": 1,
  "copper-plate": 1,
  brick: 1,
  gear: 2,
  wire: 2,
  crate: 2,
  motor: 3,
  "machine-kit": 3,
};

function rigOf(priceMode: Config["priceMode"], seed = 2024): Rig {
  const rig = createRig(1, { seed, config: { dayMinutes: 10, priceMode } });
  rig.place(0, pitCentre(128) + 0.5, pitCentre(128) - 1.5); // next to the pit
  return rig;
}

/** Sells `n` of an item by hand into the pit. */
function sell(rig: Rig, item: ItemId, n: number): void {
  rig.give(0, item, n);
  rig.act(0, { type: "sell", slot: invOf(rig.world, "p0").findIndex((s) => s?.item === item) });
}

const price = (rig: Rig, item: string): number => rig.head.prices[item as ItemId] as number;

/** A generator whose `int(span)` answers the given offsets in turn and notes the spans asked for. */
function offsets(list: number[]): { random: Random; spans: number[] } {
  const spans: number[] = [];
  let at = 0;
  const random: Random = {
    next: () => 0,
    int: (span) => {
      spans.push(span);
      return list[at++] as number;
    },
    pick: (items) => items[0] as never,
    shuffle: (items) => items,
  };
  return { random, spans };
}

describe("fixed", () => {
  it("is the whole pit list on every one of 10 days", () => {
    const rig = rigOf("fixed");
    expect(rig.head.prices).toEqual(FIXED);
    for (let day = 2; day <= 10; day++) {
      sell(rig, "stone", 5); // sales change nothing
      finishDay(rig);
      expect(rig.head.day).toBe(day);
      expect(rig.head.prices).toEqual(FIXED);
    }
  });

  it("a config without a price mode means fixed", () => {
    expect(normaliseConfig({}).priceMode).toBeUndefined();
    const head = game.setup({
      players: [{ id: "a", name: "a" }],
      config: {},
      random: createRandom(1),
      round: 1,
    });
    expect(head.settings.priceMode).toBe("fixed");
    expect(head.prices).toEqual(FIXED);
  });
});

describe("the config", () => {
  it("keeps a known price mode and drops others", () => {
    for (const mode of ["fixed", "random", "demand"] as const) {
      expect(normaliseConfig({ priceMode: mode }).priceMode).toBe(mode);
      expect(validConfig({ priceMode: mode })).toBe(true);
      expect(checkConfig({ priceMode: mode }).priceMode).toBe(mode);
    }
    expect(normaliseConfig({ priceMode: "cheap" }).priceMode).toBeUndefined();
    expect(validConfig({ priceMode: "cheap" })).toBe(false);
    expect(() => checkConfig({ priceMode: "cheap" })).toThrow(new GameError(M.badPriceMode));
  });

  it("a world is not made from a config with a bad mode", () => {
    expect(() =>
      game.world?.create({ config: { priceMode: "x" } as never, seed: 1, save: null }),
    ).toThrow();
  });
});

describe("random: hand-worked days", () => {
  it("every factor 0.8: price = floor((pit x 800 + 500) / 1000)", () => {
    const { random, spans } = offsets(ORDER.map(() => 0));
    const prices = dayPrices("random", emptyMarket(), random);
    // 100 -> 80, 200 -> 160, 400 -> 320, 300 -> 240, 500 -> 400, 1000 -> 800, 1200 -> 960,
    // 4000 -> 3200, 12000 -> 9600 (no step is capped: each is below the cheapest of the next)
    expect(prices).toEqual({
      "iron-ore": 80,
      "copper-ore": 80,
      coal: 80,
      stone: 80,
      wood: 80,
      plank: 160,
      "iron-plate": 320,
      "copper-plate": 320,
      brick: 240,
      gear: 400,
      wire: 800,
      crate: 960,
      motor: 3200,
      "machine-kit": 9600,
    });
    // one draw per item, in the pit list's order, each over 401 values (800 to 1200)
    expect(spans).toEqual(ORDER.map(() => 401));
  });

  it("every factor 1.2", () => {
    const { random } = offsets(ORDER.map(() => 400));
    // 100 -> 120, 200 -> 240, 400 -> 480, 300 -> 360, 500 -> 600, 1000 -> 1200, 1200 -> 1440,
    // 4000 -> 4800, 12000 -> 14400
    expect(dayPrices("random", emptyMarket(), random)).toEqual({
      "iron-ore": 120,
      "copper-ore": 120,
      coal: 120,
      stone: 120,
      wood: 120,
      plank: 240,
      "iron-plate": 480,
      "copper-plate": 480,
      brick: 360,
      gear: 600,
      wire: 1200,
      crate: 1440,
      motor: 4800,
      "machine-kit": 14400,
    });
  });

  it("rounds half up: factor 0.805 of 100 is 80.5, so 81", () => {
    const { random } = offsets(ORDER.map(() => 5));
    expect(dayPrices("random", emptyMarket(), random)["iron-ore"]).toBe(81);
  });

  it("a simple item is capped at the cheapest of the next step", () => {
    // iron plate at 1.2 (480), copper plate at 1.1 (440), gear at 0.8 (400), the rest at 1.0
    const list = ORDER.map((item) =>
      item === "iron-plate" ? 400 : item === "copper-plate" ? 300 : item === "gear" ? 0 : 200,
    );
    const { random } = offsets(list);
    const prices = dayPrices("random", emptyMarket(), random);
    // step 2 is gear 400, wire 1000, crate 1200: the cheapest is 400
    expect(prices["iron-plate"]).toBe(400);
    expect(prices["copper-plate"]).toBe(400);
    expect(prices.brick).toBe(300);
    expect(prices.gear).toBe(400);
    expect(prices.plank).toBe(200);
    expect(prices["iron-ore"]).toBe(100);
  });
});

describe("random over 10 days", () => {
  it("keeps every price in its band and every simple item at or below a complex one", () => {
    const rig = rigOf("random");
    const days: Head["prices"][] = [structuredClone(rig.head.prices)];
    for (let day = 2; day <= 10; day++) {
      finishDay(rig);
      days.push(structuredClone(rig.head.prices));
    }
    for (const prices of days) {
      expect(Object.keys(prices).sort()).toEqual([...ORDER].sort());
      for (const item of ORDER) {
        const pit = FIXED[item] as number;
        const p = prices[item as ItemId] as number;
        // between 0.8 and 1.2 of the pit value, rounded half up
        expect(p).toBeGreaterThanOrEqual(Math.floor((pit * 800 + 500) / 1000));
        expect(p).toBeLessThanOrEqual(Math.floor((pit * 1200 + 500) / 1000));
        for (const other of ORDER) {
          if ((STEP[item] as number) < (STEP[other] as number)) {
            expect(p, `${item} against ${other}`).toBeLessThanOrEqual(
              prices[other as ItemId] as number,
            );
          }
        }
      }
    }
    // the days differ, and the same seed gives the same days
    expect(new Set(days.map((d) => JSON.stringify(d))).size).toBeGreaterThan(5);
    const again = rigOf("random");
    expect(again.head.prices).toEqual(days[0]);
    finishDay(again);
    expect(again.head.prices).toEqual(days[1]);
  });

  it("the first day is drawn after the seed: the seed is the same as in the fixed mode", () => {
    const make = (priceMode: Config["priceMode"]) =>
      game.setup({
        players: [{ id: "a", name: "a" }],
        config: { priceMode },
        random: createRandom(5),
        round: 1,
      });
    const random = make("random");
    expect(random.seed).toBe(make("fixed").seed);
    expect(random.seed).toBe(createRandom(5).int(0x7fffffff));
    expect(random.prices).not.toEqual(FIXED);
  });
});

describe("demand", () => {
  it("a raw item falls to half and climbs back: 50, 67, 83, 100", () => {
    // price = floor((100 x (3 + stage) + 3) / 6): 303 / 6 = 50, 403 / 6 = 67, 503 / 6 = 83, 603 / 6 = 100
    const rig = rigOf("demand");
    expect(rig.head.prices).toEqual(FIXED); // day 1: nothing sold yet
    sell(rig, "stone", 5);
    const seen: number[] = [];
    for (let day = 2; day <= 5; day++) {
      finishDay(rig);
      seen.push(price(rig, "stone"));
      expect(price(rig, "iron-ore")).toBe(100);
    }
    expect(seen).toEqual([50, 67, 83, 100]);
    expect(rig.world.market.stage).toEqual({});
    finishDay(rig);
    expect(price(rig, "stone")).toBe(100);
  });

  it("a dear item the same way: motor 2000, 2667, 3333, 4000; machine kit 6000, 8000, 10000, 12000", () => {
    // (4000 x 3 + 3) / 6 = 2000.5 -> 2000; (4000 x 4 + 3) / 6 = 2667.1 -> 2667; (4000 x 5 + 3) / 6 = 3333.8 -> 3333
    // (12000 x 4 + 3) / 6 = 8000.5 -> 8000; (12000 x 5 + 3) / 6 = 10000.5 -> 10000
    const rig = rigOf("demand");
    sell(rig, "motor", 3);
    const motor: number[] = [];
    const kit: number[] = [];
    for (let day = 2; day <= 5; day++) {
      finishDay(rig);
      motor.push(price(rig, "motor"));
    }
    const rig2 = rigOf("demand");
    sell(rig2, "machine-kit", 2);
    for (let day = 2; day <= 5; day++) {
      finishDay(rig2);
      kit.push(price(rig2, "machine-kit"));
    }
    expect(motor).toEqual([2000, 2667, 3333, 4000]);
    expect(kit).toEqual([6000, 8000, 10000, 12000]);
  });

  it("a tie goes to the first in the pit list's order", () => {
    const rig = rigOf("demand");
    sell(rig, "coal", 3);
    sell(rig, "stone", 3);
    sell(rig, "iron-ore", 3);
    finishDay(rig);
    expect(price(rig, "iron-ore")).toBe(50);
    expect(price(rig, "coal")).toBe(100);
    expect(price(rig, "stone")).toBe(100);
  });

  it("a day with no sales drops nobody and lets the others climb", () => {
    const rig = rigOf("demand");
    sell(rig, "stone", 5);
    finishDay(rig); // day 2: stone 50
    finishDay(rig); // day 3: nothing sold on day 2
    expect(price(rig, "stone")).toBe(67);
    expect(rig.world.market.stage).toEqual({ stone: 1 });
    finishDay(rig);
    expect(rig.world.market.stage).toEqual({ stone: 2 });
  });

  it("the same winner twice falls to the bottom again", () => {
    const rig = rigOf("demand");
    sell(rig, "stone", 5);
    finishDay(rig); // day 2: stone 50
    sell(rig, "stone", 4);
    finishDay(rig); // day 3: stage 0 -> 1, then the winner again: 0
    expect(price(rig, "stone")).toBe(50);
    finishDay(rig);
    expect(price(rig, "stone")).toBe(67);
  });

  it("two items in recovery at once", () => {
    const rig = rigOf("demand");
    sell(rig, "stone", 5);
    finishDay(rig); // day 2: stone 50
    sell(rig, "iron-ore", 4);
    finishDay(rig); // day 3: stone 67, iron ore 50
    expect([price(rig, "stone"), price(rig, "iron-ore")]).toEqual([67, 50]);
    finishDay(rig); // day 4
    expect([price(rig, "stone"), price(rig, "iron-ore")]).toEqual([83, 67]);
    finishDay(rig); // day 5
    expect([price(rig, "stone"), price(rig, "iron-ore")]).toEqual([100, 83]);
  });

  it("only today's sales count: yesterday's winner is not counted twice", () => {
    const rig = rigOf("demand");
    sell(rig, "stone", 5);
    sell(rig, "wood", 2);
    finishDay(rig);
    expect(rig.world.market.sold).toEqual({});
    finishDay(rig); // nothing was sold on day 2
    expect(price(rig, "wood")).toBe(100);
    expect(price(rig, "stone")).toBe(67);
  });
});

describe("the market counts sales in every mode", () => {
  it("by hand and by belt, priced items only, capped at MONEY_MAX", () => {
    const rig = rigOf("fixed");
    sell(rig, "stone", 3);
    sell(rig, "sapling", 2); // no price: worth nothing and not counted
    expect(rig.world.market.sold).toEqual({ stone: 3 });
    expect(rig.head.money).toBe(300);
    // a belt that ends in the pit (63 to 65 on both axes)
    rig.put("belt", 62, 64, 0);
    rig.fill(62, 64, [["iron-ore", 2]]);
    rig.run(40);
    expect(rig.world.market.sold).toEqual({ stone: 3, "iron-ore": 2 });
    expect(rig.head.money).toBe(500);
    rig.world.market.sold.stone = MONEY_MAX - 1;
    sell(rig, "stone", 5);
    expect(rig.world.market.sold.stone).toBe(MONEY_MAX);
  });

  it("the new items sell for their pit value", () => {
    const rig = rigOf("fixed");
    sell(rig, "motor", 1);
    sell(rig, "copper-plate", 2);
    sell(rig, "brick", 1);
    expect(rig.head.money).toBe(4000 + 800 + 300);
  });
});

describe("a page's price list is the host's", () => {
  it("the day event carries the list and a guest takes it", () => {
    const rig = rigOf("demand");
    sell(rig, "stone", 5);
    finishDay(rig);
    const event = dayEvent(rig.head, true);
    expect(event.t === "day" && event.prices).toEqual(rig.head.prices);
    expect(event.t === "day" && event.prices).not.toBe(rig.head.prices);
    const guest = structuredClone(rig.head);
    guest.prices = { ...FIXED } as Head["prices"];
    if (event.t === "day") applyDay(guest, event);
    expect(guest.prices).toEqual(rig.head.prices);
    expect(guest.prices.stone).toBe(50);
  });

  it("an event that does not start a day leaves the list alone", () => {
    const rig = rigOf("demand");
    sell(rig, "stone", 5);
    finishDay(rig);
    const guest = structuredClone(rig.head);
    const event = dayEvent(rig.head, false);
    guest.prices = { ...FIXED } as Head["prices"];
    if (event.t === "day") applyDay(guest, event);
    expect(guest.prices).toEqual(FIXED);
  });
});
