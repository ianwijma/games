/**
 * The seat lifecycle of a round that players join (2A, d89, d227): a late joiner is seated next to
 * the pit with an empty inventory; a departed player's figure leaves the map while their record
 * (inventory, today's counts) stays in State, out of reach and still counted in `bound`.
 * `State.seats` mirrors the core's `Round.seats`: the snapshot's rows follow it.
 */
import type { PlayerId } from "@games/game";
import type { RealtimeContext } from "@games/realtime";
import { pitCentre } from "./gen";
import { emptyInventory } from "./inventory";
import { worldFull } from "./limit";
import { M } from "./messages";
import type { Event, Face, State } from "./types";

/** Where seat `i` starts: a free tile beside the pit (the pit covers `centre - 1` to `centre + 1`). */
export function spawnOf(side: number, seat: number): { x: number; y: number; face: Face } {
  const c = pitCentre(side);
  const spots: { x: number; y: number; face: Face }[] = [
    { x: c - 2, y: c + 0.5, face: 0 },
    { x: c + 3, y: c + 0.5, face: 2 },
    { x: c + 0.5, y: c - 2, face: 1 },
    { x: c + 0.5, y: c + 3, face: 3 },
  ];
  return spots[((seat % spots.length) + spots.length) % spots.length] as {
    x: number;
    y: number;
    face: Face;
  };
}

/** A new player stands at least this far (tiles, either axis) from everyone seated. */
const SPAWN_CLEAR = 1.5;
/** The spots beside the pit (`spawnOf` has four). */
const SPAWN_SPOTS = 4;

/** The first spot beside the pit that nobody stands on, else the one of the next seat index. */
export function freeSpawn(state: State): ReturnType<typeof spawnOf> {
  for (let spot = 0; spot < SPAWN_SPOTS; spot++) {
    const at = spawnOf(state.settings.side, spot);
    const taken = state.seats.some((id) => {
      const p = Object.hasOwn(state.players, id) ? state.players[id] : undefined;
      return p !== undefined && Math.max(Math.abs(p.x - at.x), Math.abs(p.y - at.y)) < SPAWN_CLEAR;
    });
    if (!taken) return at;
  }
  return spawnOf(state.settings.side, state.seats.length);
}

/** Puts a joiner's record in the round: every copy does this from the `join` event. */
export function seatPlayer(state: State, e: Extract<Event, { t: "join" }>): void {
  state.players[e.p] = {
    x: e.x,
    y: e.y,
    face: e.face,
    inv: emptyInventory(),
    job: null,
    craft: [],
  };
  state.names[e.p] = e.name;
  // Their counts start now; the row of the day report starts at the first minute folded (`from`).
  state.samples.cur[e.p] = { act: 0, walk: 0 };
  if (!state.seats.includes(e.p)) state.seats.push(e.p);
}

/** The host seats a late joiner (`playerJoined`). */
export function joinPlayer(
  state: State,
  player: { id: PlayerId; name: string },
  ctx: RealtimeContext<Event>,
): void {
  const at = freeSpawn(state);
  const e: Extract<Event, { t: "join" }> = {
    t: "join",
    p: player.id,
    name: player.name,
    x: at.x,
    y: at.y,
    face: at.face,
  };
  seatPlayer(state, e);
  ctx.emit(e);
}

/** A copy takes a `left` event: the figure leaves `seats` and the vote. */
export function unseatPlayer(state: State, id: PlayerId): void {
  state.seats = state.seats.filter((s) => s !== id);
  state.votes = state.votes.filter((v) => v !== id);
}

/** The host removes a departed player's figure (`playerGone`); the record stays in State. */
export function leavePlayer(state: State, id: PlayerId, ctx: RealtimeContext<Event>): void {
  const p = Object.hasOwn(state.players, id) ? state.players[id] : undefined;
  if (p) p.job = null;
  if (!state.seats.includes(id)) return;
  const voted = state.votes.includes(id);
  unseatPlayer(state, id);
  ctx.emit({ t: "left", p: id });
  if (voted) ctx.emit({ t: "votes", votes: [...state.votes] });
}

/**
 * `admit`: why the owner's let-in of this player must wait, or null. The run being over refuses;
 * a running day and the day shift both pass (d227). The new seat counts at its widest (`bound`):
 * if the world would pass `worldLimitBytes` with it, it is refused.
 */
export function admitReason(state: State, player: { id: PlayerId; name: string }): string | null {
  if (state.phase === "over") return M.runOver;
  if (worldFull(state, [...state.seats, player.id], [])) return M.full;
  return null;
}
