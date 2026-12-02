/**
 * Boxed In: the pure rules. One `defineRealtimeGame` export; the logic lives in `rules/*`.
 * Deterministic: only `ctx.random` and `ctx.tick`, no clocks, no I/O.
 */
import { GameError } from "@games/game";
import { defineRealtimeGame } from "@games/realtime";
import { hopOff } from "./rules/dropin";
import { canReload, startReload } from "./rules/guns";
import { applyUse, claimPickUp, dropSlot, emitInventory, swapSlots } from "./rules/loot";
import { checkSwing, swing } from "./rules/melee";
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
import { GUNS } from "./rules/weapons";
import { pl } from "./rules/world";

export const game = defineRealtimeGame<State, Controls, Action, Config, Snapshot, Event, Scratch>({
  id: "boxed-in",
  version: 2,
  minPlayers: 2,
  maxPlayers: 20,
  defaultConfig: { map: "board", lid: "normal" },
  validateConfig(raw) {
    const { map, pace, lid } = (raw ?? {}) as { map?: unknown; pace?: unknown; lid?: unknown };
    const ok = typeof pace === "number" && Number.isFinite(pace) && pace > 1;
    return {
      map: map === "test" ? "test" : "board",
      lid: lid === "slow" || lid === "fast" ? lid : "normal",
      ...(ok && { pace: Math.min(pace, 100) }),
    };
  },
  neutralControls: NEUTRAL_CONTROLS,
  parseControls,
  parseAction,

  setup: setupRound,
  createScratch: createScratchFor,
  tick: stepRound,

  action(state, scratch, actor, action, ctx) {
    const seat = state.ids.indexOf(actor);
    if (seat < 0) throw new GameError("You are not in this round");
    const p = pl(state, seat);
    if (!p.alive) throw new GameError("You are out");
    switch (action.type) {
      case "reload": {
        if (p.gliding) throw new GameError("Hop off first");
        if (!canReload(p)) {
          const g = p.guns[p.slot];
          const spec = g ? GUNS[g[0]] : undefined;
          // Room in the magazine but nothing in the reserve: say so.
          if (g && spec && p.reloadAt === 0 && g[1] < spec.magazine && p.ammo <= 0) {
            throw new GameError("No spare ammo");
          }
          throw new GameError("Nothing to reload");
        }
        startReload(p, ctx.tick);
        emitInventory(state, ctx, seat);
        break;
      }
      case "melee": {
        checkSwing(state, seat, ctx.tick);
        // Only marks the damage: knock-outs are settled once per tick (end of the next `tick`), so
        // a second swing, shot or the lid in the same tick still counts for the tie-break.
        const healing = p.healAt !== 0;
        swing(state, scratch, seat, ctx.tick, ctx.timing);
        if (healing) emitInventory(state, ctx, seat);
        break;
      }
      case "pickUp":
        // Checked now, taken at the start of the next tick together with the other claims.
        claimPickUp(state, scratch, seat, action.loot, action.slot);
        break;
      case "swap":
        swapSlots(state, ctx, seat, action.a, action.b);
        break;
      case "use":
        applyUse(state, ctx, seat);
        break;
      case "drop":
        dropSlot(state, ctx, seat, action.slot);
        break;
      case "hopOff":
        hopOff(state, ctx, seat);
        break;
    }
  },

  playerGone(state, scratch, player) {
    leave(state, scratch, player);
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
