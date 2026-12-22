/**
 * The seat lifecycle of a round that players join (2A, d89, d227): a late joiner is seated next to
 * the pit with an empty inventory; a departed player's figure leaves the map while their record
 * (inventory, today's counts) stays in State, out of reach and still counted in `bound`.
 * `State.seats` mirrors the core's `Round.seats`: the snapshot's rows follow it.
 */
import type { PlayerId } from "@games/game";
import type { RealtimeContext } from "@games/realtime";
import { applyLeft, charId, cloneCharacter, noteCharacter, pickOf, shelve } from "./characters";
import { pitCentre } from "./gen";
import { cloneInventory, emptyInventory } from "./inventory";
import { worldFull } from "./limit";
import { M } from "./messages";
import type { Character, Event, Face, State } from "./types";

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

/**
 * Puts a joiner's record in the round: every copy does this from the `join` event. The pick is the
 * let-in (d140): the character comes in with the seat, an unassigned one with its items or a new
 * one with an empty inventory.
 */
export function seatPlayer(state: State, e: Extract<Event, { t: "join" }>): void {
  state.players[e.p] = {
    x: e.x,
    y: e.y,
    face: e.face,
    inv: e.inv ? cloneInventory(e.inv) : emptyInventory(),
    job: null,
    craft: [],
  };
  state.plays[e.p] = { c: e.c, name: e.cn, device: e.dev };
  delete state.characters[e.c];
  delete state.picks[e.p];
  noteCharacter(state, e.c);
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
  const pick = pickOf(state, player.id);
  const taken =
    pick?.c != null && Object.hasOwn(state.characters, pick.c)
      ? state.characters[pick.c]
      : undefined;
  let e: Extract<Event, { t: "join" }>;
  if (taken) {
    e = {
      t: "join",
      p: player.id,
      name: player.name,
      x: taken.x,
      y: taken.y,
      face: 0,
      c: taken.id,
      cn: taken.name,
      dev: pick?.device || taken.lastDevice,
      inv: cloneInventory(taken.inv),
    };
  } else {
    const at = freeSpawn(state);
    e = {
      t: "join",
      p: player.id,
      name: player.name,
      x: at.x,
      y: at.y,
      face: at.face,
      c: charId(state.nextChar),
      cn: player.name,
      dev: pick?.device ?? "",
    };
  }
  seatPlayer(state, e);
  ctx.emit(e);
}

/** A copy takes a `left` event: the figure leaves `seats` and the vote, its character is put down. */
export function unseatPlayer(state: State, id: PlayerId, ch?: Character): void {
  applyLeft(state, id, ch);
}

/**
 * The host removes a departed player's figure (`playerGone`); the character they played stays in
 * the world as an unassigned one, items and all, out of reach (2A, 2B d36).
 */
export function leavePlayer(state: State, id: PlayerId, ctx: RealtimeContext<Event>): void {
  const p = Object.hasOwn(state.players, id) ? state.players[id] : undefined;
  if (p) p.job = null;
  if (!state.seats.includes(id)) return;
  const voted = state.votes.includes(id);
  const ch = shelve(state, id) ?? undefined;
  unseatPlayer(state, id, ch);
  ctx.emit({ t: "left", p: id, ...(ch && { ch: cloneCharacter(ch) }) });
  if (voted) ctx.emit({ t: "votes", votes: [...state.votes] });
}

/**
 * `admit`: why the owner's let-in of this player must wait, or null. The run being over refuses;
 * a running day and the day shift both pass (d227). The new seat counts at its widest (`bound`),
 * and so does a new character's record (an existing one only moves, d143, d162): if the world
 * would pass `worldLimitBytes` with it, it is refused. A pick whose character is gone (another
 * seat took it) waits for a new pick.
 */
export function admitReason(state: State, player: { id: PlayerId; name: string }): string | null {
  if (state.phase === "over") return M.runOver;
  const pick = pickOf(state, player.id);
  if (pick?.c != null && !Object.hasOwn(state.characters, pick.c)) return M.charTaken;
  // A new character plays at once, so only an existing one is taken out of the unassigned.
  const delta = pick?.c != null ? -1 : 0;
  if (worldFull(state, [...state.seats, player.id], [], delta)) return M.full;
  return null;
}
