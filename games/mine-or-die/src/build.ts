/**
 * Building actions: place, remove, grab, set a mine's ore, and selling a stack into the pit (spec 1B
 * "Rules"). They change the world (chunks, items, the overview's dots) and the head (money, a tool
 * upgrade). Only an upgrade emits an event: what a seat sees of the rest arrives in its area (2C).
 */
import { GameError, type PlayerId } from "@games/game";
import { canTakeAll, contentsOf, emptyChest, runningOf, takeContents } from "./contents";
import { countAction, sellStack } from "./day";
import { pruneChunk } from "./edit";
import { footprint, touchBuildings } from "./factory";
import { GROUND, pitCentre } from "./gen";
import { addItem, canTake } from "./inventory";
import type { ItemId, Stack } from "./items";
import { HOLD_MAPS, isKind, KINDS } from "./kinds";
import { emptyMachine, machineInReach } from "./machine";
import { M } from "./messages";
import { TUNING } from "./tuning";
import type { Action, Building, BuildingKind, Event, Head, PlayerHead, World } from "./types";
import { isTool, type Tool, takerOf, wantsTool } from "./upgrades";
import { buildingAt, defaultOre, deltaOf, inMap, isPit, locate, oresUnder, tileAt } from "./world";
import { invOf } from "./worldstate";

const near = (p: Pick<PlayerHead, "x" | "y">, x: number, y: number, reach: number): boolean => {
  const dx = x + 0.5 - p.x;
  const dy = y + 0.5 - p.y;
  return dx * dx + dy * dy <= reach * reach;
};

/**
 * Reach of `remove` and `grab` to the building at the sent tile (3A "By hand"): a machine is
 * reached by its nearest tile, whichever of its tiles was sent; every other kind by the sent tile.
 * A tile with nothing is reached by itself, so a refusal never says what stands out of reach.
 */
const reaches = (p: Pick<PlayerHead, "x" | "y">, b: Building | undefined, x: number, y: number) =>
  b && KINDS[b.kind].works ? machineInReach(b, p) : near(p, x, y, TUNING.buildReachTiles);

/**
 * Everyone's body: the seats' players, the unassigned characters (they stand where they were left,
 * 2B: nothing is built or planted over them either) and the bots.
 */
export const bodiesOf = (head: Head): { x: number; y: number }[] => [
  ...Object.values(head.players),
  ...Object.values(head.characters),
  ...Object.values(head.bots ?? {}),
];

/** True when a body's box (half `playerHalf`) overlaps tile (x, y). */
export const standsOn = (bodies: readonly { x: number; y: number }[], x: number, y: number) =>
  bodies.some(
    (p) =>
      Math.abs(p.x - (x + 0.5)) < 0.5 + TUNING.playerHalf &&
      Math.abs(p.y - (y + 0.5)) < 0.5 + TUNING.playerHalf,
  );

/**
 * A belt placed onto a belt turns it to the new way (d219). The belt keeps its id, its builder and
 * its items (an item's place on the tile is ticks travelled, the same on any shape), and nothing is
 * taken from the inventory. The same way is accepted and changes nothing. The turn counts as a
 * placement.
 */
function turnBelt(
  world: World,
  actor: PlayerId,
  p: PlayerHead,
  b: Building,
  a: Extract<Action, { type: "place" }>,
): void {
  if (!near(p, a.x, a.y, TUNING.buildReachTiles)) throw new GameError(M.tooFar);
  if (b.rot === a.rot) return;
  b.rot = a.rot;
  touchBuildings(world);
  countAction(world, actor);
}

export function place(
  head: Head,
  world: World,
  actor: PlayerId,
  p: PlayerHead,
  a: Extract<Action, { type: "place" }>,
): void {
  // A belt onto a belt turns that belt (d219): no belt is used, so the slot does not matter.
  if (a.item === "belt") {
    const there = buildingAt(world, a.x, a.y);
    if (there?.kind === "belt") {
      turnBelt(world, actor, p, there, a);
      return;
    }
  }
  const inv = invOf(world, actor);
  const slot = Number.isInteger(a.slot) ? inv[a.slot] : undefined;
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
    if (!inMap(world, t.x, t.y) || isPit(world, t.x, t.y) || buildingAt(world, t.x, t.y)) {
      throw new GameError(M.cannotBuildThere);
    }
    const tile = tileAt(world, t.x, t.y);
    if (tile.ground !== GROUND || tile.tree || tile.young > 0) {
      throw new GameError(M.cannotBuildThere);
    }
    if (tile.ore !== null) ore = true;
  }
  // A mine takes one kind of ore: the one asked for, or the kind under most of its tiles.
  let mineOre: ItemId | null = null;
  // A building that blocks walking is not put on someone (mine, arm).
  if (KINDS[kind].blocks && tiles.some((t) => standsOn(bodiesOf(head), t.x, t.y))) {
    throw new GameError(M.playerInTheWay);
  }
  if (kind === "mine") {
    if (!ore) throw new GameError(M.needsOre);
    mineOre = a.ore ?? defaultOre(world, a.x, a.y);
    if (!mineOre || !oresUnder(world, a.x, a.y).some((o) => o.item === mineOre)) {
      throw new GameError(M.oreNotUnder);
    }
  }

  const origin = locate(a.x, a.y);
  const fresh: { x: number; y: number }[] = [];
  if (kind === "mine") {
    for (const t of tiles) {
      if (tileAt(world, t.x, t.y).ore === null) continue;
      const at = locate(t.x, t.y);
      if (world.chunks[at.key]?.taken?.[at.index] !== undefined) continue;
      fresh.push(t);
    }
  }

  const b: Building = { id: world.nextId, kind, x: a.x, y: a.y, rot: a.rot, by: actor };
  world.nextId += 1;
  const delta = deltaOf(world, origin.key);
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
  } else if (KINDS[kind].works) {
    const machines = delta.machine ?? {};
    delta.machine = machines;
    machines[origin.index] = emptyMachine();
  } else if (mineOre) {
    const mines = delta.mine ?? {};
    delta.mine = mines;
    mines[origin.index] = { held: null, t: 0, ore: mineOre };
    for (const t of fresh) {
      const at = locate(t.x, t.y);
      const d = deltaOf(world, at.key);
      const taken = d.taken ?? {};
      d.taken = taken;
      taken[at.index] = 0;
    }
  }
  touchBuildings(world);
  world.overview.buildingAdded(a.x, a.y);
  // Cheat `free`: the item in hand is not used up.
  if (!p.free) inv[a.slot] = slot.n <= 1 ? null : { item: slot.item, n: slot.n - 1 };
  countAction(world, actor);
}

