/**
 * Player colours (d165, d167): ten light colours that read on the dark Furnace Night ground and on
 * the black outline of the art. None is the brass amber, the danger red or the felt green of
 * `docs/design.md`, and none ever means "error", "turn" or "away". The name over the head is the
 * second signal, so no shape badges. The designer fixes the exact values at G1; the palette test
 * keeps the rules.
 */
export const PALETTE: readonly string[] = [
  "#f28c28", // orange
  "#4f9dff", // blue
  "#ff7ab8", // pink
  "#a78bfa", // violet
  "#4fd8e0", // cyan
  "#f2efe6", // cream
  "#b6e04a", // lime
  "#d94fe0", // magenta
  "#fff176", // lemon
  "#ff8f7a", // salmon
];

/** A player's colour: by index in the round's seat order, derived, never stored (before 2B). */
export function seatColour(seat: number): string {
  return PALETTE[((seat % PALETTE.length) + PALETTE.length) % PALETTE.length] as string;
}
