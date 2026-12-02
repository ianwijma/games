/** Validation of untrusted input from guests: finite numbers, clamped vector, known ids. */
import { GameError } from "@games/game";
import { MAX_SEATS } from "@games/realtime";
import { type Action, CHEAT_IDS, type CheatId, type Controls, type SlotId } from "./types";
import { wrapAngle } from "./world";

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function finite(v: unknown): v is number {
  return typeof v === "number" && Number.isFinite(v);
}

function clamp1(v: number): number {
  return Math.max(-1, Math.min(1, v));
}

/** A valid control sample, or null (the sample is dropped). */
export function parseControls(raw: unknown): Controls | null {
  if (!isRecord(raw)) return null;
  const { x, y, aim, fire } = raw;
  if (!finite(x) || !finite(y) || !finite(aim) || typeof fire !== "boolean") return null;
  let mx = clamp1(x);
  let my = clamp1(y);
  const len = Math.hypot(mx, my);
  if (len > 1) {
    mx /= len;
    my /= len;
  }
  return { x: mx, y: my, aim: wrapAngle(aim), fire };
}

function slot(v: unknown, max: number): number {
  if (!Number.isInteger(v) || (v as number) < 0 || (v as number) > max) {
    throw new GameError("Unknown slot");
  }
  return v as number;
}

/** A valid action, or a GameError. */
export function parseAction(raw: unknown): Action {
  if (!isRecord(raw) || typeof raw.type !== "string") throw new GameError("Unknown action");
  switch (raw.type) {
    case "reload":
    case "melee":
    case "hopOff":
      return { type: raw.type };
    case "pickUp": {
      if (!Number.isInteger(raw.loot) || (raw.loot as number) < 0) {
        throw new GameError("Unknown card");
      }
      return { type: "pickUp", loot: raw.loot as number, slot: slot(raw.slot, 3) as SlotId };
    }
    case "swap":
      return { type: "swap", a: slot(raw.a, 3) as SlotId, b: slot(raw.b, 3) as SlotId };
    case "use":
      return { type: "use" };
    case "bet": {
      const seat = raw.seat;
      if (!Number.isInteger(seat) || (seat as number) < 0 || (seat as number) >= MAX_SEATS) {
        throw new GameError("Unknown bot");
      }
      return { type: "bet", seat: seat as number };
    }
    case "cheat":
      if (!CHEAT_IDS.includes(raw.id as CheatId)) throw new GameError("Unknown cheat");
      return { type: "cheat", id: raw.id as CheatId };
    case "drop":
      return { type: "drop", slot: slot(raw.slot, 3) as SlotId };
    default:
      throw new GameError("Unknown action");
  }
}
