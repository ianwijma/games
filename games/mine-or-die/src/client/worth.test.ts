/** What a recipe or a stack is worth at today's pit prices (the crafting list and the item label). */
import { describe, expect, it } from "vitest";
import { RECIPE_LIST, type Recipe } from "../recipes";
import { PIT_VALUES } from "../tuning";
import { recipeWorth, slotWorth } from "./worth";

const recipe = (id: string): Recipe => {
  const r = RECIPE_LIST.find((x) => x.id === id);
  if (!r) throw new Error(`no recipe ${id}`);
  return r;
};

describe("recipeWorth", () => {
  it("the price of ONE output item at the day's prices, never the batch", () => {
    // Plank makes 2 per craft: the price shown is that of one plank.
    expect(recipeWorth(recipe("plank"), PIT_VALUES)).toBe(200);
    expect(recipeWorth(recipe("iron-plate"), PIT_VALUES)).toBe(400);
    expect(recipeWorth(recipe("gear"), PIT_VALUES)).toBe(500);
  });

  it("follows the prices", () => {
    expect(recipeWorth(recipe("plank"), { ...PIT_VALUES, plank: 250 })).toBe(250);
  });

  it("an output without a pit value shows nothing", () => {
    expect(recipeWorth(recipe("belt"), PIT_VALUES)).toBeNull();
    expect(recipeWorth(recipe("mine"), PIT_VALUES)).toBeNull();
    expect(recipeWorth(recipe("gear"), {})).toBeNull();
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
