// @vitest-environment jsdom
import type { ChatChannel, ChatMessage, SessionPlayer } from "@games/game";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { Chat } from "./Chat";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const players = [
  { id: "ann", name: "Ann" },
  { id: "bo", name: "Bo" },
] as SessionPlayer[];

let host: HTMLElement;
let root: Root;

beforeEach(() => {
  vi.useFakeTimers();
  window.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia;
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.useRealTimers();
});

function makeChannel() {
  let messages: ChatMessage[] = [];
  const listeners = new Set<() => void>();
  const channel: ChatChannel = {
    send: () => "sent",
    getSnapshot: () => messages,
    subscribe: (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };
  const push = (message: ChatMessage) =>
    act(() => {
      messages = [...messages, message];
      for (const fn of listeners) fn();
    });
  return { channel, push };
}

const say = (id: string, text: string, note?: true): ChatMessage => ({
  id,
  from: "ann",
  name: "Ann",
  text,
  at: 100,
  ...(note && { note }),
});

test("a note is a plain muted line: no avatar and no name; a normal message keeps both", () => {
  const { channel, push } = makeChannel();
  act(() =>
    root.render(<Chat chat={channel} players={players} me="bo" now={() => 0} peek={true} />),
  );
  push(say("1-1", "gold at the east wall"));
  push(say("1-2", "Ann gave themselves 50 iron ore", true));
  // The bubble shows the note's text alone.
  const bubble = host.querySelector<HTMLButtonElement>("button.chat-peek");
  expect(bubble?.textContent).toBe("Ann gave themselves 50 iron ore");
  expect(bubble?.getAttribute("aria-label")).toBe(
    "Note: Ann gave themselves 50 iron ore, open chat",
  );
  act(() => bubble?.click());
  const lines = [...host.querySelectorAll("li.chat-msg")];
  expect(lines).toHaveLength(2);
  expect(lines[0]?.querySelector(".token")).not.toBeNull();
  expect(lines[0]?.querySelector("b")?.textContent).toBe("Ann");
  expect(lines[1]?.classList.contains("chat-note-line")).toBe(true);
  expect(lines[1]?.querySelector(".token")).toBeNull();
  expect(lines[1]?.querySelector("b")).toBeNull();
  expect(lines[1]?.textContent).toBe("Ann gave themselves 50 iron ore");
});
