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

/** Gap between the open sheet and the edges of what the player can see (px). */
export const SHEET_GAP = 8;

/** Everything `sheetPlacement` needs, all in px and all in client (viewport) coordinates. */
export interface SheetBox {
  /** `visualViewport.offsetTop` and `.height`: the part of the page the player can see. */
  vvTop: number;
  vvHeight: number;
  /** `window.innerHeight`. */
  innerHeight: number;
  /** The panel's containing block, measured: its top edge and its height. */
  cbTop: number;
  cbHeight: number;
}

/**
 * THE invariant for the open sheet while the keyboard is up: its bottom edge is SHEET_GAP above the
 * bottom edge of the visual viewport, and its height is capped so its top edge never goes above the
 * top of it. It is placed by its BOTTOM edge, in the coordinates of its own containing block
 * (`cbTop` + `cbHeight` is measured, so a transformed ancestor, the board's own box, or a layout
 * viewport that the browser scrolled or shrank all give the same answer). The panel's own height
 * is never an input: a height measured mid-animation or before the content settled cannot misplace
 * it. Returns null when the visible area is as tall as the containing block, i.e. no keyboard: the
 * stylesheet places the sheet then.
 */
export function sheetPlacement(box: SheetBox): { bottom: number; maxHeight: number } | null {
  const { vvTop, vvHeight, innerHeight, cbTop, cbHeight } = box;
  if (vvHeight >= Math.max(innerHeight, cbHeight) - 1) return null;
  const maxHeight = Math.max(0, vvHeight - 2 * SHEET_GAP);
  const bottom = cbTop + cbHeight - (vvTop + vvHeight) + SHEET_GAP;
  return { bottom: Math.round(bottom), maxHeight: Math.round(maxHeight) };
}

/** The number on the button: never wider than two characters. */
export const unreadLabel = (count: number) => (count > 9 ? "9+" : String(count));

/** What the player reads when a message was not sent; null when it was. */
export function sendNote(result: ChatSendResult): string | null {
  if (result === "offline") return "Not connected. Try again in a moment.";
  if (result === "slow") return "Slow down a moment.";
  return null;
}
