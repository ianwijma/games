/**
 * What the inventory UI does with a tap, as plain functions (spec 1A, "Hotbar taps", d155).
 *
 * Sheet closed: a hotbar tap makes the slot the held item, a second tap lets go. Holding is local
 * to the device and sends nothing. Sheet open: tap an item to highlight it, then tap a slot to move
 * it there (`move`, d105); tapping the highlighted item again cancels. Closing the sheet keeps the
 * held slot.
 *
 * The machine panel (spec 3A) is the sheet's other face: the same picked item and the same drags, with
 * the machine's slots as more places. Every place on screen is one number: 0 to 14 an inventory slot,
 * `MACHINE_BASE` plus the machine's own slot number a slot of the machine. A tap on an item and then
 * on a machine slot puts it in (`machinePut`); a tap on a machine slot with nothing picked takes what
 * is there (`machineTake`).
 */
import { countItem } from "../inventory";
import { type ItemId, type Slot, stackSize } from "../items";
import { accepts, SLOT_OUT, slotCount, slotItem } from "../machine";
import { RECIPE_LIST, type Recipe } from "../recipes";
import { TUNING } from "../tuning";
import type { Action, BuildingKind, MachineState } from "../types";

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
  // A highlight belongs to the open sheet; the held slot stays. A sheet that opens always shows the
  // items, never the tab used last (d320).
  const tab = open && !ui.open ? "items" : ui.tab;
  return { ...ui, open, tab, picked: open ? ui.picked : null };
}

export const setTab = (ui: UiState, tab: SheetTab): UiState => ({ ...ui, tab, picked: null });

/** The first number of a machine's slots: past the inventory's, so one number names any place on screen. */
export const MACHINE_BASE = 100;

/** The place number of a machine's own slot (0 to 2 inputs, 3 fuel, 4 output). */
export const machinePlace = (slot: number): number => MACHINE_BASE + slot;

/** The machine's own slot number of a place, or null when the place is an inventory slot. */
export const machineSlotOf = (place: number): number | null =>
  place >= MACHINE_BASE && place <= MACHINE_BASE + SLOT_OUT ? place - MACHINE_BASE : null;

/**
 * The building the panel shows: where it stands, what it is and what its slots hold now. A smelter
 * or crafter has its `state`, a chest or a mine its `store`.
 */
export interface MachineView {
  x: number;
  y: number;
  kind: BuildingKind;
  state?: MachineState;
  store?: readonly Slot[];
}

/** True when the building's slot holds something to take. */
const hasContent = (m: MachineView, slot: number): boolean =>
  m.state
    ? slotItem(m, m.state, slot) !== null && slotCount(m.state, slot) > 0
    : Boolean(m.store?.[slot]);

/** Whether the building's slot takes any of this stack. A chest swaps another item; a mine takes nothing. */
function takes(m: MachineView, slot: number, have: NonNullable<Slot>): boolean {
  if (m.state) return accepts(m, m.state, slot, have.item) > 0;
  if (m.kind === "mine" || !m.store || slot >= m.store.length) return false;
  const there = m.store[slot];
  return !there || there.item !== have.item || there.n < stackSize(have.item);
}

/** The `machinePut` of the stack in inventory slot `from` into the building's slot `slot`, or null when it refuses it. */
function putOf(
  m: MachineView,
  from: number,
  slot: number,
  inv: readonly Slot[],
): Extract<Action, { type: "machinePut" }> | null {
  const have = inv[from];
  if (!have || !takes(m, slot, have)) return null;
  return { type: "machinePut", x: m.x, y: m.y, from, item: have.item, slot };
}

/**
 * True for a machine slot that does not take the picked item: the panel mutes it. Nothing is muted
 * with nothing picked, and a slot is never muted for an item it takes.
 */
export function isMuted(
  ui: UiState,
  place: number,
  inv: readonly Slot[],
  machine: MachineView | null,
): boolean {
  const slot = machineSlotOf(place);
  const have = ui.open && ui.picked !== null ? inv[ui.picked] : null;
  if (slot === null || !machine || !have) return false;
  return !takes(machine, slot, have);
}

