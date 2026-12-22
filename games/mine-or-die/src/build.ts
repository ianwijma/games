/** Building actions: place, remove, grab, set a mine's ore, and selling a stack into the pit (spec 1B "Rules"). */
import { GameError, type PlayerId } from "@games/game";
import type { ActionContext } from "@games/realtime";
import { canTakeAll, contentsOf, emptyChest, takeContents } from "./contents";
import { countAction, sellStack } from "./day";
import { pruneChunk } from "./edit";
import { emitInventory } from "./emit";
import { emitPicture, footprint } from "./factory";
import { GROUND, pitCentre } from "./gen";
import { addItem, canTake } from "./inventory";
import type { ItemId } from "./items";
import { HOLD_MAPS, isKind, KINDS } from "./kinds";
import { type Add, worldFull } from "./limit";
import { M } from "./messages";
import { TUNING } from "./tuning";
import type { Action, Building, BuildingKind, Event, PlayerState, Scratch, State } from "./types";
import { buildingAt, defaultOre, deltaOf, inMap, isPit, locate, oresUnder, tileAt } from "./world";

const near = (p: PlayerState, x: number, y: number, reach: number): boolean => {
  const dx = x + 0.5 - p.x;
  const dy = y + 0.5 - p.y;
  return dx * dx + dy * dy <= reach * reach;
};

/** True when a player's box (half `playerHalf`) overlaps tile (x, y). */
const standsOn = (state: State, x: number, y: number): boolean =>
  // An unassigned character stands where it was left (2B): nothing is built over it either.
  [
    ...Object.values(state.players),
    ...Object.values(state.characters),
    ...Object.values(state.bots ?? {}),
  ].some(
    (p) =>
      Math.abs(p.x - (x + 0.5)) < 0.5 + TUNING.playerHalf &&
      Math.abs(p.y - (y + 0.5)) < 0.5 + TUNING.playerHalf,
  );

/**
 * A belt placed onto a belt turns it to the new way (d219). The belt keeps its id, its builder and
 * its items (an item's place on the tile is ticks travelled, the same on any shape), and nothing is
 * taken from the inventory. The same way is accepted and changes nothing. The turn counts as a
 * placement and tells guests with the `build` event, which carries the building as it now is.
 */
function turnBelt(
  state: State,
  actor: PlayerId,
  p: PlayerState,
  b: Building,
  a: Extract<Action, { type: "place" }>,
  ctx: ActionContext<Event>,
): void {
  if (!near(p, a.x, a.y, TUNING.buildReachTiles)) throw new GameError(M.tooFar);
  if (b.rot === a.rot) return;
  b.rot = a.rot;
  countAction(state, actor);
  ctx.emit({ t: "build", b: { ...b } });
}

