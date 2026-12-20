// @vitest-environment jsdom
import type { ChatChannel, ChatMessage, SessionPlayer } from "@games/game";
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, expect, test } from "vitest";
import { Chat } from "./Chat";
import { ChatSlot, HideChatScope, useHideChat } from "./hide-chat";

// The first tests render to markup: effects do not run. They check the structure the shell depends
// on (the chat is always rendered, in one wrapper, and `hidden` is the only thing that changes) and
// the style of the closed button. The tests after them mount into a real (jsdom) DOM.

const message: ChatMessage = { id: "1-1", from: "ann", name: "Ann", text: "hi", at: 10 };
const channel = (messages: ChatMessage[]): ChatChannel => ({
  send: () => "sent",
  getSnapshot: () => messages,
  subscribe: () => () => {},
});
const players = [{ id: "ann", name: "Ann" }] as SessionPlayer[];
const chat = (lift?: string) => (
  <Chat chat={channel([message])} players={players} me="bo" now={() => 0} lift={lift} />
);

function Hiding({ hidden }: { hidden: boolean }) {
  useHideChat(hidden);
  return <p>board</p>;
}

test("chatLift: the closed button is at the bottom right, above the bottom inset", () => {
  const html = renderToStaticMarkup(chat("112px"));
  expect(html).toContain("top:auto");
  expect(html).toContain("bottom:calc(112px + env(safe-area-inset-bottom, 0px))");
  expect(html).toContain('aria-label="Chat, 1 unread"');
});

test("without chatLift the button has no inline position: it stays top right", () => {
  const html = renderToStaticMarkup(chat());
  expect(html).not.toContain("style=");
  expect(html).not.toContain("top:auto");
});

test("hidden chat is still rendered: the same button, the same unread count, in a hidden wrapper", () => {
  const shown = renderToStaticMarkup(<ChatSlot hidden={false}>{chat()}</ChatSlot>);
  const hidden = renderToStaticMarkup(<ChatSlot hidden={true}>{chat()}</ChatSlot>);
  expect(shown).not.toContain('hidden=""');
  expect(hidden).toBe(`<div hidden="">${shown.slice("<div>".length)}`);
  expect(hidden).toContain('aria-label="Chat, 1 unread"');
});

test("a board that never calls the hook renders the chat as today, not hidden", () => {
  const html = renderToStaticMarkup(<HideChatScope board={<p>board</p>} chat={chat()} />);
  expect(html).toContain("<p>board</p>");
  expect(html).toContain('class="chat-fab"');
  expect(html).not.toContain('hidden=""');
});

test("outside the shell's provider the hook does nothing", () => {
  expect(renderToStaticMarkup(<Hiding hidden={true} />)).toBe("<p>board</p>");
  expect(renderToStaticMarkup(<Hiding hidden={false} />)).toBe("<p>board</p>");
});

test("a board that calls the hook renders inside the provider", () => {
  const html = renderToStaticMarkup(
    <HideChatScope board={<Hiding hidden={true} />} chat={chat()} />,
  );
  expect(html).toContain("<p>board</p>");
  expect(html).toContain('class="chat-fab"');
});

// ---- Real DOM ----

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLElement;
let root: Root;

beforeEach(() => {
  // jsdom has no matchMedia: a narrow, touch-less screen, so the chat opens as a sheet.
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
});

const mount = (node: ReactNode) => act(() => root.render(node));
const fab = () => host.querySelector<HTMLButtonElement>("button.chat-fab");
const input = () => host.querySelector<HTMLInputElement>('input[aria-label="Message"]');
/** What the browser would hide: the element or an ancestor carries `hidden`. */
const isHidden = (el: Element) => el.closest("[hidden]") !== null;
/** Buttons a person could see or tab to: not under a `hidden` ancestor. */
const reachableChatButtons = () =>
  [...host.querySelectorAll("button.chat-fab")].filter((el) => !isHidden(el));

const scope = (hidden: boolean, lift?: string) => (
  <HideChatScope
    board={<Hiding hidden={hidden} />}
    chat={<Chat chat={channel([message])} players={players} me="bo" now={() => 0} lift={lift} />}
  />
);

test("DOM: useHideChat(true) leaves no chat button visible or focusable; false brings it back with the same count", () => {
  // One channel for all renders, as the shell has: the unread state lives with it.
  const shared = channel([message]);
  const tree = (hidden: boolean) => (
    <HideChatScope
      board={<Hiding hidden={hidden} />}
      chat={<Chat chat={shared} players={players} me="bo" now={() => 0} />}
    />
  );
  mount(tree(false));
  expect(reachableChatButtons()).toHaveLength(1);
  expect(fab()?.getAttribute("aria-label")).toBe("Chat, 1 unread");

  mount(tree(true));
  expect(reachableChatButtons()).toHaveLength(0);
  // Still mounted (never remounted), just under `hidden`, so no browser can focus or show it.
  expect(fab()).not.toBeNull();
  expect(isHidden(fab() as Element)).toBe(true);

  mount(tree(false));
  expect(reachableChatButtons()).toHaveLength(1);
  expect(fab()?.getAttribute("aria-label")).toBe("Chat, 1 unread");
});

test("DOM: a chat opened with a draft, hidden and shown again, still holds the draft", () => {
  const shared = channel([message]);
  const tree = (hidden: boolean) => (
    <HideChatScope
      board={<Hiding hidden={hidden} />}
      chat={<Chat chat={shared} players={players} me="bo" now={() => 0} />}
    />
  );
  mount(tree(false));
  act(() => fab()?.click());
  const field = input();
  expect(field).not.toBeNull();
  act(() => {
    // React tracks the value: set it through the native setter, then fire the event it listens to.
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
    set?.call(field, "half a thought");
    field?.dispatchEvent(new Event("input", { bubbles: true }));
  });
  expect(input()?.value).toBe("half a thought");

  mount(tree(true));
  expect(input() && isHidden(input() as Element)).toBe(true);

  mount(tree(false));
  expect(input() && isHidden(input() as Element)).toBe(false);
  expect(input()?.value).toBe("half a thought");
});

test("DOM: a board that never calls the hook renders the chat as today", () => {
  mount(
    <HideChatScope
      board={<p>board</p>}
      chat={<Chat chat={channel([message])} players={players} me="bo" now={() => 0} />}
    />,
  );
  expect(host.querySelector("[hidden]")).toBeNull();
  expect(reachableChatButtons()).toHaveLength(1);
  expect(fab()?.getAttribute("aria-label")).toBe("Chat, 1 unread");
});

test("DOM: with chatLift the closed button has top:auto and the bottom calc; without it no inline style", () => {
  mount(scope(false, "112px"));
  expect(fab()?.style.top).toBe("auto");
  expect(fab()?.getAttribute("style")).toContain(
    "bottom: calc(112px + env(safe-area-inset-bottom, 0px))",
  );

  mount(scope(false));
  expect(fab()?.style.cssText).toBe("");
});
