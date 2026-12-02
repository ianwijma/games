/**
 * The one data table for guns, melee, armour and the other numbers (plan "Weapons", tuned in P1).
 * Units: token widths and seconds; `*Ticks` and `cooldown` are whole ticks (30 a second).
 */
import type { GunId, MeleeId } from "./types";

export interface GunSpec {
  id: GunId;
  /** Damage of one bullet before armour. */
  damage: number;
  /** Bullets per shot (Scatter 8). */
  pellets: number;
  /** For reading only; `cooldown` is what the rules use. */
  shotsPerSecond: number;
  /** Ticks between two shots. */
  cooldown: number;
  /** Token widths a second. */
  speed: number;
  /** Total cone width, radians. Each bullet picks uniformly inside it. */
  spread: number;
  /** Token widths a bullet flies from the muzzle. */
  range: number;
  reloadTicks: number;
  magazine: number;
}

/** Indexed by gun kind code (0..4). */
export const GUNS: readonly GunSpec[] = [
  {
    id: "pea-pistol",
    damage: 18,
    pellets: 1,
    shotsPerSecond: 4,
    cooldown: 8, // 3.75 a second
    speed: 40,
    spread: 0.03,
    range: 16,
    reloadTicks: 36, // 1.2 s
    magazine: 12,
  },
  {
    id: "popper",
    damage: 11,
    pellets: 1,
    shotsPerSecond: 11,
    cooldown: 3, // 10 a second
    speed: 35,
    spread: 0.14,
    range: 10,
    reloadTicks: 54, // 1.8 s
    magazine: 30,
  },
  {
    id: "scatter",
    damage: 9,
    pellets: 8,
    shotsPerSecond: 1.1,
    cooldown: 27, // 1.11 a second
    speed: 30,
    spread: 0.35,
    range: 7,
    reloadTicks: 66, // 2.2 s
    magazine: 5,
  },
  {
    id: "dart-rifle",
    damage: 16,
    pellets: 1,
    shotsPerSecond: 5,
    cooldown: 6, // 5 a second
    speed: 50,
    spread: 0.05,
    range: 22,
    reloadTicks: 60, // 2.0 s
    magazine: 20,
  },
  {
    id: "longshot",
    damage: 70,
    pellets: 1,
    shotsPerSecond: 0.8,
    cooldown: 38, // 0.79 a second
    speed: 90,
    spread: 0.005,
    range: 40,
    reloadTicks: 78, // 2.6 s
    magazine: 4,
  },
];

export interface MeleeSpec {
  id: MeleeId;
  damage: number;
  /** Ticks between two swings. */
  cooldown: number;
  /** From the swinger's centre to the near edge of the target. */
  reach: number;
  /** Total width of the swing arc, radians. */
  arc: number;
  /** Units the target is pushed away. */
  knockback: number;
}

/** Indexed by `kind - KIND.flick`. */
export const MELEE: readonly MeleeSpec[] = [
  { id: "flick", damage: 20, cooldown: 12, reach: 1.2, arc: 1.75, knockback: 0.8 }, // 2.5 a second
  { id: "rulebook", damage: 45, cooldown: 25, reach: 1.8, arc: 2.6, knockback: 3 }, // 1.2 a second
];

/** Damage reduction per armour tier (index 0 = none). Armour does not wear out. Zone damage ignores it. */
export const ARMOUR_REDUCTION: readonly number[] = [0, 0.2, 0.35, 0.5];

/** All the other numbers. */
export const RULES = {
  health: 100,
  bandageHeal: 25,
  /** Ticks a heal takes (1.5 s). */
  healTicks: 45,
  /** Bandages carried: without the dice bag, and with it. */
  healCap: 3,
  healCapBag: 6,
  ammoPerCard: 30,
  ammoCap: 150,
  /** Muzzle distance from the token centre, token widths. */
  muzzle: 0.6,
  maxBullets: 200,
  maxLoot: 400,
  /** Walk over a card closer than this to pick up ammo, bandages, better armour or the bag. */
  autoPickupRadius: 1.0,
  /** A pickUp action works within this distance of the card. */
  pickupReach: 2.0,
  tokenRadius: 0.5,
  /** Units a second. */
  walkSpeed: 4,
  glideSpeed: 16,
} as const;

/** Weighted spawn table for the initial loot: `[kind, weight]`. */
export const LOOT_WEIGHTS: readonly (readonly [number, number])[] = [
  [0, 9], // pea-pistol
  [1, 8], // popper
  [2, 6], // scatter
  [3, 6], // dart-rifle
  [4, 3], // longshot
  [6, 5], // rulebook
  [7, 28], // ammo
  [8, 9], // armour-1
  [9, 5], // armour-2
  [10, 2], // armour-3
  [11, 6], // dice-bag
  [12, 14], // bandage
];
