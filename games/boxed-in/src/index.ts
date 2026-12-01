/** Rules only for now; the Board and the game module are added by the client tasks. */
export { game } from "./game";
export { board } from "./rules/board";
export { type DropPath, type MapData, type Rect, type Town, testMap } from "./rules/map";
export { parseAction, parseControls } from "./rules/parse";
export type {
  Action,
  Config,
  Controls,
  DropAction,
  Event,
  HopOffAction,
  Inventory,
  ItemId,
  LootEntry,
  MapId,
  MeleeAction,
  PickUpAction,
  Player,
  ReloadAction,
  Scratch,
  SlotId,
  Snapshot,
  State,
  SwapAction,
  UseAction,
} from "./rules/types";
export { GUN_IDS, ITEM_IDS, KIND, MELEE_IDS, NEUTRAL_CONTROLS, SLOT } from "./rules/types";
export { ARMOUR_REDUCTION, GUNS, MELEE, RULES } from "./rules/weapons";
export { LID_PHASES, LID_STAGES, lidAt } from "./rules/zone";
