/**
 * A controller (feedback 252): what its sticks and buttons say, what they do while somebody plays, and what is written on them.
 * No screen and no browser: `pads.ts` asks for it on every picture, and `padmenus.tsx` walks over buttons with it.
 */
import type { Does } from "../play/keys";

/** In the order in which a browser counts them, by where they are on one of Xbox. */
const ORDER = [
  ...(["a", "b", "x", "y", "lb", "rb", "lt", "rt", "view", "menu", "l3", "r3"] as const),
  ...(["up", "down", "left", "right"] as const),
] as const;
export type Button = (typeof ORDER)[number];
/** What a browser gives for one that is plugged in. */
export interface PadState {
  id: string;
  axes: readonly number[];
  buttons: readonly { pressed: boolean; value: number }[];
}

/** What they do while somebody plays. The triggers and sticks are in `play.tsx`: those are more or less, and not on or off. */
export const DOES_WHAT: Readonly<Partial<Record<Button, Does>>> = {
  ...{ a: "hand", x: "deal", y: "use", lb: "arms", view: "map", menu: "apps" },
  ...{ up: "apps", right: "wear", down: "drop", left: "rob", l3: "further", r3: "closer" },
};
/** What they would be sorry for. A thumb slips over the cross easily, so these only count after so many milliseconds. */
export const SLOW: ReadonlySet<Button> = new Set<Button>(["down", "left"]);
export const HELD_FOR = 400;
/** B is for what they drive, and otherwise to get away from a bed, a cell or the ground: those are never there together. */
export const ON_B: readonly Does[] = ["special", "leave"];
/** What two of them do only at the wheel. On foot they do what is on the list above. */
export const AT_WHEEL: Readonly<Partial<Record<Button, Does>>> = { l3: "horn", up: "radio" };
/** The button for something, or null. */
export const buttonFor = (does: Does): Button | null =>
  ON_B.includes(does)
    ? "b"
    : (ORDER.find((b) => AT_WHEEL[b] === does || (b !== "up" && DOES_WHAT[b] === does)) ?? null);

export type Brand = "xbox" | "sony" | "nintendo";
export function brandOf(id: string): Brand {
  if (/054c|sony|dual(?:shock|sense)|playstation|^wireless controller/i.test(id)) return "sony";
  return /057e|nintendo|joy-?con|switch|pro controller/i.test(id) ? "nintendo" : "xbox";
}
const ARROWS = { up: "↑", down: "↓", left: "←", right: "→" } as const;
const WRITTEN: Readonly<Record<Brand, Readonly<Record<Button, string>>>> = {
  xbox: {
    ...{ a: "A", b: "B", x: "X", y: "Y", lb: "LB", rb: "RB", lt: "LT", rt: "RT" },
    ...{ view: "View", menu: "Menu", l3: "LS", r3: "RS", ...ARROWS },
  },
  sony: {
    ...{ a: "✕", b: "○", x: "□", y: "△", lb: "L1", rb: "R1", lt: "L2", rt: "R2" },
    ...{ view: "Create", menu: "Options", l3: "L3", r3: "R3", ...ARROWS },
  },
  // Here A is on the right, and B below.
  nintendo: {
    ...{ a: "B", b: "A", x: "Y", y: "X", lb: "L", rb: "R", lt: "ZL", rt: "ZR" },
    ...{ view: "−", menu: "+", l3: "LS", r3: "RS", ...ARROWS },
  },
};
/** What is written on that button. */
export const writtenOn = (button: Button, brand: Brand): string => WRITTEN[brand][button];

/** How far a stick is out, from 0 to 1, and which way. */
export interface Stick {
  x: number;
  y: number;
  far: number;
  way: number;
}
/** Of a stick: below the first is a hand that rests on it, and from the second on it is all the way. Few reach their corner. */
const [REST, FULL] = [0.18, 0.92] as const;
const stickOf = (x = 0, y = 0): Stick => {
  const out = Math.hypot(x, y);
  const far = Math.min(1, Math.max(0, (out - REST) / (FULL - REST)));
  const part = out > 0 ? far / out : 0;
  return { x: x * part, y: y * part, far, way: Math.atan2(y, x) };
};
/** How sharp it turns towards where the stick points: all the way from a third of a radian on. No car wobbles with this. */
const SHARP = 3;
/**
 * What the stick makes of the wheel of a car, from -1 to 1. `dir`: which way the car looks, when they push the stick where it
 * should go. Null: left and right is left and right, and a little is very little.
 */
