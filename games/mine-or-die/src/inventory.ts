/** Inventory rules: 15 slots, stacks of at most 20 (d104, d105). Pure functions on `Slot[]`. */
import { type ItemId, type Slot, type Stack, stackSize } from "./items";
import { TUNING } from "./tuning";

export const emptyInventory = (): Slot[] =>
  Array.from({ length: TUNING.inventorySlots }, () => null);

export const cloneInventory = (inv: readonly Slot[]): Slot[] =>
  inv.map((s) => (s ? { ...s } : null));

/**
 * Adds up to `n` of an item: the first slot with the same item and room, then the first empty
 * slot. Returns what did not fit.
 */
export function addItem(inv: Slot[], item: ItemId, n: number): number {
  const size = stackSize(item);
  let left = n;
  while (left > 0) {
    let target = inv.findIndex((s) => s !== null && s.item === item && s.n < size);
    if (target < 0) target = inv.indexOf(null);
    if (target < 0) break;
    const slot = inv[target] ?? null;
    const have = slot ? slot.n : 0;
    const put = Math.min(left, size - have);
    inv[target] = { item, n: have + put };
    left -= put;
  }
  return left;
}

/** True when every stack fits, added one after the other. Changes nothing. */
export function canTake(inv: readonly Slot[], stacks: readonly Stack[]): boolean {
  const copy = cloneInventory(inv);
  return stacks.every((s) => addItem(copy, s.item, s.n) === 0);
}

export function countItem(inv: readonly Slot[], item: ItemId): number {
  let total = 0;
  for (const s of inv) if (s && s.item === item) total += s.n;
  return total;
}

/** Takes `n` of an item, from the last slots first. The caller has checked `countItem`. */
export function removeItem(inv: Slot[], item: ItemId, n: number): void {
  let left = n;
  for (let i = inv.length - 1; i >= 0 && left > 0; i--) {
    const s = inv[i];
    if (!s || s.item !== item) continue;
    const take = Math.min(left, s.n);
    left -= take;
    inv[i] = s.n === take ? null : { item, n: s.n - take };
  }
}

/**
 * Moves one slot onto another (d105): an empty target takes it, the same item merges up to the
 * stack size and the rest stays, another item swaps. Returns whether anything changed.
 */
export function moveSlot(inv: Slot[], from: number, to: number): boolean {
  const a = inv[from] ?? null;
  const b = inv[to] ?? null;
  if (!a || from === to) return false;
  if (!b) {
    inv[to] = a;
    inv[from] = null;
    return true;
  }
  if (a.item === b.item) {
    const size = stackSize(a.item);
    const put = Math.min(a.n, size - b.n);
    if (put <= 0) return false;
    inv[to] = { item: b.item, n: b.n + put };
    inv[from] = a.n === put ? null : { item: a.item, n: a.n - put };
    return true;
  }
  inv[to] = a;
  inv[from] = b;
  return true;
}
