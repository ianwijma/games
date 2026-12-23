/** Round set-up, the shared snapshot, the events guests apply, and own-movement prediction. */
import type { Point, RealtimeSetup } from "@games/realtime";
import { type AreaCache, cacheView, noteCentre } from "./area/guest";
import { botsOf } from "./bots";
import { applyAssign, applyLeft, applyPicks, applyWait, charId } from "./characters";
import { cloneQueue } from "./craft";
import { applyDay, quotaOf, secondsLeft } from "./day";
import { GENERATOR_VERSION } from "./gen";
import { type MoveMode, moveStep, NORMAL_MODE, POSITION_GRID } from "./move";
import { dayPrices, emptyMarket } from "./prices";
import { RECIPE_IDS, recipeOf } from "./recipes";
import { seatPlayer, spawnOf } from "./seats";
import { jobTicks } from "./step";
import { TUNING, WORLD } from "./tuning";
import {
  type Config,
  type Controls,
  type Event,
  type Face,
  FLAG_FREE,
  FLAG_GHOST,
  FLAG_INSTANT,
  FLAG_SPEED2,
  FLAG_SPEED3,
  FLAG_TOOL,
  type Head,
  type PlayerHead,
  type Scratch,
  type Snapshot,
  type SnapshotRow,
} from "./types";
import type { WorldView } from "./world";

export { spawnOf };

/**
 * The round's head at Start (2C): the world is made beside it (`createWorld`) from the same
 * config and seed, so the head holds no tile, building, item or sample.
 */
export function setupRound(ctx: RealtimeSetup<Config>): Head {
  const { config, players, random } = ctx;
  const side = config.side ?? WORLD.defaultSide;
  const difficulty = config.difficulty ?? "normal";
  const minutes = config.dayMinutes ?? TUNING.dayMinutes;
  const seats = players.map((p) => p.id);
  const priceMode = config.priceMode ?? "fixed";
  // The lobby draws the seed (d160); the rules only fall back to a draw when none is given. It is
  // always the first draw (`game.ts` makes the world's seed the same way); day 1's prices come after.
  const seed = config.seed ?? random.int(0x7fffffff);
  const state: Head = {
    gen: GENERATOR_VERSION,
    seed,
    settings: {
      side,
      orePlenty: config.orePlenty ?? "normal",
      difficulty,
      dayMinutes: minutes,
      priceMode,
    },
    seats,
    players: {},
    day: 1,
    dayTick: 0,
    phase: "day",
    money: 0,
    earned: 0,
    quota: quotaOf(1, difficulty),
    nextDayMinutes: minutes,
    ownerWait: config.ownerWait ?? TUNING.ownerWaitMinutes,
    prices: dayPrices(priceMode, emptyMarket(), random),
    names: Object.fromEntries(players.map((p) => [p.id, p.name])),
    finished: false,
    votes: [],
    voters: players.length,
    characters: {},
    plays: {},
    picks: {},
    nextChar: 1,
    // No day has ended: the first report is day 1's (2C, "Retention").
    reportId: 0,
    reportFirst: 1,
  };
  players.forEach((p, seat) => {
    const at = spawnOf(side, seat);
    state.players[p.id] = { ...at, job: null, craft: [] };
    // Each seat plays a new character (d162). A room that continues a saved world says which
    // saved one a seat plays (`config.picks`): that is only noted here, as `want`, and
    // `saves.rejoin` puts it there. A Start without a save keeps the new characters.
    const pick = config.picks && Object.hasOwn(config.picks, p.id) ? config.picks[p.id] : undefined;
    state.plays[p.id] = {
      c: charId(seat + 1),
      name: p.name,
      device: pick?.device ?? p.device ?? "",
      fresh: true,
      ...(pick?.c && { want: pick.c }),
    };
  });
  state.nextChar = players.length + 1;
  return state;
}

const byte = (v: number): number => Math.max(0, Math.min(255, Math.round(v * 255)));

/** A seat's player or a bot, as a snapshot row reads it. */
type Mover = Pick<PlayerHead, "x" | "y" | "face" | "job"> &
  Partial<Pick<PlayerHead, "craft" | "speed" | "ghost" | "instant" | "free">>;

/** The cheat flags of a player as the `f` bits of its row; 0 in normal play. */
function flagsOf(p: Mover): number {
  return (
    (p.speed === 2 ? FLAG_SPEED2 : p.speed === 3 ? FLAG_SPEED3 : 0) |
    (p.ghost ? FLAG_GHOST : 0) |
    (p.instant ? FLAG_INSTANT : 0) |
    (p.free ? FLAG_FREE : 0)
  );
}

/** How a snapshot row's walker moves: its speed and ghost bits. */
export function modeOfRow(row: SnapshotRow): MoveMode {
  const f = row[7] ?? 0;
  if (f === 0) return NORMAL_MODE;
  return { speed: f & FLAG_SPEED3 ? 3 : f & FLAG_SPEED2 ? 2 : 1, ghost: (f & FLAG_GHOST) !== 0 };
}

function rowOf(p: Mover | undefined, tooled: boolean): SnapshotRow {
  if (!p) return [0, 0, 0, 0, 0, -1, 0];
  const grid = (v: number) => Math.round(v * POSITION_GRID);
  const job = p.job;
  const head = p.craft?.[0];
  const recipe = head ? recipeOf(head.recipe) : undefined;
  const row: SnapshotRow = [
    grid(p.x),
    grid(p.y),
    p.face,
    job ? (job.kind === "mine" ? 1 : 2) : 0,
    job ? byte(1 - job.left / jobTicks(job.kind)) : 0,
    recipe ? RECIPE_IDS.indexOf(recipe.id) : -1,
    head && recipe ? byte(1 - head.left / recipe.ticks) : 0,
  ];
  const f = flagsOf(p) | (tooled ? FLAG_TOOL : 0);
  if (f !== 0) row.push(f);
  return row;
}

