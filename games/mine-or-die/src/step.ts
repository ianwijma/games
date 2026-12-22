/**
 * One fixed step of the round: the day clock, walking, hand mining and chopping, the hand crafting
 * queue, the mines and belts, and the minute samples. Nothing moves outside phase "day".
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
  foldMinute,
  TICKS_PER_MINUTE,
  takeMinute,
} from "./day";
import { cutTree, takeOre } from "./edit";
import { emitGain, emitInventory, emitQueue } from "./emit";
import { stepFactory } from "./factory";
import { addItem, canTake } from "./inventory";
import type { Stack } from "./items";
import { worldFull } from "./limit";
import { M } from "./messages";
import { type Body, type MoveMode, modeOf, moveStepBodies, NORMAL_MODE, shove } from "./move";
import { recipeOf } from "./recipes";
import { TUNING, ticksOf } from "./tuning";
import type { Controls, Event, JobKind, PlayerState, Scratch, State } from "./types";
import { stepVotes } from "./vote";
import { locate, tileAt } from "./world";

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

/**
 * The world cannot take the record this job would add: the job is cancelled, the tile or tree stays
 * as it was and the player is told (a tick has no verdict, so it never throws).
 */
function refuseFull(
  state: State,
  id: PlayerId,
  p: Worker,
  map: "taken" | "trees",
  x: number,
  y: number,
  ctx: RealtimeContext<Event>,
): boolean {
  const { key, index } = locate(x, y);
  if (state.chunks[key]?.[map]?.[index] !== undefined) return false; // already at its widest
  if (!worldFull(state, ctx.seats, [{ key, map, index }])) return false;
  p.job = null;
  ctx.emit({ t: "full", player: id });
  return true;
}

/** What a work job needs of whoever does it: a seat's player or a bot. */
type Worker = Pick<PlayerState, "inv" | "job">;

function runJob(state: State, id: PlayerId, p: Worker, ctx: RealtimeContext<Event>): void {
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
    if (refuseFull(state, id, p, "taken", job.x, job.y, ctx)) return;
    addItem(p.inv, item, 1);
    takeOre(state, job.x, job.y, ctx.emit);
    countAction(state, id);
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
    ctx.emit({ t: "note", p: id, text: M.inventoryFull });
    return;
  }
  if (refuseFull(state, id, p, "trees", job.x, job.y, ctx)) return;
  const gains: Stack[] = [{ item: "wood", n: TUNING.woodPerTree }];
  if (ctx.random.next() < TUNING.saplingChance) gains.push({ item: "sapling", n: 1 });
  for (const g of gains) addItem(p.inv, g.item, g.n);
  cutTree(state, job.x, job.y, ctx.emit);
  countAction(state, id);
  emitInventory(id, p, ctx.emit);
  emitGain(id, gains, ctx.emit);
  p.job = null;
}

function runCraft(state: State, id: PlayerId, p: PlayerState, ctx: RealtimeContext<Event>): void {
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
  countAction(state, id); // one finished recipe run, whatever it yields (d135, d176)
  if (rest > 0) {
    emitInventory(id, p, ctx.emit);
    emitGain(id, [{ item, n: rest }], ctx.emit); // the board shows "+2 Plank" over the player
  }
  emitQueue(id, p, ctx.emit);
}

/** The minute is over: fold it into the samples and, at the end of the day, change the phase. */
function endOfMinute(
  state: State,
  inputs: readonly TickInput<Controls>[],
  ctx: RealtimeContext<Event>,
): void {
  const seated = inputs.filter((i) => i.connected).map((i) => i.player);
  const rows = takeMinute(state, seated);
  foldMinute(state.samples, state.money, rows);
  ctx.emit({ t: "samples", money: state.money, rows });
  if (state.dayTick < dayTicks(state.settings.dayMinutes)) return;
  state.phase = state.earned >= state.quota ? "shift" : "over";
  ctx.emit(dayEvent(state, false));
}

/** The timed part that is not per player: the clock, the mines and belts, the end of a minute. */
function stepClock(
  state: State,
  scratch: Scratch,
  inputs: readonly TickInput<Controls>[],
  ctx: RealtimeContext<Event>,
  repeat = 0,
): void {
  state.dayTick += 1;
  stepFactory(state, scratch, ctx.tick, ctx.emit, repeat);
  const atMinute = state.dayTick % TICKS_PER_MINUTE === 0;
  if (atMinute) endOfMinute(state, inputs, ctx);
  // Every seated player voted to end the day (quota met): the same day-end path, a minute early.
  if (stepVotes(state, inputs, ctx) && state.phase === "day")
    endEarly(state, inputs, ctx, atMinute);
}

