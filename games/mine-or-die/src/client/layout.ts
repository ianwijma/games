/**
 * The screen's corners (spec 1A, "Chat spot"; layout reference: the "After" half of
 * `docs/mine-or-die/mockups/screen-corners.webp`). These numbers are the ones `mine-or-die.css`
 * sets as custom properties; a test keeps the two together.
 */

/** The hotbar's height, px, without the bottom safe-area inset. */
export const HOTBAR_H = 64;
/** The inventory button's size. Every tap target is at least 44 px. */
export const INV_BTN_H = 44;
export const INV_BTN_W = 48;
/** Air between the inventory button and the chat button above it. */
export const CHAT_GAP = 8;
/** The shell's closed chat button is a 48 px round piece, 8 px in from the screen's right edge. */
export const CHAT_SIZE = 48;
export const CHAT_INSET = 8;

/**
 * `RealtimeGameModule.chatLift`: the hotbar's height plus the inventory button's height plus 8 px,
 * so the shell's chat button never covers the hotbar or the inventory button. The shell adds the
 * bottom safe-area inset itself.
 */
export const CHAT_LIFT = `${HOTBAR_H + INV_BTN_H + CHAT_GAP}px`;

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Where the three bottom-right pieces sit on a screen with no safe-area insets. */
export function cornerRects(
  width: number,
  height: number,
): { hotbar: Rect; inventory: Rect; chat: Rect } {
  const lift = HOTBAR_H + INV_BTN_H + CHAT_GAP;
  return {
    hotbar: { x: 0, y: height - HOTBAR_H, w: width, h: HOTBAR_H },
    inventory: {
      x: width - CHAT_INSET - INV_BTN_W,
      y: height - HOTBAR_H - INV_BTN_H,
      w: INV_BTN_W,
      h: INV_BTN_H,
    },
    chat: {
      x: width - CHAT_INSET - CHAT_SIZE,
      y: height - lift - CHAT_SIZE,
      w: CHAT_SIZE,
      h: CHAT_SIZE,
    },
  };
}

export const overlaps = (a: Rect, b: Rect): boolean =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