export function remove(
  world: World,
  actor: PlayerId,
  p: PlayerHead,
  a: Extract<Action, { type: "remove" }>,
  emit: (e: Event) => void,
): void {
  const b = buildingAt(world, a.x, a.y);
  if (!reaches(p, b, a.x, a.y)) throw new GameError(M.tooFar);
  if (!b) throw new GameError(M.nothingToRemove);
  const inv = invOf(world, actor);
  if (!canTake(inv, [{ item: b.kind, n: 1 }])) throw new GameError(M.noRoomForBuilding);
  const { key, index } = locate(b.x, b.y);
  const delta = world.chunks[key];
  // The building and everything it holds come along, or nothing changes. A machine also hands
  // over the inputs of the craft it was working on; the coal burning in it is lost.
  // A tool the remover lacks becomes their upgrade; one they have comes along as an item, so a
  // building with a spare in it can always be removed.
  const taker = takerOf(actor, p, emit);
  const upgrades: Tool[] = [];
  const held: Stack[] = [];
  for (const h of [...contentsOf(delta, b.kind, index), ...runningOf(delta, b.kind, index)]) {
    if (wantsTool(taker, h.item) && !upgrades.includes(h.item)) {
      upgrades.push(h.item);
      if (h.n > 1) held.push({ item: h.item, n: h.n - 1 });
    } else held.push(h);
  }
  if (!canTakeAll(inv, b.kind, held)) throw new GameError(M.makeRoomFirst);
  for (const tool of upgrades) taker.take(tool);
  addItem(inv, b.kind, 1);
  for (const h of held) addItem(inv, h.item, h.n);
  if (delta) {
    delete delta.b?.[index];
    for (const map of HOLD_MAPS) delete delta[map]?.[index];
    pruneChunk(world, key);
  }
  touchBuildings(world);
  world.overview.buildingRemoved(b.x, b.y);
  countAction(world, actor);
}

/** "Grab all items": what the building holds into the inventory as far as it fits, in order. */
export function grab(
  world: World,
  actor: PlayerId,
  p: PlayerHead,
  a: Extract<Action, { type: "grab" }>,
  emit: (e: Event) => void,
): void {
  const b = buildingAt(world, a.x, a.y);
  if (!reaches(p, b, a.x, a.y)) throw new GameError(M.tooFar);
  if (!b) throw new GameError(M.nothingThere);
  const { key, index } = locate(b.x, b.y);
  const delta = world.chunks[key];
  const held = contentsOf(delta, b.kind, index);
  if (!delta || held.length === 0) throw new GameError(M.nothingToGrab);
  const inv = invOf(world, actor);
  const taker = takerOf(actor, p, emit);
  const fits = (h: Stack) =>
    isTool(h.item) ? wantsTool(taker, h.item) : canTake(inv, [{ item: h.item, n: 1 }]);
  if (!held.some(fits)) {
    throw new GameError(held.every((h) => isTool(h.item)) ? M.haveTool : M.inventoryFull);
  }
  takeContents(delta, b.kind, index, inv, taker);
  countAction(world, actor);
}

/** A mine takes another of the ore kinds still under it. */
export function setMineOre(
  world: World,
  actor: PlayerId,
  p: PlayerHead,
  a: Extract<Action, { type: "setMineOre" }>,
): void {
  if (!near(p, a.x, a.y, TUNING.buildReachTiles)) throw new GameError(M.tooFar);
  const b = buildingAt(world, a.x, a.y);
  if (b?.kind !== "mine") throw new GameError(M.notAMine);
  const { key, index } = locate(b.x, b.y);
  const mine = world.chunks[key]?.mine?.[index];
  if (!mine) throw new GameError(M.notAMine);
  if (!oresUnder(world, b.x, b.y).some((o) => o.item === a.ore)) {
    throw new GameError(M.oreNotUnder);
  }
  mine.ore = a.ore;
  countAction(world, actor);
}

/** The distance from a player to the nearest pit tile centre, tiles. */
function pitDistance(head: Head, p: PlayerHead): number {
  const c = pitCentre(head.settings.side);
  const lo = c - 0.5;
  const hi = c + 1.5;
  const x = Math.max(lo, Math.min(hi, p.x));
  const y = Math.max(lo, Math.min(hi, p.y));
  return Math.hypot(p.x - x, p.y - y);
}

export function sell(
  head: Head,
  world: World,
  actor: PlayerId,
  p: PlayerHead,
  a: Extract<Action, { type: "sell" }>,
): void {
  const inv = invOf(world, actor);
  const slot = Number.isInteger(a.slot) ? inv[a.slot] : undefined;
  if (!slot) throw new GameError(M.nothingInSlot);
  if (pitDistance(head, p) > TUNING.buildReachTiles) throw new GameError(M.tooFar);
  sellStack(head, world, slot);
  inv[a.slot] = null;
}