/**
 * A tap on a slot (the hotbar's are 0 to 4, the sheet's 5 to 14, a machine's `machinePlace`), or the
 * matching key. `machine` is the open panel's machine, or null with none.
 */
export function slotTap(
  ui: UiState,
  slot: number,
  inv: readonly Slot[],
  machine: MachineView | null = null,
): TapResult {
  const into = machineSlotOf(slot);
  if (into !== null) {
    if (!ui.open || !machine) return { ui };
    if (ui.picked === null) {
      const take = { type: "machineTake", x: machine.x, y: machine.y, slot: into } as const;
      return hasContent(machine, into) ? { ui, send: take } : { ui };
    }
    // A slot that refuses the item changes nothing: the item stays picked for another slot.
    if (!inv[ui.picked]) return { ui: { ...ui, picked: null } };
    const put = putOf(machine, ui.picked, into, inv);
    return put ? { ui: { ...ui, picked: null }, send: put } : { ui };
  }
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
 * With a machine open an item dropped on one of its slots is put there, and a machine slot dropped on
 * an inventory slot is taken; a drop between two machine slots, or on a slot that refuses, is nothing.
 */
export function slotDrop(
  ui: UiState,
  from: number,
  to: number | null,
  inv: readonly Slot[],
  machine: MachineView | null = null,
): TapResult {
  const next = ui.picked === null ? ui : { ...ui, picked: null };
  if (to === null || from === to) return { ui: next };
  const out = machineSlotOf(from);
  const into = machineSlotOf(to);
  if (out !== null || into !== null) {
    if (!machine || (out !== null && into !== null)) return { ui: next };
    if (out !== null) {
      if (to < 0 || to >= SLOTS || !hasContent(machine, out)) return { ui: next };
      return { ui: next, send: { type: "machineTake", x: machine.x, y: machine.y, slot: out } };
    }
    const put = into === null ? null : putOf(machine, from, into, inv);
    return put ? { ui: next, send: put } : { ui: next };
  }
  if (!inv[from]) return { ui: next };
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
  axe: "Axe",
  pickaxe: "Pickaxe",
};

/** What a recipe is called in the list: what it makes. */
export const recipeName = (r: Recipe): string => ITEM_NAMES[r.output.item];

export const secondsText = (s: number): string => `${Number.isInteger(s) ? s : s.toFixed(1)} s`;

/** How long the name label stays after a tap on an item. */
export const TIP_MS = 1500;

/** A label with a second line (a tool, a sapling) has more to read: it stays longer. */
export const TIP_HINT_MS = 2800;

/** The name label shown after a tap on an item: the name and the count, or null for an empty slot.
 * A tool is always one to a slot, so its "×1" says nothing and is left out. */
export const tipText = (slot: Slot): string | null => {
  if (!slot) return null;
  return stackSize(slot.item) === 1 ? ITEM_NAMES[slot.item] : `${ITEM_NAMES[slot.item]} ×${slot.n}`;
};

/**
 * The extra line under the name of an item that does something when held: a tool or a sapling.
 * With the sheet open a tap on the world does not plant (a tap on a slot picks it up to move), so
 * the sapling's line says what to do instead of promising what does not work.
 */
export const tipHint = (slot: Slot, sheetOpen = false, index = 0): string | null => {
  switch (slot?.item) {
    case "axe":
      return `Chops ${TUNING.toolSpeed}x faster`;
    case "pickaxe":
      return `Mines ${TUNING.toolSpeed}x faster`;
    case "sapling":
      if (!sheetOpen) return "Tap the ground to plant";
      return index < HOTBAR
        ? "Close the bag, then tap the ground"
        : "Move it to the hotbar to plant";
    default:
      return null;
  }
};

/** How long the label of this slot stays: longer when it has the extra line. */
export const tipMs = (slot: Slot): number => (tipHint(slot) ? TIP_HINT_MS : TIP_MS);

/** The accessible label of a slot. */
export const slotLabel = (slot: Slot): string =>
  slot ? `${ITEM_NAMES[slot.item]}, ${slot.n}` : "Empty slot";
