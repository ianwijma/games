/**
 * Dev cheats, for testing a round without playing it out. Only a room made with `Config.dev` (never
 * in a production build, see `normaliseConfig`) accepts them; any seat may use them. Every knock-out
 * goes through `settle`, so places, events, the bets and the winner behave as in a normal round.
 */
import { GameError } from "@games/game";
import type { RealtimeContext } from "@games/realtime";
import { isBotSeat } from "./bot/seats";
import { maxHpOfSeat } from "./config";
import { settle } from "./round";
import type { CheatId, Event, State } from "./types";
import { pl } from "./world";

type Ctx = RealtimeContext<Event>;

/** Living bot seats, lowest first. */
function livingBots(state: State): number[] {
  const out: number[] = [];
  state.players.forEach((p, seat) => {
    if (p.alive && isBotSeat(state, seat)) out.push(seat);
  });
  return out;
}

/** The living bot the sender backed, or -1. */
function pickOf(state: State, seat: number): number {
  const on = state.bet?.picks[seat] ?? -1;
  return on >= 0 && isBotSeat(state, on) && pl(state, on).alive ? on : -1;
}

/**
 * Knocks these seats out through `settle`, as if their health ran out. (Not as "leaving": that
 * would also take the right to back a bot.)
 */
function knockOut(state: State, ctx: Ctx, seats: readonly number[]): void {
  // No one's hit counts: a cheat knock-out pays no kill and no assists.
  for (const seat of seats) {
    const p = pl(state, seat);
    p.hp = 0;
    p.hitBy = [];
  }
  settle(state, ctx);
}

export function applyCheat(state: State, ctx: Ctx, seat: number, id: CheatId): void {
  if (state.rules?.dev !== true) throw new GameError("Cheats are off");
  if (state.over) throw new GameError("The round is over");
  const p = pl(state, seat);
  switch (id) {
    case "ko":
      if (!p.alive) throw new GameError("You are out");
      knockOut(state, ctx, [seat]);
      break;
    case "heal":
      if (!p.alive) throw new GameError("You are out");
      p.hp = maxHpOfSeat(state, seat);
      break;
    case "thin": {
      const bots = livingBots(state);
      if (bots.length <= 2) throw new GameError("Two bots or fewer are left");
      // Keep the sender's pick (if any) and the lowest seats besides.
      const pick = pickOf(state, seat);
      const keep = new Set(pick >= 0 ? [pick] : []);
      for (const b of bots) if (keep.size < 2) keep.add(b);
      knockOut(
        state,
        ctx,
        bots.filter((b) => !keep.has(b)),
      );
      break;
    }
    case "win": {
      const bots = livingBots(state);
      // The pick wins; with none, the lowest bot (or the sender, when still alive, against all bots).
      const pick = pickOf(state, seat);
      const keep = pick >= 0 ? pick : p.alive ? -1 : (bots[0] ?? -1);
      const dying = bots.filter((b) => b !== keep);
      if (dying.length === 0) throw new GameError("Nothing to knock out");
      knockOut(state, ctx, dying);
      break;
    }
  }
}
