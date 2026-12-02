/**
 * Every named type of Boxed In's rules (plan S1): ids, controls, actions, state, events, snapshot.
 * Units: 1 world unit = 1 token width (a token has radius 0.5). Angles are radians, 0 = +x,
 * y grows downwards. Everything here is plain JSON.
 */
import type { PlayerId } from "@games/game";
import { TICK_RATE } from "@games/realtime";
import type { RoundRules } from "./config";

export { TICK_RATE };
/** Seconds per tick. */
export const DT = 1 / TICK_RATE;

// -- ids ---------------------------------------------------------------------

export const GUN_IDS = ["pea-pistol", "popper", "scatter", "dart-rifle", "longshot"] as const;
export const MELEE_IDS = ["flick", "rulebook"] as const;
export const ITEM_IDS = [
  ...GUN_IDS,
  ...MELEE_IDS,
  "ammo",
  "armour-1",
  "armour-2",
  "armour-3",
  "dice-bag",
  "bandage",
] as const;

export type GunId = (typeof GUN_IDS)[number];
export type MeleeId = (typeof MELEE_IDS)[number];
export type ItemId = (typeof ITEM_IDS)[number];

/**
 * Kind codes: the index into `ITEM_IDS`. State, loot and events store these numbers, not strings.
 * Guns are 0..4 (the same index into `GUNS`), melee 5..6.
 */
export const KIND = {
  flick: 5,
  rulebook: 6,
  ammo: 7,
  armour1: 8,
  armour2: 9,
  armour3: 10,
  diceBag: 11,
  bandage: 12,
} as const;

export function isGunKind(k: number): boolean {
  return k >= 0 && k < GUN_IDS.length;
}
export function isArmourKind(k: number): boolean {
  return k >= KIND.armour1 && k <= KIND.armour3;
}
export function kindOf(id: ItemId): number {
  return ITEM_IDS.indexOf(id);
}
export function idOf(kind: number): ItemId | null {
  return ITEM_IDS[kind] ?? null;
}
export function isItemId(raw: unknown): raw is ItemId {
  return typeof raw === "string" && (ITEM_IDS as readonly string[]).includes(raw);
}

// -- slots -------------------------------------------------------------------

/** 0 and 1: gun slots. 2: the melee slot. 3: the bandages. */
export type SlotId = 0 | 1 | 2 | 3;
export const SLOT = { gun0: 0, gun1: 1, melee: 2, heal: 3 } as const;

// -- commands (S1) -----------------------------------------------------------

/**
 * Held controls, sampled 30 times a second. `x`,`y` is the move vector (each -1..1, length at
 * most 1), `aim` the aim angle, `fire` the trigger. All zero is "nothing pressed" and keeps the
 * previous aim.
 */
export interface Controls {
  x: number;
  y: number;
  aim: number;
  fire: boolean;
}

export const NEUTRAL_CONTROLS: Controls = { x: 0, y: 0, aim: 0, fire: false };

export interface ReloadAction {
  type: "reload";
}
export interface MeleeAction {
  type: "melee";
}
/** Take a card from the ground (within reach) into `slot`; the old content goes to the ground there. */
export interface PickUpAction {
  type: "pickUp";
  loot: number;
  slot: SlotId;
}
/**
 * Two different gun slots: exchange them. The same gun slot twice: make it the active gun.
 */
export interface SwapAction {
  type: "swap";
  a: SlotId;
  b: SlotId;
}
/** Start healing with a bandage (takes `RULES.healTicks`; firing or swinging cancels it). */
export interface UseAction {
  type: "use";
}
export interface DropAction {
  type: "drop";
  slot: SlotId;
}
export interface HopOffAction {
  type: "hopOff";
}

export type Action =
  | ReloadAction
  | MeleeAction
  | PickUpAction
  | SwapAction
  | UseAction
  | DropAction
  | HopOffAction;

// -- map ---------------------------------------------------------------------

export type MapId = "test" | "board";

export type LidSetting = "off" | "slow" | "normal" | "fast";
export type DropInSetting = "glide" | "ground";
export type HealthSetting = 100 | 150 | 200;
export type DamageSetting = "low" | "normal" | "high";
export type StartSetting = "empty" | "armed";
export type LootSetting = "scarce" | "normal" | "plenty";
export type VisionSetting = "cone" | "full";
export type RadarSetting = "off" | "near" | "all";

/** The room settings. Everything but `map` may be missing (the default); see `rules/config.ts`. */
export interface Config {
  map: MapId;
  /** Speeds up the lid schedule (and its damage) by this factor. Default 1. For tests. */
  pace?: number;
  /** How fast the box lid closes, or "off" (it never closes). Default normal. */
  lid?: LidSetting;
  /** Glide in on a card (default) or start on the ground. */
  dropIn?: DropInSetting;
  /** Extra slow lid and 300 health for everyone, and coaching tips. Default off. */
  tutorial?: boolean;
  /** Starting (and maximum) health. Default 100. */
  health?: HealthSetting;
  /** Gun and melee damage factor: 0.7, 1 or 1.5. */
  damage?: DamageSetting;
  /** Bare hands (default) or the weakest gun with a spare magazine. */
  start?: StartSetting;
  /** Cards on the board at the start: x0.6, x1 or x1.6. */
  loot?: LootSetting;
  /** The visibility cone (default) or everything on screen. */
  vision?: VisionSetting;
  /** Other players on the minimap: none (default), nearby or everyone. */
  radar?: RadarSetting;
}

