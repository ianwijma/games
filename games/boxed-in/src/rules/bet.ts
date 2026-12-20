/**
 * Betting and the rush. When the last person is knocked out while at least two bots still play, the
 * people who watched back one bot for `BET_S` seconds (or until all of them have picked). Then the
 * rush starts: the lid closes `RUSH_LID` times faster and after `RUSH_MAX_S` seconds the round is cut
 * off, the best living bot winning (health, then damage dealt, then seat).
 * `State.bet.picks[seat]`: the bot seat backed, -1 none yet, -2 the person left (cannot vote).
 */
import { GameError } from "@games/game";
import type { RealtimeContext } from "@games/realtime";
import { firstBotSeat, isBotSeat } from "./bot/seats";
import { type Event, type State, TICK_RATE } from "./types";
import { pl } from "./world";
import { speedUpLid } from "./zone";

type Ctx = RealtimeContext<Event>;

/** Seconds the bets stay open. */
export const BET_S = 10;
/** How many times faster the rest of the lid schedule runs in the rush. */
export const RUSH_LID = 6;
/** Seconds after the rush starts at which the round is cut off. */
export const RUSH_MAX_S = 45;

/** Person seats are `0 .. firstBotSeat - 1`. */
function humanCount(state: State): number {
  return firstBotSeat(state);
}

/** A person seat that left or was kicked cannot back a bot. */
export function markGone(state: State, ctx: Ctx, seat: number): void {
  // Rounds without bots keep their old state shape.
  if (!state.bots?.length || seat < 0 || seat >= humanCount(state)) return;
  const gone = state.gone ?? [];
  if (!gone.includes(seat)) gone.push(seat);
  state.gone = gone;
  const bet = state.bet;
  if (bet && bet.picks[seat] !== -2) {
    bet.picks[seat] = -2;
    ctx.emit({ t: "pick", seat, on: -2 });
  }
}

function canVote(state: State, seat: number): boolean {
  return !(state.gone ?? []).includes(seat);
}

/** Seats of people who can still back a bot. */
function voters(state: State): number[] {
  const out: number[] = [];
  for (let seat = 0; seat < humanCount(state); seat++) if (canVote(state, seat)) out.push(seat);
  return out;
}

/** Ranks the living by health, damage dealt, seat; gives them places 1..n; crowns the first. */
function endByRanking(state: State, ctx: Ctx): void {
  const living: number[] = [];
  state.players.forEach((p, seat) => {
    if (p.alive) living.push(seat);
  });
  if (living.length === 0) return;
  living.sort(
    (a, b) => pl(state, b).hp - pl(state, a).hp || pl(state, b).dealt - pl(state, a).dealt || a - b,
  );
  living.forEach((seat, k) => {
    pl(state, seat).place = k + 1;
  });
  state.over = true;
  state.endTick = ctx.tick;
  ctx.emit({ t: "win", seat: living[0] as number });
}

/**
 * Called after a settle that knocked someone out: opens the bets (or ends the round at once when
 * nobody could vote) once no person is alive and at least two bots are.
 */
export function afterSettle(state: State, ctx: Ctx): void {
  if (state.over || state.bet || !state.bots?.length) return;
  const humans = humanCount(state);
  let bots = 0;
  state.players.forEach((p, seat) => {
    if (!p.alive) return;
    if (seat < humans) bots = -1e9;
    else bots++;
  });
  if (bots < 2) return;
  const who = voters(state);
  if (who.length === 0) {
    endByRanking(state, ctx);
    return;
  }
  const until = ctx.tick + BET_S * TICK_RATE;
  state.bet = {
    until,
    rush: 0,
    picks: Array.from({ length: humans }, (_, seat) => (canVote(state, seat) ? -1 : -2)),
  };
  ctx.emit({ t: "bet", until });
}

/** A backed bot that fell loses its backers' picks (they may pick again). */
export function dropPicks(state: State, ctx: Ctx, fallen: readonly number[]): void {
  const bet = state.bet;
  if (!bet) return;
  bet.picks.forEach((on, seat) => {
    if (on >= 0 && fallen.includes(on)) {
      bet.picks[seat] = -1;
      ctx.emit({ t: "pick", seat, on: -1 });
    }
  });
}

/** `bet` action: a knocked-out person backs a living bot while the bets are open. */
export function placeBet(state: State, ctx: Ctx, seat: number, target: number): void {
  const bet = state.bet;
  if (seat >= humanCount(state) || pl(state, seat).alive)
    throw new GameError("Only for people who are out");
  if (!bet || bet.rush !== 0) throw new GameError("No bets open");
  if (!canVote(state, seat)) throw new GameError("You left");
  if (!Number.isInteger(target) || !isBotSeat(state, target) || !pl(state, target).alive) {
    throw new GameError("Pick a bot that is still in");
  }
  bet.picks[seat] = target;
  ctx.emit({ t: "pick", seat, on: target });
}

/** Closes the bets and speeds up the lid. Used by the host and by the guests' copy. */
export function startRush(state: State, tick: number): void {
  if (!state.bet) return;
  state.bet.rush = tick;
  speedUpLid(state.lid, tick, RUSH_LID);
}

/** Once a tick, after the settle: closes the bets, then cuts the round off. Never throws. */
export function stepBet(state: State, ctx: Ctx): void {
  const bet = state.bet;
  if (!bet || state.over) return;
  const t = ctx.tick;
  if (bet.rush === 0) {
    const who = voters(state);
    const allPicked = who.every((seat) => (bet.picks[seat] ?? -1) >= 0);
    if (t < bet.until && !allPicked) return;
    startRush(state, t);
    ctx.emit({ t: "rush", tick: t });
    return;
  }
  if (t >= bet.rush + RUSH_MAX_S * TICK_RATE) endByRanking(state, ctx);
}

/** The person seats that backed the winner. Empty without bets or a winner. */
export function backersOf(state: State): number[] {
  const bet = state.bet;
  if (!bet) return [];
  const winner = state.players.findIndex((p) => p.place === 1);
  if (winner < 0) return [];
  const out: number[] = [];
  bet.picks.forEach((on, seat) => {
    if (on === winner) out.push(seat);
  });
  return out;
}
