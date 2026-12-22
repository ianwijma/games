/**
 * The chat's colour for each player (2C, d165): the shell asks `seatColours(player, seat)` for the
 * colour of a name in the chat. A player's colour is the one of its character (`playerColour`), which
 * only the round's head knows, so the board notes it here on every render and the module hands the
 * chat this function (the `SeatColours` function form) instead of the plain palette. The same player
 * is then the same colour on the board and in the chat, however many characters the world has made.
 */
import { playerColour, seatColour } from "../palette";
import type { Head } from "../types";

let colours = new Map<string, string>();
/** The head's `seats` and `plays` the map was made from: nothing is made again until they change. */
let from: { seats: unknown; plays: unknown } | null = null;

/** Notes who plays which character in the round on screen. Cheap to call on every render. */
export function noteChatColours(head: Pick<Head, "seats" | "plays">): void {
  if (from && from.seats === head.seats && from.plays === head.plays) return;
  from = { seats: head.seats, plays: head.plays };
  const next = new Map<string, string>();
  head.seats.forEach((id, seat) => {
    next.set(id, playerColour(head, seat));
  });
  colours = next;
}

/**
 * The module's `seatColours` (the function form of `SeatColours`): a player's character colour, else
 * the seat's palette colour.
 */
export const chatSeatColours = (player: string, seat: number): string =>
  colours.get(player) ?? seatColour(seat);
