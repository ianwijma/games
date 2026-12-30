/** How big everything of a machine is, worked out from its drums. Centimetres. Pure. */
import type { Point } from "@games/stage";
import type { Tray } from "./coins";

/** The drums that a machine has. */
export interface DrumSet {
  drums: number;
  /** Signs around each of them. */
  places: number;
  /** One drum, and one sign on it. */
  wide: number;
  high: number;
  /** Between two drums. */
  gap: number;
}

/** The front of the drums lies a bit behind the front of the machine, which is at z = 0. */
export const FRONT = -0.9;
/** So much of the signs above and below the line is in the window, in signs from the line. */
const SEEN = 1.42;
export const ROD = 7.4;
export const BALL = 1.05;

export interface SlotSize extends DrumSet {
  radius: number;
  /** Half of the window: how wide and how high. The line is at y = 0. */
  halfWidth: number;
  halfHeight: number;
  tray: Tray;
  /** The foot of the lever, and how far to the right it reaches. */
  lever: { foot: Point; reach: number };
  /** The middle of a drum, and the height of a row: 1 is above the line, -1 below. */
  drumX(drum: number): number;
  rowY(row: number): number;
}

export function sizeOf(set: DrumSet): SlotSize {
  const { drums, places, wide, high, gap } = set;
  const radius = (places * high) / (2 * Math.PI);
  const rowY = (row: number) => radius * Math.sin((row * 2 * Math.PI) / places);
  const halfWidth = (drums * wide + (drums - 1) * gap) / 2 + 0.3;
  const halfHeight = rowY(SEEN);
  const x = halfWidth + 2.5;
  return {
    ...set,
    ...{ radius, halfWidth, halfHeight, rowY },
    tray: {
      half: halfWidth,
      floor: -halfHeight - 5.4,
      deep: [0.2, 5.9],
      chute: [0, -halfHeight - 2.1, 0.2],
    },
    lever: { foot: [x, -0.8, -2.4], reach: x + BALL + 0.1 },
    drumX: (drum) => (drum - (drums - 1) / 2) * (wide + gap),
  };
}

/** How far the lever leans to you when it is so far down: from a bit back to a bit past flat. */
export const leans = (lever: number) => -0.26 + lever * 1.95;
/** Where its ball is then. */
export function ballAt({ lever }: SlotSize, at: number): Point {
  const a = leans(at);
  const [x, y, z] = lever.foot;
  return [x, y + Math.cos(a) * ROD, z + Math.sin(a) * ROD];
}
