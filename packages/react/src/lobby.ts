import type { SessionPlayer } from "@games/game";

/**
 * How many more players Start needs. A real-time round counts only connected players (the host
 * plays with the connected seats it sees when it accepts Start); a turn-based game counts everyone.
 */
export function playersNeeded(
  players: readonly Pick<SessionPlayer, "connected">[],
  minPlayers: number,
  realtime: boolean,
): number {
  const counted = realtime ? players.filter((p) => p.connected).length : players.length;
  return Math.max(0, minPlayers - counted);
}

/**
 * What a real-time page shows while the room is not in the lobby. A seat that is not in the running
 * round (it joined after Start, or came back from the lobby mid-round) waits: no game view and no
 * input. Once the round has ended everyone sees the results.
 */
export function roundScreen(
  phase: "playing" | "ended",
  view: { seat: number | null } | null,
): "loading" | "waiting" | "board" {
  if (view === null) return "loading";
  if (phase === "playing" && view.seat === null) return "waiting";
  return "board";
}
