/**
 * The seat lifecycle of a round that players join (2A, d89, d227): a late joiner is seated next to
 * the pit with an empty inventory; a departed player's figure leaves the map while their record
 * (items, today's counts) stays in the world, out of reach. `Head.seats` mirrors the core's
 * `Round.seats`: the snapshot's rows follow it. The head takes the join and leave events on every
 * page; only the host's rules (`joinPlayer`, `leavePlayer`) move the items in the world.
 */
import type { PlayerId } from "@games/game";
import type { RealtimeContext } from "@games/realtime";
import { forgetSeat } from "./area/host";
import { applyLeft, charId, headOf, noteCharacter, pickOf, shelve, worldFull } from "./characters";
import { pitCentre } from "./gen";
import { cloneInventory, emptyInventory } from "./inventory";
import { M } from "./messages";
import type { Event, Face, Head, World } from "./types";
import { charInvOf } from "./worldstate";

/** The spots beside the pit: four on its sides, then two rings of eight (20 seats, one each). */
const SPAWN_SPOTS = 20;
const RING_NEAR = 4.5;
const RING_FAR = 7;

/** A spot on a ring around the pit centre, on a tile's middle, facing the pit. */
function ringSpot(c: number, radius: number, k: number, turn: number) {
  const angle = (k / 8 + turn) * 2 * Math.PI;
  const dx = Math.cos(angle) * radius;
  const dy = Math.sin(angle) * radius;
  const x = Math.floor(c + 0.5 + dx) + 0.5;
  const y = Math.floor(c + 0.5 + dy) + 0.5;
  // Facing the pit: 0 east, 1 south, 2 west, 3 north.
  const face: Face = Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? 2 : 0) : dy > 0 ? 3 : 1;
  return { x, y, face };
}

/**
 * Where seat `i` starts: a free tile beside the pit (the pit covers `centre - 1` to `centre + 1`).
 * The ground within `startClear` tiles of the pit is bare, so every spot is walkable without a look
 * at the world; 20 seats get 20 different spots.
 */
export function spawnOf(side: number, seat: number): { x: number; y: number; face: Face } {
  const c = pitCentre(side);
  const spot = ((seat % SPAWN_SPOTS) + SPAWN_SPOTS) % SPAWN_SPOTS;
  switch (spot) {
    case 0:
      return { x: c - 2, y: c + 0.5, face: 0 };
    case 1:
      return { x: c + 3, y: c + 0.5, face: 2 };
    case 2:
      return { x: c + 0.5, y: c - 2, face: 1 };
    case 3:
      return { x: c + 0.5, y: c + 3, face: 3 };
    default:
      return spot < 12
        ? ringSpot(c, RING_NEAR, spot - 4, 1 / 16)
        : ringSpot(c, RING_FAR, spot - 12, 0);
  }
}

/** A new player stands at least this far (tiles, either axis) from everyone seated. */
const SPAWN_CLEAR = 1.5;

/** The first spot beside the pit that nobody stands on, else the one of the next seat index. */
export function freeSpawn(
  state: Pick<Head, "settings" | "seats" | "players">,
): ReturnType<typeof spawnOf> {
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
 * Puts a joiner's record in the head: every copy does this from the `join` event. The pick is the
 * let-in (d140): the character comes in with the seat, an unassigned one or a new one.
 */
export function seatPlayer(head: Head, e: Extract<Event, { t: "join" }>): void {
  head.players[e.p] = { x: e.x, y: e.y, face: e.face, job: null, craft: [] };
  head.plays[e.p] = { c: e.c, name: e.cn, device: e.dev };
  delete head.characters[e.c];
  delete head.picks[e.p];
  noteCharacter(head, e.c);
  head.names[e.p] = e.name;
  if (!head.seats.includes(e.p)) head.seats.push(e.p);
}

/** The host seats a late joiner (`playerJoined`). */
export function joinPlayer(
  head: Head,
  world: World,
  player: { id: PlayerId; name: string },
  ctx: RealtimeContext<Event, World>,
): void {
  const pick = pickOf(head, player.id);
  const taken =
    pick?.c != null && Object.hasOwn(head.characters, pick.c) ? head.characters[pick.c] : undefined;
  let e: Extract<Event, { t: "join" }>;
  let items = emptyInventory();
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
    };
    items = cloneInventory(charInvOf(world, taken.id));
    delete world.charInv[taken.id];
  } else {
    const at = freeSpawn(head);
    e = {
      t: "join",
      p: player.id,
      name: player.name,
      x: at.x,
      y: at.y,
      face: at.face,
      c: charId(head.nextChar),
      cn: player.name,
      dev: pick?.device ?? "",
    };
  }
  seatPlayer(head, e);
  world.inv[player.id] = items;
  // Their counts start now; the row of the day report starts at the first minute folded (`from`).
  world.samples.cur[player.id] = { act: 0, walk: 0 };
  ctx.emit(e);
}

/**
 * The host removes a departed player's figure (`playerGone`); the character they played stays in
 * the world as an unassigned one, items and all, out of reach (2A, 2B d36).
 */
export function leavePlayer(
  head: Head,
  world: World,
  id: PlayerId,
  ctx: RealtimeContext<Event, World>,
): void {
  const p = Object.hasOwn(head.players, id) ? head.players[id] : undefined;
  if (p) p.job = null;
  if (!head.seats.includes(id)) return;
  const voted = head.votes.includes(id);
  forgetSeat(world, id);
  const ch = shelve(head, world, id);
  if (ch) {
    world.charInv[ch.id] = ch.inv;
    delete world.inv[id];
  }
  const left = ch ? headOf(ch) : undefined;
  applyLeft(head, id, left);
  // The minute in progress is theirs no more (a return starts at zero); their rows of the day stay.
  delete world.samples.cur[id];
  ctx.emit({ t: "left", p: id, ...(left && { ch: left }) });
  if (voted) ctx.emit({ t: "votes", votes: [...head.votes] });
}

/**
 * `admit`: why the owner's let-in of this player must wait, or null. The run being over refuses;
 * a running day and the day shift both pass (d227). A pick whose character is gone (another seat
 * took it) waits for a new pick. A world holds `TUNING.maxCharacters` characters: a new one beyond
 * that is refused; an existing character always passes.
 */
export function admitReason(head: Head, player: { id: PlayerId; name: string }): string | null {
  if (head.phase === "over") return M.runOver;
  const pick = pickOf(head, player.id);
  if (pick?.c != null) return Object.hasOwn(head.characters, pick.c) ? null : M.charTaken;
  return worldFull(head) ? M.noRoomForCharacter : null;
}
