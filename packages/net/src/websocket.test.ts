import { type AddressInfo, createServer } from "node:net";
import { decode, encode } from "@games/protocol";
import { Hub } from "@games/relay-core";
import { expect, it } from "vitest";
import { WebSocket as NodeWebSocket, WebSocketServer } from "ws";
import { RoomClient } from "./client";
import { webSocketTransport } from "./transport";

/** A socket whose events the test fires by hand. */
class FakeSocket {
  static last: FakeSocket | undefined;
  readyState = 0;
  onopen: (() => void) | null = null;
  onmessage: ((event: { data: unknown }) => void) | null = null;
  onerror: (() => void) | null = null;
  onclose: (() => void) | null = null;
  constructor() {
    FakeSocket.last = this;
  }
  closeCalls = 0;
  send() {}
  close() {
    this.closeCalls++;
  }
}

const openFake = () => {
  const seen: string[] = [];
  webSocketTransport("ws://relay.test/ws", FakeSocket as unknown as typeof WebSocket).open({
    onOpen: () => seen.push("open"),
    onMessage: () => seen.push("message"),
    onClose: () => seen.push("close"),
  });
  return { socket: FakeSocket.last as FakeSocket, seen };
};

it("a failed handshake that fires only `error` still ends the link", () => {
  // Node 22.23's WebSocket (undici 6.29) does this for a refused, reset or rejected handshake:
  // `error`, readyState stays CONNECTING, and no `close` ever follows.
  const { socket, seen } = openFake();
  socket.onerror?.();
  expect(seen).toEqual(["close"]);
  // The abandoned attempt is closed, and opening late changes nothing.
  expect(socket.closeCalls).toBe(1);
  socket.onopen?.();
  expect(seen).toEqual(["close"]);
});

it("reports the end once when `close` follows `error`, and nothing after it", () => {
  const { socket, seen } = openFake();
  socket.onopen?.();
  socket.onerror?.();
  socket.onmessage?.({ data: encode({ t: "pong", n: 1, now: 1 }) });
  socket.onclose?.();
  expect(seen).toEqual(["open", "close"]);
});

it("a refused connection ends the link (the platform's own WebSocket)", async () => {
  const server = createServer();
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;
  await new Promise((resolve) => server.close(resolve));
  await new Promise<void>((resolve) => {
    webSocketTransport(`ws://127.0.0.1:${port}/ws`).open({
      onOpen() {},
      onMessage() {},
      onClose: resolve,
    });
  });
});

it("creates and joins a room through a real WebSocket", async () => {
  const hub = new Hub();
  const server = new WebSocketServer({ port: 0 });
  server.on("connection", (socket) => {
    const session = hub.connect({
      send: (m) => socket.send(encode(m)),
      close: () => socket.close(),
    });
    socket.on("message", (raw) => session.receive(decode(raw.toString()) ?? {}));
    socket.on("close", () => session.disconnected());
  });
  await new Promise((resolve) => server.once("listening", resolve));
  const url = `ws://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const transport = webSocketTransport(url, NodeWebSocket as unknown as typeof WebSocket);
  const make = () => new RoomClient({ transport, game: "toy", gameVersion: 1 });
  const a = make();
  const b = make();
  try {
    const room = await a.create({ name: "A" });
    const received = new Promise<unknown>((resolve) => a.on("message", (m) => resolve(m.d)));
    await b.join(room.code, { name: "B" });
    b.send("host", { hello: "world" });
    expect(await received).toEqual({ hello: "world" });
    expect(a.room?.peers).toHaveLength(2);
    expect(b.room?.hostId).toBe(a.me);
  } finally {
    a.close();
    b.close();
    server.close();
  }
});
