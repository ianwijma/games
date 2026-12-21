import { localTransport, memoryStorage } from "@games/net";
import { createFakeClock, Hub } from "@games/relay-core";
import { describe, expect, it } from "vitest";
import { createSessionCore, type DriverContext, type PlayDriver } from "./driver";
import { OWNER_GRACE_MS } from "./engine";

interface Play {
  seats: string[];
  round: number;
}

/** A live driver that records the order of `peer`, `host` and `owner` calls. */
function ownerDriver() {
  const log: string[] = [];
  let ctx: DriverContext<Play> | null = null;
  let state: Play = { seats: [], round: 0 };
  const driver: PlayDriver<Play, Play, Record<string, never>> = {
    mode: "realtime",
    maxPeers: (g) => g.maxPlayers,
    seatsAtStart: "connected",
    setup: ({ players, round }) => (state = { seats: players.map((p) => p.id), round }),
    isOver: () => false,
    view: () => null,
    live(c) {
      ctx = c;
      return {
        host: (e) => void (e.isHost && log.push("host")),
        status: () => {},
        peer: (e) => void log.push(`peer:${e.ev}`),
        message: () => {},
        committed: () => {},
        phase: () => {},
        save: () => state,
        snapshot: () => state,
        owner: (id) => void log.push(`owner:${id}`),
        dispose: () => {},
      };
    },
  };
  return { driver, log, ctx: () => ctx as DriverContext<Play> };
}

function room(count: number) {
  const clock = createFakeClock();
  const queue: (() => void)[] = [];
  const hub = new Hub({ clock });
  const transport = localTransport(hub, { defer: (f) => void queue.push(f) });
  const settle = async () => {
    for (let idle = 0; idle < 3; ) {
      if (queue.length > 0) {
        idle = 0;
        while (queue.length > 0) queue.shift()?.();
      } else idle++;
      await Promise.resolve();
    }
  };
  const game = { id: "fake", version: 1, minPlayers: 2, maxPlayers: 5, defaultConfig: {} };
  const drivers = Array.from({ length: count }, ownerDriver);
  const make = (i: number) =>
    createSessionCore<{ type: string }, Play, Play, Record<string, never>>({
      game,
      driver: (drivers[i] as ReturnType<typeof ownerDriver>).driver,
      transport,
      storage: memoryStorage(),
      clock,
      seed: 1,
      reconnect: { minMs: 1, maxMs: 1 },
    });
  const run = async <T>(p: Promise<T>) => {
    await settle();
    return p;
  };
  return { clock, settle, make, run, drivers, hub };
}

describe("owner role reaches the live driver", () => {
  it("is given after a takeover commit, and again when the grace runs out, after the peer event", async () => {
    const r = room(3);
    const [a, b, c] = [r.make(0), r.make(1), r.make(2)];
    const code = await r.run(a.create({ name: "A" }));
    await r.run(b.join(code, { name: "B" }));
    await r.run(c.join(code, { name: "C" }));
    await r.run(b.setReady(true));
    await r.run(c.setReady(true));
    await r.run(a.start());
    expect(b.getSnapshot().phase).toBe("playing");
    const ownerId = a.getSnapshot().players.find((p) => p.name === "A")?.id as string;

    // The owner (and host) drops: the new host hears the old owner once, after its takeover.
    a.destroy();
    await r.settle();
    const hostIndex = r.drivers.findIndex((d, i) => i > 0 && d.log.includes("host"));
    expect(hostIndex).toBeGreaterThan(0);
    const host = r.drivers[hostIndex] as ReturnType<typeof ownerDriver>;
    const ownerCalls = () => host.log.filter((l) => l.startsWith("owner:"));
    expect(ownerCalls()).toEqual([`owner:${ownerId}`]);
    expect(host.log.indexOf("host")).toBeLessThan(host.log.indexOf(`owner:${ownerId}`));
    expect(host.ctx().owner()).toBe(ownerId);

    // The grace runs out on the same run: the driver is told, nothing restarts.
    // A running host saves all the time, which keeps the relay's host watchdog quiet.
    for (let t = 0; t < OWNER_GRACE_MS + 1_000; t += 500) {
      r.clock.advance(500);
      host.ctx().commit({ seats: [], round: 0 });
      await r.settle();
    }
    expect(ownerCalls()).toHaveLength(2);
    const next = host.ctx().owner();
    expect(next).not.toBe(ownerId);
    expect(next).not.toBeNull();
    expect(ownerCalls()[1]).toBe(`owner:${next}`);
    expect(host.log.filter((l) => l === "host")).toHaveLength(1);

    // Nothing changed: no further call.
    for (let t = 0; t < 5_000; t += 500) {
      r.clock.advance(500);
      host.ctx().commit({ seats: [], round: 0 });
      await r.settle();
    }
    expect(ownerCalls()).toHaveLength(2);
  });

  it("an owner who leaves for good is replaced: the new host is told the reconciled owner after its takeover", async () => {
    const r = room(3);
    const [a, b, c] = [r.make(0), r.make(1), r.make(2)];
    const code = await r.run(a.create({ name: "A" }));
    await r.run(b.join(code, { name: "B" }));
    await r.run(c.join(code, { name: "C" }));
    await r.run(b.setReady(true));
    await r.run(c.setReady(true));
    await r.run(a.start());
    const oldOwner = a.getSnapshot().players[0]?.id;
    await r.run(a.leaveConfirmed());
    const newHost = r.drivers.findIndex((d, i) => i > 0 && d.log.includes("host"));
    expect(newHost).toBeGreaterThan(0);
    const driver = r.drivers[newHost] as ReturnType<typeof ownerDriver>;
    const owners = driver.log.filter((l) => l.startsWith("owner:"));
    expect(owners).toHaveLength(1);
    // A left for good, so the role was handed on before the driver heard it.
    expect(owners[0]).not.toBe(`owner:${oldOwner}`);
    expect(driver.ctx().owner()).toBe(owners[0]?.slice("owner:".length));
    expect(driver.log.indexOf("host")).toBeLessThan(driver.log.indexOf(owners[0] as string));
  });
});
