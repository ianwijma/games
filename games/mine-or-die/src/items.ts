import { TUNING } from "./tuning";

/**
 * Every item. A building is carried as an item of its own name (d134): `mine`, `belt`, `chest`,
 * `splitter`, `arm`, `smelter`, `crafter-1` to `crafter-3` (the keys of `KINDS`).
 */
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
  "splitter",
  "arm",
  "copper-plate",
  "brick",
  "wire",
  "crate",
  "motor",
  "machine-kit",
  "smelter",
  "crafter-1",
  "crafter-2",
  "crafter-3",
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
