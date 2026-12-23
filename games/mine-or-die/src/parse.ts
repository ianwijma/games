/** Checks of untrusted input from guests: controls are rounded to 1/8, actions are shape-checked. */
import { GameError } from "@games/game";
import { isCharId, isDevice, isPlayerKey } from "./characters";
import { type ItemId, isItem, ORE_ITEMS } from "./items";
import { isKind } from "./kinds";
import { SLOT_OUT } from "./machine";
import { M } from "./messages";
import { TUNING, WORLD } from "./tuning";
import type {
  Action,
  BuildingKind,
  Config,
  Controls,
  Difficulty,
  OrePlenty,
  Pick,
  PriceMode,
  Rot,
} from "./types";

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

const finite = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

/** Clamped to -1..1 and rounded to 1/8. Never returns -0. */
const axis = (v: number): number => Math.round(Math.max(-1, Math.min(1, v)) * 8) / 8 + 0;

/** A `vw` or `vh`: a whole number 1 to `viewFieldMax` (clamped, rounded up), or null when it is not a number. */
export const viewField = (v: unknown): number | null =>
  finite(v) ? Math.max(1, Math.min(TUNING.viewFieldMax, Math.ceil(v))) : null;

/** A valid control sample, or null (the sample is dropped). */
export function parseControls(raw: unknown): Controls | null {
  if (!isRecord(raw) || !finite(raw.x) || !finite(raw.y)) return null;
  const controls: Controls = { x: axis(raw.x), y: axis(raw.y) };
  // The view the canvas shows at its widest zoom: out of range is clamped, a non-number is missing.
  const vw = viewField(raw.vw);
  const vh = viewField(raw.vh);
  if (vw !== null) controls.vw = vw;
  if (vh !== null) controls.vh = vh;
  return controls;
}

const whole = (v: unknown, max: number, message: string): number => {
  if (typeof v !== "number" || !Number.isInteger(v) || v < 0 || v > max) {
    throw new GameError(message);
  }
  return v;
};

const buildingKind = (v: unknown): BuildingKind => {
  if (!isKind(v)) throw new GameError(M.notABuilding);
  return v;
};

/** An ore kind (one of `ORE_ITEMS`), or a refusal. */
const oreKind = (v: unknown): ItemId => {
  if (typeof v !== "string" || !(ORE_ITEMS as readonly string[]).includes(v)) {
    throw new GameError(M.oreNotUnder);
  }
  return v as ItemId;
};

const craftCount = (v: unknown): number => {
  if (typeof v !== "number" || !Number.isInteger(v) || v < 1 || v > TUNING.craftHold) {
    throw new GameError(M.notAnAmount);
  }
  return v;
};

const playerKey = (v: unknown): string => {
  if (!isPlayerKey(v)) throw new GameError(M.notAPlayer);
  return v;
};

/** A character id, or null for a new one. */
const characterOrNew = (v: unknown): string | null => {
  if (v === null) return null;
  if (!isCharId(v)) throw new GameError(M.notACharacter);
  return v;
};

/** A device id; anything else is "unknown" (the id is only a hint, d123). */
const deviceOf = (v: unknown): string => (isDevice(v) ? v : "");

