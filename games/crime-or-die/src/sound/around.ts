/** Where whoever plays is, for everything there is to hear: how far away it is, on which side, and what is in between. */
import type { World } from "../play/world";
import type { Weather } from "../sky/weather";
import type { Hear } from "./mixer";

/** What of the sky can be heard. */
export interface SkyNow {
  hour: number;
  weather: Weather;
  /** Lightning, from 0 to 1. */
  flash: number;
}
/** Metres to one side at which something is all the way there, and how far that is at most: never in one ear alone. */
const [ASIDE, MOST_ASIDE] = [26, 0.8];
/** What is left of what happens on the other side of a wall, and nothing of it above so many hertz. */
export const WALL = { loud: 0.32, dull: 750 } as const;
const OPEN = 15000;

export interface Here {
  x: number;
  y: number;
  /** A wall is between them and the street. */
  indoors: boolean;
}
export function hereOf(world: World): Here {
  const { x, y } = world.focus();
  return { x, y, indoors: world.shop !== 0 || world.aboard };
}
/**
 * What is left of a sound from there, or null when it is too far away: `reach` metres is where it ends. `inside`: it is in the
 * same room, so there is no wall.
 */
export function hearFrom(
  { x, y, indoors }: Here,
  at: { x: number; y: number },
  reach: number,
  loud = 1,
  inside = false,
): Hear | null {
  const [dx, dy] = [at.x - x, at.y - y];
  const far = Math.hypot(dx, dy);
  const near = 1 - far / reach;
  if (near <= 0) return null;
  const wall = indoors && !inside;
  return {
    loud: loud * near ** 1.7 * (wall ? WALL.loud : 1),
    side: Math.max(-MOST_ASIDE, Math.min(MOST_ASIDE, dx / ASIDE)),
    // Air takes the high notes first.
    dull: Math.min(wall ? WALL.dull : OPEN, 400 + OPEN * near ** 1.6),
  };
}
