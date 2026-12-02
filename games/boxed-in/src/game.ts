/**
 * Boxed In: the pure rules. One `defineRealtimeGame` export; the logic lives in `rules/*`.
 * Deterministic: only `ctx.random` and `ctx.tick`, no clocks, no I/O.
 */
import { defineRealtimeGame } from "@games/realtime";
import { applyAction } from "./rules/act";
import { normaliseConfig } from "./rules/config";
import { parseAction, parseControls } from "./rules/parse";
import { leave, leaveAll, resultOf, setupRound, spectateOf, stepRound } from "./rules/round";
import { applyEventTo, createScratchFor, predictFrom, snapshotOf } from "./rules/sync";
import {
  type Action,
  type Config,
  type Controls,
  type Event,
  NEUTRAL_CONTROLS,
  type Scratch,
  type Snapshot,
  type State,
} from "./rules/types";

export const game = defineRealtimeGame<State, Controls, Action, Config, Snapshot, Event, Scratch>({
  id: "boxed-in",
  version: 3,
  // One person is enough with bots; `setup` refuses Start without them (bots off, one person).
  minPlayers: 1,
  maxPlayers: 20,
  defaultConfig: normaliseConfig(undefined),
  validateConfig: normaliseConfig,
  neutralControls: NEUTRAL_CONTROLS,
  parseControls,
  parseAction,

  setup: setupRound,
  createScratch: createScratchFor,
  tick: stepRound,

  action(state, scratch, actor, action, ctx) {
    applyAction(state, scratch, state.ids.indexOf(actor), action, ctx);
  },

  playerGone(state, scratch, player, ctx) {
    leave(state, scratch, player, ctx);
  },
  playersGone(state, _scratch, players, ctx) {
    leaveAll(state, ctx, players);
  },
  result: resultOf,
  snapshot: snapshotOf,
  applyEvent: applyEventTo,
  predict: predictFrom,
  spectate: spectateOf,
});