export function place(
  state: State,
  actor: PlayerId,
  p: PlayerState,
  a: Extract<Action, { type: "place" }>,
  ctx: ActionContext<Event>,
  scratch: Scratch,
): void {
  // A belt onto a belt turns that belt (d219): no belt is used, so the slot does not matter.
  if (a.item === "belt") {
    const there = buildingAt(state, a.x, a.y);
    if (there?.kind === "belt") {
      turnBelt(state, actor, p, there, a, ctx);
      return;
    }
  }
  const slot = Number.isInteger(a.slot) ? p.inv[a.slot] : undefined;
  if (!slot) throw new GameError(M.nothingInSlot);
  // A building is carried as an item of its own name (the keys of `KINDS`).
  const kind: BuildingKind | undefined = isKind(slot.item) ? slot.item : undefined;
  if (!kind) throw new GameError(M.notABuilding);
  if (kind !== a.item) throw new GameError(M.slotChanged);
  const tiles = footprint(kind, a.x, a.y, a.rot);
  // Reach first: a far-away tile never makes the host build its chunk.
  for (const t of tiles) {
    if (!near(p, t.x, t.y, TUNING.buildReachTiles)) throw new GameError(M.tooFar);
  }
  let ore = false;
  for (const t of tiles) {
    if (!inMap(state, t.x, t.y) || isPit(state, t.x, t.y) || buildingAt(state, t.x, t.y)) {
      throw new GameError(M.cannotBuildThere);
    }
    const tile = tileAt(state, t.x, t.y);
    if (tile.ground !== GROUND || tile.tree) throw new GameError(M.cannotBuildThere);
    if (tile.ore !== null) ore = true;
  }
  // A mine takes one kind of ore: the one asked for, or the kind under most of its tiles.
  let mineOre: ItemId | null = null;
  // A building that blocks walking is not put on someone (mine, arm).
  if (KINDS[kind].blocks && tiles.some((t) => standsOn(state, t.x, t.y))) {
    throw new GameError(M.playerInTheWay);
  }
  if (kind === "mine") {
    if (!ore) throw new GameError(M.needsOre);
    mineOre = a.ore ?? defaultOre(state, a.x, a.y);
    if (!mineOre || !oresUnder(state, a.x, a.y).some((o) => o.item === mineOre)) {
      throw new GameError(M.oreNotUnder);
    }
  }

  const origin = locate(a.x, a.y);
  const adds: Add[] = [
    { key: origin.key, map: "b", index: origin.index, kind },
    { key: origin.key, map: KINDS[kind].holds, index: origin.index },
  ];
  const fresh: { x: number; y: number }[] = [];
  if (kind === "mine") {
    for (const t of tiles) {
      if (tileAt(state, t.x, t.y).ore === null) continue;
      const at = locate(t.x, t.y);
      if (state.chunks[at.key]?.taken?.[at.index] !== undefined) continue;
      adds.push({ key: at.key, map: "taken", index: at.index });
      fresh.push(t);
    }
  }
  // Check and write are one step: nothing runs between them.
  if (worldFull(state, ctx.seats, adds)) throw new GameError(M.full);

  const b: Building = { id: state.nextId, kind, x: a.x, y: a.y, rot: a.rot, by: actor };
  state.nextId += 1;
  const delta = deltaOf(state, origin.key);
  const buildings = delta.b ?? {};
  delta.b = buildings;
  buildings[origin.index] = b;
  if (kind === "belt") {
    const belts = delta.belt ?? {};
    delta.belt = belts;
    belts[origin.index] = { q: [] };
  } else if (kind === "splitter") {
    const pieces = delta.split ?? {};
    delta.split = pieces;
    pieces[origin.index] = { q: [] };
  } else if (kind === "arm") {
    const armed = delta.arm ?? {};
    delta.arm = armed;
    armed[origin.index] = { p: 0, t: 0 };
  } else if (kind === "chest") {
    const chests = delta.chest ?? {};
    delta.chest = chests;
    chests[origin.index] = emptyChest();
  } else if (mineOre) {
    const mines = delta.mine ?? {};
    delta.mine = mines;
    mines[origin.index] = { held: null, t: 0, ore: mineOre };
    for (const t of fresh) {
      const at = locate(t.x, t.y);
      const d = deltaOf(state, at.key);
      const taken = d.taken ?? {};
      d.taken = taken;
      taken[at.index] = 0;
      ctx.emit({ t: "tile", k: at.key, i: at.index, taken: 0 });
    }
  }
  // Cheat `free`: the item in hand is not used up.
  if (!p.free) p.inv[a.slot] = slot.n <= 1 ? null : { item: slot.item, n: slot.n - 1 };
  countAction(state, actor);
  emitInventory(actor, p, ctx.emit);
  ctx.emit({ t: "build", b: { ...b } });
  // A guest learns which ore the mine takes at once.
  if (kind === "mine") emitPicture(state, scratch, ctx.tick, b, origin.key, origin.index, ctx.emit);
}

