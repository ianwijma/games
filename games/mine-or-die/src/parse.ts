/** Checks of untrusted input from guests: controls are rounded to 1/8, actions are shape-checked. */
import { GameError } from "@games/game";
import { TUNING, WORLD } from "./tuning";
import type { Action, Config, Controls, OrePlenty } from "./types";

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

const finite = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

/** Clamped to -1..1 and rounded to 1/8. Never returns -0. */
const axis = (v: number): number => Math.round(Math.max(-1, Math.min(1, v)) * 8) / 8 + 0;

/** A valid control sample, or null (the sample is dropped). */
export function parseControls(raw: unknown): Controls | null {
  if (!isRecord(raw) || !finite(raw.x) || !finite(raw.y)) return null;
  return { x: axis(raw.x), y: axis(raw.y) };
}

const whole = (v: unknown, max: number, message: string): number => {
  if (typeof v !== "number" || !Number.isInteger(v) || v < 0 || v > max) {
    throw new GameError(message);
  }
  return v;
};

const craftCount = (v: unknown): number => {
  if (typeof v !== "number" || !Number.isInteger(v) || v < 1 || v > TUNING.craftHold) {
    throw new GameError("That is not an amount.");
  }
  return v;
};

/** A valid action, or a GameError. */
export function parseAction(raw: unknown): Action {
  if (!isRecord(raw) || typeof raw.type !== "string") throw new GameError("Unknown action");
  switch (raw.type) {
    case "work":
      return {
        type: "work",
        x: whole(raw.x, WORLD.maxSide, "That is not a tile."),
        y: whole(raw.y, WORLD.maxSide, "That is not a tile."),
      };
    case "craft":
      if (typeof raw.recipe !== "string") throw new GameError("Unknown recipe.");
      // A client from before d176 sends no n: one craft.
      return { type: "craft", recipe: raw.recipe, n: craftCount(raw.n === undefined ? 1 : raw.n) };
    case "cancelCraft":
      if (raw.group === undefined) return { type: "cancelCraft" };
      if (typeof raw.recipe !== "string") throw new GameError("The queue changed.");
      return {
        type: "cancelCraft",
        group: whole(raw.group, TUNING.craftQueueMax - 1, "The queue changed."),
        recipe: raw.recipe,
        all: raw.all === true,
      };
    case "move":
      return {
        type: "move",
        from: whole(raw.from, 1000, "That is not a slot."),
        to: whole(raw.to, 1000, "That is not a slot."),
      };
    default:
      throw new GameError("Unknown action");
  }
}

const PLENTY: readonly OrePlenty[] = ["scarce", "normal", "rich"];

/** The lobby settings, cleaned up. Anything missing or wrong falls back to the default. */
export function normaliseConfig(raw: unknown): Config {
  const config: Config = {};
  if (!isRecord(raw)) return config;
  if (typeof raw.seed === "number" && Number.isInteger(raw.seed) && raw.seed >= 0) {
    config.seed = raw.seed % 0x7fffffff;
  }
  if (typeof raw.side === "number" && Number.isInteger(raw.side) && raw.side % 64 === 0) {
    config.side = Math.max(WORLD.minSide, Math.min(WORLD.maxSide, raw.side));
  }
  if (typeof raw.orePlenty === "string" && (PLENTY as readonly string[]).includes(raw.orePlenty)) {
    config.orePlenty = raw.orePlenty as OrePlenty;
  }
  return config;
}
