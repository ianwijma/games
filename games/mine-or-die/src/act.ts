/**
 * One-off actions: work, craft, cancelCraft, move. Each is checked whole before the first change,
 * and a refusal is a `GameError` with a short sentence. Only `work` touches the running job: craft,
 * cancelCraft and move leave it running (d179).
 */
import { GameError, type PlayerId } from "@games/game";
import type { ActionContext } from "@games/realtime";
import { grab, place, remove, sell, setMineOre } from "./build";
import { assignCharacter, goOn, pickCharacter } from "./characters";
import { cloneQueue, maxCraftable } from "./craft";
import { dayEvent, reportOf, startDay } from "./day";
import { emitInventory, emitQueue } from "./emit";
import { addItem, canTake, countItem, moveSlot, removeItem } from "./inventory";
import type { ItemId, Stack } from "./items";
import { M } from "./messages";
import { recipeOf } from "./recipes";
import { CHOP_GAIN, jobTicks } from "./step";
import { TUNING } from "./tuning";
import type { Action, CraftGroup, Event, Face, Phase, PlayerState, Scratch, State } from "./types";
import { voteEndDay } from "./vote";
import { tileAt } from "./world";

export function playerOf(state: State, id: PlayerId): PlayerState {
  const p = Object.hasOwn(state.players, id) ? state.players[id] : undefined;
  // A departed player's record stays in State, out of reach (2A): only a seat acts.
  if (!p || !state.seats.includes(id)) throw new GameError(M.notInRound);
  return p;
}

/** The way a player faces to look at a tile: along the stronger axis. */
function faceTo(p: Pick<PlayerState, "x" | "y">, x: number, y: number): Face {
  const dx = x + 0.5 - p.x;
  const dy = y + 0.5 - p.y;
  return Math.abs(dx) >= Math.abs(dy) ? (dx >= 0 ? 0 : 2) : dy >= 0 ? 1 : 3;
}