export function steerOf({ x, far, way }: Stick, dir: number | null): number {
  if (dir === null) return x * (0.4 + 0.6 * Math.abs(x));
  const off = Math.atan2(Math.sin(way - dir), Math.cos(way - dir));
  return far > 0.3 ? Math.max(-1, Math.min(1, off * SHARP)) : 0;
}
/** A trigger is pressed from the first on, and up again below the second. So it does not flutter in between. */
const [PULLED, LOOSE] = [0.35, 0.2] as const;
/** Enough of a push to say that this is the one they play with. */
const MOVED = 0.3;

/** One controller, or the last one of many that somebody used. */
export class Controller {
  left = stickOf();
  right = stickOf();
  /** The triggers, from 0 to 1. */
  lt = 0;
  rt = 0;
  brand: Brand = "xbox";
  private readonly down = new Set<Button>();
  private at = -1;

  on(button: Button): boolean {
    return this.down.has(button);
  }
  /** What somebody pressed and let go since the last time, and whether they used it at all. Null: there is none. */
  read(
    pads: readonly (PadState | null)[],
  ): { pressed: Set<Button>; released: Set<Button>; used: boolean } | null {
    const uses = (p: PadState | null) =>
      p?.buttons.some((b) => b.pressed || b.value > PULLED) === true ||
      p?.axes.slice(0, 4).some((a) => Math.abs(a) > MOVED) === true;
    if (!uses(pads[this.at] ?? null)) {
      const other = pads.findIndex(uses);
      if (other >= 0) this.at = other;
      else if (!pads[this.at]) this.at = pads.findIndex(Boolean);
    }
    const pad = pads[this.at] ?? null;
    const now = new Set<Button>();
    ORDER.forEach((button, n) => {
      const b = pad?.buttons[n];
      if (!b) return;
      const trigger = button === "lt" || button === "rt";
      const pulled = b.value > (this.down.has(button) ? LOOSE : PULLED);
      if (trigger ? pulled : b.pressed) now.add(button);
    });
    const released = new Set([...this.down].filter((b) => !now.has(b)));
    const pressed = new Set([...now].filter((b) => !this.down.has(b)));
    this.down.clear();
    for (const b of now) this.down.add(b);
    const [lx, ly, rx, ry] = pad?.axes ?? [];
    this.left = stickOf(lx, ly);
    this.right = stickOf(rx, ry);
    this.lt = pad?.buttons[6]?.value ?? 0;
    this.rt = pad?.buttons[7]?.value ?? 0;
    if (!pad) return released.size > 0 ? { pressed, released, used: false } : null;
    this.brand = brandOf(pad.id);
    return { pressed, released, used: uses(pad) };
  }
}

export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}
export type Way = "up" | "down" | "left" | "right";
/** More than anything on one screen is away, so whatever is in line comes first. */
const ASIDE = 100_000;
/**
 * Which of these is next to this one, that way. What lies right in line with it goes before what is closer but aside. Null:
 * there is nothing more on that side.
 */
export function nextTo(from: Box, all: readonly Box[], way: Way): number | null {
  const flat = way === "left" || way === "right";
  const sign = way === "up" || way === "left" ? -1 : 1;
  // Along the way they go, and across it.
  const middle = (b: Box) => (flat ? (b.left + b.right) / 2 : (b.top + b.bottom) / 2);
  const span = (b: Box): [number, number] => (flat ? [b.top, b.bottom] : [b.left, b.right]);
  const [a0, a1] = span(from);
  let [best, least] = [null as number | null, Number.POSITIVE_INFINITY];
  all.forEach((b, n) => {
    const far = (middle(b) - middle(from)) * sign;
    if (far < 2) return;
    const [b0, b1] = span(b);
    const aside = Math.max(0, b0 - a1, a0 - b1);
    const off = Math.abs((b0 + b1) / 2 - (a0 + a1) / 2);
    const cost = far + off * 0.3 + (aside > 0 ? ASIDE + aside * 4 : 0);
    if (cost < least) [best, least] = [n, cost];
  });
  return best;
}
