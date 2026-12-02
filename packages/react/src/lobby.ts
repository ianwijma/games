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
 * Players Start needs: the game's lobby hook for this config, else the definition's minimum.
 * While the config is still unknown (null) the hook is asked with `defaultConfig` and the larger
 * of the two answers wins, so Start is never enabled early for a lone owner.
 */
export function minPlayersFor<C>(
  definitionMin: number,
  lobby: { minPlayers?(config: C): number } | undefined,
  config: C | null,
  defaultConfig?: C,
): number {
  if (!lobby?.minPlayers) return definitionMin;
  if (config !== null) return lobby.minPlayers(config);
  if (defaultConfig === undefined) return definitionMin;
  return Math.max(definitionMin, lobby.minPlayers(defaultConfig));
}

/** The label on Start while players are missing. */
export function startLabel(needed: number, minPlayers: number): string {
  if (needed <= 0) return "Start";
  return `Start (needs ${minPlayers} ${minPlayers === 1 ? "player" : "players"})`;
}

/** Seats the lobby draws when a game has not asked for all of them. */
export const DEFAULT_LOBBY_SEATS = 6;
/** With all seats drawn, more than this many get the compact grid. */
export const COMPACT_SEATS_ABOVE = 8;

/**
 * How the lobby draws its seats. By default: up to `DEFAULT_LOBBY_SEATS`, normal size, whatever
 * the game's `maxPlayers`. A game opts in to every seat (and the compact grid for many) with
 * `lobby.allSeats`, so one game's lobby never changes another's.
 */
export function seatLayout(
  maxPlayers: number,
  seated: number,
  lobby?: { allSeats?: boolean },
): { open: number; compact: boolean } {
  const all = lobby?.allSeats === true;
  const shown = all ? maxPlayers : Math.min(maxPlayers, DEFAULT_LOBBY_SEATS);
  return { open: Math.max(0, shown - seated), compact: all && maxPlayers > COMPACT_SEATS_ABOVE };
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