export function remove(
  state: State,
  actor: PlayerId,
  p: PlayerState,
  a: Extract<Action, { type: "remove" }>,
  ctx: ActionContext<Event>,
  scratch: Scratch,
): void {
  if (!near(p, a.x, a.y, TUNING.buildReachTiles)) throw new GameError(M.tooFar);
  const b = buildingAt(state, a.x, a.y);
  if (!b) throw new GameError(M.nothingToRemove);
  if (!canTake(p.inv, [{ item: b.kind, n: 1 }])) throw new GameError(M.noRoomForBuilding);
  const { key, index } = locate(b.x, b.y);
  const delta = state.chunks[key];
  // The building and everything it holds come along, or nothing changes.
  const held = contentsOf(delta, b.kind, index);
  if (!canTakeAll(p.inv, b.kind, held)) throw new GameError(M.makeRoomFirst);
  addItem(p.inv, b.kind, 1);
  for (const h of held) addItem(p.inv, h.item, h.n);
  if (delta) {
    delete delta.b?.[index];
    for (const map of HOLD_MAPS) delete delta[map]?.[index];
    pruneChunk(state, key);
  }
  scratch.belts.delete(`${key}:${index}`);
  scratch.mines.delete(`${key}:${index}`);
  scratch.chests.delete(`${key}:${index}`);
  scratch.arms.delete(`${key}:${index}`);
  countAction(state, actor);
  emitInventory(actor, p, ctx.emit);
  ctx.emit({ t: "destroy", x: b.x, y: b.y });
}

/** "Grab all items": what the building holds into the inventory as far as it fits, in order. */
export function grab(
  state: State,
  actor: PlayerId,
  p: PlayerState,
  a: Extract<Action, { type: "grab" }>,
  ctx: ActionContext<Event>,
  scratch: Scratch,
): void {
  if (!near(p, a.x, a.y, TUNING.buildReachTiles)) throw new GameError(M.tooFar);
  const b = buildingAt(state, a.x, a.y);
  if (!b) throw new GameError(M.nothingThere);
  const { key, index } = locate(b.x, b.y);
  const delta = state.chunks[key];
  const held = contentsOf(delta, b.kind, index);
  if (!delta || held.length === 0) throw new GameError(M.nothingToGrab);
  if (!held.some((h) => canTake(p.inv, [{ item: h.item, n: 1 }]))) {
    throw new GameError(M.inventoryFull);
  }
  takeContents(delta, b.kind, index, p.inv);
  countAction(state, actor);
  emitInventory(actor, p, ctx.emit);
  emitPicture(state, scratch, ctx.tick, b, key, index, ctx.emit);
}

/** A mine takes another of the ore kinds still under it. */
export function setMineOre(
  state: State,
  actor: PlayerId,
  p: PlayerState,
  a: Extract<Action, { type: "setMineOre" }>,
  ctx: ActionContext<Event>,
  scratch: Scratch,
): void {
  if (!near(p, a.x, a.y, TUNING.buildReachTiles)) throw new GameError(M.tooFar);
  const b = buildingAt(state, a.x, a.y);
  if (b?.kind !== "mine") throw new GameError(M.notAMine);
  const { key, index } = locate(b.x, b.y);
  const mine = state.chunks[key]?.mine?.[index];
  if (!mine) throw new GameError(M.notAMine);
  if (!oresUnder(state, b.x, b.y).some((o) => o.item === a.ore)) {
    throw new GameError(M.oreNotUnder);
  }
  mine.ore = a.ore;
  countAction(state, actor);
  emitPicture(state, scratch, ctx.tick, b, key, index, ctx.emit);
}

/** The distance from a player to the nearest pit tile centre, tiles. */
function pitDistance(state: State, p: PlayerState): number {
  const c = pitCentre(state.settings.side);
  const lo = c - 0.5;
  const hi = c + 1.5;
  const x = Math.max(lo, Math.min(hi, p.x));
  const y = Math.max(lo, Math.min(hi, p.y));
  return Math.hypot(p.x - x, p.y - y);
}

export function sell(
  state: State,
  actor: PlayerId,
  p: PlayerState,
  a: Extract<Action, { type: "sell" }>,
  ctx: ActionContext<Event>,
): void {
  const slot = Number.isInteger(a.slot) ? p.inv[a.slot] : undefined;
  if (!slot) throw new GameError(M.nothingInSlot);
  if (pitDistance(state, p) > TUNING.buildReachTiles) throw new GameError(M.tooFar);
  sellStack(state, slot);
  p.inv[a.slot] = null;
  emitInventory(actor, p, ctx.emit);
}
