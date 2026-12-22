/**
 * The whole runtime (`createRealtimeTable`): the five required tests of games/README.md. Test 1
 * (a full round, played until a quota is missed) and 4 (refusals after the end) are 1B's. From 2C
 * the round state is the head: the world (items, chunks, samples, reports) lives in the worker and
 * a test reads it through `trackedGame()`; no guest holds any of it.
 */
import { type RealtimeHandle, type RoundState, SAVE_EVERY } from "@games/realtime";
import { createRealtimeTable, type RealtimeTable } from "@games/realtime/testing";
import { describe, expect, it } from "vitest";
import { pitCentre } from "./gen";
import { countItem } from "./inventory";
import { trackedGame } from "./testing";
import { tools } from "./tools/host";
import type { Action, Config, Controls, Event, Head, Snapshot } from "./types";
import { NEUTRAL_CONTROLS } from "./types";
import { isBlocked, tileAt, type WorldView } from "./world";
import { invOf } from "./worldstate";

type Table = RealtimeTable<Head, Controls, Action, Config, Snapshot, Event>;
type Round = RoundState<Head>;
type Handle = RealtimeHandle<Head, Controls, Action, Snapshot, Event>;

const SEED = 21;

/** The game and world of the table being played (a new one for every table). */
let tracked = trackedGame();

function must<T>(v: T | undefined | null): T {
  if (v === undefined || v === null) throw new Error("missing");
  return v;
}

async function open(players: number, config: Config = {}): Promise<Table> {
  tracked = trackedGame();
  const t = (await createRealtimeTable(tracked.game, { players, tools })) as Table;
  await t.run(t.sessions[0]?.configure({ seed: SEED, ...config }) as Promise<void>);
  await t.start();
  return t;
}

/**
 * The day's end by the test tool (the clock jumps to one tick before it, the next tick runs the
 * normal end), instead of ten minutes of ticks, each with an area encode for every seat.
 */
async function endOfDay(t: Table): Promise<void> {
  expect((await t.tool(0, "dayEnd")).outcome).toBe("accepted");
  await t.advance(300);
}

const newTable = (players = 2): Promise<Table> => open(players);

const hostRound = (t: Table): Round => must(t.hostGame());
const idOf = (t: Table, seat: number): string => must(hostRound(t).seats[seat]);
const playerOf = (t: Table, seat: number) => must(hostRound(t).game.players[idOf(t, seat)]);
/** A seat's items: the world's, not the head's. */
const itemsOf = (t: Table, seat: number) => invOf(tracked.world(), idOf(t, seat));

const eighth = (v: number) => Math.round(v * 8) / 8 + 0;

interface Cell {
  x: number;
  y: number;
}

/** The tree nearest the pit centre outside the clear start area. */
function nearestTree(world: WorldView): Cell {
  const c = world.settings.side / 2;
  for (let r = 13; r < 40; r++) {
    for (let y = c - r; y <= c + r; y++) {
      for (let x = c - r; x <= c + r; x++) {
        if (Math.max(Math.abs(x - c), Math.abs(y - c)) === r && tileAt(world, x, y).tree) {
          return { x, y };
        }
      }
    }
  }
  throw new Error("no tree");
}

/** The tile centres from a tile to one next to the tree, over free tiles (breadth first). */
function pathNextTo(world: WorldView, from: Cell, tree: Cell): Cell[] {
  const key = (x: number, y: number) => `${x},${y}`;
  const parent = new Map<string, Cell | null>([[key(from.x, from.y), null]]);
  const queue: Cell[] = [from];
  for (let i = 0; i < queue.length; i++) {
    const cell = must(queue[i]);
    if (Math.abs(cell.x - tree.x) + Math.abs(cell.y - tree.y) === 1) {
      const path: Cell[] = [];
      for (let at: Cell | null = cell; at; at = parent.get(key(at.x, at.y)) ?? null)
        path.unshift(at);
      return path;
    }
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      const next = { x: cell.x + dx, y: cell.y + dy };
      if (parent.has(key(next.x, next.y)) || isBlocked(world, next.x, next.y)) continue;
      parent.set(key(next.x, next.y), cell);
      queue.push(next);
    }
  }
  throw new Error("no way to the tree");
}

