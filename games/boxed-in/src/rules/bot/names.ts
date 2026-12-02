/**
 * Bot seats: their ids and names. A bot's id is `bot:<index into BOT_NAMES>`, so every device can
 * name a bot from the id alone (the results screen has nothing else). Relay ids never contain a
 * colon, so the two cannot collide.
 */
import type { PlayerId } from "@games/game";

/** One per seat at most: a round never holds more than 19 bots. */
export const BOT_NAMES = [
  "Alt-F4 Fred",
  "Rage Quit Rita",
  "AFK Andy",
  "GG Gary",
  "No-Scope Nora",
  "Sir Lootsalot",
  "Patch Notes Pete",
  "Respawn Ron",
  "Widget",
  "Pixel",
  "Sir Clanks",
  "Toaster",
  "Beep Boopington",
  "Captain Lag",
  "Ctrl-Alt-Dave",
  "Noodle.exe",
  "Error 404",
  "Buffer Bob",
  "Cardboard Carl",
  "Wall-Hugger",
] as const;

const PREFIX = "bot:";

export function botId(nameIndex: number): PlayerId {
  return `${PREFIX}${nameIndex}` as PlayerId;
}

export function isBotId(id: string | null | undefined): boolean {
  return typeof id === "string" && id.startsWith(PREFIX);
}

/** The display name of a bot id, or null for a person's id. */
export function botName(id: string | null | undefined): string | null {
  if (!isBotId(id)) return null;
  const index = Number((id as string).slice(PREFIX.length));
  return BOT_NAMES[index] ?? "Bot";
}