/** Starts a work job for a seat's player or a bot (same code, same reach and room checks). */
export function work(
  state: State,
  p: Pick<PlayerState, "x" | "y" | "face" | "inv" | "job">,
  a: Extract<Action, { type: "work" }>,
): void {
  // Reach first: a far-away tile never makes the host build its chunk.
  const dx = a.x + 0.5 - p.x;
  const dy = a.y + 0.5 - p.y;
  const reach = TUNING.reachTiles;
  if (dx * dx + dy * dy > reach * reach) throw new GameError(M.tooFar);
  // Tapping the tile already being worked keeps the job (and its progress) going.
  if (p.job && p.job.x === a.x && p.job.y === a.y) return;
  const tile = tileAt(state, a.x, a.y);
  if (tile.ore !== null) {
    if (!canTake(p.inv, [{ item: tile.ore, n: 1 }])) throw new GameError(M.inventoryFull);
    p.job = { kind: "mine", x: a.x, y: a.y, left: jobTicks("mine") };
  } else if (tile.tree) {
    if (!canTake(p.inv, CHOP_GAIN)) throw new GameError(M.inventoryFull);
    p.job = { kind: "chop", x: a.x, y: a.y, left: jobTicks("chop") };
  } else {
    throw new GameError(M.nothingToWorkOn);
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
  if (!recipe) throw new GameError(M.unknownRecipe);
  const last = p.craft[p.craft.length - 1];
  const merges = last !== undefined && last.recipe === recipe.id;
  if (!merges && p.craft.length >= TUNING.craftQueueMax) throw new GameError(M.queueFull);
  // A group never holds more than `craftGroupMax` crafts: its width stays bounded.
  const room = merges ? TUNING.craftGroupMax - last.n : TUNING.craftGroupMax;
  if (room < 1) throw new GameError(M.queueFull);
  const crafts = Math.min(a.n, maxCraftable(p, recipe), room);
  if (!(crafts >= 1)) throw new GameError(M.notEnoughItems);
  // A running job is left alone (d179): crafting and mining go on side by side.
  // What the inventory has goes in now; the rest is due from the groups before.
  const held = recipe.inputs.map((input) => {
    const take = Math.min(crafts * input.n, countItem(p.inv, input.item));
    removeItem(p.inv, input.item, take);
    return take;
  });
  if (last !== undefined && merges) {
    last.n += crafts;
    held.forEach((h, i) => {
      last.held[i] = (last.held[i] ?? 0) + h;
    });
  } else {
    p.craft.push({ recipe: recipe.id, n: crafts, left: recipe.ticks, held });
  }
  if (held.some((h) => h > 0)) emitInventory(id, p, emit);
  emitQueue(id, p, emit);
}

/**
 * Cancels crafts (d176). Lowers the target (one craft, a group, or all), then walks the queue once
 * and cuts every later group to what the groups before it still produce; each cut gives the items
 * it held back. All on a copy: it only commits when the refund fits.
 */
function cancelCraft(
  id: PlayerId,
  p: PlayerState,
  a: Extract<Action, { type: "cancelCraft" }>,
  emit: (e: Event) => void,
): void {
  const queue = cloneQueue(p.craft);
  const target = a.group;
  if (target !== undefined) {
    const g = Number.isInteger(target) ? queue[target] : undefined;
    if (!g || g.recipe !== a.recipe) throw new GameError(M.queueChanged);
  }
  const before = queue.reduce((sum, g) => sum + g.n, 0);

  // 1. Lower the target. A finished craft waiting for room keeps its place: its output is not
  //    refunded, so the head never goes below one.
  queue.forEach((g, i) => {
    const floor = i === 0 && g.left === 0 ? 1 : 0;
    if (target === undefined) g.n = floor;
    else if (i === target) g.n = Math.max(floor, a.all ? 0 : g.n - 1);
  });

  // 2. Cascade: `supply` is what earlier groups still produce and no earlier group needs.
  const supplied: Partial<Record<ItemId, number>> = {};
  const refund: Partial<Record<ItemId, number>> = {};
  const cut: CraftGroup[] = [];
  for (const g of queue) {
    const recipe = recipeOf(g.recipe);
    if (!recipe) continue;
    g.n = recipe.inputs.reduce(
      (most, input, i) =>
        Math.min(most, Math.floor(((supplied[input.item] ?? 0) + (g.held[i] ?? 0)) / input.n)),
      g.n,
    );
    recipe.inputs.forEach((input, i) => {
      const had = g.held[i] ?? 0;
      const keep = Math.min(had, g.n * input.n);
      refund[input.item] = (refund[input.item] ?? 0) + had - keep;
      g.held[i] = keep;
      supplied[input.item] = (supplied[input.item] ?? 0) - (g.n * input.n - keep);
    });
    const out = recipe.output;
    supplied[out.item] = (supplied[out.item] ?? 0) + g.n * out.n;
    if (g.n <= 0) continue;
    const prev = cut[cut.length - 1];
    if (prev && prev.recipe === g.recipe) {
      prev.n += g.n; // neighbours with the same recipe become one group; the earlier keeps `left`
      g.held.forEach((h, i) => {
        prev.held[i] = (prev.held[i] ?? 0) + h;
      });
    } else {
      cut.push(g);
    }
  }
  if (cut.reduce((sum, g) => sum + g.n, 0) === before) {
    if (target === undefined) return; // nothing to cancel: as before, no answer
    throw new GameError(M.craftDone);
  }

  // 3. The refund must fit.
  const refunds: Stack[] = [];
  for (const [item, n] of Object.entries(refund) as [ItemId, number][]) {
    if (n > 0) refunds.push({ item, n });
  }
  if (!canTake(p.inv, refunds)) throw new GameError(M.makeRoom);
  for (const r of refunds) addItem(p.inv, r.item, r.n);
  p.craft = cut;
  if (refunds.length > 0) emitInventory(id, p, emit);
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
    throw new GameError(M.notASlot);
  }
  if (!p.inv[a.from]) throw new GameError(M.nothingInSlot);
  if (moveSlot(p.inv, a.from, a.to)) emitInventory(id, p, emit);
}

