/**
 * One-off actions: work, craft, cancelCraft, move. Each is checked whole before the first change,
 * and a refusal is a `GameError` with a short sentence. Only `work` touches the running job: craft,
 * cancelCraft and move leave it running (d179).
 */
import { GameError, type PlayerId } from "@games/game";
import type { ActionContext } from "@games/realtime";
import { closeInventory, openInventory, openMachine, seatAreaOf } from "./area/host";
import { openReport } from "./area/reports";
import { grab, place, remove, sell, setMineOre } from "./build";
import { assignCharacter, goOn, pickCharacter } from "./characters";
import { cloneQueue, maxCraftable } from "./craft";
import { dayEvent, ensureCounts, startDay } from "./day";
import { emitQueue } from "./emit";
import { addItem, canTake, countItem, moveSlot, removeItem } from "./inventory";
import type { ItemId, Slot, Stack } from "./items";
import { machinePut, machineRecipe, machineTake } from "./machine";
import { M } from "./messages";
import { plant } from "./plant";
import { recipeOf } from "./recipes";
import { CHOP_GAIN, jobTicks } from "./step";
import { TUNING } from "./tuning";
import type { Action, CraftGroup, Event, Face, Head, Phase, PlayerHead, World } from "./types";
import { hasTool, isTool } from "./upgrades";
import { voteEndDay } from "./vote";
import { tileAt, type WorldView } from "./world";
import { invOf } from "./worldstate";

export function playerOf(head: Head, id: PlayerId): PlayerHead {
  const p = Object.hasOwn(head.players, id) ? head.players[id] : undefined;
  // A departed player's record stays in the head, out of reach (2A): only a seat acts.
  if (!p || !head.seats.includes(id)) throw new GameError(M.notInRound);
  return p;
}

/** The way a player faces to look at a tile: along the stronger axis. */
function faceTo(p: Pick<PlayerHead, "x" | "y">, x: number, y: number): Face {
  const dx = x + 0.5 - p.x;
  const dy = y + 0.5 - p.y;
  return Math.abs(dx) >= Math.abs(dy) ? (dx >= 0 ? 0 : 2) : dy >= 0 ? 1 : 3;
}

/** Starts a work job for a seat's player or a bot (same code, same reach and room checks). */
export function work(
  world: WorldView,
  p: Pick<PlayerHead, "x" | "y" | "face" | "job">,
  inv: readonly Slot[],
  a: Extract<Action, { type: "work" }>,
): void {
  // Reach first: a far-away tile never makes the host build its chunk.
  const dx = a.x + 0.5 - p.x;
  const dy = a.y + 0.5 - p.y;
  const far = dx * dx + dy * dy;
  const sight = TUNING.buildReachTiles;
  if (far > sight * sight) throw new GameError(M.tooFar);
  // A young tree is told apart from any tile within building reach, so a tap on it says why.
  const tile = tileAt(world, a.x, a.y);
  if (tile.young > 0) throw new GameError(M.stillGrowing);
  const reach = TUNING.reachTiles;
  if (far > reach * reach) throw new GameError(M.tooFar);
  // Tapping the tile already being worked keeps the job (and its progress) going.
  if (p.job && p.job.x === a.x && p.job.y === a.y) return;
  if (tile.ore !== null) {
    if (!canTake(inv, [{ item: tile.ore, n: 1 }])) throw new GameError(M.inventoryFull);
    p.job = { kind: "mine", x: a.x, y: a.y, left: jobTicks("mine") };
  } else if (tile.tree) {
    if (!canTake(inv, CHOP_GAIN)) throw new GameError(M.inventoryFull);
    p.job = { kind: "chop", x: a.x, y: a.y, left: jobTicks("chop") };
  } else {
    throw new GameError(M.nothingToWorkOn);
  }
  p.face = faceTo(p, a.x, a.y);
}