/** Walks a player along a path of free tiles, a tick at a time, and stops next to the tree. */
async function walkNextTo(t: Table, seat: number, tree: Cell): Promise<void> {
  const p = playerOf(t, seat);
  const path = pathNextTo(tracked.world(), { x: Math.floor(p.x), y: Math.floor(p.y) }, tree);
  for (const cell of path) {
    for (let i = 0; i < 60; i++) {
      const now = playerOf(t, seat);
      const dx = cell.x + 0.5 - now.x;
      const dy = cell.y + 0.5 - now.y;
      const len = Math.hypot(dx, dy);
      if (len < 0.3) break;
      t.setControls(seat, { x: eighth(dx / len), y: eighth(dy / len) });
      await t.ticks(1);
    }
  }
  t.setControls(seat, NEUTRAL_CONTROLS);
  await t.advance(200);
}

/** Seat 0 chops the tree nearest the pit, crafts planks from the wood and moves a stack. */
async function play(t: Table): Promise<void> {
  const at = nearestTree(tracked.world());
  await walkNextTo(t, 0, at);
  const chop = await t.act(0, { type: "work", x: at.x, y: at.y });
  expect(chop).toEqual({ outcome: "accepted" });
  await t.advance(1500);
  expect(countItem(itemsOf(t, 0), "wood")).toBe(4);
  expect((await t.act(0, { type: "craft", recipe: "plank", n: 1 })).outcome).toBe("accepted");
  expect((await t.act(0, { type: "craft", recipe: "plank", n: 1 })).outcome).toBe("accepted");
  await t.advance(800);
  expect((await t.act(0, { type: "move", from: 0, to: 9 })).outcome).toBe("accepted");
  await t.advance(300);
}

/**
 * The parts of a round that events (not snapshots) keep current. Money, positions and the clock
 * come in snapshots, so they are not compared. The head holds no item, tile, building or sample.
 */
const eventDriven = (g: Head) => ({
  players: Object.fromEntries(Object.entries(g.players).map(([id, p]) => [id, { craft: p.craft }])),
  settings: g.settings,
  day: g.day,
  phase: g.phase,
  quota: g.quota,
  nextDayMinutes: g.nextDayMinutes,
  prices: g.prices,
  names: g.names,
  finished: g.finished,
  reportId: g.reportId,
});

const handles = new WeakMap<object, Handle>();
const handleOf = (t: Table, i: number): Handle => {
  const s = must(t.sessions[i]);
  let h = handles.get(s);
  if (!h) {
    h = s.attach();
    handles.set(s, h);
  }
  return h;
};

/**
 * Required test 2 for a fixed-owner game (2A, d116): the host never moves, so "kill the host" is
 * "the owner drops": the guests freeze, nobody else hosts, and when the owner is back play goes on.
 */
