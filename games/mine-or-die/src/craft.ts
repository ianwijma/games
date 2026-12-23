/**
 * The chained hand crafting queue (d176): helpers on groups, pure, shared by the rules and the
 * crafting view. A group is a run of the same recipe; what a group still needs from the output of
 * earlier groups is "due" (never stored): `n * input - held`.
 */
import { countItem } from "./inventory";
import type { ItemId, Slot } from "./items";
import { type Recipe, recipeOf } from "./recipes";
import { TUNING } from "./tuning";
import type { CraftGroup, PlayerState } from "./types";
import { hasTool, isTool } from "./upgrades";

/** A copy of a queue; events and snapshots never share arrays with the live state. */
export const cloneQueue = (queue: readonly CraftGroup[]): CraftGroup[] =>
  queue.map((g) => ({ ...g, held: [...g.held] }));

/** Per input of the group's recipe: the items still to come from earlier groups. */
export function dueOf(group: CraftGroup): number[] {
  const recipe = recipeOf(group.recipe);
  if (!recipe) return [];
  return recipe.inputs.map((input, i) => group.n * input.n - (group.held[i] ?? 0));
}

/** Future outputs of the queue that no group is waiting for yet. */
export function supply(craft: readonly CraftGroup[], item: ItemId): number {
  let total = 0;
  for (const g of craft) {
    const recipe = recipeOf(g.recipe);
    if (!recipe) continue;
    if (recipe.output.item === item) total += g.n * recipe.output.n;
    const due = dueOf(g);
    recipe.inputs.forEach((input, i) => {
      if (input.item === item) total -= due[i] ?? 0;
    });
  }
  return total;
}

const asRecipe = (recipe: Recipe | string): Recipe | undefined =>
  typeof recipe === "string" ? recipeOf(recipe) : recipe;

/** The most crafts of a recipe the inventory and the queue's future outputs can cover. */
export function maxCraftable(
  p: { inv: readonly Slot[]; craft: readonly CraftGroup[] },
  recipe: Recipe | string,
): number {
  const r = asRecipe(recipe);
  if (!r || r.inputs.length === 0) return 0;
  let most = Number.POSITIVE_INFINITY;
  for (const input of r.inputs) {
    const have = countItem(p.inv, input.item) + supply(p.craft, input.item);
    most = Math.min(most, Math.floor(have / input.n));
  }
  return Math.max(0, most);
}

/** One input of a recipe against what you have: for one craft, `have` against `need`. */
export interface InputCount {
  item: ItemId;
  need: number;
  have: number;
  /** Fewer than one craft needs. */
  short: boolean;
}

/**
 * Per input of a recipe: what one craft needs and what you have, counted the way the queue counts
 * (`maxCraftable`): the inventory plus the output still due from earlier queue entries.
 */
export function inputCounts(
  p: { inv: readonly Slot[]; craft: readonly CraftGroup[] },
  recipe: Recipe | string,
): InputCount[] {
  const r = asRecipe(recipe);
  if (!r) return [];
  return r.inputs.map((input) => {
    const have = Math.max(0, countItem(p.inv, input.item) + supply(p.craft, input.item));
    return { item: input.item, need: input.n, have, short: have < input.n };
  });
}

/** Whether a tap would queue at least one craft: something to make it from, and a group for it. */
export function canQueue(
  p: Pick<PlayerState, "inv" | "craft" | "axe" | "pickaxe">,
  recipe: Recipe | string,
): boolean {
  const r = asRecipe(recipe);
  if (!r || maxCraftable(p, r) < 1) return false;
  if (isTool(r.output.item) && hasTool(p, r.output.item)) return false;
  return p.craft[p.craft.length - 1]?.recipe === r.id || p.craft.length < TUNING.craftQueueMax;
}
