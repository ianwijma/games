/** What a recipe or a stack is worth at today's pit prices (the crafting list and the item label). */
import { describe, expect, it } from "vitest";
import { RECIPE_LIST, type Recipe } from "../recipes";
import { PIT_VALUES } from "../tuning";
import { formatGain, recipeWorth, slotWorth } from "./worth";

const recipe = (id: string): Recipe => {
  const r = RECIPE_LIST.find((x) => x.id === id);
  if (!r) throw new Error(`no recipe ${id}`);
  return r;
};

describe("recipeWorth", () => {
  it("value of the output and the gain over the inputs, at the day's prices", () => {
    // Plank: 1 wood (100) makes 2 planks. Price and gain are per plank, not per craft.
    expect(recipeWorth(recipe("plank"), PIT_VALUES)).toEqual({ value: 200, gain: 150 });
    expect(recipeWorth(recipe("iron-plate"), PIT_VALUES)).toEqual({ value: 400, gain: 200 });
    expect(recipeWorth(recipe("gear"), PIT_VALUES)).toEqual({ value: 500, gain: 100 });
  });

  it("follows the prices: a dearer plate shrinks the gear's gain, and can turn it into a loss", () => {
    expect(recipeWorth(recipe("gear"), { ...PIT_VALUES, "iron-plate": 450 })?.gain).toBe(50);
    expect(recipeWorth(recipe("gear"), { ...PIT_VALUES, "iron-plate": 500 })?.gain).toBe(0);
    expect(recipeWorth(recipe("gear"), { ...PIT_VALUES, "iron-plate": 600 })?.gain).toBe(-100);
  });

  it("an output without a pit value shows nothing", () => {
    expect(recipeWorth(recipe("belt"), PIT_VALUES)).toBeNull();
    expect(recipeWorth(recipe("mine"), PIT_VALUES)).toBeNull();
    expect(recipeWorth(recipe("gear"), {})).toBeNull();
  });

  it("writes the gain with its sign", () => {
    expect(formatGain(200)).toBe("+$200");
    expect(formatGain(0)).toBe("+$0");
    expect(formatGain(-100)).toBe("−$100");
  });
});

describe("slotWorth", () => {
  it("the unit price only, whatever the stack size", () => {
    expect(slotWorth({ item: "wood", n: 4 }, PIT_VALUES)).toEqual({ unit: 100 });
    expect(slotWorth({ item: "gear", n: 20 }, PIT_VALUES)).toEqual({ unit: 500 });
  });

  it("no price for an item the pit does not pay for, or an empty slot", () => {
    expect(slotWorth({ item: "sapling", n: 3 }, PIT_VALUES)).toBeNull();
    expect(slotWorth({ item: "belt", n: 1 }, PIT_VALUES)).toBeNull();
    expect(slotWorth(null, PIT_VALUES)).toBeNull();
  });
});