describe("runtime: the owner drops (required test 2, pinned-owner variant)", () => {
  it("guests freeze, no other host, the owner returns and the same game goes on", async () => {
    const t = await newTable(3);
    await play(t);
    await t.advance(500);
    const tickBefore = hostRound(t).tick;
    const wood = countItem(itemsOf(t, 0), "wood");
    expect(t.hostIndex()).toBe(0);

    await t.disconnect(0);
    await t.advance(1500);
    // The relay counts down; no guest is elected, and the guests' picture stands still.
    expect(t.hostIndex()).toBe(-1);
    expect(t.ownerState()).toMatchObject({ waitMs: 120_000, loading: false });
    expect(t.ownerState()?.deadline).not.toBeNull();
    const frozen = must(t.game(1)).tick;
    await t.advance(20_000);
    expect(t.hostIndex()).toBe(-1);
    expect(must(t.game(1)).tick).toBe(frozen);
    expect(must(t.game(2)).tick).toBe(frozen);

    // Back inside the wait: the owner is host again, with at most 0.5 s replayed.
    await t.reconnect(0);
    await t.advance(1500);
    expect(t.hostIndex()).toBe(0);
    expect(t.ownerState()).toMatchObject({ deadline: null, loading: false });
    const after = hostRound(t);
    expect(after.tick).toBeGreaterThanOrEqual(tickBefore - 15);
    expect(after.tick).toBeLessThanOrEqual(tickBefore + SAVE_EVERY + 60);
    // The world went on in the same worker: the wood is still there.
    expect(countItem(itemsOf(t, 0), "wood")).toBe(wood);
    for (let i = 0; i < t.sessions.length; i++) {
      expect(eventDriven(must(t.game(i)).game), `seat ${i}`).toEqual(eventDriven(after.game));
    }

    // Play goes on: another craft arrives.
    const n = countItem(itemsOf(t, 0), "plank");
    expect((await t.act(0, { type: "craft", recipe: "plank", n: 1 })).outcome).toBe("accepted");
    await t.advance(800);
    expect(countItem(itemsOf(t, 0), "plank")).toBe(n + 2);
  });

  it("the owner hidden pauses the world; visible again resumes it", async () => {
    const t = await newTable(2);
    await t.advance(500);
    await t.setVisible(0, false);
    // The host stays the owner, its run stops and the relay counts down.
    expect(t.hostIndex()).toBe(0);
    expect(t.ownerState()?.deadline).not.toBeNull();
    const frozen = must(t.game(1)).tick;
    await t.advance(5000);
    expect(must(t.game(1)).tick).toBe(frozen);

    await t.setVisible(0, true);
    await t.advance(1500);
    expect(t.ownerState()).toMatchObject({ deadline: null, loading: false });
    expect(hostRound(t).tick).toBeGreaterThan(frozen);
  });

  it("a job running when the owner drops goes on when it is back", async () => {
    const t = await newTable(2);
    const at = nearestTree(tracked.world());
    await walkNextTo(t, 1, at);
    expect((await t.act(1, { type: "work", x: at.x, y: at.y })).outcome).toBe("accepted");
    await t.advance(200);
    await t.disconnect(0);
    await t.advance(2500);
    await t.reconnect(0);
    await t.advance(3000);
    expect(countItem(itemsOf(t, 1), "wood")).toBe(4);
  });
});

describe("runtime: reloads (required test 3)", () => {
  it("a reloaded guest and a reloaded host keep their seat and the same game", async () => {
    const t = await newTable(3);
    await play(t);
    await t.advance(500);
    const before = eventDriven(hostRound(t).game);
    const guest = [0, 1, 2].find((i) => i !== t.hostIndex()) as number;
    const seat = must(t.sessions[guest]?.getSnapshot().view).seat;

    await t.reload(guest);
    await t.advance(1000);
    expect(must(t.sessions[guest]?.getSnapshot().view).seat).toBe(seat);
    expect(eventDriven(must(t.game(guest)).game)).toEqual(before);
    // A reloaded host has no world in memory: it loads the newest save, which `saves.test.ts` and
    // the core's `world.test.ts` cover (a table without a store has none).
    for (let i = 0; i < t.sessions.length; i++) {
      expect(eventDriven(must(t.game(i)).game), `seat ${i}`).toEqual(before);
    }
  });
});

