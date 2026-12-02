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
  | "heal"
  | "dropActive"
  | "hopOff";

export interface Binding {
  /** What the player sees in help text. */
  label: string;
  /** One or two words for the desktop key hint line; commands without one are not listed there. */
  short?: string;
  /** `KeyboardEvent.code` values. */
  keys: readonly string[];
  /** Mouse button, when the command has one. */
  mouse?: "left" | "right";
  /** Where the touch screen has it. Plain words, for the checkable table. */
  touch: string;
}

/** One row per command. */
export const COMMANDS: Record<CommandId, Binding> = {
  reload: { label: "Reload", short: "reload", keys: ["KeyR"], touch: "Reload button" },
  melee: {
    label: "Melee",
    short: "melee",
    keys: ["KeyF"],
    mouse: "right",
    touch: "Melee button",
  },
  pickUpNearest: {
    label: "Look at, then pick up, the nearest card",
    short: "pick up",
    keys: ["KeyE"],
    touch: "Tap the card to flip it, tap it again to take it",
  },
  selectGun0: { label: "Hold gun 1", keys: ["Digit1"], touch: "Tap gun slot 1" },
  selectGun1: { label: "Hold gun 2", keys: ["Digit2"], touch: "Tap gun slot 2" },
  swapGuns: {
    label: "Swap guns",
    short: "swap",
    keys: ["KeyQ"],
    touch: "Tap the gun slot that is not in hand",
  },
  heal: { label: "Use a bandage", short: "heal", keys: ["KeyH"], touch: "Tap the bandage slot" },
  dropActive: {
    label: "Drop the gun in hand",
    short: "drop",
    keys: ["KeyG"],
    touch: "Hold a slot, tap Drop",
  },
  hopOff: { label: "Hop off the card", keys: ["Space"], touch: "Hop off button (while gliding)" },
};

/** What each command or held control serves in the rules. Exhaustive over `Action["type"]`. */
export const ACTION_BINDINGS: Record<Action["type"], readonly CommandId[]> = {
  reload: ["reload"],
  melee: ["melee"],
  pickUp: ["pickUpNearest"],
  swap: ["selectGun0", "selectGun1", "swapGuns"],
  use: ["heal"],
  drop: ["dropActive"],
  hopOff: ["hopOff"],
  // Backing a bot is a tap on the betting panel: no key.
  bet: [],
  // Dev cheats are buttons in the dev panel: no key.
  cheat: [],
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
  fire: { desktop: "Hold the left mouse button", touch: "Right stick pulled past 60%" },
};

/** Fraction of the right stick's radius past which it fires. */
export const FIRE_PULL = 0.6;

const KEY_TO_COMMAND = new Map<string, CommandId>();
for (const [id, b] of Object.entries(COMMANDS) as [CommandId, Binding][]) {
  for (const k of b.keys) KEY_TO_COMMAND.set(k, id);
}

/** The command a key press raises, or null. */
export function commandForKey(code: string): CommandId | null {
  return KEY_TO_COMMAND.get(code) ?? null;
}

/** A key code as the player reads it: "KeyE" is "E", "Digit1" is "1". */
export function keyLabel(code: string): string {
  if (code.startsWith("Key")) return code.slice(3);
  if (code.startsWith("Digit")) return code.slice(5);
  return code;
}

/** The key that raises a command, as a label, or undefined. */
export function commandKey(id: CommandId): string | undefined {
  const k = COMMANDS[id].keys[0];
  return k ? keyLabel(k) : undefined;
}

/** The slot a number or letter key chooses: gun 1, gun 2, bandages. Melee has no key. */
const SLOT_COMMAND: Partial<Record<0 | 1 | 2 | 3, CommandId>> = {
  0: "selectGun0",
  1: "selectGun1",
  3: "heal",
};

/** The key label shown on a slot, or undefined when the slot has none. */
export function slotKey(slot: 0 | 1 | 2 | 3): string | undefined {
  const id = SLOT_COMMAND[slot];
  return id ? commandKey(id) : undefined;
}

/** The order of the desktop hint line. */
const HELP_ORDER: readonly CommandId[] = [
  "pickUpNearest",
  "reload",
  "melee",
  "swapGuns",
  "dropActive",
  "heal",
];

/** "E pick up · R reload · F melee · Q swap · G drop · H heal", built from the table above. */
export function helpLine(): string {
  const parts: string[] = [];
  for (const id of HELP_ORDER) {
    const key = commandKey(id);
    const short = COMMANDS[id].short;
    if (key && short) parts.push(`${key} ${short}`);
  }
  return parts.join(" · ");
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