function craft(
  id: PlayerId,
  p: PlayerHead,
  inv: Slot[],
  a: Extract<Action, { type: "craft" }>,
  emit: (e: Event) => void,
): void {
  const recipe = recipeOf(a.recipe);
  if (!recipe) throw new GameError(M.unknownRecipe);
  // A tool is had once: owned or queued, it is not made again, and Shift or a hold queues one.
  const tool = isTool(recipe.output.item) ? recipe.output.item : null;
  if (tool && hasTool(p, tool)) throw new GameError(M.haveTool);
  const last = p.craft[p.craft.length - 1];
  const merges = last !== undefined && last.recipe === recipe.id;
  if (!merges && p.craft.length >= TUNING.craftQueueMax) throw new GameError(M.queueFull);
  // A group never holds more than `craftGroupMax` crafts: its width stays bounded.
  const room = merges ? TUNING.craftGroupMax - last.n : TUNING.craftGroupMax;
  if (room < 1) throw new GameError(M.queueFull);
  const crafts = Math.min(a.n, maxCraftable({ inv, craft: p.craft }, recipe), room, tool ? 1 : a.n);
  if (!(crafts >= 1)) throw new GameError(M.notEnoughItems);
  // A running job is left alone (d179): crafting and mining go on side by side.
  // What the inventory has goes in now; the rest is due from the groups before.
  const held = recipe.inputs.map((input) => {
    const take = Math.min(crafts * input.n, countItem(inv, input.item));
    removeItem(inv, input.item, take);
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
  emitQueue(id, p, emit);
}

/**
 * Cancels crafts (d176). Lowers the target (one craft, a group, or all), then walks the queue once
 * and cuts every later group to what the groups before it still produce; each cut gives the items
 * it held back. All on a copy: it only commits when the refund fits.
 */
function cancelCraft(
  id: PlayerId,
  p: PlayerHead,
  inv: Slot[],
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
  if (!canTake(inv, refunds)) throw new GameError(M.makeRoom);
  for (const r of refunds) addItem(inv, r.item, r.n);
  p.craft = cut;
  emitQueue(id, p, emit);
}

function move(inv: Slot[], a: Extract<Action, { type: "move" }>): void {
  const last = inv.length - 1;
  if (a.from < 0 || a.from > last || a.to < 0 || a.to > last) {
    throw new GameError(M.notASlot);
  }
  if (!inv[a.from]) throw new GameError(M.nothingInSlot);
  moveSlot(inv, a.from, a.to);
}

/** Which actions each phase takes; anything else is refused ("Phase commands"). */
const PHASE_TAKES: Record<Phase, readonly Action["type"][]> = {
  day: [
    "work",
    "plant",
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
    "openReport",
    "openInv",
    "closeInv",
    "machinePut",
    "machineTake",
    "machineRecipe",
    "openMachine",
  ],
  shift: [
    "continueDay",
    "setDayLength",
    "setJoinSettings",
    "pick",
    "assign",
    "openReport",
    "openInv",
    "closeInv",
  ],
  over: ["finish", "openReport", "closeInv"],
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
  "openReport",
  "closeInv",
];

/** The owner's join settings (2A, d130): how long the room waits for a gone owner, and approval. */
function setJoinSettings(
  state: Head,
  a: Extract<Action, { type: "setJoinSettings" }>,
  ctx: ActionContext<Event, World>,
): void {
  if (!(TUNING.ownerWaitChoices as readonly number[]).includes(a.ownerWait)) {
    throw new GameError(M.notAWait);
  }
  state.ownerWait = a.ownerWait;
  ctx.emit({ t: "joinset", ownerWait: a.ownerWait });
}

/**
 * The owner starts the next day. Today's report was built at the day's end and stays in the world;
 * nothing is deleted and nothing waits for a guest (2C).
 */
function continueDay(state: Head, world: World, ctx: ActionContext<Event, World>): void {
  startDay(state, world, state.day + 1, ctx.random);
  ctx.emit(dayEvent(state, true));
}

function setDayLength(
  state: Head,
  a: Extract<Action, { type: "setDayLength" }>,
  ctx: ActionContext<Event, World>,
): void {
  if (!(TUNING.dayMinutesChoices as readonly number[]).includes(a.minutes)) {
    throw new GameError(M.notAMinute);
  }
  state.nextDayMinutes = a.minutes;
  ctx.emit(dayEvent(state, false));
}

export function applyAction(
  state: Head,
  world: World,
  actor: PlayerId,
  action: Action,
  ctx: ActionContext<Event, World>,
): void {
  const p = playerOf(state, actor);
  ensureCounts(state, world);
  if (!PHASE_TAKES[state.phase].includes(action.type)) throw new GameError(M.dayOver);
  if (OWNER_ONLY.includes(action.type) && ctx.owner !== actor) throw new GameError(M.ownerOnly);
  if (state.waiting && !WAITING_TAKES.includes(action.type)) throw new GameError(M.waiting);
  switch (action.type) {
    case "pick":
      pickCharacter(state, action, ctx.emit);
      break;
    case "assign":
      assignCharacter(state, world, action, ctx.emit);
      break;
    case "goOn":
      goOn(state, ctx.emit);
      break;
    case "openReport":
      openReport(state, seatAreaOf(world, actor), action.id);
      break;
    case "openInv":
      openInventory(state, world, actor, action.player);
      break;
    case "closeInv":
      closeInventory(world, actor);
      break;
    case "openMachine":
      openMachine(world, actor, p, action);
      break;
    case "machinePut":
      machinePut(world, actor, p, action, ctx.emit);
      break;
    case "machineTake":
      machineTake(world, actor, p, action, ctx.emit);
      break;
    case "machineRecipe":
      machineRecipe(world, actor, p, action);
      break;
    case "place":
      place(state, world, actor, p, action);
      break;
    case "plant":
      plant(state, world, actor, p, action);
      break;
    case "remove":
      remove(world, actor, p, action, ctx.emit);
      break;
    case "grab":
      grab(world, actor, p, action, ctx.emit);
      break;
    case "setMineOre":
      setMineOre(world, actor, p, action);
      break;
    case "sell":
      sell(state, world, actor, p, action);
      break;
    case "continueDay":
      continueDay(state, world, ctx);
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
      work(world, p, invOf(world, actor), action);
      break;
    case "craft":
      craft(actor, p, invOf(world, actor), action, ctx.emit);
      break;
    case "cancelCraft":
      cancelCraft(actor, p, invOf(world, actor), action, ctx.emit);
      break;
    case "move":
      move(invOf(world, actor), action);
      break;
  }
}
