import { TUNING } from "./tuning";

/** Every item of step 1 (step 3 adds more). `mine` is a building carried as an item (d134). */
export const ITEM_IDS = [
  "iron-ore",
  "copper-ore",
  "coal",
  "stone",
  "wood",
  "sapling",
  "plank",
  "iron-plate",
  "gear",
  "belt",
  "mine",
  "chest",
] as const;

export type ItemId = (typeof ITEM_IDS)[number];

/** `n` is 1 to the stack size. */
export type Slot = { item: ItemId; n: number } | null;

export interface Stack {
  item: ItemId;
  n: number;
}

/** The ore of each kind, in the generator's kind order. */
export const ORE_ITEMS: readonly ItemId[] = ["iron-ore", "copper-ore", "coal", "stone"];

/** Items in one slot. Tools (step 3) will return 1 here. */
export function stackSize(_item: ItemId): number {
  return TUNING.stackSize;
}

export function isItem(v: unknown): v is ItemId {
  return typeof v === "string" && (ITEM_IDS as readonly string[]).includes(v);
}
