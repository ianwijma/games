import type { ChatMessage, ChatSendResult, PlayerId } from "@games/game";

/** From this width the chat sits beside the table, open, instead of behind its button. */
export const CHAT_DOCK_QUERY = "(min-width: 1000px)";

/**
 * Messages the player has not seen: from others, newer than the last one seen (`seen`, an id) and
 * not older than `since` (when this device entered the room, relay clock), so the history handed
 * over after a join or reload does not count. Counted on the device; nothing is sent.
 */
export function unreadCount(
  messages: readonly ChatMessage[],
  seen: string | null,
  me: PlayerId | null,
  since = Number.NEGATIVE_INFINITY,
): number {
  const at = seen === null ? -1 : messages.findIndex((m) => m.id === seen);
  // A seen message that scrolled out of the kept history: everything kept is newer than it.
  let count = 0;
  for (const m of messages.slice(at + 1)) if (m.from !== me && m.at >= since) count++;
  return count;
}

/** The id of the newest message the host passed on; one still being sent has no lasting id. */
export function lastPassedOn(messages: readonly ChatMessage[]): string | null {
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i];
    if (m && m.state === undefined) return m.id;
  }
  return null;
}

/** The number on the button: never wider than two characters. */
export const unreadLabel = (count: number) => (count > 9 ? "9+" : String(count));

/** What the player reads when a message was not sent; null when it was. */
export function sendNote(result: ChatSendResult): string | null {
  if (result === "offline") return "Not connected. Try again in a moment.";
  if (result === "slow") return "Slow down a moment.";
  return null;
}
