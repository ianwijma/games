/**
 * Every number and refusal text of the cheats (test tools, 1C) in one block. Shared by the host
 * appliers (`host.ts`) and the page list (`page.ts`). The rules never import this file; the numbers
 * the rules themselves read (`State.rate`'s upper bound, the lowest zoom) are in `tuning.ts`.
 * Refusals are at most as long as `LONGEST_MESSAGE`, so a verdict never outgrows its reserve.
 */
export const CHEAT = {
  /** The time rates: 0 pauses. */
  rates: [0, 1, 2, 3, 5, 10],
  /** The walking speeds. */
  speeds: [1, 2, 3],
  maxBots: 8,
  /** A bot thinks again every this many ticks (2 s). */
  botThinkTicks: 60,
  /** A bot looks for ore and trees this far from itself, tiles. */
  botReachTiles: 12,
  /** A bot stops and works when this close to its tile, tiles (inside the work reach). */
  botWorkTiles: 2,
  giveMin: 1,
  giveMax: 999,
  /** What money can be set to. */
  moneyMax: 9_999_999,
  dayMin: 1,
  dayMax: 99,
  /** Refill covers the player's chunk and this many chunks around it each way (3x3). */
  refillChunks: 1,
} as const;

/** What a refused call says. */
export const REFUSE = {
  unknown: "Unknown cheat.",
  badArgs: "That is not a valid value.",
  noRoom: "Not enough room.",
  notDay: "Only while the day runs.",
  met: "The quota is already met.",
  over: "The round is over.",
  notATile: "That is not a tile.",
  offMap: "That tile is off the map.",
  blocked: "That tile is blocked.",
  notChest: "That is not a chest.",
  tooManyBots: "Eight bots at most.",
  full: "World is full.",
} as const;
