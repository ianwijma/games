/**
 * Which buildings open a panel, and moving items by hand in and out of the ones that only store them
 * (d324 to d327): a chest's stacks both ways, the ore a mine holds out. Smelters and crafters have
 * their own slot rules (`machine.ts`); the actions are the same ones. Pure and deterministic.
 */
import { GameError } from "@games/game";
import { addItem } from "./inventory";
import { type ItemId, type Slot, stackSize } from "./items";
import { KINDS } from "./kinds";
import { M } from "./messages";
import type { Building, BuildingKind } from "./types";
import { isTool, type Taker } from "./upgrades";
import { locate, type WorldView } from "./world";

/** A tap opens this kind's panel: a smelter or crafter, a chest or a mine. */
export function opens(kind: BuildingKind): boolean {
  const { works, holds } = KINDS[kind];
  return works !== undefined || holds === "chest" || holds === "mine";
}

/** A chest's slots, or a mine's held ore as one slot; null for any other building. Copies. */
export function storedSlots(world: WorldView, b: Building): Slot[] | null {
  const { key, index } = locate(b.x, b.y);
  const delta = world.chunks[key];
  if (b.kind === "chest") {
    return delta?.chest?.[index]?.map((s) => (s ? { ...s } : null)) ?? null;
  }
  if (b.kind === "mine") {
    const mine = delta?.mine?.[index];
    return mine ? [mine.held ? { item: mine.held, n: 1 } : null] : null;
  }
  return null;
}

/**
 * Puts inventory slot `from`, which must hold `item`, on a chest's slot, as a move in the inventory
 * does (d105): an empty slot takes the stack, the same item merges up to the stack size and the rest
 * stays, another item swaps. A mine takes nothing. A tool that a swap would hand over becomes the
 * taker's upgrade, or the swap is refused (d347).
 */
export function storePut(
  world: WorldView,
  b: Building,
  inv: Slot[],
  a: { from: number; item: ItemId; slot: number },
  taker: Taker,
): void {
  if (b.kind === "mine") throw new GameError(M.takeOnly);
  const { key, index } = locate(b.x, b.y);
  const slots = world.chunks[key]?.chest?.[index];
  if (!slots || a.slot >= slots.length) throw new GameError(M.notASlot);
  const have = inv[a.from];
  if (!have) throw new GameError(M.nothingInSlot);
  if (have.item !== a.item) throw new GameError(M.slotChanged);
  const there = slots[a.slot] ?? null;
  if (!there || there.item !== have.item) {
    if (there && isTool(there.item)) {
      if (taker.has(there.item)) throw new GameError(M.haveTool);
      taker.take(there.item);
      slots[a.slot] = have;
      inv[a.from] = null;
      return;
    }
    slots[a.slot] = have;
    inv[a.from] = there;
    return;
  }
  const moved = Math.min(have.n, stackSize(have.item) - there.n);
  if (moved <= 0) throw new GameError(M.slotFull);
  slots[a.slot] = { item: there.item, n: there.n + moved };
  inv[a.from] = have.n > moved ? { item: have.item, n: have.n - moved } : null;
}

/** Moves what fits of a chest's slot, or the ore a mine holds, into the inventory. A tool is taken as
 * an upgrade, which needs no room. */
export function storeTake(
  world: WorldView,
  b: Building,
  inv: Slot[],
  slot: number,
  taker: Taker,
): void {
  const { key, index } = locate(b.x, b.y);
  const delta = world.chunks[key];
  if (b.kind === "mine") {
    const mine = delta?.mine?.[index];
    if (slot !== 0 || !mine?.held) throw new GameError(M.nothingToTake);
    if (addItem(inv, mine.held, 1) > 0) throw new GameError(M.inventoryFull);
    mine.held = null;
    return;
  }
  const slots = delta?.chest?.[index];
  const there = slots?.[slot];
  if (!slots || !there) throw new GameError(M.nothingToTake);
  if (isTool(there.item)) {
    if (taker.has(there.item)) throw new GameError(M.haveTool);
    taker.take(there.item);
    slots[slot] = null;
    return;
  }
  const left = addItem(inv, there.item, there.n);
  if (left === there.n) throw new GameError(M.inventoryFull);
  slots[slot] = left > 0 ? { item: there.item, n: left } : null;
}