/** Which actions each phase takes; anything else is refused ("Phase commands"). */
const PHASE_TAKES: Record<Phase, readonly Action["type"][]> = {
  day: [
    "work",
    "craft",
    "cancelCraft",
    "move",
    "place",
    "remove",
    "grab",
    "setMineOre",
    "sell",
    "setDayLength",
    "setJoinSettings",
    "voteEndDay",
    "pick",
    "assign",
    "goOn",
  ],
  shift: ["continueDay", "setDayLength", "setJoinSettings", "pick", "assign"],
  over: ["finish"],
};

const OWNER_ONLY: readonly Action["type"][] = [
  "continueDay",
  "setDayLength",
  "setJoinSettings",
  "finish",
  "pick",
  "assign",
  "goOn",
];

/** A world resumed from the entry screen waits for the owner (2B): only the owner's settings and picks. */
const WAITING_TAKES: readonly Action["type"][] = [
  "goOn",
  "pick",
  "assign",
  "setJoinSettings",
  "setDayLength",
];

/** The owner's join settings (2A, d130): how long the room waits for a gone owner, and approval. */
function setJoinSettings(
  state: State,
  a: Extract<Action, { type: "setJoinSettings" }>,
  ctx: ActionContext<Event>,
): void {
  if (!(TUNING.ownerWaitChoices as readonly number[]).includes(a.ownerWait)) {
    throw new GameError(M.notAWait);
  }
  state.ownerWait = a.ownerWait;
  ctx.emit({ t: "joinset", ownerWait: a.ownerWait });
}

/** The owner starts the next day: today's report goes to the host's store, then everything resets. */
function continueDay(state: State, ctx: ActionContext<Event>): void {
  ctx.keep(`day:${state.day}`, reportOf(state));
  startDay(state, state.day + 1);
  ctx.emit(dayEvent(state, true));
}

function setDayLength(
  state: State,
  a: Extract<Action, { type: "setDayLength" }>,
  ctx: ActionContext<Event>,
): void {
  if (!(TUNING.dayMinutesChoices as readonly number[]).includes(a.minutes)) {
    throw new GameError(M.notAMinute);
  }
  state.nextDayMinutes = a.minutes;
  ctx.emit(dayEvent(state, false));
}

export function applyAction(
  state: State,
  scratch: Scratch,
  actor: PlayerId,
  action: Action,
  ctx: ActionContext<Event>,
): void {
  const p = playerOf(state, actor);
  if (!PHASE_TAKES[state.phase].includes(action.type)) throw new GameError(M.dayOver);
  if (OWNER_ONLY.includes(action.type) && ctx.owner !== actor) throw new GameError(M.ownerOnly);
  if (state.waiting && !WAITING_TAKES.includes(action.type)) throw new GameError(M.waiting);
  switch (action.type) {
    case "pick":
      pickCharacter(state, action, ctx.emit);
      break;
    case "assign":
      assignCharacter(state, action, ctx.emit);
      break;
    case "goOn":
      goOn(state, ctx.emit);
      break;
    case "place":
      place(state, actor, p, action, ctx, scratch);
      break;
    case "remove":
      remove(state, actor, p, action, ctx, scratch);
      break;
    case "grab":
      grab(state, actor, p, action, ctx, scratch);
      break;
    case "setMineOre":
      setMineOre(state, actor, p, action, ctx, scratch);
      break;
    case "sell":
      sell(state, actor, p, action, ctx);
      break;
    case "continueDay":
      continueDay(state, ctx);
      break;
    case "setDayLength":
      setDayLength(state, action, ctx);
      break;
    case "setJoinSettings":
      setJoinSettings(state, action, ctx);
      break;
    case "voteEndDay":
      voteEndDay(state, actor, action, ctx);
      break;
    case "finish":
      state.finished = true;
      ctx.emit(dayEvent(state, false));
      break;
    case "work":
      work(state, p, action);
      break;
    case "craft":
      craft(actor, p, action, ctx.emit);
      break;
    case "cancelCraft":
      cancelCraft(actor, p, action, ctx.emit);
      break;
    case "move":
      move(actor, p, action, ctx.emit);
      break;
  }
}
