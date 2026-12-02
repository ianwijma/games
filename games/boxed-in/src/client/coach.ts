/**
 * The practice round's coach (pure): a table of steps and a reducer that moves from one step to the
 * next when the player has done what the step asked. It knows nothing of React or the rules: the
 * practice engine (practice.ts) hands it a small `Obs` of the player's kit before and after every
 * tick, plus the events of that tick and the one-off actions that were answered.
 *
 * Copy is written for two ways to play (touch, desktop) and takes its key names from bindings.ts.
 */
import { TICK_RATE } from "@games/realtime";
import type { Event } from "../rules/types";
import { COMMANDS, commandKey, keyLabel, MOVE_KEYS } from "./bindings";

/** What the coach sees of the round, once per tick. Plain numbers and flags. */
export interface Obs {
  tick: number;
  /** Your token. */
  x: number;
  y: number;
  /** Still riding the drop-in card. */
  gliding: boolean;
  hp: number;
  /** A gun is in either gun slot. */
  hasGun: boolean;
  /** Bandages held. */
  heals: number;
  /** A bandage is being applied. */
  healing: boolean;
  /** The cardboard dummy is still standing. */
  dummyAlive: boolean;
  /** The lid has started to shrink (not just warned). */
  lidMoving: boolean;
  /** You stand inside the opening the lid is closing to. */
  inOpening: boolean;
}

/** The practice engine adds one of these for every one-off action it answered. */
export type CoachEvent = Event | { t: "act"; type: string; ok: boolean };

export type StepId =
  | "land"
  | "walk"
  | "card"
  | "shoot"
  | "reload"
  | "swap"
  | "heal"
  | "melee"
  | "lid"
  | "end";

/** What the reducer remembers between ticks. */
export interface CoachState {
  /** Index into `STEPS`. */
  index: number;
  /** Where the player stood when this step began. */
  anchor: { x: number; y: number } | null;
  /** Ticks in a row inside the opening while the lid moves. */
  inside: number;
}

export interface Step {
  id: StepId;
  touch: string;
  desktop: string;
  /** Names the control to pulse; practice.css maps it to an element. */
  highlight?: string;
  /** True once the player did what the step asks. `mem` is the state before this tick's update. */
  done(prev: Obs, next: Obs, events: readonly CoachEvent[], mem: CoachState): boolean;
}

/** Tiles to walk before "walk" is done. */
export const WALK_TILES = 3;
/** Seconds inside the opening, with the lid moving, before "lid" is done. */
export const LID_HOLD_S = 3;

const WASD = ["KeyW", "KeyA", "KeyS", "KeyD"] as const;
/** The movement keys as a player reads them: "W A S D". Every one is in `MOVE_KEYS`. */
export const WASD_TEXT = WASD.filter((code) => MOVE_KEYS.some(([c]) => c === code))
  .map(keyLabel)
  .join(" ");

const key = (id: keyof typeof COMMANDS): string => commandKey(id) ?? "?";
const mouse = (id: keyof typeof COMMANDS): string =>
  COMMANDS[id].mouse === "right" ? "Right click" : "Click";

const acted = (events: readonly CoachEvent[], type: string): boolean =>
  events.some((e) => e.t === "act" && e.type === type && e.ok);

export const STEPS: readonly Step[] = [
  {
    id: "land",
    touch: "You ride in on a card. Tap Hop off to land.",
    desktop: `You ride in on a card. Press ${key("hopOff")} to land.`,
    highlight: "hop",
    done: (prev, next) => prev.gliding && !next.gliding,
  },
  {
    id: "walk",
    touch: "Put your left thumb down and drag to walk.",
    desktop: `Walk with ${WASD_TEXT}.`,
    done: (prev, next, _events, mem) => {
      const from = mem.anchor ?? prev;
      return Math.hypot(next.x - from.x, next.y - from.y) >= WALK_TILES;
    },
  },
  {
    id: "card",
    touch: "Walk to the card. Tap it to flip it, tap again to take it.",
    desktop: `Walk to the card. Click it or press ${key("pickUpNearest")} to flip it, again to take it.`,
    highlight: "card",
    done: (_prev, next) => next.hasGun,
  },
  {
    id: "shoot",
    touch: "Drag your right thumb to aim. Pull it far to fire.",
    desktop: "Aim with the mouse. Hold left click to fire.",
    done: (prev, next) => prev.dummyAlive && !next.dummyAlive,
  },
  {
    id: "reload",
    touch: "The badge shows bullets / spare ammo. Tap Reload.",
    desktop: `The badge shows bullets / spare ammo. Press ${key("reload")} to reload.`,
    highlight: "reload",
    done: (_prev, _next, events) => acted(events, "reload"),
  },
  {
    id: "swap",
    touch: "Take the second gun. Tap a gun slot to hold it.",
    desktop: `Take the second gun. Press ${key("swapGuns")} to swap.`,
    highlight: "swap",
    done: (_prev, _next, events) => acted(events, "swap"),
  },
  {
    id: "heal",
    touch: "You're hurt. Walk over the bandage, then tap the heal slot.",
    desktop: `You're hurt. Walk over the bandage, then press ${key("heal")}.`,
    highlight: "heal",
    done: (prev, next) => prev.healing && !next.healing && next.hp > prev.hp,
  },
  {
    id: "melee",
    touch: "Close up? Tap Melee to swing.",
    desktop: `Close up? ${mouse("melee")} or ${key("melee")} to swing.`,
    highlight: "melee",
    done: (_prev, _next, events) => acted(events, "melee"),
  },
  {
    id: "lid",
    touch: "The lid is closing. Outside the opening hurts. Get inside!",
    desktop: "The lid is closing. Outside the opening hurts. Get inside!",
    highlight: "lid",
    done: (_prev, _next, _events, mem) => mem.inside >= LID_HOLD_S * TICK_RATE,
  },
  {
    id: "end",
    touch: "Last token standing wins. Good luck!",
    desktop: "Last token standing wins. Good luck!",
    done: () => false,
  },
];

/** Steps the player works through (the last one is the goodbye). Dots read "n/TOTAL". */
export const TOTAL = STEPS.length - 1;

export const INITIAL: CoachState = { index: 0, anchor: null, inside: 0 };

export function stepOf(state: CoachState): Step {
  return STEPS[Math.min(state.index, STEPS.length - 1)] as Step;
}

export function isEnd(state: CoachState): boolean {
  return state.index >= STEPS.length - 1;
}

/** The line to show: touch or desktop copy of the current step. */
export function copyOf(state: CoachState, touch: boolean): string {
  const step = stepOf(state);
  return touch ? step.touch : step.desktop;
}

/**
 * One tick. Returns `state` itself when nothing changed, so a caller can compare references. Moves
 * on by at most one step per tick, and never past the last step.
 */
export function advance(
  state: CoachState,
  prev: Obs,
  next: Obs,
  events: readonly CoachEvent[],
): CoachState {
  if (isEnd(state)) return state;
  const inside = next.lidMoving && next.inOpening ? state.inside + 1 : 0;
  const mem = inside === state.inside ? state : { ...state, inside };
  if (stepOf(mem).done(prev, next, events, mem)) {
    return { index: state.index + 1, anchor: { x: next.x, y: next.y }, inside: 0 };
  }
  return mem;
}
