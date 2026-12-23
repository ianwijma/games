// @vitest-environment jsdom
import type { ChatChannel, ChatMessage, SessionPlayer } from "@games/game";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { Chat } from "./Chat";
import { HideChatScope, useHideChat } from "./hide-chat";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const players = [{ id: "bo", name: "Bo" }] as SessionPlayer[];

function makeChannel() {
  let messages: ChatMessage[] = [];
  const sent: string[] = [];
  const listeners = new Set<() => void>();
  const channel: ChatChannel = {
    send: (text) => {
      sent.push(text);
      messages = [...messages, { id: `${sent.length}-1`, from: "bo", name: "Bo", text, at: 100 }];
      for (const fn of listeners) fn();
      return "sent";
    },
    getSnapshot: () => messages,
    subscribe: (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };
  return { channel, sent };
}

let host: HTMLElement;
let root: Root;

beforeEach(() => {
  localStorage.clear();
  window.matchMedia = ((query: string) => ({
    matches: query === "(pointer: fine)",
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
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

const chat = (channel: ChatChannel, more: { enterKey?: boolean; autoClose?: boolean } = {}) => (
  <Chat
    chat={channel}
    players={players}
    me="bo"
    now={() => 0}
    enterKey={more.enterKey ?? true}
    autoClose={more.autoClose}
    gameId="g"
  />
);
const mount = (node: React.ReactNode) => act(() => root.render(node));
const field = () => host.querySelector<HTMLInputElement>(".chat-send input");
const fab = () => host.querySelector<HTMLButtonElement>("button.chat-fab");

/** A key on whatever has the focus; returns the event. */
function press(key: string, init: KeyboardEventInit = {}) {
  const event = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...init });
  act(() => void (document.activeElement ?? document.body).dispatchEvent(event));
  return event;
}

const type = (text: string) =>
  act(() => {
    const input = field() as HTMLInputElement;
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
    set?.call(input, text);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
const submit = () =>
  act(
    () =>
      void host
        .querySelector("form")
        ?.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })),
  );

test("Enter opens the chat with the field focused, and is used up", () => {
  const { channel, sent } = makeChannel();
  mount(chat(channel));
  const event = press("Enter");
  expect(event.defaultPrevented).toBe(true);
  expect(document.activeElement).toBe(field());
  expect(field()?.value).toBe("");
  expect(sent).toEqual([]);
});

test("off unless asked for", () => {
  mount(chat(makeChannel().channel, { enterKey: false }));
  expect(press("Enter").defaultPrevented).toBe(false);
  expect(field()).toBeNull();
});

test.each([
  ["shift", { shiftKey: true }],
  ["ctrl", { ctrlKey: true }],
  ["alt", { altKey: true }],
  ["meta", { metaKey: true }],
  ["a repeat", { repeat: true }],
])("Enter with %s does nothing", (_, init) => {
  mount(chat(makeChannel().channel));
  press("Enter", init);
  expect(field()).toBeNull();
});

test("a focused control, a field or a dialog keeps Enter", () => {
  mount(chat(makeChannel().channel));
  for (const html of ["<button>b</button>", "<input>", '<a href="#x">a</a>']) {
    const box = document.createElement("div");
    box.innerHTML = html;
    document.body.append(box);
    (box.firstElementChild as HTMLElement).focus();
    expect(press("Enter").defaultPrevented).toBe(false);
    expect(field()).toBeNull();
    box.remove();
  }
  const dialog = document.createElement("dialog");
  dialog.open = true;
  document.body.append(dialog);
  press("Enter");
  expect(field()).toBeNull();
});

/** A button outside the chat, focused after a press of the pointer or of a key. */
function focusedButton(by: "pointerdown" | "keydown") {
  const button = document.createElement("button");
  document.body.append(button);
  act(() => {
    button.dispatchEvent(new KeyboardEvent(by, { key: "Tab", bubbles: true }));
    button.focus();
  });
  return button;
}

test("a clicked button does not keep Enter, also after other keys", () => {
  mount(chat(makeChannel().channel));
  focusedButton("pointerdown");
  press("w");
  expect(press("Enter").defaultPrevented).toBe(true);
  expect(document.activeElement).toBe(field());
});

test("a button walked to with the keyboard keeps Enter, also one clicked before", () => {
  mount(chat(makeChannel().channel));
  const button = focusedButton("pointerdown");
  act(() => button.blur());
  press("Tab");
  act(() => button.focus());
  expect(press("Enter").defaultPrevented).toBe(false);
  expect(field()).toBeNull();
});

test("a clicked button keeps Enter in a game that does not ask for it", () => {
  mount(chat(makeChannel().channel, { enterKey: false }));
  focusedButton("pointerdown");
  expect(press("Enter").defaultPrevented).toBe(false);
  expect(field()).toBeNull();
});

test("a button clicked while the chat was hidden does not keep Enter once it is back", () => {
  const { channel } = makeChannel();
  const screen = (hiding: boolean) => (
    <HideChatScope board={hiding ? <HidingBoard /> : null} chat={chat(channel)} />
  );
  mount(screen(true));
  focusedButton("pointerdown");
  mount(screen(false));
  press("Enter");
  expect(document.activeElement).toBe(field());
});

test("after sending and after Escape the keyboard is the page's again", () => {
  const { channel, sent } = makeChannel();
  mount(chat(channel, { autoClose: true }));
  press("Enter");
  type("hi");
  submit();
  expect(sent).toEqual(["hi"]);
  expect(field()).toBeNull();
  expect(document.activeElement).toBe(document.body);
  press("Enter");
  press("Escape");
  expect(field()).toBeNull();
  expect(document.activeElement).toBe(document.body);
});

test("a chat that stays open lets go of the field after sending, and Enter takes it back", () => {
  const { channel } = makeChannel();
  mount(chat(channel, { autoClose: false }));
  press("Enter");
  type("hi");
  submit();
  expect(field()).not.toBeNull();
  expect(document.activeElement).toBe(document.body);
  press("Enter");
  expect(document.activeElement).toBe(field());
});

test("opened by hand, it gives the focus back to its button as before", () => {
  mount(chat(makeChannel().channel));
  act(() => fab()?.click());
  press("Escape");
  expect(document.activeElement).toBe(fab());
});

const HidingBoard = () => {
  useHideChat(true);
  return null;
};

test("hidden by the board, Enter does nothing", () => {
  const { channel } = makeChannel();
  mount(<HideChatScope board={<HidingBoard />} chat={chat(channel)} />);
  expect(press("Enter").defaultPrevented).toBe(false);
  expect(field()).toBeNull();
});
