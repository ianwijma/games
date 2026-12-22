/**
 * Building with the ghost (spec 1B, "Screens and controls", "Laying belts", d138, d164), as plain
 * functions: where the ghost is, how a dragged belt becomes a line, which tiles are red, and which
 * slots a confirmed line draws its belts from. No DOM and no clock; the Board feeds it tiles.
 *
 * The ghost follows the player until the player places it (a tap, a drag); a belt's drag stretches
 * a line from where the drag started along one axis, with at most one corner.
 */
import { footprint } from "../factory";
import { GROUND } from "../gen";
import type { ItemId, Slot } from "../items";
import { DIRS, isKind, KINDS } from "../kinds";
import { M } from "../messages";
import { TUNING } from "../tuning";
import type { BuildingKind, Face, Rot } from "../types";
import { buildingAt, defaultOre, inMap, isPit, oresUnder, tileAt, type WorldView } from "../world";

export interface Tile {
  x: number;
  y: number;
}

/**
 * What a belt ghost does to a belt already on its tile (d219): "turn" points it the new way, "same"
 * leaves it as it is; null when the tile holds no belt (or the ghost is not a belt).
 */
export type Over = "turn" | "same" | null;

/** One ghost tile as it is drawn: its turn, the direction that feeds it (null: straight) and whether it can be built. */
export interface GhostTile extends Tile {
  rot: Rot;
  from: Rot | null;
  ok: boolean;
  over: Over;
}

/** The belt a belt ghost lies over, as the rules treat it: turned, left alone, or not there. */
export function overBelt(
  world: WorldView,
  kind: BuildingKind,
  x: number,
  y: number,
  rot: Rot,
): Over {
  if (kind !== "belt") return null;
  const b = buildingAt(world, x, y);
  if (b?.kind !== "belt") return null;
  return b.rot === rot ? "same" : "turn";
}

/** What a confirm does: belts placed from the inventory, belts turned (green tiles only). */
export function buildCount(tiles: readonly GhostTile[]): { fresh: number; turned: number } {
  let fresh = 0;
  let turned = 0;
  for (const t of tiles) {
    if (!t.ok) continue;
    if (t.over === "turn") turned += 1;
    else if (t.over === null) fresh += 1;
  }
  return { fresh, turned };
}

/** The building items; anything else in the hand is not built. */
export const buildingKind = (item: ItemId | undefined): BuildingKind | null =>
  item !== undefined && isKind(item) ? item : null;

interface Grab {
  /** Where the line (or the mine) started: the ghost's tile when the touch began. */
  start: Tile;
  /** The finger's tile when the touch began: the line ends at `start` plus how far the finger went. */
  from: Tile;
  /** The axis the line runs along; kept when the finger is exactly between the two. */
  axis: "x" | "y";
}

export interface BuildState {
  kind: BuildingKind | null;
  /** The single ghost's tile (a mine's top corner). */
  origin: Tile;
  rot: Rot;
  /** The player put it somewhere: it stays there. */
  pinned: boolean;
  /** The player turned it: it no longer follows the way they face. */
  turned: boolean;
  /** A belt line of two or more tiles, in order; null for a single ghost. */
  path: Tile[] | null;
  grab: Grab | null;
  /** The ore the player picked for a mine; null leaves it to the default under the ghost. */
  ore: ItemId | null;
}

export const IDLE: BuildState = {
  kind: null,
  origin: { x: 0, y: 0 },
  rot: 0,
  pinned: false,
  turned: false,
  path: null,
  grab: null,
  ore: null,
};

/** The ore kinds under a mine ghost, each with how many of its four tiles hold it. */
export function oreOptions(world: WorldView, s: BuildState): { item: ItemId; n: number }[] {
  return s.kind === "mine" ? oresUnder(world, s.origin.x, s.origin.y) : [];
}

/** The ore a mine ghost will take: the picked kind while it is under the ghost, else the default. */
export function chosenOre(world: WorldView, s: BuildState): ItemId | null {
  if (s.kind !== "mine") return null;
  const options = oresUnder(world, s.origin.x, s.origin.y);
  if (s.ore !== null && options.some((o) => o.item === s.ore)) return s.ore;
  return defaultOre(world, s.origin.x, s.origin.y);
}

/** The player picked an ore for the mine ghost. */
export function pickOre(s: BuildState, ore: ItemId): BuildState {
  return s.kind === "mine" && s.ore !== ore ? { ...s, ore } : s;
}

/** The turn a step from one tile to a neighbour has, or null when they are not neighbours. */
export function dirOf(a: Tile, b: Tile): Rot | null {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  if (dx === 1 && dy === 0) return 0;
  if (dx === 0 && dy === 1) return 1;
  if (dx === -1 && dy === 0) return 2;
  if (dx === 0 && dy === -1) return 3;
  return null;
}

