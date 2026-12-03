import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { ServerMessage } from "@games/protocol";
import { PROTOCOL_VERSION } from "@games/protocol";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { WebSocket } from "ws";
import { type RelayOptions, type RunningRelay, startRelay } from "./server";
import { waitFor } from "./test-helpers";

let dir: string;
let liveFile: string;
let relay: RunningRelay | undefined;
const sockets: WebSocket[] = [];
let logs: { level: string; message: string }[] = [];

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "relay-drain-"));
  liveFile = join(dir, "live.json");
  logs = [];
});

afterEach(async () => {
  for (const s of sockets.splice(0)) s.terminate();
  await relay?.close();
  relay = undefined;
  rmSync(dir, { recursive: true, force: true });
});

const writeLive = (value: unknown) => writeFileSync(liveFile, JSON.stringify(value));

const start = async (options: RelayOptions = {}) => {
  relay = await startRelay({
    port: 0,
    host: "127.0.0.1",
    version: "0.2.4",
    log: (level, message) => logs.push({ level, message }),
    ...options,
  });
  return relay;
};

class Client {
  messages: ServerMessage[] = [];
  closed = false;
  constructor(readonly ws: WebSocket) {
    sockets.push(ws);
    ws.on("message", (data) => this.messages.push(JSON.parse(data.toString())));
    ws.on("close", () => {
      this.closed = true;
    });
  }
  static async open(port: number, path = "/ws"): Promise<Client> {
    const ws = new WebSocket(`ws://127.0.0.1:${port}${path}`);
    await new Promise((resolve, reject) => {
      ws.once("open", resolve);
      ws.once("error", reject);
    });
    return new Client(ws);
  }
  send(m: unknown) {
    this.ws.send(JSON.stringify(m));
  }
  async next<T extends ServerMessage["t"]>(t: T): Promise<Extract<ServerMessage, { t: T }>> {
    await waitFor(`${t} message`, () => this.messages.some((m) => m.t === t));
    const i = this.messages.findIndex((m) => m.t === t);
    return this.messages.splice(i, 1)[0] as Extract<ServerMessage, { t: T }>;
  }
}

const base = { v: PROTOCOL_VERSION, game: "test", gameVersion: 1 };
const createMsg = { t: "create", ...base, mode: "turn", name: "A" };

async function createRoom(port: number) {
  const c = await Client.open(port);
  c.send(createMsg);
  const welcome = await c.next("welcome");
  return { c, welcome };
}

const refusal = async (port: number) => {
  const c = await Client.open(port);
  c.send(createMsg);
  return (await c.next("error")).code;
};

const healthz = async (port: number, path = "/healthz") =>
  (await (await fetch(`http://127.0.0.1:${port}${path}`)).json()) as Record<string, unknown>;

const wsStatus = (port: number, path: string) => {
  const ws = new WebSocket(`ws://127.0.0.1:${port}${path}`);
  sockets.push(ws);
  return new Promise<"open" | number>((resolve) => {
    ws.once("open", () => resolve("open"));
    ws.on("unexpected-response", (_req, res) => resolve(res.statusCode ?? 0));
    ws.on("error", () => {});
  });
};

describe("versioned paths", () => {
  it("serves /ws and /<version>/ws, and nothing under another prefix", async () => {
    const r = await start();
    expect(await wsStatus(r.port, "/ws")).toBe("open");
    expect(await wsStatus(r.port, "/0.2.4/ws")).toBe("open");
    expect(await wsStatus(r.port, "/0.2.3/ws")).toBe(404);
    expect(await wsStatus(r.port, "/0.2.4/other")).toBe(404);
    const c = await Client.open(r.port, "/0.2.4/ws");
    c.send(createMsg);
    expect((await c.next("welcome")).room.mode).toBe("turn");
  });

  it("serves /healthz and /<version>/healthz with version and draining", async () => {
    const r = await start();
    for (const path of ["/healthz", "/0.2.4/healthz"]) {
      expect(await healthz(r.port, path)).toEqual({
        rooms: 0,
        peers: 0,
        connected: 0,
        version: "0.2.4",
        draining: null,
      });
    }
    expect((await fetch(`http://127.0.0.1:${r.port}/0.2.3/healthz`)).status).toBe(404);
  });

  it("serves only the plain paths without a version", async () => {
    const r = await start({ version: "" });
    expect(await wsStatus(r.port, "/0.2.4/ws")).toBe(404);
    expect((await fetch(`http://127.0.0.1:${r.port}/0.2.4/healthz`)).status).toBe(404);
  });

  it("refuses a bad version and a live file without one", async () => {
    await expect(startRelay({ port: 0, version: "../x" })).rejects.toThrow(/version/);
    await expect(startRelay({ port: 0, liveFile })).rejects.toThrow(/liveFile needs a version/);
    await expect(startRelay({ port: 0, version: "1", liveFile, livePollMs: 0 })).rejects.toThrow(
      /livePollMs/,
    );
  });
});

