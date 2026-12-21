/**
 * What things are worth at today's pit prices, for the item label and the crafting list. Whole
 * numbers on the x100 scale (d148); an item without a price is worth nothing to the pit (d156).
 */
import type { ItemId, Slot } from "../items";
import type { Recipe } from "../recipes";
import type { State } from "../types";
import { formatMoney } from "./format";

type Prices = State["prices"];

/** The pit price of one item today, or 0. */
export const unitPrice = (prices: Prices, item: ItemId): number => {
  const p = (prices as Record<string, number | undefined>)[item];
  return p !== undefined && p > 0 ? p : 0;
};

/** A signed amount: "+$200", "-$100" (a minus sign), "+$0". */
export const formatGain = (n: number): string =>
  n < 0 ? `−${formatMoney(-n)}` : `+${formatMoney(n)}`;

export interface RecipeWorth {
  /** What one craft's output sells for. */
  value: number;
  /** The output's value minus the pit value of the inputs. */
  gain: number;
}

/** A recipe's worth, or null when its output has no pit value (belt, mine, chest). */
export function recipeWorth(recipe: Recipe, prices: Prices): RecipeWorth | null {
  const value = unitPrice(prices, recipe.output.item) * recipe.output.n;
  if (value <= 0) return null;
  const cost = recipe.inputs.reduce((sum, i) => sum + unitPrice(prices, i.item) * i.n, 0);
  return { value, gain: value - cost };
}

/** The price and stack total of a slot for the item label, or null for an item without a price. */
export function slotWorth(slot: Slot, prices: Prices): { unit: number; total: number } | null {
  if (!slot) return null;
  const unit = unitPrice(prices, slot.item);
  return unit > 0 ? { unit, total: unit * slot.n } : null;
}
