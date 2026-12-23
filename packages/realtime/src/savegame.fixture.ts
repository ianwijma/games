/**
 * A tiny real-time game with `saves` for the 2B tests (fixed owner, late join). Not a real game:
 * the state is a tick counter, a sum of random draws, a total the actions add to, and one counter
 * per seat (the "character" of this game). Every field is in `toSave`.
 */
import { GameError, type SaveEnvelope } from "@games/game";
import type { RealtimeCapture, RealtimeSessionOptions, RestoreOutcome } from "./client";
import { createRealtimeTable, type RealtimeTable, type Traffic } from "./testing";
import { type AnyHostTools, defineRealtimeGame, type RoundState } from "./types";

export interface SaveState {
  ticks: number;
  /** Sum of the random draws of every tick: proves the sequence continues after a load. */
  sum: number;
  /** One draw per tick, oldest first. */
  draws: number[];
  /** What the actions added. */
  total: number;
  /** One entry per seat that ever played: its action count. A saved entry with no seat is unassigned. */
  owned: Record<string, number>;
  /** Seats `playerGone` ran for, in order. */
  gone: string[];
  done: boolean;
}
export type SaveAction = { type: "add"; v: number } | { type: "finish" };
export type SaveControls = { dx: number };
export type SaveConfig = Record<string, never>;
export type SaveSnap = { t: number };

export const WAIT_MS = 20_000;

/** Seats `rejoin` refuses (the world does not fit them). Reset by the tests. */
export const refuseSeats = new Set<string>();
/** Makes `rejoin` throw: an install that fails. */
export const failRejoin = { on: false };
/** The `mode` of every `rejoin` call, in order. Cleared by the tests. */
export const rejoinModes: string[] = [];

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

export const saveGame = defineRealtimeGame<
  SaveState,
  SaveControls,
  SaveAction,
  SaveConfig,
  SaveSnap,
  string
>({
  id: "save-test",
  version: 2,
  minPlayers: 2,
  maxPlayers: 4,
  defaultConfig: {},
  owner: "fixed",
  lateJoin: true,
  ownerWaitMs: () => WAIT_MS,
  neutralControls: { dx: 0 },
  parseControls: (raw) =>
    typeof (raw as SaveControls)?.dx === "number" ? (raw as SaveControls) : null,
  parseAction(raw) {
    const a = raw as SaveAction;
    if (a?.type === "finish") return a;
    if (a?.type === "add" && typeof a.v === "number") return a;
    throw new GameError("bad action");
  },
  setup: ({ players }) => ({
    ticks: 0,
    sum: 0,
    draws: [],
    total: 0,
    owned: Object.fromEntries(players.map((p) => [p.id, 0])),
    gone: [],
    done: false,
  }),
  createScratch: () => null,
  tick(state, _scratch, _inputs, ctx) {
    state.ticks++;
    const draw = ctx.random.int(10);
    state.sum += draw;
    state.draws.push(draw);
    // A host-store entry for every 30 ticks, like a day report.
    if (state.ticks % 30 === 0) ctx.keep(`day:${state.ticks / 30}`, { t: state.ticks });
  },
  action(state, _scratch, actor, action) {
    if (action.type === "finish") {
      state.done = true;
      return;
    }
    state.total += action.v;
    state.owned[actor] = (state.owned[actor] ?? 0) + 1;
  },
  playerJoined(state, _scratch, player) {
    state.owned[player.id] ??= 0;
  },
  playerGone(state, _scratch, player) {
    state.gone.push(player);
  },
  result: (state) => (state.done ? { winner: null, placements: [] } : null),
  snapshot: (state) => ({ t: state.ticks }),
  applyEvent() {},
  predict: () => ({ x: 0, y: 0 }),
  saves: {
    toSave: (s) => ({
      ticks: s.ticks,
      sum: s.sum,
      draws: s.draws,
      total: s.total,
      owned: s.owned,
      gone: s.gone,
      done: s.done,
    }),
    fromSave(data) {
      if (!isRecord(data)) throw new Error("bad save");
      const { ticks, sum, draws, total, owned, gone, done } = data;
      if (
        typeof ticks !== "number" ||
        typeof sum !== "number" ||
        typeof total !== "number" ||
        typeof done !== "boolean" ||
        !Array.isArray(draws) ||
        !Array.isArray(gone) ||
        !isRecord(owned)
      ) {
        throw new Error("bad save");
      }
      return {
        ticks,
        sum,
        draws: draws as number[],
        total,
        owned: owned as Record<string, number>,
        gone: gone as string[],
        done,
      };
    },
    meta: (s) => ({
      day: s.ticks,
      money: s.total,
      players: Object.keys(s.owned).map((id) => ({ id, name: id })),
    }),
    rejoin(saved, current, ctx) {
      rejoinModes.push(ctx.mode);
      if (failRejoin.on) throw new Error("rejoin failed");
      const seated = Object.keys(current.owned).filter((id) => !current.gone.includes(id));
      const refused = seated.filter((id) => refuseSeats.has(id));
      const owned = { ...saved.owned };
      // A seat the save has no character for gets a new one; a saved one with no seat stays.
      for (const id of seated) {
        if (!(id in owned) && !refuseSeats.has(id)) owned[id] = 0;
      }
      return { state: { ...saved, owned }, refused };
    },
    checkKept: () => true,
  },
});