describe("runtime: a full round and refusals after the end (required tests 1 and 4)", () => {
  it("plays until a quota is missed, the owner finishes it, and nothing is accepted after", async () => {
    const t = await open(2, { dayMinutes: 10 });
    // While the day runs, a phase command is refused with the day-over text, whoever sends it.
    expect(await t.act(0, { type: "continueDay" })).toEqual({
      outcome: "refused",
      message: "The day is over.",
    });
    await endOfDay(t);
    expect(hostRound(t).game.phase).toBe("over");
    expect(hostRound(t).game.earned).toBe(0);
    for (let i = 0; i < 2; i++) {
      expect(must(t.game(i)).game.phase, `seat ${i}`).toBe("over");
      // The day's report was built into the world at its end; the head holds only its id.
      expect(must(t.game(i)).game.reportId, `seat ${i}`).toBe(1);
    }
    expect(Object.keys(tracked.world().reports)).toEqual(["1"]);
    // In "over" only the owner's finish is taken.
    expect(await t.act(1, { type: "finish" })).toEqual({
      outcome: "refused",
      message: "Only the owner can do that.",
    });
    expect(await t.act(0, { type: "continueDay" })).toEqual({
      outcome: "refused",
      message: "The day is over.",
    });
    expect(await t.act(0, { type: "setDayLength", minutes: 20 })).toEqual({
      outcome: "refused",
      message: "The day is over.",
    });
    const seats = hostRound(t).seats;
    expect(await t.act(0, { type: "finish" })).toEqual({ outcome: "accepted" });
    await t.advance(1500);
    for (let i = 0; i < 2; i++) {
      const snap = must(t.sessions[i]?.getSnapshot());
      expect(snap.phase, `seat ${i}`).toBe("ended");
      expect(snap.view?.result).toEqual({ winner: null, placements: seats });
    }
    expect((await t.act(1, { type: "move", from: 0, to: 1 })).outcome).not.toBe("accepted");
  }, 120_000);

  it("the host page and a guest page both learn the day's earnings at day end", async () => {
    const t = await open(2, { dayMinutes: 10 });
    await play(t);
    // Back to the pit, then sell a stack into it.
    const c = pitCentre(hostRound(t).game.settings.side);
    await walkNextTo(t, 0, { x: c - 1, y: c });
    const slot = itemsOf(t, 0).findIndex(
      (s) => s !== null && (s.item === "wood" || s.item === "plank"),
    );
    expect(await t.act(0, { type: "sell", slot })).toEqual({ outcome: "accepted" });
    await endOfDay(t);
    const earned = hostRound(t).game.earned;
    expect(earned).toBeGreaterThan(0);
    expect(hostRound(t).game.phase).not.toBe("day");
    for (const i of [0, 1]) {
      expect(must(t.game(i)).game.phase, `page ${i}`).not.toBe("day");
      expect(must(t.game(i)).game.earned, `page ${i}`).toBe(earned);
      expect(must(t.game(i)).game.money, `page ${i}`).toBe(hostRound(t).game.money);
    }
  });

  it("a guest's wire messages stay under the 48,000 byte caps over a whole day, and the head stays small", async () => {
    tracked = trackedGame();
    const t = (await createRealtimeTable(tracked.game, { players: 4 })) as Table;
    await t.run(t.sessions[0]?.configure({ seed: SEED, dayMinutes: 10 }) as Promise<void>);
    let biggest = 0;
    t.observe((e) => {
      const bytes = JSON.stringify(e.message.data ?? null).length;
      if (e.message.channel !== "volatile") biggest = Math.max(biggest, bytes);
    });
    await t.start();
    await t.advance(10 * 60 * 1000 + 2000);
    expect(biggest).toBeGreaterThan(0);
    expect(biggest).toBeLessThan(48_000);
    // Nothing of the world is in the head, so its size does not grow with the factory.
    expect(JSON.stringify(hostRound(t).game).length).toBeLessThan(6_000);
  }, 120_000);
});

describe("runtime: events (required test 5)", () => {
  it("applying a round's events to its Start copy equals the host", async () => {
    const t = await newTable(2);
    const start: Head = JSON.parse(JSON.stringify(must(t.game(1)).game));
    const handle = handleOf(t, 1);
    const seen: Event[] = [];
    const drain = () => {
      for (const e of handle.frame().events) seen.push(e.event);
    };
    drain();
    const advance = t.advance.bind(t);
    t.advance = async (ms: number) => {
      await advance(ms);
      drain();
    };
    await play(t);
    await t.advance(500);

    // The events carry no tile, inventory or building (2C): only the gains and the queue.
    expect(new Set(seen.map((e) => e.t))).toEqual(new Set(["gain", "craft"]));
    const game = tracked.game;
    for (const e of seen) game.applyEvent(start, e);
    expect(eventDriven(start)).toEqual(eventDriven(hostRound(t).game));
  });
});
