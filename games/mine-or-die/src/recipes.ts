/**
 * Every recipe (spec 3A "Recipes"): what a hand craft takes, and for the ones a machine makes what
 * the machine takes. Times come from `tuning.ts`.
 */
import type { ItemId, Stack } from "./items";
import { KINDS } from "./kinds";
import { RECIPE_SECONDS, TUNING, ticksOf } from "./tuning";
import type { BuildingKind } from "./types";

export type RecipeId = keyof typeof RECIPE_SECONDS;

/** The machines that make recipes. */
export type Maker = "smelter" | "crafter";

export interface Recipe {
  id: RecipeId;
  /** What a hand craft takes (a smelting recipe adds 1 coal). */
  inputs: readonly Stack[];
  output: Stack;
  seconds: number;
  /** Ticks at the hand crafting speed. */
  ticks: number;
  /** The machine that makes it; absent for a building, which is made by hand only. */
  machine?: Maker;
  /** What a machine takes in its input slots, one entry per slot: `inputs` without the coal (it is fuel there). */
  fed: readonly Stack[];
}

const make = (
  id: RecipeId,
  inputs: readonly [ItemId, number][],
  output: [ItemId, number],
  machine?: Maker,
): Recipe => {
  const seconds = RECIPE_SECONDS[id];
  const stacks = inputs.map(([item, n]) => ({ item, n }));
  return {
    id,
    inputs: stacks,
    output: { item: output[0], n: output[1] },
    seconds,
    ticks: ticksOf(seconds / TUNING.handCraftSpeed),
    machine,
    fed:
      machine === undefined ? [] : stacks.filter((s) => machine !== "smelter" || s.item !== "coal"),
  };
};

/** The recipes in the order the crafting view lists them: materials, the two tools (right after "plank", the first thing you make by hand), then buildings. */
export const RECIPE_LIST: readonly Recipe[] = [
  make(
    "iron-plate",
    [
      ["iron-ore", 1],
      ["coal", 1],
    ],
    ["iron-plate", 1],
    "smelter",
  ),
  make(
    "copper-plate",
    [
      ["copper-ore", 1],
      ["coal", 1],
    ],
    ["copper-plate", 1],
    "smelter",
  ),
  make(
    "brick",
    [
      ["stone", 2],
      ["coal", 1],
    ],
    ["brick", 1],
    "smelter",
  ),
  make("plank", [["wood", 1]], ["plank", 2], "crafter"),
  make(
    "axe",
    [
      ["plank", 2],
      ["iron-plate", 1],
    ],
    ["axe", 1],
  ),
  make(
    "pickaxe",
    [
      ["plank", 2],
      ["iron-plate", 2],
    ],
    ["pickaxe", 1],
  ),
  make("gear", [["iron-plate", 1]], ["gear", 1], "crafter"),
  make("wire", [["copper-plate", 1]], ["wire", 2], "crafter"),
  make(
    "crate",
    [
      ["plank", 1],
      ["iron-plate", 1],
    ],
    ["crate", 1],
    "crafter",
  ),
  make(
    "motor",
    [
      ["gear", 1],
      ["wire", 2],
    ],
    ["motor", 1],
    "crafter",
  ),
  make(
    "machine-kit",
    [
      ["crate", 1],
      ["motor", 1],
      ["brick", 1],
    ],
    ["machine-kit", 1],
    "crafter",
  ),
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
      ["plank", 4],
      ["gear", 4],
      ["iron-plate", 2],
    ],
    ["splitter", 1],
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
  make("smelter", [["brick", 10]], ["smelter", 1]),
  make(
    "crafter-1",
    [
      ["brick", 10],
      ["gear", 5],
      ["wire", 5],
    ],
    ["crafter-1", 1],
  ),
  make(
    "crafter-2",
    [
      ["crafter-1", 1],
      ["motor", 5],
      ["brick", 10],
    ],
    ["crafter-2", 1],
  ),
  make(
    "crafter-3",
    [
      ["crafter-2", 1],
      ["machine-kit", 2],
    ],
    ["crafter-3", 1],
  ),
];

export const RECIPE_IDS: readonly RecipeId[] = RECIPE_LIST.map((r) => r.id);

/** A recipe by id, or undefined for anything else (also inherited names such as "toString"). */
export function recipeOf(id: unknown): Recipe | undefined {
  return typeof id === "string" ? RECIPE_LIST.find((r) => r.id === id) : undefined;
}

/** The recipes a machine kind lists: the ones its maker makes whose inputs fit its input slots. Empty for any other kind. */
export function recipesFor(kind: BuildingKind): readonly Recipe[] {
  const works = KINDS[kind].works;
  if (!works) return [];
  return RECIPE_LIST.filter((r) => r.machine === works.makes && r.fed.length <= works.inputs);
}
