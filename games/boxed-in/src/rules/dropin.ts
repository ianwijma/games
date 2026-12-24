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
import { freeSpot, isFree, mapOf, pl, q3 } from "./world";

type Ctx = RealtimeContext<Event>;

/** Picks the path and fixes how long the glide lasts. */
export function planGlide(state: State, random: Random): void {
  const map = mapOf(state);
  const path = random.pick(map.dropPaths);
  state.path = [path.from.x, path.from.y, path.to.x, path.to.y];
  const len = Math.hypot(path.to.x - path.from.x, path.to.y - path.from.y);
  state.glideTicks = Math.max(1, Math.ceil((len / RULES.glideSpeed) * TICK_RATE));
}

/**
 * Drop-in "ground": nobody glides. Every token starts landed on a random free spot of the board,
 * as far from the others as the board allows (the wanted distance halves after 100 failed tries).
 * Deterministic from `random`. Tokens face the middle of the board.
 */
export function planGround(state: State, random: Random): void {
  const map = mapOf(state);
  const placed: [number, number][] = [];
  let sep = 16;
  for (let seat = 0; seat < state.players.length; seat++) {
    const p = pl(state, seat);
    let spot: [number, number] | null = null;
    let last: [number, number] = [map.width / 2, map.height / 2];
    for (let attempt = 1; attempt <= 500 && !spot; attempt++) {
      if (attempt % 100 === 0) sep = Math.max(2, sep / 2);
      const x = q3(random.next() * map.width);
      const y = q3(random.next() * map.height);
      last = [x, y];
      if (!isFree(map, x, y)) continue;
      if (placed.every(([px, py]) => Math.hypot(px - x, py - y) >= sep)) spot = [x, y];
    }
    // Nothing fit: the nearest free spot that is not on top of a token already down.
    spot ??= freeSpot(state, last[0], last[1], seat);
    [p.x, p.y] = spot;
    p.gliding = false;
    p.landedAt = 1;
    p.aim = q3(Math.atan2(map.height / 2 - p.y, map.width / 2 - p.x));
    placed.push(spot);
  }
}

/** Where a seat's card is at `tick` (before landing). */
export function glidePos(state: State, seat: number, tick: number): [number, number] {
  const [fx, fy, tx, ty] = state.path;
  const f = Math.max(0, Math.min(1, tick / state.glideTicks));
  const len = Math.hypot(tx - fx, ty - fy) || 1;
  const dx = (tx - fx) / len;
  const dy = (ty - fy) / len;
  const lateral = ((seat % 5) - 2) * 1.4;
  const back = Math.floor(seat / 5) * 1.4;
  return [
    q3(fx + (tx - fx) * f - dy * lateral - dx * back),
    q3(fy + (ty - fy) * f + dx * lateral - dy * back),
  ];
}

/** Tokens that land together stay at least this far apart (a token is 1 wide; cards are 1.2). */
const SEPARATION = 1.3;

/**
 * Where `seat` lands when its card is at `(x, y)`: the nearest spot outside every wall and at least
 * `SEPARATION` from every token already down. Rings grow outward in fixed steps, so it is
 * deterministic; when nothing fits it falls back to the rules' nearest free spot.
 */
function landingSpot(state: State, seat: number, x: number, y: number): [number, number] {
  const map = mapOf(state);
  const roomy = (px: number, py: number): boolean =>
    isFree(map, px, py) &&
    !state.players.some(
      (o, i) => i !== seat && o.alive && !o.gliding && Math.hypot(o.x - px, o.y - py) < SEPARATION,
    );
  const [fx, fy] = freeSpot(state, x, y, seat);
  if (roomy(x, y)) return [q3(x), q3(y)];
  if (roomy(fx, fy)) return [fx, fy];
  for (let ring = 1; ring <= 60; ring++) {
    const rad = ring * 0.35;
    const steps = Math.max(8, Math.ceil(ring * 7));
    for (let k = 0; k < steps; k++) {
      const a = (k / steps) * Math.PI * 2;
      const px = x + Math.cos(a) * rad;
      const py = y + Math.sin(a) * rad;
      if (roomy(px, py)) return [q3(px), q3(py)];
    }
  }
  return [fx, fy];
}

function land(state: State, ctx: Ctx, seat: number, x: number, y: number): void {
  const p = pl(state, seat);
  p.gliding = false;
  p.landedAt = Math.max(1, ctx.tick);
  const [lx, ly] = landingSpot(state, seat, x, y);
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
