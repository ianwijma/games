/**
 * Mine or Die: the pure rules. One `defineRealtimeGame` export; the logic lives in `act.ts`,
 * `step.ts`, `move.ts` and `sync.ts`. Deterministic: only `ctx.random` and `ctx.tick`, no clocks.
 * From 2C the round state is a small head; the world (chunks, buildings, items, samples, reports)
 * lives in the worker beside it and reaches `tick`, `action` and the seat hooks as `ctx.world`.
 */
import { createRandom } from "@games/game";
import { defineRealtimeGame } from "@games/realtime";
import { applyAction } from "./act";
import {
  type AreaCache,
  applyArea,
  areaNews,
  areaPending,
  createAreaCache,
  resetArea,
} from "./area/guest";
import { area, areaAck, areaReset } from "./area/host";
import { withoutTools } from "./notools";
import { checkConfig, normaliseConfig, parseAction, parseControls, validConfig } from "./parse";
import { saves } from "./saves";
import { admitReason, joinPlayer, leavePlayer } from "./seats";
import { stepRound } from "./step";
import { applyEventTo, predictFrom, setupRound, snapshotOf } from "./sync";
import { TUNING, WORLD } from "./tuning";
import {
  type Action,
  type Config,
  type Controls,
  type Event,
  type Head,
  NEUTRAL_CONTROLS,
  newScratch,
  type Scratch,
  type Snapshot,
  type World,
  type WorldData,
} from "./types";
import { GAME_VERSION } from "./version";
import { createWorld, newWorldData } from "./worldstate";

export type { AreaCache };

export const game = defineRealtimeGame<
  Head,
  Controls,
  Action,
  Config,
  Snapshot,
  Event,
  Scratch,
  World,
  AreaCache
>({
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
  // 16: 2C, streaming and 20 players: the state is a head (`reportId`, `reportFirst`) and the world
  //    is the worker's (`world`); no event carries a tile, building, belt, mine, chest, arm,
  //    inventory or sample (the `tile`, `build`, `destroy`, `belt`, `mine`, `chest`, `arm`, `refill`,
  //    `samples`, `inv` and `full` events are gone, `join` and `assign` carry no items); the day
  //    report is built at the day's end; 20 seats; no world-full limit. A version 15 save is
  //    migrated (`saves.migrate`), a version 15 page never joins a version 16 room.
  // 17: 3A, the full chain: smelters and crafters (`delta.machine`, the `machinePut`, `machineTake`,
  //    `machineRecipe` and `openMachine` actions, sizes up to 3 x 3), nine more items and a new
  //    recipe order, the price modes (`settings.priceMode`, the `day` event carries `prices`,
  //    `world.market`). A version 16 save is migrated (`saves.migrate`).
  // 18: 3B, tools and planting: the items `axe` and `pickaxe` (one to a slot, a job runs `toolSpeed`
  //    times faster with its tool, the snapshot row's `FLAG_TOOL`), the `plant` action, young trees
  //    (`delta.trees` 2 and `delta.grow`, the chunk's `tr` 2 and 3) and the messages for them. A
  //    version 17 save needs no change.
  // 19: the axe and the pickaxe are upgrades (`axe`, `pickaxe` on players, bots and characters, the
  //    `tools` event, no slot): a job's speed and `FLAG_TOOL` follow them. A version 18 save is
  //    migrated (`saves.migrate`).
  version: GAME_VERSION,
  minPlayers: 1,
  maxPlayers: TUNING.maxSeats,
  defaultConfig: normaliseConfig(undefined),
  validateConfig: checkConfig,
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
    // A chunk is encoded for the area at most once a stamp: every tick and action raises it.
    ctx.world.area.stamp += 1;
    ctx.world.area.ticks += 1;
    stepRound(state, ctx.world, inputs, ctx, scratch);
  },
  action(state, _scratch, actor, action, ctx) {
    ctx.world.area.stamp += 1;
    applyAction(state, ctx.world, actor, action, ctx);
  },
  playerJoined(state, _scratch, player, ctx) {
    joinPlayer(state, ctx.world, player, ctx);
  },
  playerGone(state, _scratch, player, ctx) {
    // A player who leaves stops working and their figure leaves the map; their record stays in
    // the world, out of reach (2A). The owner leaving after a failed day ends the round.
    leavePlayer(state, ctx.world, player, ctx);
    if (state.phase === "over" && player === ctx.owner) state.finished = true;
  },
  // A co-op round has no ranking; it ends only when the owner finishes a failed run (d4, d31).
  // The placements list everyone who played this room, a departed player included (their name stays).
  result: (state) =>
    state.finished ? { winner: null, placements: Object.keys(state.names) } : null,
  snapshot: (state, scratch) => snapshotOf(state, scratch),
  applyEvent: applyEventTo,
  predict: predictFrom,
  // The owner's device holds the world and saves it to continue later, also in another room (2B,
  // d114): the save is `{ head, world }` (`saves.ts`), taken in the worker at a tick boundary.
  world: {
    create({ config, seed, save }) {
      if (save) return createWorld(save as unknown as WorldData);
      // The owner page checked the size before Start; so does the world (d149).
      if (!validConfig(config)) throw new Error("bad config");
      const cfg = normaliseConfig(config);
      // The round's seed is the lobby's, else the first draw of the round's generator, as `setup` makes it.
      const worldSeed = cfg.seed ?? createRandom(seed).int(0x7fffffff);
      return createWorld(
        newWorldData(worldSeed, {
          side: cfg.side ?? WORLD.defaultSide,
          orePlenty: cfg.orePlenty ?? "normal",
        }),
      );
    },
    // What a seat is sent of the world, what its cache reports, and the cache itself (`area/`).
    area,
    areaAck,
    areaReset,
    // A release loads a world saved with cheats on with the cheats off (`notools.ts`).
    withoutTools,
    ...saves,
    cache: {
      create: createAreaCache,
      apply: applyArea,
      reset: resetArea,
      // The news is plain JSON (`AreaNews`); the core sends it as it is.
      news: (cache) => areaNews(cache) as never,
      // The owner's own page tells the worker at once what it wants told again (belts, chunks).
      pending: areaPending,
    },
  },
});
