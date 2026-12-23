/**
 * One fixed step of the round: the day clock, walking, hand mining and chopping, the hand crafting
 * queue, the mines and belts, and the minute samples. Nothing moves outside phase "day". The head
 * holds the clock and the figures; the world holds the items, the chunks and the samples (2C).
 */
import type { PlayerId } from "@games/game";
import type { RealtimeContext, TickInput } from "@games/realtime";
import { botsOf } from "./bots";
import { dueOf } from "./craft";
import {
  countAction,
  countWalk,
  dayEvent,
  dayTicks,
  endDay,
  ensureCounts,
  foldMinute,
  TICKS_PER_MINUTE,
  takeMinute,
} from "./day";
import { cutTree, takeOre } from "./edit";
import { emitGain, emitQueue } from "./emit";
import { stepFactory } from "./factory";
import { addItem, canTake } from "./inventory";
import type { Stack } from "./items";
import { M } from "./messages";
import { type Body, type MoveMode, modeOf, moveStepBodies, NORMAL_MODE, shove } from "./move";
import { stepGrowth } from "./plant";
import { recipeOf } from "./recipes";
import { TUNING, ticksOf } from "./tuning";
import type { Controls, Event, Head, Job, JobKind, PlayerHead, Scratch, World } from "./types";
import { isTool, type Tool, upgrade } from "./upgrades";
import { stepVotes } from "./vote";
import { tileAt, type WorldTile } from "./world";
import { invOf } from "./worldstate";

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

/** What a work job needs of whoever does it: a seat's player or a bot. */
type Worker = Pick<PlayerHead, "job" | "axe" | "pickaxe">;

type Ctx = RealtimeContext<Event, World>;

/** The tool that speeds up a kind of job (3B). */
const TOOL_OF: Record<JobKind, Tool> = { mine: "pickaxe", chop: "axe" };

/**
 * One tick of a work job. `Job.left` counts the work of the starter tool: with the job's iron tool
 * (d344) a tick takes `toolSpeed` off it, so a tool that comes in the middle counts from the next
 * tick and the progress in the snapshot stays right. A worker whose job still runs with the iron
 * tool goes into `scratch.tools` (the snapshot's `FLAG_TOOL`).
 */
function runJob(world: World, id: PlayerId, p: Worker, ctx: Ctx, scratch: Scratch): void {
  const job = p.job;
  if (!job) return;
  const tile = tileAt(world, job.x, job.y);
  const target = job.kind === "mine" ? tile.ore : tile.tree ? "tree" : null;
  if (target === null) {
    p.job = null;
    return;
  }
  const tooled = p[TOOL_OF[job.kind]] === true;
  job.left -= tooled ? TUNING.toolSpeed : 1;
  if (job.left <= 0) finishJob(world, id, p, job, tile, ctx);
  if (tooled && p.job) scratch.tools.add(id);
}

/** The job's work is done: the ore or the tree is gained, and the job repeats or ends. */
function finishJob(
  world: World,
  id: PlayerId,
  p: Worker,
  job: Job,
  tile: WorldTile,
  ctx: Ctx,
): void {
  const inv = invOf(world, id);
  if (job.kind === "mine") {
    const item = tile.ore;
    if (item === null || !canTake(inv, [{ item, n: 1 }])) {
      p.job = null;
      return;
    }
    addItem(inv, item, 1);
    takeOre(world, job.x, job.y);
    countAction(world, id);
    emitGain(id, [{ item, n: 1 }], ctx.emit);
    // Repeats until the tile is empty or the inventory cannot take the next one.
    if (tile.left > 1 && canTake(inv, [{ item, n: 1 }])) job.left = jobTicks("mine");
    else p.job = null;
    return;
  }
  // The wood and a sapling must both fit before the dice roll: nothing is lost, the tree stays.
  if (!canTake(inv, CHOP_GAIN)) {
    p.job = null;
    ctx.emit({ t: "note", p: id, text: M.inventoryFull });
    return;
  }
  const gains: Stack[] = [{ item: "wood", n: TUNING.woodPerTree }];
  if (ctx.random.next() < TUNING.saplingChance) gains.push({ item: "sapling", n: 1 });
  for (const g of gains) addItem(inv, g.item, g.n);
  cutTree(world, job.x, job.y);
  countAction(world, id);
  emitGain(id, gains, ctx.emit);
  p.job = null;
}

