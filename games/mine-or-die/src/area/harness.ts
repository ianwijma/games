/**
 * A test table with the real game (`createRealtimeTable`), its world tracked, and helpers to read
 * what each seat's page holds. Shared by the area tests.
 */
import type { RoundState } from "@games/realtime";
import {
  createRealtimeTable,
  type RealtimeTable,
  type RealtimeTableOptions,
} from "@games/realtime/testing";
import { trackedGame } from "../testing";
import { tools } from "../tools/host";
import type { Action, Config, Controls, Event, Head, Snapshot, World } from "../types";
import type { AreaCache } from "./guest";

export type Table = RealtimeTable<Head, Controls, Action, Config, Snapshot, Event>;

export function must<T>(v: T | undefined | null): T {
  if (v === undefined || v === null) throw new Error("missing");
  return v;
}

export interface TableRig {
  t: Table;
  world: () => World;
  head: () => Head;
  round: () => RoundState<Head>;
  idOf: (seat: number) => string;
  cacheOf: (seat: number) => AreaCache;
}

/** A started table of `players` seats (with the test tools: `quota`, `dayEnd`). */
export async function openTable(
  players: number | string[],
  config: Config = {},
  seed = 21,
  options: Partial<RealtimeTableOptions> = {},
): Promise<TableRig> {
  const tracked = trackedGame();
  const t = (await createRealtimeTable(tracked.game, { players, tools, ...options })) as Table;
  await t.run(t.sessions[0]?.configure({ seed, ...config }) as Promise<void>);
  await t.start();
  const round = (): RoundState<Head> => must(t.hostGame());
  return {
    t,
    world: tracked.world,
    head: () => round().game,
    round,
    idOf: (seat) => must(round().seats[seat]),
    cacheOf: (seat) => {
      t.sessions[seat]?.attach().frame();
      return must(t.sessions[seat]?.area?.get()) as AreaCache;
    },
  };
}

/** Ends the day (quota met, day over): the phase becomes "shift" and report k is built. */
export async function endDay(r: TableRig): Promise<void> {
  expectAccepted(await r.t.tool(0, "quota"));
  expectAccepted(await r.t.tool(0, "dayEnd"));
  await r.t.advance(300);
}

function expectAccepted(answer: { outcome: string }): void {
  if (answer.outcome !== "accepted") throw new Error(`tool ${answer.outcome}`);
}

/** The owner taps Continue: the next day starts. */
export async function continueDay(r: TableRig): Promise<void> {
  const answer = await r.t.act(0, { type: "continueDay" });
  if (answer.outcome !== "accepted") throw new Error(`continue ${answer.outcome}`);
  await r.t.advance(100);
}
