/**
 * What things are worth at today's pit prices, for the item label and the crafting list. Whole
 * numbers on the x100 scale (d148); an item without a price is worth nothing to the pit (d156).
 */
import type { ItemId, Slot } from "../items";
import type { Recipe } from "../recipes";
import type { State } from "../types";

type Prices = State["prices"];

/** The pit price of one item today, or 0. */
export const unitPrice = (prices: Prices, item: ItemId): number => {
  const p = (prices as Record<string, number | undefined>)[item];
  return p !== undefined && p > 0 ? p : 0;
};

/**
 * The pit price of ONE output item of a recipe (never the batch total, no gain figure), or null
 * when it has no pit value (belt, mine, chest).
 */
export function recipeWorth(recipe: Recipe, prices: Prices): number | null {
  const value = unitPrice(prices, recipe.output.item);
  return value > 0 ? value : null;
}

/** The unit price of a slot's item for the item label, or null for an item without a price. */
export function slotWorth(slot: Slot, prices: Prices): { unit: number } | null {
  if (!slot) return null;
  const unit = unitPrice(prices, slot.item);
  return unit > 0 ? { unit } : null;
}