/** A valid action, or a GameError. */
export function parseAction(raw: unknown): Action {
  if (!isRecord(raw) || typeof raw.type !== "string") throw new GameError(M.unknownAction);
  switch (raw.type) {
    case "work":
      return {
        type: "work",
        x: whole(raw.x, WORLD.maxSide, M.notATile),
        y: whole(raw.y, WORLD.maxSide, M.notATile),
      };
    case "plant":
      return {
        type: "plant",
        slot: whole(raw.slot, 1000, M.notASlot),
        x: whole(raw.x, WORLD.maxSide, M.notATile),
        y: whole(raw.y, WORLD.maxSide, M.notATile),
      };
    case "craft":
      if (typeof raw.recipe !== "string") throw new GameError(M.unknownRecipe);
      // A client from before d176 sends no n: one craft.
      return { type: "craft", recipe: raw.recipe, n: craftCount(raw.n === undefined ? 1 : raw.n) };
    case "cancelCraft":
      if (raw.group === undefined) return { type: "cancelCraft" };
      if (typeof raw.recipe !== "string") throw new GameError(M.queueChanged);
      return {
        type: "cancelCraft",
        group: whole(raw.group, TUNING.craftQueueMax - 1, M.queueChanged),
        recipe: raw.recipe,
        all: raw.all === true,
      };
    case "move":
      return {
        type: "move",
        from: whole(raw.from, 1000, M.notASlot),
        to: whole(raw.to, 1000, M.notASlot),
      };
    case "place": {
      const place: Extract<Action, { type: "place" }> = {
        type: "place",
        slot: whole(raw.slot, 1000, M.notASlot),
        item: buildingKind(raw.item),
        x: whole(raw.x, WORLD.maxSide, M.notATile),
        y: whole(raw.y, WORLD.maxSide, M.notATile),
        rot: whole(raw.rot, 3, M.notABuilding) as Rot,
      };
      if (raw.ore !== undefined) place.ore = oreKind(raw.ore);
      return place;
    }
    case "remove":
      return {
        type: "remove",
        x: whole(raw.x, WORLD.maxSide, M.notATile),
        y: whole(raw.y, WORLD.maxSide, M.notATile),
      };
    case "grab":
      return {
        type: "grab",
        x: whole(raw.x, WORLD.maxSide, M.notATile),
        y: whole(raw.y, WORLD.maxSide, M.notATile),
      };
    case "setMineOre":
      return {
        type: "setMineOre",
        x: whole(raw.x, WORLD.maxSide, M.notATile),
        y: whole(raw.y, WORLD.maxSide, M.notATile),
        ore: oreKind(raw.ore),
      };
    case "sell":
      return { type: "sell", slot: whole(raw.slot, 1000, M.notASlot) };
    case "continueDay":
      return { type: "continueDay" };
    case "setDayLength":
      return { type: "setDayLength", minutes: whole(raw.minutes, 1000, M.notAMinute) };
    case "setJoinSettings":
      return { type: "setJoinSettings", ownerWait: whole(raw.ownerWait, 1000, M.notAWait) };
    case "voteEndDay":
      if (typeof raw.on !== "boolean") throw new GameError(M.unknownAction);
      return { type: "voteEndDay", on: raw.on };
    case "finish":
      return { type: "finish" };
    case "pick":
      return {
        type: "pick",
        player: playerKey(raw.player),
        character: characterOrNew(raw.character),
        device: deviceOf(raw.device),
      };
    case "assign":
      return {
        type: "assign",
        player: playerKey(raw.player),
        character: characterOrNew(raw.character),
      };
    case "goOn":
      return { type: "goOn" };
    case "openReport":
      if (raw.id === null) return { type: "openReport", id: null };
      // Anything that is not a number is a report that is not kept.
      if (!finite(raw.id)) throw new GameError(M.reportNotKept);
      return { type: "openReport", id: raw.id };
    case "openInv":
      return { type: "openInv", player: playerKey(raw.player) };
    case "closeInv":
      return { type: "closeInv" };
    case "machinePut":
      if (!isItem(raw.item)) throw new GameError(M.notAnItem);
      return {
        type: "machinePut",
        x: whole(raw.x, WORLD.maxSide, M.notATile),
        y: whole(raw.y, WORLD.maxSide, M.notATile),
        from: whole(raw.from, 1000, M.notASlot),
        item: raw.item,
        slot: whole(raw.slot, SLOT_OUT, M.notASlot),
      };
    case "machineTake":
      return {
        type: "machineTake",
        x: whole(raw.x, WORLD.maxSide, M.notATile),
        y: whole(raw.y, WORLD.maxSide, M.notATile),
        slot: whole(raw.slot, SLOT_OUT, M.notASlot),
      };
    case "machineRecipe":
      if (typeof raw.recipe !== "string") throw new GameError(M.unknownRecipe);
      return {
        type: "machineRecipe",
        x: whole(raw.x, WORLD.maxSide, M.notATile),
        y: whole(raw.y, WORLD.maxSide, M.notATile),
        recipe: raw.recipe,
      };
    case "openMachine":
      return {
        type: "openMachine",
        x: whole(raw.x, WORLD.maxSide, M.notATile),
        y: whole(raw.y, WORLD.maxSide, M.notATile),
        id: whole(raw.id, Number.MAX_SAFE_INTEGER, M.notAMachine),
      };
    default:
      throw new GameError(M.unknownAction);
  }
}

const PLENTY: readonly OrePlenty[] = ["scarce", "normal", "rich"];
const DIFFICULTY: readonly Difficulty[] = ["easy", "normal", "hard"];

/** The price modes, in the order the lobby lists them (d129). */
export const PRICE_MODES: readonly PriceMode[] = ["fixed", "random", "demand"];

