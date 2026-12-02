/**
 * One-off actions (reload, swing, pick up, ...) of one seat. The same path for people and bots, so a
 * bot is held to every rule a person is.
 */
import { GameError } from "@games/game";
import type { ActionContext } from "@games/realtime";
import { placeBet } from "./bet";
import { applyCheat } from "./cheat";
import { hopOff } from "./dropin";
import { canReload, startReload } from "./guns";
import { applyUse, claimPickUp, dropSlot, emitInventory, swapSlots } from "./loot";
import { checkSwing, swing } from "./melee";
import type { Action, Event, Scratch, State } from "./types";
import { GUNS } from "./weapons";
import { pl } from "./world";

export function applyAction(
  state: State,
  scratch: Scratch,
  seat: number,
  action: Action,
  ctx: ActionContext<Event>,
): void {
  if (seat < 0 || seat >= state.players.length) throw new GameError("You are not in this round");
  // Betting is for the ones who are out, so it comes before the "You are out" check.
  if (action.type === "bet") {
    placeBet(state, ctx, seat, action.seat);
    return;
  }
  // Dev cheats work for the ones who are out, too.
  if (action.type === "cheat") {
    applyCheat(state, ctx, seat, action.id);
    return;
  }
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
}
