/**
 * Mine or Die: the pure rules. One `defineRealtimeGame` export; the logic lives in `act.ts`,
 * `step.ts`, `move.ts` and `sync.ts`. Deterministic: only `ctx.random` and `ctx.tick`, no clocks.
 */
import { defineRealtimeGame } from "@games/realtime";
import { applyAction } from "./act";
import { normaliseConfig, parseAction, parseControls } from "./parse";
import { saves } from "./saves";
import { admitReason, joinPlayer, leavePlayer } from "./seats";
import { stepRound } from "./step";
import { applyEventTo, predictFrom, setupRound, snapshotOf } from "./sync";
import { TUNING } from "./tuning";
import {
  type Action,
  type Config,
  type Controls,
  type Event,
  NEUTRAL_CONTROLS,
  newScratch,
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
  // 7: the factory (1B): buildings, belts, the pit, days, quotas, samples; State, Action, Event and
  //    Snapshot change shape. The `day` event carries `earned` (still 1B, unreleased).
  // 8: `place` names the building kind it expects (`item`); a changed slot is refused.
  // 9: the 1B feedback round: the end-day vote (`votes`, `voteEndDay`), gear costs one plate, belt
  //    items glide, chests, `grab`, `setMineOre` (a mine takes one ore kind), craft `gain` popups.
  // 10: test tools (1C): State `rate` and `bots`, per-player cheat flags, snapshot `rate` and the
  //    rows' `f` flags and bot rows, the `refill` event. Also 1C: splitter, combiner and arm
  //    (`KINDS`; chunk records `split` and `arm`, a belt's turn `r`, the `arm` event, `belt` events
  //    with `r`), inventories take items only through arms, a mine outputs only onto a belt piece
  //    or a chest.
  // 11: the splitter is one 1 x 2 building (two lanes, four turns, two items inside, its turns `r`
  //    and `ri`) and replaces the 1x1 splitter and the combiner; its recipe changed.
  // 12: the map generator (GENERATOR_VERSION 2): no water or mountain within 50 tiles of the pit
  //    centre, and ore patches only on open land with a clear margin. Same seed, other world.
  // 13: the start clear radius is 30 tiles, down from 50 (GENERATOR_VERSION 3). Other worlds.
  // 14: 2A, the owner leads and players join a running round: the head gains `seatGen`, snapshots
  //    `sg`, State the owner's settings (`ownerWait`); the `join`, `left` and `joinset`
  //    events and the `setJoinSettings` action; a departed player's record stays, out of `seats`.
  // 15: 2B, save and resume: characters in State (`characters`, `plays`, `picks`, `nextChar`,
  //    `waiting`), the `pick`, `assign` and `goOn` actions, the `picks`, `assign` and `wait` events,
  //    the `join` and `left` events carry the character; `Config.picks`. The first version with a
  //    save (`saves`), so no older save exists.
  version: 15,
  minPlayers: 1,
  maxPlayers: TUNING.maxSeats,
  defaultConfig: normaliseConfig(undefined),
  validateConfig: normaliseConfig,
  // The owner's device is always the host; guests wait with a countdown when it is away (d116).
  owner: "fixed",
  // A player may join a running round; the owner lets them in (d44, d125, d227).
  lateJoin: true,
  // The round's value in a round, the lobby's before it (d130).
  ownerWaitMs: (config, round) =>
    (round ? round.ownerWait : (config.ownerWait ?? TUNING.ownerWaitMinutes)) * 60_000,
  // The owner can always refuse a late joiner: Refuse sits next to Let in (d228).
  approveJoiners: () => true,
  admit: admitReason,
  neutralControls: NEUTRAL_CONTROLS,
  parseControls,
  parseAction,

  setup: setupRound,
  createScratch: newScratch,
  tick(state, scratch, inputs, ctx) {
    stepRound(state, scratch, inputs, ctx);
  },
  action(state, scratch, actor, action, ctx) {
    applyAction(state, scratch, actor, action, ctx);
  },
  playerJoined(state, _scratch, player, ctx) {
    joinPlayer(state, player, ctx);
  },
  playerGone(state, _scratch, player, ctx) {
    // A player who leaves stops working and their figure leaves the map; their record stays in
    // State, out of reach (2A). The owner leaving after a failed day ends the round.
    leavePlayer(state, player, ctx);
    if (state.phase === "over" && player === ctx.owner) state.finished = true;
  },
  // A co-op round has no ranking; it ends only when the owner finishes a failed run (d4, d31).
  // The placements list everyone who played this room, a departed player included (their name stays).
  result: (state) =>
    state.finished ? { winner: null, placements: Object.keys(state.names) } : null,
  // The owner's device saves the world and continues it later, also in another room (2B, d114).
  saves,
  snapshot: (state) => snapshotOf(state),
  applyEvent: applyEventTo,
  predict: predictFrom,
});
