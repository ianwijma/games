/**
 * From what the player pressed to the rules' `Action` (plan C3, C5): tap a card then a slot, tap a
 * slot, a desktop key. Pure functions of the player's kit and the loot list, so they are tested
 * without a browser. Returns null when the press would only be refused (no toast for a no-op).
 */
import {
  type Action,
  type Inventory,
  ITEM_IDS,
  isGunKind,
  KIND,
  type LootEntry,
  type SlotId,
} from "../rules/types";
import { RULES } from "../rules/weapons";
import type { CommandId } from "./bindings";

/** What a player holds. A `Player` fits. */
export type Kit = Pick<Inventory, "guns" | "slot" | "melee" | "bag" | "heals">;

/** A card lying on the ground. */
export interface Card {
  id: number;
  kind: number;
}

/** A card the player has flipped to look at; `since` is the local ms (frame clock) it was flipped. */
export interface Selected extends Card {
  since: number;
}

/** A flipped card is dropped after this long without a second press. */
export const CARD_IDLE_MS = 4000;

/** "pea-pistol" becomes "Pea Pistol". */
export function itemName(kind: number): string {
  const id = ITEM_IDS[kind];
  if (!id) return "Card";
  return id
    .split("-")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

export const GUN_SLOTS: readonly SlotId[] = [0, 1];
export const MELEE_SLOT: SlotId = 2;
export const HEAL_SLOT: SlotId = 3;

export function cardOf(l: LootEntry): Card {
  return { id: l[0], kind: l[1] };
}

/** Kinds that need a slot of their own. Ammo, bandages, armour and the bag are taken without choosing one. */
export function needsSlot(kind: number): boolean {
  return isGunKind(kind) || kind === KIND.rulebook;
}

/** The slots a card can go into. */
export function slotsAccepting(kind: number, _kit: Kit): SlotId[] {
  if (isGunKind(kind)) return [...GUN_SLOTS];
  if (kind === KIND.rulebook) return [MELEE_SLOT];
  return [];
}

/** Tapping the card itself: an action at once for cards without a slot choice, else null (select it). */
export function tapCard(card: Card): Action | null {
  if (needsSlot(card.kind)) return null;
  return { type: "pickUp", loot: card.id, slot: 0 };
}

export type CardPress = { type: "select" } | { type: "take"; slot: SlotId } | { type: "deselect" };

/**
 * One press on a card on the ground (a tap, a click or the pick-up key). Cards that need a slot are
 * looked at first (select = flip it), and taken by a second press on the same card within
 * `CARD_IDLE_MS`, into `autoSlot`. Cards without a slot choice are taken at once. No card under the
 * press: deselect.
 */
export function cardPress(
  selected: Selected | null,
  card: Card | null,
  kit: Kit,
  now: number,
): CardPress {
  if (!card) return { type: "deselect" };
  if (!needsSlot(card.kind)) return { type: "take", slot: 0 };
  if (selected && selected.id === card.id && now - selected.since <= CARD_IDLE_MS) {
    return { type: "take", slot: autoSlot(card.kind, kit) };
  }
  return { type: "select" };
}

/** Where a selected card goes, in the slots' own names. Null for cards that need no slot. */
export function slotHint(kind: number, kit: Kit, touch = false): string | null {
  if (isGunKind(kind)) {
    const inHand = kit.guns[kit.slot];
    if (kit.guns[0] !== null && kit.guns[1] !== null && inHand) {
      return `${touch ? "Tap" : "Click"} again to swap for your ${itemName(inHand[0])}`;
    }
    return "Guns go in Gun 1 or Gun 2";
  }
  if (kind === KIND.rulebook) return "The rulebook goes in Melee";
  return null;
}

/** Refusals that are the player's mistake of timing or place; every other refusal is a hint. */
const ERROR_REFUSALS = new Set([
  "That card is gone",
  "Too far away",
  "You are out",
  "Hop off first",
]);

const REFUSAL_FALLBACK: Record<Action["type"], string> = {
  reload: "Nothing to reload",
  melee: "Cannot swing now",
  pickUp: "Cannot take that card",
  swap: "Cannot switch guns now",
  use: "Cannot use a bandage now",
  drop: "Nothing to drop",
  hopOff: "Cannot hop off yet",
  bet: "Cannot back that bot",
  cheat: "Cheat refused",
};

/** The line shown for a refused action, and whether it is a hint (neutral) or an error (red). */
export function refusalText(
  action: Action,
  message: string | undefined,
): { text: string; hint: boolean } {
  const text = message && message.length > 0 ? message : REFUSAL_FALLBACK[action.type];
  return { text, hint: !(message && ERROR_REFUSALS.has(message)) };
}

/** "7th", "22nd": the place a knocked-out player finished in. */
export function ordinal(n: number): string {
  const r = n % 100;
  if (r >= 11 && r <= 13) return `${n}th`;
  return `${n}${["th", "st", "nd", "rd"][n % 10 > 3 ? 0 : n % 10] ?? "th"}`;
}

/** The slip shown for a few seconds when you are knocked out. */
export function koSlipText(place: number, players: number): string {
  return `Knocked out · ${ordinal(place)} of ${players}`;
}

/** What a slot holds, for drop and use. */
export function slotHolds(slot: SlotId, kit: Kit): boolean {
  if (slot <= 1) return kit.guns[slot as 0 | 1] !== null;
  if (slot === MELEE_SLOT) return kit.melee === KIND.rulebook;
  return kit.heals > 0;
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
  // Always sent, even at full health or without bandages: the rules answer with a toast.
  if (slot === HEAL_SLOT) return { type: "use" };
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
  // Bandages, ammo, armour and the bag ignore the slot.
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
export function commandAction(
  id: CommandId,
  kit: Kit,
  nearest: Card | null,
  selected: Card | null = null,
): Action | null {
  // With a gun card flipped, the gun keys name the slot it goes into.
  if (selected && (id === "selectGun0" || id === "selectGun1")) {
    const into = tapSlot(id === "selectGun0" ? 0 : 1, selected, kit);
    if (into) return into;
  }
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
    case "heal":
      return tapSlot(HEAL_SLOT, null, kit);
    case "dropActive":
      return dropSlotAction(kit.slot, kit);
  }
}
