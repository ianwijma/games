/**
 * Mine or Die: the pure rules. One `defineRealtimeGame` export; the logic lives in `act.ts`,
 * `step.ts`, `move.ts` and `sync.ts`. Deterministic: only `ctx.random` and `ctx.tick`, no clocks.
 */
import { defineRealtimeGame } from "@games/realtime";
import { applyAction } from "./act";
import { normaliseConfig, parseAction, parseControls } from "./parse";
import { stepRound } from "./step";
import { applyEventTo, predictFrom, setupRound, snapshotOf } from "./sync";
import {
  type Action,
  type Config,
  type Controls,
  type Event,
  NEUTRAL_CONTROLS,
  type Scratch,
  type Snapshot,
  type State,
} from "./types";

export const game = defineRealtimeGame<State, Controls, Action, Config, Snapshot, Event, Scratch>({
  id: "mine-or-die",
  // 4: reach 2.5 and work that survives crafting (d179, d180). Not a shape change, but an old host
  // would apply the old rules to a new page, so mixed rooms are refused.
  // 5: players are solid: they stop, slide, shove and part from each other.
  // 6: the host sends a `gain` event when a work job completes (pick-up popups over every player).
  version: 6,
  minPlayers: 1,
  maxPlayers: 4,
  defaultConfig: normaliseConfig(undefined),
  validateConfig: normaliseConfig,
  neutralControls: NEUTRAL_CONTROLS,
  parseControls,
  parseAction,

  setup: setupRound,
  createScratch: () => ({}),
  tick(state, _scratch, inputs, ctx) {
    stepRound(state, inputs, ctx);
  },
  action(state, _scratch, actor, action, ctx) {
    applyAction(state, actor, action, ctx);
  },
  playerGone(state, _scratch, player) {
    // The round never ends in 1A; a player who leaves just stops working.
    const p = Object.hasOwn(state.players, player) ? state.players[player] : undefined;
    if (p) p.job = null;
  },
  result: () => null,
  snapshot: (state) => snapshotOf(state),
  applyEvent: applyEventTo,
  predict: predictFrom,
});