function runCraft(world: World, id: PlayerId, p: PlayerHead, ctx: Ctx): void {
  const head = p.craft[0];
  if (!head) return;
  // Cheat `instant`: the running craft is done on the next tick (its ingredients were taken).
  if (head.left > 0) head.left = p.instant ? 0 : head.left - 1;
  if (head.left > 0) return;
  const recipe = recipeOf(head.recipe);
  if (!recipe) {
    p.craft.shift(); // not a recipe of this game: drop it rather than stall the queue
    emitQueue(id, p, ctx.emit);
    return;
  }
  const inv = invOf(world, id);
  // A tool the player lacks is an upgrade, not an item: it needs no room (d344). One they have
  // already (an old save's queue) is made as a spare item.
  if (isTool(recipe.output.item) && !p[recipe.output.item]) {
    upgrade(id, p, recipe.output.item, ctx.emit);
    recipe.inputs.forEach((input, i) => {
      head.held[i] = Math.max(0, (head.held[i] ?? 0) - input.n);
    });
    head.n -= 1;
    if (head.n <= 0) p.craft.shift();
    else head.left = recipe.ticks;
    countAction(world, id);
    emitGain(id, [{ item: recipe.output.item, n: 1 }], ctx.emit);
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
  if (rest > 0 && !canTake(inv, [{ item, n: rest }])) return; // waits at 100% for room
  for (const give of gives) give.held[give.at] = (give.held[give.at] ?? 0) + give.n;
  if (rest > 0) addItem(inv, item, rest);
  recipe.inputs.forEach((input, i) => {
    head.held[i] = Math.max(0, (head.held[i] ?? 0) - input.n);
  });
  head.n -= 1;
  if (head.n <= 0) p.craft.shift();
  else head.left = recipe.ticks;
  countAction(world, id); // one finished recipe run, whatever it yields (d135, d176)
  if (rest > 0) {
    emitGain(id, [{ item, n: rest }], ctx.emit); // the board shows "+2 Plank" over the player
  }
  emitQueue(id, p, ctx.emit);
}

/**
 * The day ended: the phase changes, the day's report is built into the world and `reportId` goes
 * up, then the `day` event tells every page (2C, "Day report").
 */
function closeDay(head: Head, world: World, ctx: Ctx): void {
  endDay(head, world);
  ctx.emit(dayEvent(head, false));
}

/** The minute is over: fold it into the samples and, at the end of the day, change the phase. */
function endOfMinute(
  head: Head,
  world: World,
  inputs: readonly TickInput<Controls>[],
  ctx: Ctx,
): void {
  const seated = inputs.filter((i) => i.connected).map((i) => i.player);
  const rows = takeMinute(world, seated);
  foldMinute(world.samples, head.money, rows);
  if (head.dayTick < dayTicks(head.settings.dayMinutes)) return;
  head.phase = head.earned >= head.quota ? "shift" : "over";
  closeDay(head, world, ctx);
}

/** The timed part that is not per player: the clock, the mines and belts, the end of a minute. */
function stepClock(
  head: Head,
  world: World,
  inputs: readonly TickInput<Controls>[],
  ctx: Ctx,
): void {
  head.dayTick += 1;
  // The belts' own clock goes up exactly when the factory moves its belts (see `WorldData.beltTick`).
  world.beltTick += 1;
  // Trees grow only here: when the factory advances, never by a world tick (3B, "Growth").
  stepGrowth(world);
  stepFactory(head, world);
  const atMinute = head.dayTick % TICKS_PER_MINUTE === 0;
  if (atMinute) endOfMinute(head, world, inputs, ctx);
  // Every seated player voted to end the day (quota met): the same day-end path, a minute early.
  if (stepVotes(head, inputs, ctx) && head.phase === "day")
    endEarly(head, world, inputs, ctx, atMinute);
}

/**
 * One tick for every seat, in seat order, then for every bot. Never throws.
 *
 * Walking runs once a tick. The timed part (work jobs, crafts, the factory, the clock, samples)
 * runs `Head.rate` times (cheat, absent = 1, 0 = paused) and stops repeating when the phase
 * leaves "day". Bots are bodies and workers like seats, but never in the samples or the minute.
 */
export function stepRound(
  head: Head,
  world: World,
  inputs: readonly TickInput<Controls>[],
  ctx: Ctx,
  scratch: Scratch,
): void {
  scratch.tools.clear(); // filled anew each tick by `runJob`
  if (head.phase !== "day") return; // controls are ignored and nothing moves
  if (head.waiting) return; // a world resumed from the entry screen waits for "Go on" (2B)
  ensureCounts(head, world);
  const rate = Math.max(0, Math.min(TUNING.cheatRateMax, Math.floor(head.rate ?? 1)));
  const bots = botsOf(head);
  const seats = head.seats.length;
  // Every seat's body, in seat order, then every bot's, read live: whoever moved earlier this tick
  // is already there. This is the order of the snapshot's rows.
  const bodies: Body[] = head.seats.map(
    (id) => (Object.hasOwn(head.players, id) ? head.players[id] : undefined) ?? FAR,
  );
  for (const [, bot] of bots) bodies.push(bot);
  /** The body in row `i` of the snapshot as something that can be shoved. */
  const shoved = (row: number): (Body & Pick<PlayerHead, "job">) | undefined =>
    row < seats ? head.players[head.seats[row] ?? ""] : bots[row - seats]?.[1];

  const walk = (
    who: Body & Pick<PlayerHead, "job" | "face">,
    controls: Controls,
    self: number,
    mode: MoveMode,
  ): number => {
    const { pose: next, pushes, walked } = moveStepBodies(world, who, controls, bodies, self, mode);
    if (next.x !== who.x || next.y !== who.y) who.job = null; // any change of position ends the work
    who.x = next.x;
    who.y = next.y;
    who.face = next.face;
    for (const push of pushes) {
      const other = shoved(push.seat);
      if (!other) continue;
      const moved = shove(world, other, push.dx, push.dy);
      if (moved.x !== other.x || moved.y !== other.y) other.job = null;
      other.x = moved.x;
      other.y = moved.y;
    }
    return walked;
  };

  for (const input of inputs) {
    const p = Object.hasOwn(head.players, input.player) ? head.players[input.player] : undefined;
    if (!p) continue;
    countWalk(
      world,
      input.player,
      walk(p, input.controls, head.seats.indexOf(input.player), modeOf(p)),
    );
    if (rate > 0) {
      runJob(world, input.player, p, ctx, scratch);
      runCraft(world, input.player, p, ctx);
    }
  }
  bots.forEach(([id, bot], i) => {
    walk(bot, bot.controls, seats + i, NORMAL_MODE);
    if (rate > 0) runJob(world, id, bot, ctx, scratch);
  });
  if (rate === 0) return; // paused: only walking
  stepClock(head, world, inputs, ctx);
  for (let again = 1; again < rate && head.phase === "day"; again++) {
    for (const input of inputs) {
      const p = Object.hasOwn(head.players, input.player) ? head.players[input.player] : undefined;
      if (!p) continue;
      runJob(world, input.player, p, ctx, scratch);
      runCraft(world, input.player, p, ctx);
    }
    for (const [id, bot] of bots) runJob(world, id, bot, ctx, scratch);
    stepClock(head, world, inputs, ctx);
  }
}

/** The vote is complete: fold the minute in progress (unless a whole one just closed) and end the day. */
function endEarly(
  head: Head,
  world: World,
  inputs: readonly TickInput<Controls>[],
  ctx: Ctx,
  folded: boolean,
): void {
  if (!folded) {
    const seated = inputs.filter((i) => i.connected).map((i) => i.player);
    const rows = takeMinute(world, seated);
    foldMinute(world.samples, head.money, rows);
  }
  head.phase = "shift"; // the vote needs the quota, and earnings never go down
  closeDay(head, world, ctx);
}
