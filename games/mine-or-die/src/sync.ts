/** Round set-up, the shared snapshot, the events guests apply, and own-movement prediction. */
import type { Point, RealtimeSetup } from "@games/realtime";
import { cloneQueue } from "./craft";
import { applyDay, emptySamples, fixedPrices, foldMinute, quotaOf, secondsLeft } from "./day";
import { pruneChunk } from "./edit";
import { GENERATOR_VERSION, pitCentre } from "./gen";
import { cloneInventory, emptyInventory } from "./inventory";
import { moveStep, POSITION_GRID } from "./move";
import { RECIPE_IDS, recipeOf } from "./recipes";
import { jobTicks } from "./step";
import { TUNING, WORLD } from "./tuning";
import type {
  Config,
  Controls,
  Event,
  Face,
  PlayerState,
  Snapshot,
  SnapshotRow,
  State,
} from "./types";
import { deltaOf, locate } from "./world";

/** Where seat `i` starts: a free tile beside the pit (the pit covers `centre - 1` to `centre + 1`). */
export function spawnOf(side: number, seat: number): { x: number; y: number; face: Face } {
  const c = pitCentre(side);
  const spots: { x: number; y: number; face: Face }[] = [
    { x: c - 2, y: c + 0.5, face: 0 },
    { x: c + 3, y: c + 0.5, face: 2 },
    { x: c + 0.5, y: c - 2, face: 1 },
    { x: c + 0.5, y: c + 3, face: 3 },
  ];
  return spots[((seat % spots.length) + spots.length) % spots.length] as {
    x: number;
    y: number;
    face: Face;
  };
}

export function setupRound(ctx: RealtimeSetup<Config>): State {
  const { config, players, random } = ctx;
  const side = config.side ?? WORLD.defaultSide;
  const difficulty = config.difficulty ?? "normal";
  const minutes = config.dayMinutes ?? TUNING.dayMinutes;
  const seats = players.map((p) => p.id);
  const state: State = {
    gen: GENERATOR_VERSION,
    // The lobby draws the seed (d160); the rules only fall back to a draw when none is given.
    seed: config.seed ?? random.int(0x7fffffff),
    settings: { side, orePlenty: config.orePlenty ?? "normal", difficulty, dayMinutes: minutes },
    seats,
    players: {},
    chunks: {},
    day: 1,
    dayTick: 0,
    phase: "day",
    money: 0,
    earned: 0,
    quota: quotaOf(1, difficulty),
    nextDayMinutes: minutes,
    prices: fixedPrices(),
    samples: emptySamples(seats, 0),
    names: Object.fromEntries(players.map((p) => [p.id, p.name])),
    finished: false,
    nextId: 1,
    votes: [],
    voters: players.length,
  };
  players.forEach((p, seat) => {
    const at = spawnOf(side, seat);
    state.players[p.id] = { ...at, inv: emptyInventory(), job: null, craft: [] };
  });
  return state;
}

/**
 * The state without what only the host keeps current: belt contents, mine progress, chests and the minute
 * in progress (required test 5 compares a guest's copy with the host's this way).
 */
export function withoutHostTruth(state: State): State {
  const copy: State = JSON.parse(JSON.stringify(state));
  for (const delta of Object.values(copy.chunks)) {
    delete delta.belt;
    delete delta.mine;
    delete delta.chest;
  }
  copy.samples.cur = {};
  return copy;
}

const byte = (v: number): number => Math.max(0, Math.min(255, Math.round(v * 255)));

function rowOf(p: PlayerState | undefined): SnapshotRow {
  if (!p) return [0, 0, 0, 0, 0, -1, 0];
  const grid = (v: number) => Math.round(v * POSITION_GRID);
  const job = p.job;
  const head = p.craft[0];
  const recipe = head ? recipeOf(head.recipe) : undefined;
  return [
    grid(p.x),
    grid(p.y),
    p.face,
    job ? (job.kind === "mine" ? 1 : 2) : 0,
    job ? byte(1 - job.left / jobTicks(job.kind)) : 0,
    recipe ? RECIPE_IDS.indexOf(recipe.id) : -1,
    head && recipe ? byte(1 - head.left / recipe.ticks) : 0,
  ];
}

/** The shared 15-a-second message: one row per seat, in seat order. */
export function snapshotOf(state: State): Snapshot {
  return {
    p: state.seats.map((id) => rowOf(state.players[id])),
    money: state.money,
    earned: state.earned,
    quota: state.quota,
    day: state.day,
    phase: state.phase,
    left: secondsLeft(state),
    votes: state.votes.length,
    voters: state.voters,
  };
}

/** A guest applies each event the rules emitted to its copy of the round. */
export function applyEventTo(state: State, event: Event): void {
  switch (event.t) {
    case "tile": {
      const delta = deltaOf(state, event.k);
      if (event.taken !== undefined) {
        const taken = delta.taken ?? {};
        delta.taken = taken;
        taken[event.i] = event.taken;
      }
      if (event.tree !== undefined) {
        const trees = delta.trees ?? {};
        delta.trees = trees;
        trees[event.i] = event.tree;
      }
      return;
    }
    case "inv": {
      const p = state.players[event.p];
      if (p) p.inv = cloneInventory(event.inv);
      return;
    }
    case "craft": {
      const p = state.players[event.p];
      if (p) p.craft = cloneQueue(event.q);
      return;
    }
    case "build": {
      const { key, index } = locate(event.b.x, event.b.y);
      const delta = deltaOf(state, key);
      const buildings = delta.b ?? {};
      delta.b = buildings;
      buildings[index] = { ...event.b };
      state.nextId = Math.max(state.nextId, event.b.id + 1);
      return;
    }
    case "destroy": {
      const { key, index } = locate(event.x, event.y);
      const delta = state.chunks[key];
      if (!delta) return;
      delete delta.b?.[index];
      delete delta.belt?.[index];
      delete delta.mine?.[index];
      delete delta.chest?.[index];
      pruneChunk(state, key);
      return;
    }
    case "samples":
      foldMinute(state.samples, event.money, event.rows);
      return;
    case "day":
      applyDay(state, event);
      return;
    case "votes":
      state.votes = [...event.votes];
      return;
    case "belt":
    case "mine":
    case "chest":
    case "full":
    case "note":
    case "gain":
      return; // a message for the board, nothing to keep
  }
}

/** Own movement: from the pose in the snapshot, replay the controls the host has not handled yet. */
export function predictFrom(
  snapshot: Snapshot,
  seat: number,
  controls: readonly Controls[],
  world: State,
): Point | null {
  const row = snapshot.p[seat];
  if (!row) return null;
  // Nothing moves outside phase "day"; the page's copy hears of a phase change by its event.
  if (world.phase !== "day") return { x: row[0] / POSITION_GRID, y: row[1] / POSITION_GRID };
  let pose = { x: row[0] / POSITION_GRID, y: row[1] / POSITION_GRID, face: row[2] as Face };
  // The others stand still where the snapshot last had them; only this seat moves.
  const bodies = snapshot.p.map((r) => ({ x: r[0] / POSITION_GRID, y: r[1] / POSITION_GRID }));
  for (const c of controls) pose = moveStep(world, pose, c, bodies, seat);
  return { x: pose.x, y: pose.y };
}
