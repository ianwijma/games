/** For the tests of the jobs on the screen, `screen*.test.tsx`: a job, a board, a round and a page that are made by hand. */
import { act } from "react";
import { vi } from "vitest";
import type { RoomPage } from "../../room/page";
import type { JobTalk } from "./hud-line";
import { NO_SIGHT } from "./rules-consts";
import { type JobBoard, type JobId, type JobNow, type JobSight, NO_JOBS } from "./types";

export const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms));

export const name = (id: string) => (id === "me" ? "You" : id.toUpperCase());
export const nowOf = (more: Partial<JobNow> = {}): JobNow => ({
  ...{ id: "snow-day", crew: ["me", "bo"], phase: "on", until: 160, step: "load" },
  ...{ total: 14, enough: 8, brought: 0, lost: 0, got: 0, safe: 2480, pay: 4340, each: 0 },
  ...more,
});
export const sightOf = (more: Partial<JobSight> = {}): JobSight => ({
  ...NO_SIGHT,
  marks: [],
  ...more,
});
export const boardOf = (more: Partial<JobBoard> = {}): JobBoard => ({ ...NO_JOBS, ...more });
const PENNY = { id: "slow-money", name: "Penny Loafer", where: "by a bank", x: 310, y: 420 };
export const pageOf = (job: JobSight | null = null) => {
  const world = { job, hero: { x: 10, y: 20 }, givers: [PENNY], mark: vi.fn() };
  return { now: 100, world } as unknown as RoomPage;
};
export type Deck = Parameters<typeof JobTalk>[0];
export const NO_CALL = { goes: false, rings: false, read: () => {} };

/** What somebody can ask for there, new for each test file: call it once, at the top. */
export function deck() {
  const plays = vi.fn();

  const wants = vi.fn();
  const lead = vi.fn();
  const deckOf = (more: Partial<Deck> = {}) => ({
    ...{ jobs: NO_JOBS, cards: ["slow-money"] as JobId[], run: null, me: "me" },
    ...{ here: ["me", "bo"], name, wants },
    ...more,
  });
  const close = vi.fn();
  return { plays, wants, lead, deckOf, close };
}
