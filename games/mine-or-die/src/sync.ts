/** Round set-up, the shared snapshot, the events guests apply, and own-movement prediction. */
import type { Point, RealtimeSetup } from "@games/realtime";
import { cloneQueue } from "./craft";
import { GENERATOR_VERSION, pitCentre } from "./gen";
import { cloneInventory, emptyInventory } from "./inventory";
import { moveStep, POSITION_GRID } from "./move";
import { RECIPE_IDS, recipeOf } from "./recipes";
import { jobTicks } from "./step";
import { WORLD } from "./tuning";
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
import { deltaOf } from "./world";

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
  const state: State = {
    gen: GENERATOR_VERSION,
    seed: config.seed ?? random.int(0x7fffffff),
    settings: { side, orePlenty: config.orePlenty ?? "normal" },
    seats: players.map((p) => p.id),
    players: {},
    chunks: {},
  };
  players.forEach((p, seat) => {
    const at = spawnOf(side, seat);
    state.players[p.id] = { ...at, inv: emptyInventory(), job: null, craft: [] };
  });
  return state;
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
  return { p: state.seats.map((id) => rowOf(state.players[id])) };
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
  let pose = { x: row[0] / POSITION_GRID, y: row[1] / POSITION_GRID, face: row[2] as Face };
  // The others stand still where the snapshot last had them; only this seat moves.
  const bodies = snapshot.p.map((r) => ({ x: r[0] / POSITION_GRID, y: r[1] / POSITION_GRID }));
  for (const c of controls) pose = moveStep(world, pose, c, bodies, seat);
  return { x: pose.x, y: pose.y };
}