/** The tile two steps in front of a player standing at (x, y); a bigger building's corner is set so its near edge is 2 tiles away. */
export function frontOf(kind: BuildingKind, x: number, y: number, face: Face): Tile {
  const [dx, dy] = DIRS[face] as readonly [number, number];
  const fx = Math.floor(x) + 2 * dx;
  const fy = Math.floor(y) + 2 * dy;
  const reach = KINDS[kind].size - 1;
  return { x: dx < 0 ? fx - reach : fx, y: dy < 0 ? fy - reach : fy };
}

/** Holding a different building (or none) starts over; holding the same one changes nothing. */
export function holdKind(s: BuildState, kind: BuildingKind | null): BuildState {
  if (s.kind === kind) return s;
  return { ...IDLE, kind };
}

/** The ghost follows the player while it has not been placed. */
export function follow(s: BuildState, x: number, y: number, face: Face): BuildState {
  if (!s.kind || s.pinned || s.grab) return s;
  const at = frontOf(s.kind, x, y, face);
  const rot = s.turned ? s.rot : face;
  if (at.x === s.origin.x && at.y === s.origin.y && rot === s.rot && s.path === null) return s;
  return { ...s, origin: at, rot, path: null };
}

/** Back to following the player (after a place, or when the player starts walking). */
export function unpin(s: BuildState): BuildState {
  return s.pinned && !s.grab ? { ...s, pinned: false, path: null } : s;
}

/** A tap on the world puts the single ghost on that tile (a mine's corner). */
export function moveTo(s: BuildState, tile: Tile): BuildState {
  if (!s.kind || s.grab) return s;
  return { ...s, origin: { x: tile.x, y: tile.y }, pinned: true, path: null };
}

/** The belt line from `start` to `end`: along the axis the finger went furthest on, with at most one corner. */
export function linePath(
  start: Tile,
  end: Tile,
  hint: "x" | "y" = "x",
): { path: Tile[]; axis: "x" | "y" } {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const axis: "x" | "y" =
    Math.abs(dx) > Math.abs(dy) ? "x" : Math.abs(dy) > Math.abs(dx) ? "y" : hint;
  const path: Tile[] = [{ x: start.x, y: start.y }];
  const sx = Math.sign(dx);
  const sy = Math.sign(dy);
  let { x, y } = start;
  if (axis === "x") {
    while (x !== end.x) {
      x += sx;
      path.push({ x, y });
    }
    while (y !== end.y) {
      y += sy;
      path.push({ x, y });
    }
  } else {
    while (y !== end.y) {
      y += sy;
      path.push({ x, y });
    }
    while (x !== end.x) {
      x += sx;
      path.push({ x, y });
    }
  }
  return { path, axis };
}

/** A touch began on the ghost. A mouse starts wherever it is; a finger starts at the ghost's tile. */
export function grabGhost(s: BuildState, finger: Tile, mouse: boolean): BuildState {
  if (!s.kind) return s;
  const start = mouse ? { x: finger.x, y: finger.y } : s.origin;
  return {
    ...s,
    origin: mouse && KINDS[s.kind].size === 1 ? start : s.origin,
    pinned: true,
    path: null,
    grab: { start, from: { x: finger.x, y: finger.y }, axis: "x" },
  };
}

/**
 * The finger moved. A mine is moved by the finger's travel; a belt is stretched into a line, cut at
 * `most` belts (the belts carried in all slots).
 */
export function dragGhost(
  s: BuildState,
  finger: Tile,
  most: number,
  /** Tiles that already hold a belt: they are turned, not placed, so they do not count against `most`. */
  hasBelt?: (t: Tile) => boolean,
): BuildState {
  const g = s.grab;
  if (!s.kind || !g) return s;
  const end = { x: g.start.x + finger.x - g.from.x, y: g.start.y + finger.y - g.from.y };
  if (s.kind !== "belt") return { ...s, origin: end }; // a mine or a chest moves by the finger's travel
  const line = linePath(g.start, end, g.axis);
  let path = line.path;
  if (hasBelt) {
    let fresh = 0;
    const cut = path.findIndex((t) => !hasBelt(t) && ++fresh > Math.max(1, most));
    if (cut >= 0) path = path.slice(0, cut);
  } else {
    path = path.slice(0, Math.max(1, most));
  }
  return {
    ...s,
    origin: g.start,
    path: path.length > 1 ? path : null,
    grab: { ...g, axis: line.axis },
  };
}

