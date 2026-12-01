/**
 * The ONE table of what the player can do and how, on a keyboard with a mouse and on a touch screen
 * (plan C3, C4). The desktop input reads `key`/`mouse` from it, the on-screen controls and the test
 * read `touch`. Every held control (`Controls`) and every one-off action (`Action`) must have a row,
 * which the types below enforce: add a field or an action type to the rules and this file stops
 * compiling until it is bound.
 */
import type { Action, Controls } from "../rules/types";

/** A command the desktop input can raise (one-off). Held controls are handled by the input itself. */
export type CommandId =
  | "reload"
  | "melee"
  | "pickUpNearest"
  | "selectGun0"
  | "selectGun1"
  | "swapGuns"
  | "use0"
  | "use1"
  | "use2"
  | "use3"
  | "dropActive"
  | "hopOff";

export interface Binding {
  /** What the player sees in help text. */
  label: string;
  /** `KeyboardEvent.code` values. */
  keys: readonly string[];
  /** Mouse button, when the command has one. */
  mouse?: "left" | "right";
  /** Where the touch screen has it. Plain words, for the checkable table. */
  touch: string;
}

/** One row per command. */
export const COMMANDS: Record<CommandId, Binding> = {
  reload: { label: "Reload", keys: ["KeyR"], touch: "Reload button" },
  melee: { label: "Melee", keys: ["KeyF"], mouse: "right", touch: "Melee button" },
  pickUpNearest: {
    label: "Pick up the nearest card",
    keys: ["KeyE"],
    touch: "Tap the card, then tap a slot",
  },
  selectGun0: { label: "Hold gun 1", keys: ["Digit1"], touch: "Tap gun slot 1" },
  selectGun1: { label: "Hold gun 2", keys: ["Digit2"], touch: "Tap gun slot 2" },
  swapGuns: { label: "Swap guns", keys: ["KeyQ"], touch: "Tap the gun slot that is not in hand" },
  use0: { label: "Use bag item 1", keys: ["Digit3"], touch: "Tap bag slot 1" },
  use1: { label: "Use bag item 2", keys: ["Digit4"], touch: "Tap bag slot 2" },
  use2: { label: "Use bag item 3", keys: ["Digit5"], touch: "Tap bag slot 3" },
  use3: { label: "Use bag item 4", keys: ["Digit6"], touch: "Tap bag slot 4" },
  dropActive: { label: "Drop the gun in hand", keys: ["KeyG"], touch: "Hold a slot, tap Drop" },
  hopOff: { label: "Hop off the card", keys: ["Space"], touch: "Hop off button (while gliding)" },
};

/** What each command or held control serves in the rules. Exhaustive over `Action["type"]`. */
export const ACTION_BINDINGS: Record<Action["type"], readonly CommandId[]> = {
  reload: ["reload"],
  melee: ["melee"],
  pickUp: ["pickUpNearest"],
  swap: ["selectGun0", "selectGun1", "swapGuns"],
  use: ["use0", "use1", "use2", "use3"],
  drop: ["dropActive"],
  hopOff: ["hopOff"],
};

export interface HeldBinding {
  /** Keyboard and mouse. */
  desktop: string;
  /** Touch. */
  touch: string;
}

/** Held controls. Exhaustive over `keyof Controls`. */
export const HELD_BINDINGS: Record<keyof Controls, HeldBinding> = {
  x: { desktop: "A / D or left / right arrow", touch: "Left stick, sideways" },
  y: { desktop: "W / S or up / down arrow", touch: "Left stick, up and down" },
  aim: { desktop: "Mouse position", touch: "Right stick direction" },
  fire: { desktop: "Hold the left mouse button", touch: "Right stick pulled past 70%" },
};

/** Fraction of the right stick's radius past which it fires. */
export const FIRE_PULL = 0.7;

const KEY_TO_COMMAND = new Map<string, CommandId>();
for (const [id, b] of Object.entries(COMMANDS) as [CommandId, Binding][]) {
  for (const k of b.keys) KEY_TO_COMMAND.set(k, id);
}

/** The command a key press raises, or null. */
export function commandForKey(code: string): CommandId | null {
  return KEY_TO_COMMAND.get(code) ?? null;
}

/** Move keys: [code, dx, dy]. */
export const MOVE_KEYS: readonly (readonly [string, number, number])[] = [
  ["KeyW", 0, -1],
  ["ArrowUp", 0, -1],
  ["KeyS", 0, 1],
  ["ArrowDown", 0, 1],
  ["KeyA", -1, 0],
  ["ArrowLeft", -1, 0],
  ["KeyD", 1, 0],
  ["ArrowRight", 1, 0],
];