// -- helpers for the tests -------------------------------------------------------------------

export type SaveTable = RealtimeTable<
  SaveState,
  SaveControls,
  SaveAction,
  SaveConfig,
  SaveSnap,
  string
>;

/** What the next page of player 0 is made with (a test sets it before `reload`). */
export interface Page {
  current: Partial<RealtimeSessionOptions>;
}

export function makeTable(page: Page, players = 3, tools?: AnyHostTools): Promise<SaveTable> {
  return createRealtimeTable(saveGame, {
    players,
    seed: 3,
    ...(tools && { tools }),
    sessionOptions: (i) => (i === 0 ? page.current : {}),
  });
}

/** A load the test settles by hand. `calls` counts how often the runtime asked for it. */
export function makeLoad() {
  let settle!: (outcome: RestoreOutcome) => void;
  const promise = new Promise<RestoreOutcome>((resolve) => {
    settle = resolve;
  });
  const control = {
    calls: 0,
    settle,
    restore: {
      load() {
        control.calls++;
        return promise;
      },
    },
  };
  return control;
}

/** Records every commit player 0 sends: seq, owner mark, the round's tick and acts. */
export function recordCommits(t: SaveTable) {
  const list: {
    seq: number;
    owner?: "away" | "ready";
    at: number;
    tick: number | null;
    game: RoundState<SaveState> | null;
  }[] = [];
  const off = t.observe(({ direction, player, message }) => {
    if (direction === "up" && player === 0 && message.channel === "commit") {
      const game = (message.data as { game?: RoundState<SaveState> | null }).game ?? null;
      list.push({
        seq: message.seq as number,
        ...(message.owner && { owner: message.owner }),
        at: t.clock.now(),
        tick: game?.tick ?? null,
        game: game ? JSON.parse(JSON.stringify(game)) : null,
      });
    }
  });
  return { list, off, marks: (mark: "away" | "ready") => list.filter((c) => c.owner === mark) };
}

/** Records what the host sends player `to` (a restore full, snapshots, batches). */
export function recordDown(t: SaveTable, to: number) {
  const list: { k: string; x?: number; at: number }[] = [];
  const off = t.observe(
    ({ direction, player, message }: { direction: string; player: number; message: Traffic }) => {
      const d = message.data as { k?: string; x?: number } | null;
      if (direction === "down" && player === to && typeof d?.k === "string") {
        list.push({ k: d.k, ...(d.x !== undefined && { x: d.x }), at: t.clock.now() });
      }
    },
  );
  return {
    list,
    off,
    count: (k: string) => list.filter((m) => m.k === k).length,
    restoreFulls: () => list.filter((m) => m.k === "f" && m.x === 1).length,
  };
}

/** A capture of the owner's round right now (the worker goes on) and its envelope. */
export async function takeEnvelope(
  t: SaveTable,
  options: { kind?: SaveEnvelope["kind"]; revision?: number } = {},
): Promise<{ cap: RealtimeCapture<SaveState>; env: SaveEnvelope }> {
  const cap = await t.run(
    t.sessions[0]?.capture({
      pause: false,
      kind: options.kind ?? "linkLost",
    }) as Promise<RealtimeCapture<SaveState> | null>,
  );
  if (!cap) throw new Error("no capture");
  const env = cap.toEnvelope({
    worldId: "world-1",
    name: "World",
    createdAt: 1,
    savedAt: 2,
    revision: options.revision ?? 1,
  });
  return { cap, env };
}
