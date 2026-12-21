/**
 * The vote to end the day early: once today's earnings meet the quota (d99) the seated players may
 * vote, and when every one of them has, the day ends at once through the normal day-end path.
 * `votes` holds player ids, sorted, at most four. It is reset at each day start.
 */
import { GameError, type PlayerId } from "@games/game";
import type { ActionContext, RealtimeContext, TickInput } from "@games/realtime";
import { M } from "./messages";
import type { Action, Controls, Event, State } from "./types";

const sameList = (a: readonly string[], b: readonly string[]): boolean =>
  a.length === b.length && a.every((v, i) => v === b[i]);

/** A player votes or takes the vote back. Idempotent: a repeat changes nothing and says nothing. */
export function voteEndDay(
  state: State,
  actor: PlayerId,
  a: Extract<Action, { type: "voteEndDay" }>,
  ctx: ActionContext<Event>,
): void {
  if (a.on && state.earned < state.quota) throw new GameError(M.meetQuotaFirst);
  const has = state.votes.includes(actor);
  if (a.on === has) return;
  state.votes = a.on ? [...state.votes, actor].sort() : state.votes.filter((v) => v !== actor);
  ctx.emit({ t: "votes", votes: [...state.votes] });
}

/**
 * Each tick: players who are not seated any more lose their vote, and the vote is complete when
 * every seated player has voted. Returns true when the day should end now.
 */
export function stepVotes(
  state: State,
  inputs: readonly TickInput<Controls>[],
  ctx: RealtimeContext<Event>,
): boolean {
  const seated = inputs.filter((i) => i.connected).map((i) => i.player);
  state.voters = seated.length; // the N of "n/N": the players in the room now
  if (state.votes.length === 0) return false;
  const kept = state.votes.filter((v) => seated.includes(v));
  if (!sameList(kept, state.votes)) {
    state.votes = kept;
    ctx.emit({ t: "votes", votes: [...kept] });
  }
  return seated.length > 0 && seated.every((p) => state.votes.includes(p));
}
