/**
 * Room settings (the lobby's Config): the allowed values, the defaults, and what each one means for
 * the rules. `normaliseConfig` fills every field, so `setup` and `validateConfig` read the same
 * thing from a missing, partial or junk config.
 */
import { isBotSeat } from "./bot/seats";
import type {
  BotLevel,
  Config,
  DamageSetting,
  DropInSetting,
  HealthSetting,
  LidSetting,
  LootSetting,
  MapId,
  RadarSetting,
  StartSetting,
  State,
  VisionSetting,
} from "./types";
import { TICK_RATE } from "./types";

/** The bundler replaces `process.env.NODE_ENV`; this package does not load Node's types. */
declare const process: { env: { NODE_ENV?: string } };

export const HEALTH_CHOICES: readonly HealthSetting[] = [100, 150, 200];
export const LOOT_FACTOR: Record<LootSetting, number> = { scarce: 0.6, normal: 1, plenty: 1.6 };
export const DAMAGE_FACTOR: Record<DamageSetting, number> = { low: 0.7, normal: 1, high: 1.5 };

/** Tutorial mode: a slow lid, a long grace period and plenty of health, whatever else is chosen. */
export const TUTORIAL = { lidK: 2.5, graceS: 90, health: 300 } as const;

/** "Nearby" on the minimap: other players this close (in tokens) show as dots. */
export const RADAR_NEAR = 25;

/** The weakest gun (the Pea pistol, kind 0): what "A gun" starts everyone with. */
export const STARTER_GUN = 0;

/** A hit counts as an assist when the victim is knocked out within this many ticks (10 s) of it. */
export const ASSIST_TICKS = 10 * TICK_RATE;

/** What the rules (and the client) read from a round; stored in `State.rules`. */
export interface RoundRules {
  maxHp: number;
  /** Damage factor for guns and melee. */
  dmg: number;
  tutorial: boolean;
  vision: VisionSetting;
  radar: RadarSetting;
  /** Set in a round with bots: how sharp they are. */
  bots?: BotLevel;
  /** Starting and maximum health of a bot when it differs from `maxHp` (tutorial rounds). */
  botHp?: number;
  /** Dev cheats are allowed in this round (never set in a production build). */
  dev?: boolean;
}

export const DEFAULT_RULES: RoundRules = {
  maxHp: 100,
  dmg: 1,
  tutorial: false,
  vision: "cone",
  radar: "off",
};

export function rulesOf(state: Pick<State, "rules">): RoundRules {
  return state.rules ?? DEFAULT_RULES;
}

/** Starting and maximum health of this round. */
export function maxHpOf(state: Pick<State, "rules">): number {
  return rulesOf(state).maxHp;
}

/** Starting and maximum health of one seat: bots may differ from people (tutorial rounds). */
export function maxHpOfSeat(state: Pick<State, "rules" | "bots" | "ids">, seat: number): number {
  const r = rulesOf(state);
  return isBotSeat(state, seat) ? (r.botHp ?? r.maxHp) : r.maxHp;
}

/** Every field filled, junk replaced by the default. */
export type FullConfig = Required<Omit<Config, "pace">> & { pace?: number };

export function normaliseConfig(raw: unknown): FullConfig {
  const c = (raw ?? {}) as Record<string, unknown>;
  const pick = <T extends string>(v: unknown, allowed: readonly T[], fallback: T): T =>
    allowed.includes(v as T) ? (v as T) : fallback;
  const pace = c.pace;
  const paced = typeof pace === "number" && Number.isFinite(pace) && pace > 1;
  return {
    map: pick<MapId>(c.map, ["board", "test"], "board"),
    lid: pick<LidSetting>(c.lid, ["off", "slow", "normal", "fast"], "normal"),
    dropIn: pick<DropInSetting>(c.dropIn, ["glide", "ground"], "glide"),
    tutorial: c.tutorial === true,
    health: HEALTH_CHOICES.includes(c.health as HealthSetting) ? (c.health as HealthSetting) : 100,
    damage: pick<DamageSetting>(c.damage, ["low", "normal", "high"], "normal"),
    start: pick<StartSetting>(c.start, ["empty", "armed"], "empty"),
    loot: pick<LootSetting>(c.loot, ["scarce", "normal", "plenty"], "normal"),
    vision: pick<VisionSetting>(c.vision, ["cone", "full"], "cone"),
    radar: pick<RadarSetting>(c.radar, ["off", "near", "all"], "off"),
    bots: c.bots === true,
    botLevel: pick<BotLevel>(c.botLevel, ["easy", "normal", "hard"], "normal"),
    // Dev cheats exist only outside a production build.
    dev: c.dev === true && process.env.NODE_ENV !== "production",
    ...(paced && { pace: Math.min(pace as number, 100) }),
  };
}

export function roundRulesOf(c: FullConfig): RoundRules {
  return {
    maxHp: c.tutorial ? TUTORIAL.health : c.health,
    dmg: DAMAGE_FACTOR[c.damage],
    tutorial: c.tutorial,
    vision: c.vision,
    radar: c.radar,
    ...(c.bots && { bots: c.botLevel }),
    // Tutorial health is a perk for people only.
    ...(c.bots && c.tutorial && { botHp: c.health }),
    ...(c.dev && { dev: true }),
  };
}
