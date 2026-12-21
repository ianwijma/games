// @vitest-environment jsdom
import type { ChatChannel, ChatMessage, SessionPlayer } from "@games/game";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { Chat } from "./Chat";
import { HideChatScope, useHideChat } from "./hide-chat";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const players = [
  { id: "ann", name: "Ann" },
  { id: "bo", name: "Bo" },
] as SessionPlayer[];

/** A channel the test pushes messages into. */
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
  const push = (from: string, text: string, at = 100) => {
    const id = `${messages.length + 1}-1`;
    const name = from === "ann" ? "Ann" : "Bo";
    act(() => {
      messages = [...messages, { id, from, name, text, at }];
      for (const fn of listeners) fn();
    });
  };
  return { channel, push };
}

function Board({ hidden }: { hidden: boolean }) {
  useHideChat(hidden);
  return <p>board</p>;
}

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

const mount = (channel: ChatChannel, peek: boolean | undefined) =>
  act(() =>
    root.render(<Chat chat={channel} players={players} me="bo" now={() => 0} peek={peek} />),
  );
const bubble = () => host.querySelector<HTMLButtonElement>("button.chat-peek");
const fab = () => host.querySelector<HTMLButtonElement>("button.chat-fab");

test("shows another player's message with the option on", () => {
  const { channel, push } = makeChannel();
  mount(channel, true);
  expect(bubble()).toBeNull();
  push("ann", "gold at the east wall");
  expect(bubble()?.textContent).toContain("Ann");
  expect(bubble()?.textContent).toContain("gold at the east wall");
  expect(bubble()?.getAttribute("aria-label")).toBe(
    "New message from Ann: gold at the east wall, open chat",
  );
});

test("with the option off nothing is rendered and nothing shows", () => {
  const { channel, push } = makeChannel();
  mount(channel, undefined);
  push("ann", "hi");
  expect(bubble()).toBeNull();
  expect(host.querySelector(".chat-peek-slot")).toBeNull();
});

test("my own messages do not peek", () => {
  const { channel, push } = makeChannel();
  mount(channel, true);
  push("bo", "mine");
  expect(bubble()).toBeNull();
});

test("history that was there on mount does not peek", () => {
  const { channel, push } = makeChannel();
  push("ann", "old");
  mount(channel, true);
  expect(bubble()).toBeNull();
});

test("a tap opens the chat and removes the bubble", () => {
  const { channel, push } = makeChannel();
  mount(channel, true);
  push("ann", "hello");
  act(() => bubble()?.click());
  expect(host.querySelector("dialog.chat")).not.toBeNull();
  expect(bubble()).toBeNull();
});

test("no peek while the chat is open", () => {
  const { channel, push } = makeChannel();
  mount(channel, true);
  act(() => fab()?.click());
  push("ann", "while open");
  expect(host.querySelector("dialog.chat")).not.toBeNull();
  expect(bubble()).toBeNull();
  // Closing it again shows no stale bubble either.
  act(() => host.querySelector<HTMLButtonElement>("button.chat-x")?.click());
  expect(bubble()).toBeNull();
});

test("no peek while the board hides the chat, and a shown one goes when it hides", () => {
  const { channel, push } = makeChannel();
  const render = (hidden: boolean) =>
    act(() =>
      root.render(
        <HideChatScope
          board={<Board hidden={hidden} />}
          chat={<Chat chat={channel} players={players} me="bo" now={() => 0} peek />}
        />,
      ),
    );
  render(true);
  push("ann", "hidden one");
  expect(bubble()).toBeNull();
  render(false);
  expect(bubble()).toBeNull();
  push("ann", "visible one");
  expect(bubble()).not.toBeNull();
  render(true);
  expect(bubble()).toBeNull();
  render(false);
  expect(bubble()).toBeNull();
});

test("the unread count still works", () => {
  const { channel, push } = makeChannel();
  mount(channel, true);
  push("ann", "one");
  push("ann", "two");
  expect(fab()?.getAttribute("aria-label")).toBe("Chat, 2 unread");
  act(() => bubble()?.click());
  act(() => host.querySelector<HTMLButtonElement>("button.chat-x")?.click());
  expect(fab()?.getAttribute("aria-label")).toBe("Chat");
});

test("it goes after about four seconds; a newer message replaces it and restarts the time", () => {
  const { channel, push } = makeChannel();
  mount(channel, true);
  push("ann", "first");
  act(() => vi.advanceTimersByTime(3000));
  expect(bubble()?.textContent).toContain("first");
  push("ann", "second");
  expect(bubble()?.textContent).toContain("second");
  expect(bubble()?.textContent).not.toContain("first");
  act(() => vi.advanceTimersByTime(3000));
  expect(bubble()).not.toBeNull();
  act(() => vi.advanceTimersByTime(1000));
  expect(bubble()).toBeNull();
});
