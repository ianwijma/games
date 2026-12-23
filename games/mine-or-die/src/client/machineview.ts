/**
 * What the machine panel shows, as plain functions (spec 3A, "Screens"): the slots of a machine with
 * their items and counts, the status in words, the progress of the craft and the seconds a coal has
 * left. Read from the streamed `MachineSlots`; nothing here changes anything.
 */
import { isStore, type MachineSlots, type OpenedSlots } from "../area/wire";
import type { ItemId } from "../items";
import { KINDS } from "../kinds";
import { MUCH_COAL, MUCH_ORE, MUCH_STONE } from "../labels";
import { craftTicks, SLOT_FUEL, SLOT_OUT } from "../machine";
import { type Recipe, recipeOf } from "../recipes";
import { TICK_RATE } from "../tuning";
import type { BuildingKind, MachineState } from "../types";
import { ITEM_NAMES, type MachineView, secondsText } from "./slots";

/** The slots as the rules number them (`machine.ts`) become `MachineState` for `accepts` and `slotItem`. */
export function stateOf(s: MachineSlots): MachineState {
  const m: MachineState = { in: [...s.in], out: s.out, t: s.t };
  if (s.r !== null) m.r = s.r;
  if (s.f > 0) m.f = s.f;
  if (s.b > 0) m.b = s.b;
  return m;
}

/** The opened building as the tap and drag rules see it. */
export const viewOf = (x: number, y: number, kind: BuildingKind, s: OpenedSlots): MachineView => ({
  x,
  y,
  kind,
  ...(isStore(s) ? { store: s.c } : { state: stateOf(s) }),
});

export const recipeOfSlots = (s: MachineSlots): Recipe | undefined =>
  s.r === null ? undefined : recipeOf(s.r);

/** A machine's name: the item it is carried as. */
export const machineName = (kind: BuildingKind): string => ITEM_NAMES[kind as ItemId] ?? kind;

/** One slot of the panel's machine row. */
export interface PanelSlot {
  /** The machine's own number for it (`machine.ts`): 0 to 2 inputs, 3 fuel, 4 output. */
  slot: number;
  role: "in" | "fuel" | "out";
  /** The item it takes or holds; null when nothing can go there now (no recipe chosen). */
  item: ItemId | null;
  n: number;
  /** An input's count one craft takes. */
  need: number;
}

/**
 * The slots to draw: the inputs (the recipe's, or as many as the machine has before one is chosen),
 * the smelter's fuel slot, and the output. The fuel slot takes coal even with no recipe.
 */
export function panelSlots(kind: BuildingKind, s: MachineSlots): PanelSlot[] {
  const works = KINDS[kind].works;
  if (!works) return [];
  const recipe = recipeOfSlots(s);
  const count = recipe ? recipe.fed.length : works.inputs;
  const slots: PanelSlot[] = [];
  for (let i = 0; i < count; i++) {
    const fed = recipe?.fed[i];
    slots.push({
      slot: i,
      role: "in",
      item: fed?.item ?? null,
      n: s.in[i] ?? 0,
      need: fed?.n ?? 0,
    });
  }
  if (works.fuel) slots.push({ slot: SLOT_FUEL, role: "fuel", item: "coal", n: s.f, need: 0 });
  slots.push({ slot: SLOT_OUT, role: "out", item: recipe?.output.item ?? null, n: s.out, need: 0 });
  return slots;
}

/** The status in words: "Working", "Waiting for motor", "Output full", "No coal", "Pick a recipe". */
export function statusWords(s: MachineSlots): string {
  const recipe = recipeOfSlots(s);
  if (!recipe || s.st === "norecipe") return "Pick a recipe";
  if (s.st === "working") return "Working";
  if (s.st === "full") return "Output full";
  if (s.st === "nofuel") return "No coal";
  if (s.st === "muchcoal") return MUCH_COAL;
  if (s.st === "muchore") return MUCH_ORE;
  if (s.st === "muchstone") return MUCH_STONE;
  const missing = recipe.fed.find((f, i) => (s.in[i] ?? 0) < f.n);
  return missing ? `Waiting for ${ITEM_NAMES[missing.item].toLowerCase()}` : "Waiting";
}

/** A glyph for the status, so the words are not the only signal. */
export function statusMark(s: MachineSlots): string {
  if (s.st === "working") return "▶";
  if (s.st === "idle") return "…";
  if (s.st === "norecipe") return "?";
  return "■";
}

/** Progress of the craft in hand: ticks done, ticks it takes, and both as the panel's words. */
export function progressOf(
  kind: BuildingKind,
  s: MachineSlots,
): { done: number; total: number; text: string } | null {
  const works = KINDS[kind].works;
  const recipe = recipeOfSlots(s);
  if (!works || !recipe) return null;
  const total = craftTicks(recipe, works.speed);
  const done = Math.min(s.t, total);
  const elapsed = done === 0 ? "0" : (done / TICK_RATE).toFixed(1);
  return {
    done,
    total,
    text: `${elapsed} / ${secondsText(Math.round((total / TICK_RATE) * 10) / 10)}`,
  };
}

/** Whole seconds left in the burning coal, or 0 when none burns. */
export const burnSeconds = (s: MachineSlots): number => Math.ceil(s.b / TICK_RATE);