// -- state -------------------------------------------------------------------

/** `[kind, rounds in the magazine]`, or null for an empty slot. */
export type GunSlot = [kind: number, mag: number] | null;

/**
 * `[id, kind, x, y, extra?]`. `extra` is the magazine of a gun, or the rounds on an ammo card
 * (absent on an ammo card from the map: `RULES.ammoPerCard`). Oldest first.
 */
export type LootEntry = [id: number, kind: number, x: number, y: number, mag?: number];

/** `[originX, originY, angle, bornTick, gunKind, ownerSeat]`. Position is derived from age. */
export type BulletRec = [
  ox: number,
  oy: number,
  angle: number,
  born: number,
  gun: number,
  owner: number,
];

export interface Player {
  x: number;
  y: number;
  aim: number;
  hp: number;
  /** Armour tier 0..3. */
  armour: number;
  guns: [GunSlot, GunSlot];
  /** Active gun slot. */
  slot: 0 | 1;
  /** Kind code of the melee weapon (`KIND.flick` when bare-handed). */
  melee: number;
  /** The dice bag: raises the bandage limit. */
  bag: boolean;
  /** Bandages held. */
  heals: number;
  /** The one shared ammo reserve. */
  ammo: number;
  /** Tick the running reload completes, 0 when not reloading. */
  reloadAt: number;
  /** Tick the running heal completes, 0 when not healing. */
  healAt: number;
  /** First tick a gun shot is allowed again. */
  nextFire: number;
  /** First tick a swing is allowed again. */
  nextMelee: number;
  /** Damage dealt to other players. Tie-break. */
  dealt: number;
  /** 0 while still in play, else 1 (winner) .. N (first out). */
  place: number;
  alive: boolean;
  gliding: boolean;
}

export interface State {
  map: MapId;
  /** Player ids in seat order. */
  ids: PlayerId[];
  players: Player[];
  loot: LootEntry[];
  nextLoot: number;
  /** Loot ids below this lie from the start; the rest was dropped during play. */
  firstDrop: number;
  bullets: BulletRec[];
  /** Lid phase and the nested target rectangles `[x0, y0, x1, y1]`. */
  /** `k` scales the schedule's time, `at` is the tick it starts (after the glide and grace). */
  lid: { n: number; r: number[][]; pace?: number; k: number; at: number; off?: boolean };
  /** What the room settings mean for this round (absent in an old save: the defaults). */
  rules?: RoundRules;
  /** Drop-in path `[fromX, fromY, toX, toY]` and how many ticks the glide lasts. */
  path: [number, number, number, number];
  glideTicks: number;
  /** A winner is decided. */
  over: boolean;
}

/** What `inv` events carry: everything about what a seat holds. */
export interface Inventory {
  guns: [GunSlot, GunSlot];
  slot: 0 | 1;
  melee: number;
  bag: boolean;
  heals: number;
  /** Tick the running heal completes, 0 when not healing. */
  healAt: number;
  ammo: number;
  armour: number;
}

// -- events ------------------------------------------------------------------

export type Event =
  | { t: "spawn"; loot: LootEntry }
  /** A card left the ground. `by` is the seat that took it, -1 when it was pruned. */
  | { t: "take"; id: number; by: number }
  | { t: "inv"; seat: number; inv: Inventory }
  /**
   * A pick-up that was answered "accepted" (the claim was registered) did not get the card: another
   * seat's claim was resolved first, or the card changed before the tick. The UI toasts it.
   */
  | { t: "claimLost"; seat: number; loot: number }
  | { t: "ko"; seat: number; place: number }
  | { t: "lid"; stage: number }
  | { t: "land"; seat: number; x: number; y: number }
  | { t: "win"; seat: number };

// -- snapshot and scratch ----------------------------------------------------

/**
 * The shared 15/s message. `p[seat]` = `[x*32, y*32, aim (0..255 turns), hp, armour, flags]` with
 * flags = alive 1 | gliding 2 | reloading 4 | (active gun kind + 1) * 8 | rulebook 64 | healing 128 (the
 * gun kind field is 3 bits wide: 8..56), then `mag`
 * (rounds in the active gun, 0 without one) and `ammo` (the reserve). Rows are
 * `[x, y, aim, hp, armour, flags, mag, ammo]`.
 * `b` = shots since the previous snapshot `[x*32, y*32, angle*1000, gun, seat, tick]`,
 * `m` = swings `[seat, angle*1000, tick, melee kind]`.
 */
export interface Snapshot {
  p: number[][];
  b: number[][];
  m: number[][];
}

export const FLAG = {
  alive: 1,
  gliding: 2,
  reloading: 4,
  gunShift: 8,
  rulebook: 64,
  healing: 128,
} as const;

/** Host-only, never saved. */
export interface Scratch {
  /** Per seat a ring of 16 entries `[tick, x, y, aim]`, entry of tick T at slot `T mod 16` (S4). */
  history: number[][][];
  shots: number[][];
  swings: number[][];
  /**
   * Pick-ups asked for since the last tick, `[seat, loot id, slot]`. Resolved together in seat order
   * at the start of the next tick, so the lower seat gets a card two players asked for at once.
   * Lost on a host change (an action in the replayed window can be undone anyway).
   */
  claims: [seat: number, loot: number, slot: SlotId][];
  /** Seats that left or were kicked since the last tick; settled with that tick's knock-outs. */
  leaving: number[];
}
