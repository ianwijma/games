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

/** A colour by index; any whole number, the palette repeats. */
export function seatColour(seat: number): string {
  return PALETTE[((seat % PALETTE.length) + PALETTE.length) % PALETTE.length] as string;
}

/**
 * A character's colour (2C, d165): `PALETTE[n mod 10]`, `n` the character's creation order in the
 * world (0 for the first). Ids are "c" and a number that counts up from 1 (`nextChar`), so `n` is
 * that number minus one. Derived, never stored, so a save, a rename, a reassign or a seat change
 * keeps it, and the first 10 characters of a world all differ. At 20 players two share a colour;
 * the name tells them apart. An id with no number gets `fallback`.
 */
export function characterColour(characterId: string | undefined, fallback = 0): string {
  const n = characterId === undefined ? Number.NaN : Number(/^c(\d{1,6})$/.exec(characterId)?.[1]);
  return seatColour(Number.isFinite(n) ? Math.max(0, n - 1) : fallback);
}

/** The colour of the player in `seat` of a round: its character's, else the seat index's. */
export function playerColour(
  round: { seats: readonly string[]; plays: Record<string, { c: string } | undefined> },
  seat: number,
): string {
  const id = round.seats[seat];
  const book = round.plays as Record<string, { c: string } | undefined> | undefined;
  const plays = id !== undefined && book && Object.hasOwn(book, id) ? book[id] : undefined;
  return characterColour(plays?.c, seat);
}
