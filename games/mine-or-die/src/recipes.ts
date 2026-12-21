/** Hand recipes of step 1 (spec 1A table; 1B and step 3 add more). Times come from `tuning.ts`. */
import type { ItemId, Stack } from "./items";
import { RECIPE_SECONDS, TUNING, ticksOf } from "./tuning";

export type RecipeId = keyof typeof RECIPE_SECONDS;

export interface Recipe {
  id: RecipeId;
  inputs: readonly Stack[];
  output: Stack;
  seconds: number;
  /** Ticks at the hand crafting speed. */
  ticks: number;
}

const make = (
  id: RecipeId,
  inputs: readonly [ItemId, number][],
  output: [ItemId, number],
): Recipe => {
  const seconds = RECIPE_SECONDS[id];
  return {
    id,
    inputs: inputs.map(([item, n]) => ({ item, n })),
    output: { item: output[0], n: output[1] },
    seconds,
    ticks: ticksOf(seconds / TUNING.handCraftSpeed),
  };
};

/** The recipes in the order the crafting view lists them. */
export const RECIPE_LIST: readonly Recipe[] = [
  make("plank", [["wood", 1]], ["plank", 2]),
  make(
    "iron-plate",
    [
      ["iron-ore", 1],
      ["coal", 1],
    ],
    ["iron-plate", 1],
  ),
  make("gear", [["iron-plate", 1]], ["gear", 1]),
  make(
    "belt",
    [
      ["plank", 1],
      ["gear", 1],
    ],
    ["belt", 1],
  ),
  make(
    "mine",
    [
      ["plank", 5],
      ["gear", 5],
    ],
    ["mine", 1],
  ),
  make("chest", [["plank", 4]], ["chest", 1]),
  make(
    "splitter",
    [
      ["belt", 1],
      ["gear", 2],
      ["plank", 2],
    ],
    ["splitter", 1],
  ),
  make(
    "combiner",
    [
      ["belt", 1],
      ["gear", 2],
      ["plank", 2],
    ],
    ["combiner", 1],
  ),
  make(
    "arm",
    [
      ["gear", 2],
      ["plank", 2],
      ["iron-plate", 1],
    ],
    ["arm", 1],
  ),
];

export const RECIPE_IDS: readonly RecipeId[] = RECIPE_LIST.map((r) => r.id);

/** A recipe by id, or undefined for anything else (also inherited names such as "toString"). */
export function recipeOf(id: unknown): Recipe | undefined {
  return typeof id === "string" ? RECIPE_LIST.find((r) => r.id === id) : undefined;
}
