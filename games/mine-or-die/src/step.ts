/** One fixed step of the round: walking, hand mining and chopping, and the hand crafting queue. */
import type { PlayerId } from "@games/game";
import type { RealtimeContext, TickInput } from "@games/realtime";
import { dueOf } from "./craft";
import { emitGain, emitInventory, emitQueue } from "./emit";
import { addItem, canTake } from "./inventory";
import type { Stack } from "./items";
import { type Body, moveStepBodies, shove } from "./move";
import { recipeOf } from "./recipes";
import { TUNING, ticksOf } from "./tuning";
import type { Controls, Event, JobKind, PlayerState, State } from "./types";
import { deltaOf, locate, tileAt } from "./world";

/** Stands in for a seat with no player: too far to touch anyone. */
const FAR: Body = { x: -1e9, y: -1e9 };

/** The most a felled tree gives; chopping needs room for all of it. */
export const CHOP_GAIN: readonly Stack[] = [
  { item: "wood", n: TUNING.woodPerTree },
  { item: "sapling", n: 1 },
];

/** Ticks one ore or one tree takes by hand. */
export function jobTicks(kind: JobKind): number {
  return ticksOf(kind === "mine" ? TUNING.handMineSeconds : TUNING.chopSeconds);
}

/** Ore taken from a tile: the new total, as the `tile` event says it. */
function takeOre(state: State, x: number, y: number, emit: (e: Event) => void): void {
  const { key, index } = locate(x, y);
  const delta = deltaOf(state, key);
  const taken = delta.taken ?? {};
  delta.taken = taken;
  const total = (taken[index] ?? 0) + 1;
  taken[index] = total;
  emit({ t: "tile", k: key, i: index, taken: total });
}

function cutTree(state: State, x: number, y: number, emit: (e: Event) => void): void {
  const { key, index } = locate(x, y);
  const delta = deltaOf(state, key);
  const trees = delta.trees ?? {};
  delta.trees = trees;
  trees[index] = 0;
  emit({ t: "tile", k: key, i: index, tree: 0 });
}

function runJob(state: State, id: PlayerId, p: PlayerState, ctx: RealtimeContext<Event>): void {
  const job = p.job;
  if (!job) return;
  const tile = tileAt(state, job.x, job.y);
  const target = job.kind === "mine" ? tile.ore : tile.tree ? "tree" : null;
  if (target === null) {
    p.job = null;
    return;
  }
  job.left -= 1;
  if (job.left > 0) return;
  if (job.kind === "mine") {
    const item = tile.ore;
    if (item === null || !canTake(p.inv, [{ item, n: 1 }])) {
      p.job = null;
      return;
    }
    addItem(p.inv, item, 1);
    takeOre(state, job.x, job.y, ctx.emit);
    emitInventory(id, p, ctx.emit);
    emitGain(id, [{ item, n: 1 }], ctx.emit);
    // Repeats until the tile is empty or the inventory cannot take the next one.
    if (tile.left > 1 && canTake(p.inv, [{ item, n: 1 }])) job.left = jobTicks("mine");
    else p.job = null;
    return;
  }
  // The wood and a sapling must both fit before the dice roll: nothing is lost, the tree stays.
  if (!canTake(p.inv, CHOP_GAIN)) {
    p.job = null;
    ctx.emit({ t: "note", p: id, text: "Your inventory is full." });
    return;
  }
  const gains: Stack[] = [{ item: "wood", n: TUNING.woodPerTree }];
  if (ctx.random.next() < TUNING.saplingChance) gains.push({ item: "sapling", n: 1 });
  for (const g of gains) addItem(p.inv, g.item, g.n);
  cutTree(state, job.x, job.y, ctx.emit);
  emitInventory(id, p, ctx.emit);
  emitGain(id, gains, ctx.emit);
  p.job = null;
}

function runCraft(id: PlayerId, p: PlayerState, ctx: RealtimeContext<Event>): void {
  const head = p.craft[0];
  if (!head) return;
  if (head.left > 0) head.left -= 1;
  if (head.left > 0) return;
  const recipe = recipeOf(head.recipe);
  if (!recipe) {
    p.craft.shift(); // not a recipe of this game: drop it rather than stall the queue
    emitQueue(id, p, ctx.emit);
    return;
  }
  // The output goes first to the later groups that wait for it, in queue order; the rest to the
  // inventory. Nothing changes until all of it has a place: otherwise the craft waits at 100%.
  const { item, n } = recipe.output;
  const gives: { held: number[]; at: number; n: number }[] = [];
  let rest = n;
  for (const g of p.craft.slice(1)) {
    const later = recipeOf(g.recipe);
    const due = dueOf(g);
    later?.inputs.forEach((input, i) => {
      const give = Math.min(due[i] ?? 0, rest);
      if (input.item !== item || give <= 0) return;
      gives.push({ held: g.held, at: i, n: give });
      rest -= give;
    });
  }
  if (rest > 0 && !canTake(p.inv, [{ item, n: rest }])) return; // waits at 100% for room
  for (const give of gives) give.held[give.at] = (give.held[give.at] ?? 0) + give.n;
  if (rest > 0) addItem(p.inv, item, rest);
  recipe.inputs.forEach((input, i) => {
    head.held[i] = Math.max(0, (head.held[i] ?? 0) - input.n);
  });
  head.n -= 1;
  if (head.n <= 0) p.craft.shift();
  else head.left = recipe.ticks;
  if (rest > 0) emitInventory(id, p, ctx.emit);
  emitQueue(id, p, ctx.emit);
}

/** One tick for every seat, in seat order. Never throws. */
export function stepRound(
  state: State,
  inputs: readonly TickInput<Controls>[],
  ctx: RealtimeContext<Event>,
): void {
  // Every seat's body, in seat order, read live: a player who moved earlier this tick is already there.
  const bodies = state.seats.map(
    (id) => (Object.hasOwn(state.players, id) ? state.players[id] : undefined) ?? FAR,
  );
  for (const input of inputs) {
    const p = Object.hasOwn(state.players, input.player) ? state.players[input.player] : undefined;
    if (!p) continue;
    const { pose: next, pushes } = moveStepBodies(
      state,
      p,
      input.controls,
      bodies,
      state.seats.indexOf(input.player),
    );
    if (next.x !== p.x || next.y !== p.y) p.job = null; // any change of position ends the work
    p.x = next.x;
    p.y = next.y;
    p.face = next.face;
    for (const push of pushes) {
      const other = state.players[state.seats[push.seat] ?? ""];
      if (!other) continue;
      const moved = shove(state, other, push.dx, push.dy);
      if (moved.x !== other.x || moved.y !== other.y) other.job = null;
      other.x = moved.x;
      other.y = moved.y;
    }
    runJob(state, input.player, p, ctx);
    runCraft(input.player, p, ctx);
  }
}
