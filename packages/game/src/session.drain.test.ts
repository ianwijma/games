import { describe, expect, it } from "vitest";
import { createTable } from "./testing";
import { defineGame } from "./types";

const HOUR = 3_600_000;

interface Counter {
  total: number;
}
const counter = defineGame<Counter, { type: "add" }, Counter, Record<string, never>>({
  id: "counter-drain",
  version: 1,
  minPlayers: 2,
  maxPlayers: 3,
  defaultConfig: {},
  setup: () => ({ total: 0 }),
  apply(state) {
    state.total += 1;
  },
  view: (state) => state,
  isOver: (state) => state.total >= 3,
});

async function newTable(started: boolean) {
  const table = await createTable(counter, { players: 3, seed: 1 });
  if (started) await table.start();
  return table;
}

const snaps = (table: Awaited<ReturnType<typeof newTable>>) =>
  table.sessions.map((s) => s.getSnapshot());

describe("relay drain", () => {
  it("closes a lobby room for every seat, with the update reason", async () => {
    const table = await newTable(false);
    for (const s of snaps(table)) expect(s.drainAt).toBeNull();
    await table.drain(table.clock.now() + HOUR);
    for (const s of snaps(table)) {
      expect(s.closed).toMatchObject({ reason: "room-closed", why: "update" });
      expect(s.closed?.message).toMatch(/new version/i);
      expect(s.status).toBe("closed");
      expect(s.drainAt).toBeNull();
    }
  });

  it("shows the time to every seat of a game in progress, which keeps working", async () => {
    const table = await newTable(true);
    const at = table.clock.now() + HOUR;
    await table.drain(at);
    for (const s of snaps(table)) {
      expect(s.drainAt).toBe(at);
      expect(s.closed).toBeNull();
      expect(s.status).toBe("connected");
    }
    // The same clock the UI counts down with.
    expect(table.sessions[1]?.serverNow()).toBeLessThanOrEqual(at);
    await table.act(1, { type: "add" });
    await table.act(2, { type: "add" });
    expect(table.view(0).total).toBe(2);
    for (const s of snaps(table)) expect(s.drainAt).toBe(at);
  });

  it("tells a seat that reloads (resumes) when the room closes", async () => {
    const table = await newTable(true);
    const at = table.clock.now() + HOUR;
    await table.drain(at);
    await table.reload(1);
    expect(table.sessions[1]?.getSnapshot().drainAt).toBe(at);
    expect(table.sessions[1]?.getSnapshot().closed).toBeNull();
  });

  it("changes the time when the relay moves the deadline", async () => {
    const table = await newTable(true);
    const at = table.clock.now() + HOUR;
    await table.drain(at);
    await table.drain(at + HOUR);
    for (const s of snaps(table)) expect(s.drainAt).toBe(at + HOUR);
  });

  it("closes the room when it goes back to the lobby during the drain", async () => {
    const table = await newTable(true);
    await table.act(0, { type: "add" });
    await table.act(1, { type: "add" });
    await table.act(2, { type: "add" });
    expect(table.sessions[0]?.getSnapshot().phase).toBe("ended");
    await table.drain(table.clock.now() + HOUR);
    for (const s of snaps(table)) expect(s.closed).toBeNull();
    const owner = table.sessions.findIndex((s) => s.getSnapshot().isOwner);
    await table.run(table.sessions[owner]?.backToLobby() as Promise<void>).catch(() => {});
    for (const s of snaps(table)) {
      expect(s.closed).toMatchObject({ reason: "room-closed", why: "update" });
      expect(s.drainAt).toBeNull();
    }
  });

  it("closes the room at the deadline", async () => {
    const table = await newTable(true);
    await table.drain(table.clock.now() + HOUR);
    await table.advance(HOUR - 1);
    for (const s of snaps(table)) expect(s.closed).toBeNull();
    await table.advance(1);
    for (const s of snaps(table)) {
      expect(s.closed).toMatchObject({ reason: "room-closed", why: "update" });
      expect(s.status).toBe("closed");
    }
  });

  it("clears the time when the drain is called off", async () => {
    const table = await newTable(true);
    await table.drain(table.clock.now() + 60_000);
    await table.drain(null);
    for (const s of snaps(table)) {
      expect(s.drainAt).toBeNull();
      expect(s.closed).toBeNull();
    }
    await table.advance(120_000); // past the old deadline
    for (const s of snaps(table)) expect(s.status).toBe("connected");
    await table.act(0, { type: "add" });
    expect(table.view(1).total).toBe(1);
  });

  it("a plain room close has no update reason", async () => {
    const table = await newTable(true);
    table.hub.close();
    await table.settle();
    // closing the hub drops the links; nobody got a bye, so nothing is called an update
    for (const s of snaps(table)) expect(s.closed?.why).toBeUndefined();
  });
});
