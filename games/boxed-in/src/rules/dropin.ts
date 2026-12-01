/**
 * Drop-in on a card (plan S7). At Start every token glides along one path across the board. `hopOff`
 * lands you where you are; whoever does nothing lands at the end of the path. Seats are spread
 * sideways and back along the path so tokens never stack, and a landing is pushed out of walls to
 * the nearest free spot. No damage and no shooting while gliding.
 */
import { GameError, type Random } from "@games/game";
import type { RealtimeContext } from "@games/realtime";
import { type Event, type State, TICK_RATE } from "./types";
import { RULES } from "./weapons";
import { freeSpot, mapOf, pl, q3 } from "./world";

type Ctx = RealtimeContext<Event>;

/** Picks the path and fixes how long the glide lasts. */
export function planGlide(state: State, random: Random): void {
  const map = mapOf(state);
  const path = random.pick(map.dropPaths);
  state.path = [path.from.x, path.from.y, path.to.x, path.to.y];
  const len = Math.hypot(path.to.x - path.from.x, path.to.y - path.from.y);
  state.glideTicks = Math.max(1, Math.ceil((len / RULES.glideSpeed) * TICK_RATE));
}

/** Where a seat's card is at `tick` (before landing). */
export function glidePos(state: State, seat: number, tick: number): [number, number] {
  const [fx, fy, tx, ty] = state.path;
  const f = Math.max(0, Math.min(1, tick / state.glideTicks));
  const len = Math.hypot(tx - fx, ty - fy) || 1;
  const dx = (tx - fx) / len;
  const dy = (ty - fy) / len;
  const lateral = ((seat % 5) - 2) * 1.2;
  const back = Math.floor(seat / 5) * 1.2;
  return [
    q3(fx + (tx - fx) * f - dy * lateral - dx * back),
    q3(fy + (ty - fy) * f + dx * lateral - dy * back),
  ];
}

function land(state: State, ctx: Ctx, seat: number, x: number, y: number): void {
  const p = pl(state, seat);
  p.gliding = false;
  const [lx, ly] = freeSpot(state, x, y, seat);
  p.x = lx;
  p.y = ly;
  ctx.emit({ t: "land", seat, x: lx, y: ly });
}

/** Moves the gliders along the path; at the end of it they land, in seat order. */
export function stepGliders(state: State, ctx: Ctx): void {
  for (let seat = 0; seat < state.players.length; seat++) {
    const p = pl(state, seat);
    if (!p.gliding || !p.alive) continue;
    const [x, y] = glidePos(state, seat, ctx.tick);
    if (ctx.tick >= state.glideTicks) {
      land(state, ctx, seat, x, y);
    } else {
      p.x = x;
      p.y = y;
    }
  }
}

/** The hop-off action: land where the card is now. */
export function hopOff(state: State, ctx: Ctx, seat: number): void {
  const p = pl(state, seat);
  if (!p.alive) throw new GameError("You are out");
  if (!p.gliding) throw new GameError("You are not gliding");
  land(state, ctx, seat, p.x, p.y);
}
