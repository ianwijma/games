/** Which seats are bots. Imports types only, so any rules module may use it without a cycle. */
import type { State } from "../types";

/** Seat of the first bot; `state.ids.length` when the round has none. */
export function firstBotSeat(state: Pick<State, "bots" | "ids">): number {
  return state.ids.length - (state.bots?.length ?? 0);
}

export function isBotSeat(state: Pick<State, "bots" | "ids">, seat: number): boolean {
  return seat >= firstBotSeat(state) && seat < state.ids.length;
}
