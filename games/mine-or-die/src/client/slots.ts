/**
 * What the inventory UI does with a tap, as plain functions (spec 1A, "Hotbar taps", d155).
 *
 * Sheet closed: a hotbar tap makes the slot the held item, a second tap lets go. Holding is local
 * to the device and sends nothing. Sheet open: tap an item to highlight it, then tap a slot to move
 * it there (`move`, d105); tapping the highlighted item again cancels. Closing the sheet keeps the
 * held slot.
 */
import { countItem } from "../inventory";
import type { ItemId, Slot } from "../items";
import { RECIPE_LIST, type Recipe } from "../recipes";
import { TUNING } from "../tuning";
import type { Action } from "../types";

export const HOTBAR = TUNING.hotbarSlots;
export const SLOTS = TUNING.inventorySlots;

export type SheetTab = "items" | "craft";

export interface UiState {
  open: boolean;
  tab: SheetTab;
  /** The hotbar slot held in the hand, or null. */
  held: number | null;
  /** The slot highlighted as the source of a move while the sheet is open, or null. */
  picked: number | null;
}

export const INITIAL_UI: UiState = { open: false, tab: "items", held: null, picked: null };

export interface TapResult {
  ui: UiState;
  /** An action to send, when the tap completed a move. */
  send?: Action;
}

export function setOpen(ui: UiState, open: boolean): UiState {
  // A highlight belongs to the open sheet; the held slot stays.
  return { ...ui, open, picked: open ? ui.picked : null };
}

export const setTab = (ui: UiState, tab: SheetTab): UiState => ({ ...ui, tab, picked: null });

/** A tap on a slot (the hotbar's are 0 to 4, the sheet's 5 to 14), or the matching key. */
export function slotTap(ui: UiState, slot: number, inv: readonly Slot[]): TapResult {
  if (slot < 0 || slot >= SLOTS) return { ui };
  if (!ui.open) {
    if (slot >= HOTBAR) return { ui };
    if (ui.held === slot) return { ui: { ...ui, held: null } };
    return inv[slot] ? { ui: { ...ui, held: slot } } : { ui };
  }
  if (ui.picked === null) return inv[slot] ? { ui: { ...ui, picked: slot } } : { ui };
  if (ui.picked === slot) return { ui: { ...ui, picked: null } };
  const from = ui.picked;
  const next = { ...ui, picked: null };
  if (!inv[from]) return { ui: next };
  return { ui: next, send: { type: "move", from, to: slot } };
}

/** Escape: let go of the held item (nothing is sent). */
export const letGo = (ui: UiState): UiState => (ui.held === null ? ui : { ...ui, held: null });

/**
 * An item dragged from one slot onto another: the same `move` as tap-then-tap (merge the same
 * items, swap different ones). Dropping on its own slot, on an empty source or outside is nothing.
 */
export function slotDrop(
  ui: UiState,
  from: number,
  to: number | null,
  inv: readonly Slot[],
): TapResult {
  const next = ui.picked === null ? ui : { ...ui, picked: null };
  if (to === null || from === to || !inv[from]) return { ui: next };
  if (from < 0 || from >= SLOTS || to < 0 || to >= SLOTS) return { ui: next };
  return { ui: next, send: { type: "move", from, to } };
}

/**
 * Holding is per slot (d155): the held index stays whatever a move, merge or swap puts in the slot,
 * even nothing. Only the highlight of a move's source is let go when its slot has been emptied.
 */
export function reconcile(ui: UiState, inv: readonly Slot[]): UiState {
  const picked = ui.picked !== null && inv[ui.picked] ? ui.picked : null;
  return picked === ui.picked ? ui : { ...ui, picked };
}

/** The recipes the crafting view lists: only what can be made from the inventory as it is. */
export function makeable(inv: readonly Slot[]): Recipe[] {
  return RECIPE_LIST.filter((r) => r.inputs.every((i) => countItem(inv, i.item) >= i.n));
}

export const ITEM_NAMES: Record<ItemId, string> = {
  "iron-ore": "Iron ore",
  "copper-ore": "Copper ore",
  coal: "Coal",
  stone: "Stone",
  wood: "Wood",
  sapling: "Sapling",
  plank: "Plank",
  "iron-plate": "Iron plate",
  gear: "Gear",
  belt: "Belt",
  mine: "Mine",
  chest: "Chest",
  splitter: "Splitter",
  arm: "Arm",
  "copper-plate": "Copper plate",
  brick: "Brick",
  wire: "Wire",
  crate: "Crate",
  motor: "Motor",
  "machine-kit": "Machine kit",
  smelter: "Smelter",
  "crafter-1": "Crafter I",
  "crafter-2": "Crafter II",
  "crafter-3": "Crafter III",
};

/** What a recipe is called in the list: what it makes. */
export const recipeName = (r: Recipe): string => ITEM_NAMES[r.output.item];

export const secondsText = (s: number): string => `${Number.isInteger(s) ? s : s.toFixed(1)} s`;

/** How long the name label stays after a tap on an item. */
export const TIP_MS = 1500;

/** The name label shown after a tap on an item: the name and the count, or null for an empty slot. */
export const tipText = (slot: Slot): string | null =>
  slot ? `${ITEM_NAMES[slot.item]} ×${slot.n}` : null;

/** The accessible label of a slot. */
export const slotLabel = (slot: Slot): string =>
  slot ? `${ITEM_NAMES[slot.item]}, ${slot.n}` : "Empty slot";
