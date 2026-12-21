// @vitest-environment jsdom
import type { ChatChannel, ChatMessage, ChatSendResult, SessionPlayer } from "@games/game";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { Chat } from "./Chat";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const players = [
  { id: "ann", name: "Ann" },
  { id: "bo", name: "Bo" },
] as SessionPlayer[];

/** A channel whose send result the test picks; a sent message lands in the log. */
function makeChannel(result: ChatSendResult = "sent") {
  let messages: ChatMessage[] = [];
  const listeners = new Set<() => void>();
  const channel: ChatChannel = {
    send: (text) => {
      if (result !== "sent") return result;
      messages = [
        ...messages,
        { id: `${messages.length + 1}-1`, from: "bo", name: "Bo", text, at: 100 },
      ];
      for (const fn of listeners) fn();
      return "sent";
    },
    getSnapshot: () => messages,
    subscribe: (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };
  return channel;
}

let host: HTMLElement;
let root: Root;

beforeEach(() => {
  vi.useFakeTimers();
  localStorage.clear();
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
  vi.restoreAllMocks();
});

const mount = (channel: ChatChannel, autoClose: boolean | undefined, peek = true) =>
  act(() =>
    root.render(
      <Chat
        chat={channel}
        players={players}
        me="bo"
        now={() => 0}
        peek={peek}
        autoClose={autoClose}
        gameId="g"
      />,
    ),
  );
const fab = () => host.querySelector<HTMLButtonElement>("button.chat-fab");
const bubble = () => host.querySelector<HTMLButtonElement>("button.chat-peek");
const box = () => host.querySelector<HTMLInputElement>(".chat-autoclose input");
const field = () => host.querySelector<HTMLInputElement>(".chat-send input");
const open = () => act(() => fab()?.click());

function type(text: string) {
  const input = field();
  if (!input) throw new Error("no field");
  const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
  act(() => {
    set?.call(input, text);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}
const send = () =>
  act(() => {
    host
      .querySelector("form.chat-send")
      ?.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
  });

test("without the option there is no checkbox and sending keeps the chat open", () => {
  mount(makeChannel(), undefined);
  open();
  expect(box()).toBeNull();
  type("hi");
  send();
  expect(host.querySelector("dialog.chat")).not.toBeNull();
  expect(bubble()).toBeNull();
  expect(field()?.value).toBe("");
});

test("with the option the checkbox is on; a send closes the chat and peeks my message", () => {
  mount(makeChannel(), true);
  open();
  expect(box()?.checked).toBe(true);
  type("  gold east ");
  send();
  expect(host.querySelector("dialog.chat")).toBeNull();
  expect(bubble()?.textContent).toContain("Bo");
  expect(bubble()?.textContent).toContain("gold east");
});

test("the input is blurred when the chat closes by sending", () => {
  mount(makeChannel(), true);
  open();
  const input = field();
  const blur = vi.spyOn(input as HTMLInputElement, "blur");
  type("x");
  send();
  expect(blur).toHaveBeenCalled();
});

test("unchecked: the chat stays open and my message does not peek", () => {
  mount(makeChannel(), true);
  open();
  act(() => box()?.click());
  expect(box()?.checked).toBe(false);
  type("stay");
  send();
  expect(host.querySelector("dialog.chat")).not.toBeNull();
  expect(bubble()).toBeNull();
  act(() => host.querySelector<HTMLButtonElement>("button.chat-x")?.click());
  expect(bubble()).toBeNull();
});

test("a game default of false starts unchecked", () => {
  mount(makeChannel(), false);
  open();
  expect(box()?.checked).toBe(false);
});

test("closing by sending without chatPeek shows no bubble", () => {
  mount(makeChannel(), true, false);
  open();
  type("quiet");
  send();
  expect(host.querySelector("dialog.chat")).toBeNull();
  expect(bubble()).toBeNull();
});

test("a failed send keeps the chat open and the draft", () => {
  mount(makeChannel("offline"), true);
  open();
  type("keep me");
  send();
  expect(host.querySelector("dialog.chat")).not.toBeNull();
  expect(field()?.value).toBe("keep me");
  expect(bubble()).toBeNull();
});

test("the choice survives a remount", () => {
  const channel = makeChannel();
  mount(channel, true);
  open();
  act(() => box()?.click());
  act(() => root.unmount());
  root = createRoot(host);
  mount(channel, true);
  open();
  expect(box()?.checked).toBe(false);
});

test("a throwing localStorage breaks nothing", () => {
  vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
    throw new Error("blocked");
  });
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new Error("blocked");
  });
  mount(makeChannel(), true);
  open();
  expect(box()?.checked).toBe(true);
  act(() => box()?.click());
  expect(box()?.checked).toBe(false);
  type("ok");
  send();
  expect(host.querySelector("dialog.chat")).not.toBeNull();
});