/** A price mode; a config without one means fixed. */
export const isPriceMode = (v: unknown): v is PriceMode =>
  (PRICE_MODES as readonly unknown[]).includes(v);

/** A map side: a whole number of chunks, a multiple of 16 from 64 to 65,536 (d149, d260). */
export const validSide = (v: unknown): v is number =>
  typeof v === "number" &&
  Number.isInteger(v) &&
  v >= WORLD.minSide &&
  v <= WORLD.maxSide &&
  v % WORLD.sideStep === 0;

/**
 * True when a config is playable: `side` (if present) passes `validSide` and `priceMode` (if
 * present) is a price mode. The owner page runs it before Start, `createWorld` and `fromSave` run
 * it too, so a hand-made config or an edited save cannot bring another map size or turn a locked
 * price mode into fixed. Other fields are cleaned by `normaliseConfig`, never refused.
 */
export function validConfig(raw: unknown): boolean {
  if (!isRecord(raw)) return raw === undefined || raw === null;
  return (
    (raw.side === undefined || validSide(raw.side)) &&
    (raw.priceMode === undefined || isPriceMode(raw.priceMode))
  );
}

/**
 * The room's `validateConfig`: a map side that `validSide` refuses, or a price mode that is none,
 * rejects the change (the lobby never sends one; a hand-made action would otherwise be turned into
 * the default). Everything else is cleaned by `normaliseConfig`.
 */
export function checkConfig(raw: unknown): Config {
  if (isRecord(raw) && raw.side !== undefined && !validSide(raw.side)) {
    throw new GameError(M.badSide);
  }
  if (isRecord(raw) && raw.priceMode !== undefined && !isPriceMode(raw.priceMode)) {
    throw new GameError(M.badPriceMode);
  }
  return normaliseConfig(raw);
}

/** The largest seed the lobby can type (d160). */
export const SEED_MAX = 4_294_967_295;

/** The lobby settings, cleaned up. Anything missing or wrong falls back to the default. */
export function normaliseConfig(raw: unknown): Config {
  const config: Config = {};
  if (!isRecord(raw)) return config;
  if (typeof raw.seed === "number" && Number.isInteger(raw.seed) && raw.seed >= 0) {
    config.seed = raw.seed % (SEED_MAX + 1);
  }
  if (raw.seedTyped === true) config.seedTyped = true;
  if (validSide(raw.side)) config.side = raw.side;
  if (typeof raw.orePlenty === "string" && (PLENTY as readonly string[]).includes(raw.orePlenty)) {
    config.orePlenty = raw.orePlenty as OrePlenty;
  }
  if (
    typeof raw.difficulty === "string" &&
    (DIFFICULTY as readonly string[]).includes(raw.difficulty)
  ) {
    config.difficulty = raw.difficulty as Difficulty;
  }
  if (isPriceMode(raw.priceMode)) config.priceMode = raw.priceMode;
  if (
    typeof raw.dayMinutes === "number" &&
    (TUNING.dayMinutesChoices as readonly number[]).includes(raw.dayMinutes)
  ) {
    config.dayMinutes = raw.dayMinutes;
  }
  if (
    typeof raw.ownerWait === "number" &&
    (TUNING.ownerWaitChoices as readonly number[]).includes(raw.ownerWait)
  ) {
    config.ownerWait = raw.ownerWait;
  }
  if (isRecord(raw.picks)) {
    // The owner's choice of character per lobby seat when a room starts from a saved world (2B).
    const picks: Record<string, Pick> = {};
    for (const [id, p] of Object.entries(raw.picks).slice(0, TUNING.maxSeats)) {
      if (!isPlayerKey(id) || !isRecord(p)) continue;
      if (p.c !== null && !isCharId(p.c)) continue;
      picks[id] = { c: p.c, device: deviceOf(p.device) };
    }
    if (Object.keys(picks).length > 0) config.picks = picks;
  }
  if (isRecord(raw.played)) {
    const played: NonNullable<Config["played"]> = {};
    for (const [id, p] of Object.entries(raw.played).slice(0, TUNING.maxSeats)) {
      if (!isCharId(id) || !isRecord(p)) continue;
      if (typeof p.name !== "string" || typeof p.items !== "number") continue;
      if (!Number.isInteger(p.items) || p.items < 0) continue;
      played[id] = { name: p.name.slice(0, 64), items: p.items };
    }
    config.played = played;
  }
  return config;
}