/** The finger lifted: the ghost (and any line) stays for the confirm button. */
export function dropGhost(s: BuildState): BuildState {
  return s.grab ? { ...s, grab: null } : s;
}

/** The turn button: one quarter turn of a single ghost; a line of more than one tile does not turn. */
export function turn(s: BuildState): BuildState {
  if (!s.kind || s.path) return s;
  return { ...s, rot: ((s.rot + 1) % 4) as Rot, turned: true };
}

/** The belts of a line with the way each one points; a corner belt turns to the next tile. */
export function lineTiles(
  path: readonly Tile[],
  single: Rot,
): { x: number; y: number; rot: Rot; from: Rot | null }[] {
  return path.map((t, i) => {
    const next = path[i + 1];
    const prev = path[i - 1];
    const rot = (next ? dirOf(t, next) : prev ? dirOf(prev, t) : null) ?? single;
    const from = prev ? dirOf(prev, t) : null;
    return { x: t.x, y: t.y, rot, from: from === rot ? null : from };
  });
}

/** Why a building cannot go where it is, or null when it can: the rules' own checks, client side. */
export function placeProblem(
  world: WorldView,
  kind: BuildingKind,
  x: number,
  y: number,
  who: { x: number; y: number },
  bodies: readonly { x: number; y: number }[],
  rot: Rot = 0,
): string | null {
  const tiles = footprint(kind, x, y, rot);
  const reach = TUNING.buildReachTiles;
  for (const t of tiles) {
    const dx = t.x + 0.5 - who.x;
    const dy = t.y + 0.5 - who.y;
    if (dx * dx + dy * dy > reach * reach) return M.tooFar;
  }
  // A belt onto a belt turns it: the rules allow it, whatever the belt is carrying (d219).
  if (overBelt(world, kind, x, y, rot) !== null) return null;
  let ore = false;
  for (const t of tiles) {
    if (!inMap(world, t.x, t.y) || isPit(world, t.x, t.y) || buildingAt(world, t.x, t.y)) {
      return M.cannotBuildThere;
    }
    const tile = tileAt(world, t.x, t.y);
    if (tile.ground !== GROUND || tile.tree || tile.young > 0) return M.cannotBuildThere;
    if (tile.ore !== null) ore = true;
  }
  if (KINDS[kind].blocks) {
    const half = TUNING.playerHalf;
    for (const t of tiles) {
      for (const b of bodies) {
        if (Math.abs(b.x - (t.x + 0.5)) < 0.5 + half && Math.abs(b.y - (t.y + 0.5)) < 0.5 + half) {
          return M.playerInTheWay;
        }
      }
    }
  }
  if (kind === "mine" && !ore) return M.needsOre;
  return null;
}

/** What is drawn: the single ghost or the line, each tile red or green. `pending` tiles are drawn elsewhere. */
export function ghostTiles(
  s: BuildState,
  problem: (kind: BuildingKind, x: number, y: number, rot: Rot) => string | null,
  over: (kind: BuildingKind, x: number, y: number, rot: Rot) => Over = () => null,
): GhostTile[] {
  if (!s.kind) return [];
  const kind = s.kind;
  if (kind === "belt" && s.path) {
    return lineTiles(s.path, s.rot).map((t) => ({
      ...t,
      ok: problem(kind, t.x, t.y, t.rot) === null,
      over: over(kind, t.x, t.y, t.rot),
    }));
  }
  return [
    {
      x: s.origin.x,
      y: s.origin.y,
      rot: s.rot,
      from: null,
      ok: problem(kind, s.origin.x, s.origin.y, s.rot) === null,
      over: over(kind, s.origin.x, s.origin.y, s.rot),
    },
  ];
}

/** How many of an item all slots hold together. */
export const carried = (inv: readonly Slot[], item: ItemId): number =>
  inv.reduce((n, s) => (s && s.item === item ? n + s.n : n), 0);

/**
 * The slot each of `n` buildings is taken from, planned at confirm from the inventory as it is then
 * (spec "Laying belts" 4): the held slot first, then the lowest slot that holds the item, and on.
 * Fewer than `n` when the player does not carry that many.
 */
export function planSlots(
  inv: readonly Slot[],
  item: ItemId,
  held: number | null,
  n: number,
): number[] {
  const order: number[] = [];
  if (held !== null && inv[held]?.item === item) order.push(held);
  inv.forEach((s, i) => {
    if (s && s.item === item && i !== held) order.push(i);
  });
  const out: number[] = [];
  for (const i of order) {
    const slot = inv[i] as NonNullable<Slot>;
    for (let k = 0; k < slot.n && out.length < n; k++) out.push(i);
  }
  return out;
}