/**
 * The shared 15-a-second message: one row per seat, in seat order, then one per bot in id order.
 * `rate` is there only when it is not 1. `scratch` says whose job runs with its tool (`FLAG_TOOL`);
 * without it nobody's does.
 */
export function snapshotOf(state: Head, scratch?: Scratch): Snapshot {
  const tooled = (id: string): boolean => scratch?.tools.has(id) ?? false;
  const snapshot: Snapshot = {
    p: [
      ...state.seats.map((id) => rowOf(state.players[id], tooled(id))),
      ...botsOf(state).map(([id, bot]) => rowOf(bot, tooled(id))),
    ],
    money: state.money,
    earned: state.earned,
    quota: state.quota,
    day: state.day,
    phase: state.phase,
    left: secondsLeft(state),
    votes: state.votes.length,
    voters: state.voters,
  };
  if (state.rate !== undefined && state.rate !== 1) snapshot.rate = state.rate;
  return snapshot;
}

/** A guest applies each event the rules emitted to its copy of the head. */
export function applyEventTo(state: Head, event: Event): void {
  switch (event.t) {
    case "flags": {
      const p = Object.hasOwn(state.players, event.p) ? state.players[event.p] : undefined;
      if (!p) return;
      delete p.speed;
      delete p.ghost;
      delete p.instant;
      delete p.free;
      if (event.speed) p.speed = event.speed;
      if (event.ghost) p.ghost = true;
      if (event.instant) p.instant = true;
      if (event.free) p.free = true;
      return;
    }
    case "tools": {
      const p = Object.hasOwn(state.players, event.p) ? state.players[event.p] : undefined;
      if (!p) return;
      if (event.axe) p.axe = true;
      else delete p.axe;
      if (event.pickaxe) p.pickaxe = true;
      else delete p.pickaxe;
      return;
    }
    case "craft": {
      const p = Object.hasOwn(state.players, event.p) ? state.players[event.p] : undefined;
      if (p) p.craft = cloneQueue(event.q);
      return;
    }
    case "day":
      applyDay(state, event);
      return;
    case "votes":
      state.votes = [...event.votes];
      return;
    case "join":
      seatPlayer(state, event);
      return;
    case "left":
      applyLeft(state, event.p, event.ch);
      return;
    case "picks":
      applyPicks(state, event.picks);
      return;
    case "assign":
      applyAssign(state, event);
      return;
    case "wait":
      applyWait(state, event.on);
      return;
    case "joinset":
      state.ownerWait = event.ownerWait;
      return;
    case "note":
    case "gain":
      return; // a message for the board, nothing to keep
  }
}

const NO_CHUNKS: WorldView["chunks"] = {};

/** A cache that reads as a world (`seed`, `settings`, `chunks`): what the walk reads changes from. */
function isWorldView(v: unknown): v is WorldView {
  return typeof v === "object" && v !== null && "seed" in v && "settings" in v && "chunks" in v;
}

/** The page's area cache (`createAreaCache`), as `predict` is handed it. */
function isAreaCache(v: unknown): v is AreaCache {
  return (
    typeof v === "object" && v !== null && "deltas" in v && (v as AreaCache).chunks instanceof Map
  );
}

/**
 * Own movement: from the pose in the snapshot, replay the controls the host has not handled yet.
 * The head holds no terrain changes, so the walk reads the blocked tiles of the installed chunks of
 * `cache` (the page's area cache of this round, the owner's page and a guest's alike). A tile in a
 * chunk that has not arrived is smog and walkable; the host has the real world and the snapshot
 * corrects a miss. A test may pass a host world instead of a cache.
 */
export function predictFrom(
  snapshot: Snapshot,
  seat: number,
  controls: readonly Controls[],
  head: Head,
  cache?: unknown,
): Point | null {
  const row = snapshot.p[seat];
  if (!row) return null;
  // Nothing moves outside phase "day"; the page's copy hears of a phase change by its event.
  if (head.phase !== "day") return { x: row[0] / POSITION_GRID, y: row[1] / POSITION_GRID };
  let pose = { x: row[0] / POSITION_GRID, y: row[1] / POSITION_GRID, face: row[2] as Face };
  // The others stand still where the snapshot last had them; only this seat moves. The rows are
  // the seats, then the bots, as on the host. Speed and ghost come from this seat's own row.
  const bodies = snapshot.p.map((r) => ({ x: r[0] / POSITION_GRID, y: r[1] / POSITION_GRID }));
  const mode = modeOfRow(row);
  let world: WorldView;
  if (isAreaCache(cache)) {
    // The page's own area: installed chunks' blocked tiles; smog is walkable (2C, d81).
    noteCentre(cache, pose.x, pose.y);
    world = cacheView(cache, head.seed, head.settings);
  } else {
    world = isWorldView(cache)
      ? cache
      : { seed: head.seed, settings: head.settings, chunks: NO_CHUNKS };
  }
  for (const c of controls) pose = moveStep(world, pose, c, bodies, seat, mode);
  return { x: pose.x, y: pose.y };
}
