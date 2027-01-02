/**
 * Where a card on the ground is, for a mouse click: the card as it is drawn (a CARD_W x CARD_H
 * rectangle turned by a small per-card angle), not a circle around its centre. Pure.
 */

/** A card on the ground, in world units. */
export const CARD_W = 1;
export const CARD_H = 1.4;

/** The slight turn each card lies at, from its id (radians, -0.25..0.25). */
export function lootRotation(id: number): number {
  return (((id * 37) % 17) / 17) * 0.5 - 0.25;
}

/** A revealed (flipped) card is drawn upright and this much larger (render.ts `drawFlipped`). */
export const REVEALED_SCALE = 1.15;

/** How a card is drawn: the scale (pixels per world unit) and turn, for a revealed card or not. */
export function cardPose(
  id: number,
  revealed: boolean,
  scale: number,
): { scale: number; rot: number } {
  return revealed ? { scale: scale * REVEALED_SCALE, rot: 0 } : { scale, rot: lootRotation(id) };
}

/**
 * True when the screen point `(px, py)` is on the card centred at `(cx, cy)` (screen pixels) drawn at
 * `scale` pixels per world unit and turned by `rot`. `pad` grows the rectangle on every side (pixels).
 */
export function hitCard(
  px: number,
  py: number,
  cx: number,
  cy: number,
  scale: number,
  rot: number,
  pad = 0,
): boolean {
  const dx = px - cx;
  const dy = py - cy;
  // Into the card's own frame: undo its turn.
  const c = Math.cos(rot);
  const s = Math.sin(rot);
  const lx = dx * c + dy * s;
  const ly = -dx * s + dy * c;
  return Math.abs(lx) <= (CARD_W * scale) / 2 + pad && Math.abs(ly) <= (CARD_H * scale) / 2 + pad;
}