describe("drain from the live file", () => {
  it("is draining from the first request when the file says so at start", async () => {
    const at = new Date(Date.now() + 3_600_000).toISOString();
    writeLive({ live: "0.2.5", draining: { "0.2.4": at } });
    const r = await start({ liveFile });
    expect(await refusal(r.port)).toBe("draining");
    expect((await healthz(r.port)).draining).toBe(at);
    expect(logs.some((l) => l.message === `relay: draining until ${at}`)).toBe(true);
  });

  it("goes from live to draining and back without a restart", async () => {
    writeLive({ live: "0.2.4" });
    const r = await start({ liveFile, livePollMs: 3_600_000 });
    const lobby = await createRoom(r.port);
    const at = new Date(Date.now() + 3_600_000).toISOString();

    writeLive({ live: "0.2.5", draining: { "0.2.4": at } });
    r.pollLive();
    expect(await lobby.c.next("bye")).toEqual({
      t: "bye",
      reason: "room-closed",
      why: "update",
      message: "A new version is out. This room was closed.",
    });
    await waitFor("socket closed", () => lobby.c.closed);
    expect(await refusal(r.port)).toBe("draining");
    expect((await healthz(r.port)).draining).toBe(at);

    writeLive({ live: "0.2.4" });
    r.pollLive();
    expect((await healthz(r.port)).draining).toBeNull();
    const again = await createRoom(r.port);
    expect(again.welcome.room.code).toHaveLength(6);
    expect(logs.map((l) => l.message)).toContain("relay: live again");
  });

  it("warns a room in progress and closes it at the deadline", async () => {
    writeLive({ live: "0.2.4" });
    const r = await start({ liveFile, livePollMs: 3_600_000 });
    const room = await createRoom(r.port);
    room.c.send({ t: "room", epoch: 1, locked: true });
    await room.c.next("room");
    const at = Date.now() + 150;
    writeLive({ live: "0.2.5", draining: { "0.2.4": new Date(at).toISOString() } });
    r.pollLive();
    expect((await room.c.next("drain")).at).toBe(at);
    expect(room.c.closed).toBe(false);
    expect((await room.c.next("bye")).why).toBe("update");
    expect(r.hub.stats().rooms).toBe(0);
  });

  it("serves normally when another version is live and this one is not listed", async () => {
    writeLive({ live: "0.2.5" });
    const r = await start({ liveFile, livePollMs: 3_600_000 });
    expect((await healthz(r.port)).draining).toBeNull();
    const room = await createRoom(r.port);
    r.pollLive();
    expect((await healthz(r.port)).draining).toBeNull();
    expect(room.c.closed).toBe(false);
    expect(r.hub.stats().rooms).toBe(1);
    expect(logs.some((l) => l.message.startsWith("relay: draining until"))).toBe(false);
  });

  it("stays drained when its entry is dropped, and only `live` lifts the drain", async () => {
    writeLive({ live: "0.2.4" });
    const r = await start({ liveFile, livePollMs: 3_600_000 });
    const at = new Date(Date.now() + 3_600_000).toISOString();
    writeLive({ live: "0.2.5", draining: { "0.2.4": at } });
    r.pollLive();
    expect(await refusal(r.port)).toBe("draining");

    // The entry goes away shortly before the pod is deleted.
    writeLive({ live: "0.2.5" });
    r.pollLive();
    expect((await healthz(r.port)).draining).toBe(at);
    expect(await refusal(r.port)).toBe("draining");

    // Rollback: this version is live again.
    writeLive({ live: "0.2.4" });
    r.pollLive();
    expect((await healthz(r.port)).draining).toBeNull();
    expect((await createRoom(r.port)).welcome.room.code).toHaveLength(6);
  });

  it("drains when the pointer has moved on and the deployment lists this version", async () => {
    writeLive({ live: "0.2.4" });
    const r = await start({ liveFile, livePollMs: 3_600_000 });
    const room = await createRoom(r.port);
    room.c.send({ t: "room", epoch: 1, locked: true });
    await room.c.next("room");
    writeLive({ live: "0.2.5", draining: { "0.2.4": new Date(Date.now() - 1000).toISOString() } });
    r.pollLive();
    expect((await room.c.next("bye")).why).toBe("update");
    const first = (await healthz(r.port)).draining;
    expect(first).not.toBeNull();
    r.pollLive();
    expect((await healthz(r.port)).draining).toBe(first);
    expect(logs.filter((l) => l.message.startsWith("relay: draining until"))).toHaveLength(1);
  });

  it("changes nothing for a missing or broken file, and logs each problem once", async () => {
    const r = await start({ liveFile, livePollMs: 3_600_000 });
    r.pollLive();
    r.pollLive();
    expect(logs.filter((l) => l.level === "error")).toHaveLength(1);
    writeFileSync(liveFile, "{ nope");
    r.pollLive();
    r.pollLive();
    expect(logs.filter((l) => l.level === "error")).toHaveLength(2);
    expect((await healthz(r.port)).draining).toBeNull();
    expect((await createRoom(r.port)).welcome.room.mode).toBe("turn");
  });

  it("polls on its own timer", async () => {
    writeLive({ live: "0.2.4" });
    const r = await start({ liveFile, livePollMs: 20 });
    expect((await healthz(r.port)).draining).toBeNull();
    writeLive({
      live: "0.2.5",
      draining: { "0.2.4": new Date(Date.now() + 60_000).toISOString() },
    });
    await waitFor("drain to start", async () => (await healthz(r.port)).draining !== null);
  });
});
