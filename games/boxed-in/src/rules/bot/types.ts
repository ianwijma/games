/**
 * What a bot remembers between ticks. It lives in `State.bots`, so it is saved with the round and
 * must stay small (plain JSON, short keys, numbers rounded, no growing lists): 19 of these go into
 * every save.
 */

/** How a bot plays. Never shown to players. */
export const PERSONALITIES = [
  "brawler",
  "scavenger",
  "prepper",
  "patcher",
  "camper",
  "wildcard",
] as const;
export type Personality = (typeof PERSONALITIES)[number];

/** What a bot is busy with (`BotMem.m`). Only the brain reads it; kept for hysteresis and tests. */
export const MODE = {
  fresh: 0,
  glide: 1,
  loot: 2,
  lid: 3,
  fight: 4,
  flee: 5,
  heal: 6,
  hold: 7,
  roam: 8,
  chase: 9,
  unstick: 10,
} as const;

export interface BotMem {
  /** Index into `PERSONALITIES`. */
  k: number;
  /** The bot's own random state, so its dice never shift anyone's bullet spread. */
  rng: number;
  /** Held controls `[x, y, aim, fire 0|1]`, kept between two thinks. */
  c: [x: number, y: number, aim: number, fire: number];
  /** `MODE`; `fresh` until its first think. */
  m: number;
  /** Where it is heading `[x, y, until tick]`. While gliding: `[hop-off tick, 0, 0]`. */
  g: [x: number, y: number, until: number];
  /** Health at its last think, rounded up: less now means it was hurt. */
  h: number;
  /** Where it stood at the last progress check (once a second), to notice being stuck. */
  p: [x: number, y: number];
  /** The foe it tracks: `[seat, x, y, tick last seen, first tick it may fire]`. */
  t?: [seat: number, x: number, y: number, seen: number, ready: number];
  /**
   * A direction it noticed something in (a sound, a hit), the tick it stops looking there, and 1
   * when it was hurt by someone (it counts as hurt until then).
   */
  n?: [angle: number, until: number, hurt?: 1];
  /** Cards it flipped and left: at most `IGNORE_MAX` ids, oldest first. */
  x?: number[];
  /** The card it waits to take `[loot id, tick it was first in reach]`; see `BOT_TAKE_WAIT_TICKS`. */
  w?: [loot: number, since: number];
}

export const IGNORE_MAX = 4;
