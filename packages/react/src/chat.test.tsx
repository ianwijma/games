import type { ChatChannel, ChatMessage, SessionPlayer } from "@games/game";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, test } from "vitest";
import { Chat } from "./Chat";
import { lastPassedOn, sendNote, unreadCount, unreadLabel } from "./chat-helpers";

const message = (id: string, from: string, at: number): ChatMessage => ({
  id,
  from,
  name: from.toUpperCase(),
  text: `text ${id}`,
  at,
});
const log = [message("1-1", "ann", 10), message("1-2", "bo", 20), message("1-3", "ann", 30)];

test("unread: counts other players' messages after the last one seen", () => {
  expect(unreadCount(log, null, "bo")).toBe(2);
  expect(unreadCount(log, "1-1", "bo")).toBe(1);
  expect(unreadCount(log, "1-3", "bo")).toBe(0);
  expect(unreadCount([], null, "bo")).toBe(0);
});

test("unread: your own messages never count", () => {
  expect(unreadCount(log, null, "ann")).toBe(1);
  expect(unreadCount(log, "1-2", "ann")).toBe(0);
});

test("unread: history from before you entered the room does not count", () => {
  expect(unreadCount(log, null, "cy", 25)).toBe(1);
  expect(unreadCount(log, null, "cy", 31)).toBe(0);
});

test("unread: a seen message that is no longer kept means everything kept is new", () => {
  expect(unreadCount(log, "0-9", "cy")).toBe(3);
});

test("a message of my own that is still being sent is not the last one read", () => {
  const mine: ChatMessage = { ...message("~x-1", "bo", 40), state: "sending" };
  expect(lastPassedOn([...log, mine])).toBe("1-3");
  expect(lastPassedOn([mine])).toBeNull();
  // Reading up to it, then seeing it replaced by the host's copy, leaves nothing unread.
  expect(unreadCount([...log, message("2-1", "bo", 40)], lastPassedOn([...log, mine]), "bo")).toBe(
    0,
  );
});

test("unread label stays two characters wide", () => {
  expect(unreadLabel(3)).toBe("3");
  expect(unreadLabel(9)).toBe("9");
  expect(unreadLabel(10)).toBe("9+");
});

test("a message that was not sent says why; one that was says nothing", () => {
  expect(sendNote("sent")).toBeNull();
  expect(sendNote("empty")).toBeNull();
  expect(sendNote("offline")).toMatch(/not connected/i);
  expect(sendNote("slow")).toMatch(/slow down/i);
});

const channel = (messages: ChatMessage[]): ChatChannel => ({
  send: () => "sent",
  getSnapshot: () => messages,
  subscribe: () => () => {},
});
const players = [{ id: "ann", name: "Ann" }] as SessionPlayer[];

test("closed, the chat is one button that says how many messages are unread", () => {
  const html = renderToStaticMarkup(
    <Chat chat={channel(log)} players={players} me="bo" now={() => 0} />,
  );
  expect(html).toContain('aria-label="Chat, 2 unread"');
  expect(html).toContain('class="chat-badge">2<');
  expect(html).not.toContain("chat-log");
});

test("closed with nothing unread, the button has no number", () => {
  const html = renderToStaticMarkup(
    <Chat chat={channel([])} players={players} me="bo" now={() => 0} />,
  );
  expect(html).toContain('aria-label="Chat"');
  expect(html).not.toContain("chat-badge");
});
