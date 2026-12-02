/**
 * The knobs behind the six personalities and the three levels. Data only: `brain.ts` reads them.
 * A personality decides what a bot wants (fights, cards, a spot); the level decides how sharp it
 * is at it (reaction, aim). Never shown to players.
 */
import type { BotLevel } from "../types";
import { PERSONALITIES } from "./types";

export interface Persona {
  /** When to hop off the glide, as a fraction of the path: drawn between the two. */
  hop: [number, number];
  /** 0..1, the will to start a fight with someone it sees (0.5 and up: it does). */
  agg: number;
  /** Distance it likes to fight at (capped by the gun's reach). */
  range: number;
  /** Health fraction below which it runs from a fight (unless cornered). */
  flee: number;
  /** Health fraction below which it bandages up when nobody is in sight. */
  heal: number;
  /**
   * Tokens a foe in sight must be away (and not have hurt it lately) for it to bandage up anyway.
   * Small: heals even with someone in view; huge: only once nobody is in sight.
   */
  calm: number;
  /** 0..1, how far it walks for cards it does not need (0: only next to it, 1: anything in sight). */
  greed: number;
  /** Seconds to spare when it walks into the next lid rectangle. */
  margin: number;
  /** Seconds it follows a foe it lost sight of. */
  chase: number;
  /** 0..1, how keen it is to swing instead of shoot up close. */
  melee: number;
  /** 0: roams, 1: finds a spot and holds it. */
  hold: number;
  /** 0..1, side-stepping in a fight. */
  strafe: number;
  /** Bonus for the close guns (Popper, Scatter); negative favours the long ones. */
  close: number;
}

/** In `PERSONALITIES` order. */
export const PERSONAS: readonly Persona[] = [
  // brawler: lands hot, hunts fights, pushes close, chases, heals late.
  {
    hop: [0.05, 0.3],
    agg: 0.95,
    range: 3.5,
    flee: 0.12,
    heal: 0.35,
    calm: 99,
    greed: 0.35,
    margin: 8,
    chase: 6,
    melee: 0.7,
    hold: 0,
    strafe: 0.8,
    close: 1,
  },
  // scavenger: loots everything, avoids fights, runs when shot, fights at the end.
  {
    hop: [0.3, 0.75],
    agg: 0.2,
    range: 10,
    flee: 0.65,
    heal: 0.7,
    calm: 11,
    greed: 1,
    margin: 20,
    chase: 0.5,
    melee: 0.1,
    hold: 0.1,
    strafe: 0.5,
    close: 0,
  },
  // prepper: full kit first, then solid (its aggression rises when kitted or the box is small).
  {
    hop: [0.4, 0.85],
    agg: 0.35,
    range: 8,
    flee: 0.35,
    heal: 0.7,
    calm: 12,
    greed: 0.85,
    margin: 30,
    chase: 3,
    melee: 0.2,
    hold: 0.4,
    strafe: 0.7,
    close: 0,
  },
  // patcher: any real damage and it breaks contact and bandages; hoards bandages.
  {
    hop: [0.3, 0.7],
    agg: 0.5,
    range: 9,
    flee: 0.5,
    heal: 0.8,
    calm: 8,
    greed: 0.6,
    margin: 25,
    chase: 2,
    melee: 0.15,
    hold: 0.3,
    strafe: 0.6,
    close: 0,
  },
  // camper: holds a spot inside the next lid rectangle, prefers range, moves when the lid makes it.
  {
    hop: [0.55, 0.95],
    agg: 0.6,
    range: 14,
    flee: 0.3,
    heal: 0.6,
    calm: 14,
    greed: 0.5,
    margin: 60,
    chase: 1.5,
    melee: 0.1,
    hold: 1,
    strafe: 0.15,
    close: -1,
  },
  // wildcard: erratic, lands anywhere, loves melee and close guns, switches targets.
  {
    hop: [0.02, 0.95],
    agg: 0.8,
    range: 2.5,
    flee: 0.08,
    heal: 0.4,
    calm: 18,
    greed: 0.35,
    margin: 12,
    chase: 4,
    melee: 1,
    hold: 0,
    strafe: 1,
    close: 1.5,
  },
];

export const P = {
  brawler: PERSONALITIES.indexOf("brawler"),
  scavenger: PERSONALITIES.indexOf("scavenger"),
  prepper: PERSONALITIES.indexOf("prepper"),
  patcher: PERSONALITIES.indexOf("patcher"),
  camper: PERSONALITIES.indexOf("camper"),
  wildcard: PERSONALITIES.indexOf("wildcard"),
} as const;

export interface Level {
  /** Ticks from first seeing someone to the first shot, plus up to `jitter` more. */
  react: number;
  jitter: number;
  /** Aim noise, radians (about one standard deviation), drawn fresh every think. */
  err: number;
  /** Fastest turn, radians a second. */
  turn: number;
  /** 0..1, how much of the target's movement it leads. */
  lead: number;
  /** Scales the personality's side-stepping. */
  strafe: number;
  /** Chance a think keeps the trigger down once it may fire (lower: bursts with pauses). */
  burst: number;
  /** Extra aim slack it accepts before pulling the trigger, radians. */
  slop: number;
}

export const LEVELS: Record<BotLevel, Level> = {
  easy: {
    react: 18,
    jitter: 9,
    err: 0.15,
    turn: 4.5,
    lead: 0,
    strafe: 0.3,
    burst: 0.55,
    slop: 0.1,
  },
  normal: {
    react: 11,
    jitter: 6,
    err: 0.085,
    turn: 7,
    lead: 0.5,
    strafe: 0.65,
    burst: 0.85,
    slop: 0.05,
  },
  hard: { react: 6, jitter: 4, err: 0.05, turn: 9.5, lead: 0.85, strafe: 1, burst: 1, slop: 0.03 },
};

/** Gun value per kind (0..4) before the personality's taste. */
export const GUN_VALUE: readonly number[] = [1, 3, 2.6, 3.6, 2.8];

export function gunValue(kind: number, persona: Persona): number {
  const base = GUN_VALUE[kind] ?? 0;
  if (kind === 1 || kind === 2) return base + Math.max(0, persona.close);
  if (kind === 4) return base + Math.max(0, -persona.close) * 2;
  if (kind === 3) return base + Math.max(0, -persona.close) * 0.5;
  return base;
}
