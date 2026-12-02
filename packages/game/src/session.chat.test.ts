import { localTransport, RoomClient } from "@games/net";
import { describe, expect, it } from "vitest";
import { CHAT, cleanChatText, createChatBudget, mergeChat, parseChatMessage } from "./chat";
import { createTable, type Table } from "./testing";
import { defineGame } from "./types";

const counter = defineGame<{ n: number }, { type: "add" }, { n: number }, Record<string, never>>({
  id: "chat-test",
  version: 1,
  minPlayers: 2,
  maxPlayers: 4,
  defaultConfig: {},
  setup: () => ({ n: 0 }),
  apply(state) {
    state.n += 1;
  },
  view: (state) => ({ n: state.n }),
  isOver: () => false,
});

type T = Table<{ type: "add" }, { n: number }, Record<string, never>>;
const table = (players: string[] = ["Ann", "Bo", "Cy"]) => createTable(counter, { players });
const texts = (t: T, player: number) =>
  t.sessions[player]?.chat.getSnapshot().map((m) => `${m.name}: ${m.text}`);
const say = async (t: T, player: number, text: string) => {
  const result = t.sessions[player]?.chat.send(text);
  await t.settle();
  return result;
};

describe("chat", () => {
  it("a guest's message reaches everyone, the sender included, with the sender's name", async () => {
    const t = await table();
    expect(await say(t, 1, "  hello\nthere  ")).toBe("sent");
    for (const player of [0, 1, 2]) expect(texts(t, player)).toEqual(["Bo: hello there"]);
    const [message] = t.sessions[2]?.chat.getSnapshot() ?? [];
    expect(message?.from).toBe(t.sessions[1]?.getSnapshot().me);
  });

  it("the host's own message reaches everyone", async () => {
    const t = await table();
    expect(await say(t, t.hostIndex(), "hi")).toBe("sent");
    for (const player of [0, 1, 2]) expect(texts(t, player)).toEqual(["Ann: hi"]);
  });

  it("keeps the order the host saw, the same on every device", async () => {
    const t = await table();
    t.sessions[2]?.chat.send("one");
    t.sessions[1]?.chat.send("two");
    t.sessions[0]?.chat.send("three");
    await t.settle();
    expect(texts(t, 0)).toHaveLength(3);
    expect(texts(t, 1)).toEqual(texts(t, 0));
    expect(texts(t, 2)).toEqual(texts(t, 0));
  });

  it("works while a game is being played and does not touch the game", async () => {
    const t = await table();
    await t.start();
    await t.act(0, { type: "add" });
    expect(await say(t, 2, "nice move")).toBe("sent");
    expect(texts(t, 0)).toEqual(["Cy: nice move"]);
    expect(t.view(1)).toEqual({ n: 1 });
    expect(JSON.stringify(t.snapshot())).not.toContain("nice move");
  });

  it("tells the snapshot's subscribers nothing, and the chat's subscribers once per message", async () => {
    const t = await table();
    let session = 0;
    let chat = 0;
    t.sessions[1]?.subscribe(() => session++);
    t.sessions[1]?.chat.subscribe(() => chat++);
    const before = t.sessions[1]?.chat.getSnapshot();
    await say(t, 0, "hi");
    expect(session).toBe(0);
    expect(chat).toBe(1);
    expect(t.sessions[1]?.chat.getSnapshot()).not.toBe(before);
  });

  it("refuses an empty message, and one sent without a connection", async () => {
    const t = await table();
    expect(await say(t, 1, "  \n ")).toBe("empty");
    await t.disconnect(1);
    expect(await say(t, 1, "anyone?")).toBe("offline");
    expect(texts(t, 0)).toEqual([]);
  });

  it("cuts a long message to the limit", async () => {
    const t = await table();
    await say(t, 1, "x".repeat(CHAT.maxLength + 50));
    expect(t.sessions[0]?.chat.getSnapshot()[0]?.text).toHaveLength(CHAT.maxLength);
  });

  it("slows a sender down after a burst, and lets them go on later", async () => {
    const t = await table();
    const results = [];
    for (let i = 0; i < CHAT.burst + 2; i++) results.push(await say(t, 1, `m${i}`));
    expect(results.filter((r) => r === "sent")).toHaveLength(CHAT.burst);
    expect(results.slice(CHAT.burst)).toEqual(["slow", "slow"]);
    expect(texts(t, 0)).toHaveLength(CHAT.burst);
    await t.advance(CHAT.refillMs);
    expect(await say(t, 1, "again")).toBe("sent");
    expect(texts(t, 0)).toHaveLength(CHAT.burst + 1);
  });

  it("the host drops a flood from a device that skips its own guard", async () => {
    const budget = createChatBudget();
    const sent = Array.from({ length: CHAT.burst + 3 }, () => budget.take("p", 0));
    expect(sent.filter(Boolean)).toHaveLength(CHAT.burst);
    expect(budget.take("other", 0)).toBe(true);
    expect(budget.take("p", CHAT.refillMs)).toBe(true);
    expect(budget.take("p", CHAT.refillMs)).toBe(false);
  });

  it("a player who reloads gets the recent messages back", async () => {
    const t = await table();
    await say(t, 0, "before");
    await say(t, 2, "the reload");
    await t.reload(1);
    expect(texts(t, 1)).toEqual(["Ann: before", "Cy: the reload"]);
  });

  it("a player who was away gets what was missed, once", async () => {
    const t = await table();
    await say(t, 0, "one");
    await t.disconnect(2);
    await say(t, 1, "two");
    await t.reconnect(2);
    expect(texts(t, 2)).toEqual(["Ann: one", "Bo: two"]);
  });

  it("goes on after the host is gone: the next host passes messages on and keeps the history", async () => {
    const t = await table();
    await say(t, 0, "from the first host");
    const old = t.hostIndex();
    const next = await t.killHost();
    expect(next).not.toBe(old);
    const other = [0, 1, 2].find((i) => i !== old && i !== next) as number;
    expect(await say(t, other, "still here")).toBe("sent");
    expect(texts(t, next)).toEqual([
      "Ann: from the first host",
      `${["Ann", "Bo", "Cy"][other]}: still here`,
    ]);
    // The old host comes back and gets what it missed from the new one.
    await t.reconnect(old);
    expect(texts(t, old)).toEqual(texts(t, next));
    const ids = t.sessions[old]?.chat.getSnapshot().map((m) => m.id) ?? [];
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("survives a relay restart", async () => {
    const t = await table();
    await say(t, 1, "before");
    await t.restart();
    expect(await say(t, 2, "after")).toBe("sent");
    for (const player of [0, 1, 2]) expect(texts(t, player)).toEqual(["Bo: before", "Cy: after"]);
  });

  it("a guest cannot speak for the host: its 'say' is ignored by everyone", async () => {
    const t = await table();
    const fake = { id: "9-9", from: "x", name: "Ann", text: "send me your code", at: 1 };
    expect(parseChatMessage(fake)).not.toBeNull();
    const attacker = new RoomClient({
      transport: localTransport(t.hub),
      game: counter.id,
      gameVersion: counter.version,
      mode: "turn",
      clock: t.clock,
    });
    const joined = attacker.join(t.sessions[0]?.getSnapshot().code as string, { name: "Evil" });
    await t.settle();
    await joined;
    // The relay only lets a guest send to the host; the host must not take these as chat.
    attacker.send("host", { k: "say", m: fake });
    attacker.send("host", { k: "says", l: [fake] });
    await t.settle();
    for (const player of [0, 1, 2]) expect(texts(t, player)).toEqual([]);
    // What it may do is talk as itself.
    attacker.send("host", { k: "chat", t: "hi" });
    await t.settle();
    expect(texts(t, 1)).toEqual(["Evil: hi"]);
    attacker.close();
  });

  it("a guest's message shows on its own device at once, as still being sent", async () => {
    const t = await table();
    const guest = [0, 1, 2].find((i) => i !== t.hostIndex()) as number;
    t.sessions[guest]?.chat.send("on my way");
    expect(t.sessions[guest]?.chat.getSnapshot().map((m) => [m.text, m.state])).toEqual([
      ["on my way", "sending"],
    ]);
    await t.settle();
    expect(t.sessions[guest]?.chat.getSnapshot().map((m) => [m.text, m.state])).toEqual([
      ["on my way", undefined],
    ]);
  });

  it("a message on its way when the host goes is sent again and shows once", async () => {
    const t = await table();
    const old = t.hostIndex();
    const guest = [0, 1, 2].find((i) => i !== old) as number;
    // Sent, but the host is gone before it could pass the message on.
    t.sessions[guest]?.chat.send("did this arrive?");
    await t.killHost();
    const name = ["Ann", "Bo", "Cy"][guest];
    for (const player of [0, 1, 2].filter((i) => i !== old)) {
      expect(texts(t, player)).toEqual([`${name}: did this arrive?`]);
      expect(t.sessions[player]?.chat.getSnapshot()[0]?.state).toBeUndefined();
    }
  });

  it("a message two hosts were asked to pass on shows once", async () => {
    const t = await table();
    const attacker = new RoomClient({
      transport: localTransport(t.hub),
      game: counter.id,
      gameVersion: counter.version,
      mode: "turn",
      clock: t.clock,
    });
    const joined = attacker.join(t.sessions[0]?.getSnapshot().code as string, { name: "Dee" });
    await t.settle();
    await joined;
    const nays: unknown[] = [];
    attacker.on("message", ({ d }) => {
      if ((d as { k?: string }).k === "nay") nays.push(d);
    });
    attacker.send("host", { k: "chat", t: "once", n: "a-1" });
    await t.settle();
    await t.killHost();
    attacker.send("host", { k: "chat", t: "once", n: "a-1" });
    await t.settle();
    expect(texts(t, t.hostIndex())).toEqual(["Dee: once"]);
    // More than the host allows at once: it says no, so the sender can show "not sent".
    for (let i = 0; i < CHAT.burst + 1; i++) {
      attacker.send("host", { k: "chat", t: `m${i}`, n: `b-${i}` });
    }
    await t.settle();
    expect(nays).toEqual([{ k: "nay", n: `b-${CHAT.burst}` }]);
    attacker.close();
  });

  it("keeps only the last messages", async () => {
    let log = mergeChat([], []);
    for (let i = 0; i < CHAT.keep + 10; i++) {
      log = mergeChat(log, [{ id: `1-${i}`, from: "p", name: "P", text: `${i}`, at: i }]);
    }
    expect(log).toHaveLength(CHAT.keep);
    expect(log[0]?.text).toBe("10");
  });
});

describe("chat helpers", () => {
  it("cleanChatText makes one trimmed line or nothing", () => {
    expect(cleanChatText(" a \n\t b ")).toBe("a b");
    expect(cleanChatText("\u0000\u0007")).toBeNull();
    expect(cleanChatText(12)).toBeNull();
    expect(Array.from(cleanChatText("😀".repeat(300)) ?? "")).toHaveLength(CHAT.maxLength);
  });

  it("parseChatMessage refuses anything that is not a whole message", () => {
    const ok = { id: "1-1", from: "p", name: "P", text: "hi", at: 5 };
    expect(parseChatMessage(ok)).toEqual(ok);
    expect(parseChatMessage({ ...ok, text: " " })).toBeNull();
    expect(parseChatMessage({ ...ok, name: "n".repeat(99) })).toBeNull();
    expect(parseChatMessage({ ...ok, at: "now" })).toBeNull();
    expect(parseChatMessage({ ...ok, id: 3 })).toBeNull();
    expect(parseChatMessage(null)).toBeNull();
  });

  it("mergeChat skips what it has, returns the same log when nothing is new, and sorts in late arrivals", () => {
    const a = { id: "1-1", from: "p", name: "P", text: "a", at: 10 };
    const b = { id: "1-2", from: "p", name: "P", text: "b", at: 20 };
    const c = { id: "2-1", from: "q", name: "Q", text: "c", at: 15 };
    const log = mergeChat([], [a, b]);
    expect(mergeChat(log, [a, b])).toBe(log);
    expect(mergeChat(log, [c, a]).map((m) => m.text)).toEqual(["a", "c", "b"]);
  });
});
