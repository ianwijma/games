/**
 * From what the player pressed to the rules' `Action` (plan C3, C5): tap a card then a slot, tap a
 * slot, a desktop key. Pure functions of the player's kit and the loot list, so they are tested
 * without a browser. Returns null when the press would only be refused (no toast for a no-op).
 */
import {
  type Action,
  type Inventory,
  isGunKind,
  KIND,
  type LootEntry,
  type SlotId,
} from "../rules/types";
import { RULES } from "../rules/weapons";
import type { CommandId } from "./bindings";

/** What a player holds. A `Player` fits. */
export type Kit = Pick<Inventory, "guns" | "slot" | "melee" | "bag" | "items">;

/** A card lying on the ground. */
export interface Card {
  id: number;
  kind: number;
}

export const GUN_SLOTS: readonly SlotId[] = [0, 1];
export const MELEE_SLOT: SlotId = 2;
export const BAG_FIRST: SlotId = 3;
export const BAG_SLOT_IDS: readonly SlotId[] = [3, 4, 5, 6];

export function cardOf(l: LootEntry): Card {
  return { id: l[0], kind: l[1] };
}

/** Kinds that need a slot of their own. Ammo, armour and the bag are taken without choosing one. */
export function needsSlot(kind: number): boolean {
  return isGunKind(kind) || kind === KIND.rulebook || kind === KIND.bandage;
}

/** The slots a card can go into. */
export function slotsAccepting(kind: number, kit: Kit): SlotId[] {
  if (isGunKind(kind)) return [...GUN_SLOTS];
  if (kind === KIND.rulebook) return [MELEE_SLOT];
  if (kind === KIND.bandage) return kit.bag ? [...BAG_SLOT_IDS] : [];
  return [];
}

/** Tapping the card itself: an action at once for cards without a slot choice, else null (select it). */
export function tapCard(card: Card): Action | null {
  if (needsSlot(card.kind)) return null;
  return { type: "pickUp", loot: card.id, slot: 0 };
}

/** What a slot holds, for drop and use. */
export function slotHolds(slot: SlotId, kit: Kit): boolean {
  if (slot <= 1) return kit.guns[slot as 0 | 1] !== null;
  if (slot === MELEE_SLOT) return kit.melee === KIND.rulebook;
  return kit.bag && (kit.items[slot - BAG_FIRST] ?? null) !== null;
}

/** Tapping a slot, with a card selected or not. */
export function tapSlot(slot: SlotId, selected: Card | null, kit: Kit): Action | null {
  if (selected) {
    return slotsAccepting(selected.kind, kit).includes(slot)
      ? { type: "pickUp", loot: selected.id, slot }
      : null;
  }
  if (slot <= 1) {
    return kit.guns[slot as 0 | 1] !== null && kit.slot !== slot
      ? { type: "swap", a: slot, b: slot }
      : null;
  }
  if (slot >= BAG_FIRST && slotHolds(slot, kit)) return { type: "use", slot: slot - BAG_FIRST };
  return null;
}

/** Holding a slot, then "Drop". */
export function dropSlotAction(slot: SlotId, kit: Kit): Action | null {
  return slotHolds(slot, kit) ? { type: "drop", slot } : null;
}

/** The slot a pick-up key uses: the first empty fitting slot, else the one in hand. */
export function autoSlot(kind: number, kit: Kit): SlotId {
  if (isGunKind(kind)) {
    const empty = GUN_SLOTS.find((s) => kit.guns[s as 0 | 1] === null);
    return empty ?? kit.slot;
  }
  if (kind === KIND.rulebook) return MELEE_SLOT;
  if (kind === KIND.bandage) {
    const i = kit.items.indexOf(null);
    return (i >= 0 ? BAG_FIRST + i : BAG_FIRST) as SlotId;
  }
  return 0;
}

/** The nearest card within reach of (x, y), or null. */
export function nearestInReach(
  loot: readonly LootEntry[],
  x: number,
  y: number,
  reach: number = RULES.pickupReach,
): Card | null {
  let best: Card | null = null;
  let bestD = reach;
  for (const l of loot) {
    const d = Math.hypot(l[2] - x, l[3] - y);
    if (d <= bestD) {
      bestD = d;
      best = cardOf(l);
    }
  }
  return best;
}

/** What a desktop command does for this kit, given the card nearest the player. */
export function commandAction(id: CommandId, kit: Kit, nearest: Card | null): Action | null {
  switch (id) {
    case "reload":
      return { type: "reload" };
    case "melee":
      return { type: "melee" };
    case "hopOff":
      return { type: "hopOff" };
    case "pickUpNearest":
      return nearest
        ? { type: "pickUp", loot: nearest.id, slot: autoSlot(nearest.kind, kit) }
        : null;
    case "selectGun0":
      return tapSlot(0, null, kit);
    case "selectGun1":
      return tapSlot(1, null, kit);
    case "swapGuns":
      return kit.guns[0] !== null && kit.guns[1] !== null ? { type: "swap", a: 0, b: 1 } : null;
    case "use0":
    case "use1":
    case "use2":
    case "use3":
      return tapSlot((BAG_FIRST + Number(id.slice(3))) as SlotId, null, kit);
    case "dropActive":
      return dropSlotAction(kit.slot, kit);
  }
}
