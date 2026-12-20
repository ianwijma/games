/**
 * One-off actions: work, craft, cancelCraft, move. Each is checked whole before the first change,
 * and a refusal is a `GameError` with a short sentence.
 */
import { GameError, type PlayerId } from "@games/game";
import type { ActionContext } from "@games/realtime";
import { emitInventory, emitQueue } from "./emit";
import { addItem, canTake, countItem, moveSlot, removeItem } from "./inventory";
import { recipeOf } from "./recipes";
import { CHOP_GAIN, jobTicks } from "./step";
import { TUNING } from "./tuning";
import type { Action, Event, Face, PlayerState, State } from "./types";
import { tileAt } from "./world";

export function playerOf(state: State, id: PlayerId): PlayerState {
  const p = Object.hasOwn(state.players, id) ? state.players[id] : undefined;
  if (!p) throw new GameError("You are not in this round.");
  return p;
}

/** The way a player faces to look at a tile: along the stronger axis. */
function faceTo(p: PlayerState, x: number, y: number): Face {
  const dx = x + 0.5 - p.x;
  const dy = y + 0.5 - p.y;
  return Math.abs(dx) >= Math.abs(dy) ? (dx >= 0 ? 0 : 2) : dy >= 0 ? 1 : 3;
}

function work(state: State, p: PlayerState, a: Extract<Action, { type: "work" }>): void {
  // Reach first: a far-away tile never makes the host build its chunk.
  const dx = a.x + 0.5 - p.x;
  const dy = a.y + 0.5 - p.y;
  const reach = TUNING.reachTiles;
  if (dx * dx + dy * dy > reach * reach) throw new GameError("Too far away.");
  const tile = tileAt(state, a.x, a.y);
  if (tile.ore !== null) {
    if (!canTake(p.inv, [{ item: tile.ore, n: 1 }])) throw new GameError("Your inventory is full.");
    p.job = { kind: "mine", x: a.x, y: a.y, left: jobTicks("mine") };
  } else if (tile.tree) {
    if (!canTake(p.inv, CHOP_GAIN)) throw new GameError("Your inventory is full.");
    p.job = { kind: "chop", x: a.x, y: a.y, left: jobTicks("chop") };
  } else {
    throw new GameError("Nothing to work on there.");
  }
  p.face = faceTo(p, a.x, a.y);
}

function craft(
  id: PlayerId,
  p: PlayerState,
  a: Extract<Action, { type: "craft" }>,
  emit: (e: Event) => void,
): void {
  const recipe = recipeOf(a.recipe);
  if (!recipe) throw new GameError("Unknown recipe.");
  if (p.craft.length >= TUNING.craftQueueMax) throw new GameError("The queue is full.");
  for (const input of recipe.inputs) {
    if (countItem(p.inv, input.item) < input.n) throw new GameError("Not enough items.");
  }
  p.job = null; // another action starts
  for (const input of recipe.inputs) removeItem(p.inv, input.item, input.n);
  p.craft.push({ recipe: recipe.id, left: recipe.ticks });
  emitInventory(id, p, emit);
  emitQueue(id, p, emit);
}

function cancelCraft(id: PlayerId, p: PlayerState, emit: (e: Event) => void): void {
  // A finished craft waiting for room keeps its place: its output is not refunded.
  const waiting = p.craft[0] !== undefined && p.craft[0].left === 0 ? 1 : 0;
  const refunds = p.craft.slice(waiting).flatMap((entry) => recipeOf(entry.recipe)?.inputs ?? []);
  if (p.craft.length === waiting) return;
  if (!canTake(p.inv, refunds)) throw new GameError("Make room first");
  p.job = null; // another action starts
  for (const r of refunds) addItem(p.inv, r.item, r.n);
  p.craft.length = waiting;
  emitInventory(id, p, emit);
  emitQueue(id, p, emit);
}

function move(
  id: PlayerId,
  p: PlayerState,
  a: Extract<Action, { type: "move" }>,
  emit: (e: Event) => void,
): void {
  const last = p.inv.length - 1;
  if (a.from < 0 || a.from > last || a.to < 0 || a.to > last) {
    throw new GameError("That is not a slot.");
  }
  if (!p.inv[a.from]) throw new GameError("Nothing in that slot.");
  p.job = null; // another action starts
  if (moveSlot(p.inv, a.from, a.to)) emitInventory(id, p, emit);
}

export function applyAction(
  state: State,
  actor: PlayerId,
  action: Action,
  ctx: ActionContext<Event>,
): void {
  const p = playerOf(state, actor);
  switch (action.type) {
    case "work":
      work(state, p, action);
      break;
    case "craft":
      craft(actor, p, action, ctx.emit);
      break;
    case "cancelCraft":
      cancelCraft(actor, p, ctx.emit);
      break;
    case "move":
      move(actor, p, action, ctx.emit);
      break;
  }
}