/**
 * One tick for every seat, in seat order, then for every bot. Never throws.
 *
 * Walking runs once a tick. The timed part (work jobs, crafts, the factory, the clock, samples)
 * runs `State.rate` times (cheat, absent = 1, 0 = paused) and stops repeating when the phase
 * leaves "day". Bots are bodies and workers like seats, but never in the samples or the minute.
 */
export function stepRound(
  state: State,
  scratch: Scratch,
  inputs: readonly TickInput<Controls>[],
  ctx: RealtimeContext<Event>,
): void {
  if (state.phase !== "day") return; // controls are ignored and nothing moves
  if (state.waiting) return; // a world resumed from the entry screen waits for "Go on" (2B)
  const rate = Math.max(0, Math.min(TUNING.cheatRateMax, Math.floor(state.rate ?? 1)));
  const bots = botsOf(state);
  const seats = state.seats.length;
  // Every seat's body, in seat order, then every bot's, read live: whoever moved earlier this tick
  // is already there. This is the order of the snapshot's rows.
  const bodies: Body[] = state.seats.map(
    (id) => (Object.hasOwn(state.players, id) ? state.players[id] : undefined) ?? FAR,
  );
  for (const [, bot] of bots) bodies.push(bot);
  /** The body in row `i` of the snapshot as something that can be shoved. */
  const shoved = (row: number): (Body & Pick<PlayerState, "job">) | undefined =>
    row < seats ? state.players[state.seats[row] ?? ""] : bots[row - seats]?.[1];

  const walk = (
    who: Body & Pick<PlayerState, "job" | "face">,
    controls: Controls,
    self: number,
    mode: MoveMode,
  ): number => {
    const { pose: next, pushes, walked } = moveStepBodies(state, who, controls, bodies, self, mode);
    if (next.x !== who.x || next.y !== who.y) who.job = null; // any change of position ends the work
    who.x = next.x;
    who.y = next.y;
    who.face = next.face;
    for (const push of pushes) {
      const other = shoved(push.seat);
      if (!other) continue;
      const moved = shove(state, other, push.dx, push.dy);
      if (moved.x !== other.x || moved.y !== other.y) other.job = null;
      other.x = moved.x;
      other.y = moved.y;
    }
    return walked;
  };

  for (const input of inputs) {
    const p = Object.hasOwn(state.players, input.player) ? state.players[input.player] : undefined;
    if (!p) continue;
    countWalk(
      state,
      input.player,
      walk(p, input.controls, state.seats.indexOf(input.player), modeOf(p)),
    );
    if (rate > 0) {
      runJob(state, input.player, p, ctx);
      runCraft(state, input.player, p, ctx);
    }
  }
  bots.forEach(([id, bot], i) => {
    walk(bot, bot.controls, seats + i, NORMAL_MODE);
    if (rate > 0) runJob(state, id, bot, ctx);
  });
  if (rate === 0) return; // paused: only walking
  stepClock(state, scratch, inputs, ctx);
  for (let again = 1; again < rate && state.phase === "day"; again++) {
    for (const input of inputs) {
      const p = Object.hasOwn(state.players, input.player)
        ? state.players[input.player]
        : undefined;
      if (!p) continue;
      runJob(state, input.player, p, ctx);
      runCraft(state, input.player, p, ctx);
    }
    for (const [id, bot] of bots) runJob(state, id, bot, ctx);
    stepClock(state, scratch, inputs, ctx, again);
  }
}

/** The vote is complete: fold the minute in progress (unless a whole one just closed) and end the day. */
function endEarly(
  state: State,
  inputs: readonly TickInput<Controls>[],
  ctx: RealtimeContext<Event>,
  folded: boolean,
): void {
  if (!folded) {
    const seated = inputs.filter((i) => i.connected).map((i) => i.player);
    const rows = takeMinute(state, seated);
    foldMinute(state.samples, state.money, rows);
    ctx.emit({ t: "samples", money: state.money, rows });
  }
  state.phase = "shift"; // the vote needs the quota, and earnings never go down
  ctx.emit(dayEvent(state, false));
}
