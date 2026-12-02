/**
 * Bots on the screen: names by seat, and the bets of a round that only bots are left in. Pure, so
 * the Board can keep it up to date from the event stream and the tests can read it.
 *
 * Bots sit in the last seats of the round's `ids` and are not lobby players: their names come from
 * their ids (`botName`), a person's from the lobby list.
 */
import type { PlayerId } from "@games/game";
import { botName, isBotId } from "../rules/bot/names";
import type { State } from "../rules/types";

/** The round's seats in order: the people first, then the bots. */
export function roundIds(
  game: { seats: readonly PlayerId[]; game: Pick<State, "ids"> } | null | undefined,
): readonly PlayerId[] {
  if (!game) return [];
  return game.game.ids && game.game.ids.length > 0 ? game.game.ids : game.seats;
}

/** What to show for one id: its name, and whether it is a bot. */
export function nameFor(
  id: PlayerId | null | undefined,
  players: readonly { id: PlayerId; name: string }[],
  fallback = "Player",
): { name: string; bot: boolean } {
  if (id === null || id === undefined) return { name: fallback, bot: false };
  const bot = botName(id);
  if (bot !== null) return { name: bot, bot: true };
  return { name: players.find((p) => p.id === id)?.name ?? fallback, bot: false };
}

/** Names and bot flags by seat. */
export function seatNames(
  ids: readonly PlayerId[],
  players: readonly { id: PlayerId; name: string }[],
): { names: string[]; bots: boolean[] } {
  const names: string[] = [];
  const bots: boolean[] = [];
  ids.forEach((id, i) => {
    const n = nameFor(id, players, `Player ${i + 1}`);
    names.push(n.name);
    bots.push(n.bot);
  });
  return { names, bots };
}

/** How many seats are people (the bots come after them). */
export function personCount(ids: readonly PlayerId[]): number {
  let n = 0;
  while (n < ids.length && !isBotId(ids[n])) n++;
  return n;
}

// -- bets -----------------------------------------------------------------------

/** `picks[seat]` when the person left the room: they cannot vote. */
export const PICK_LEFT = -2;

/** The UI's view of `State.bet`. `picks[seat]`: the bot backed, -1 none, -2 left the room. */
export interface BetUi {
  /** Tick the bets close. */
  until: number;
  /** The rush has started: the bets are closed. */
  rushed: boolean;
  picks: number[];
}

/** Read from the (replica of the) round state every frame: the one source of truth. Or null. */
export function betFromState(state: Pick<State, "bet">): BetUi | null {
  const b = state.bet;
  if (!b) return null;
  return { until: b.until, rushed: b.rush > 0, picks: [...b.picks] };
}

/** A string that changes when the bets do. */
export function betKey(bet: BetUi | null): string {
  return bet ? `${bet.until}|${bet.rushed ? 1 : 0}|${bet.picks.join(",")}` : "";
}

/** The person at `seat` can vote: they are in the room (not -2). */
export function canVote(bet: Pick<BetUi, "picks">, seat: number | null): boolean {
  return seat !== null && seat >= 0 && (bet.picks[seat] ?? PICK_LEFT) !== PICK_LEFT;
}

/** The bot seat `seat` backs, -1 for none (also for someone who left). */
export function pickOf(bet: Pick<BetUi, "picks"> | null, seat: number | null): number {
  if (!bet || seat === null) return -1;
  return Math.max(-1, bet.picks[seat] ?? -1);
}

/** How many people back each bot seat. */
export function backerCounts(picks: readonly number[]): Map<number, number> {
  const out = new Map<number, number>();
  for (const on of picks) if (on >= 0) out.set(on, (out.get(on) ?? 0) + 1);
  return out;
}

/** The person seats that backed `winner` (a bot seat). */
export function backersOf(picks: readonly number[], winner: number): number[] {
  const out: number[] = [];
  picks.forEach((on, seat) => {
    if (on === winner && winner >= 0) out.push(seat);
  });
  return out;
}

/** Seconds left on the bets, rounded up, never below 0. */
export function betSecondsLeft(until: number, tick: number, tickRate: number): number {
  return Math.max(0, Math.ceil((until - tick) / tickRate));
}
