import type { ChatChannel, ChatMessage, SessionPlayer } from "@games/game";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, test } from "vitest";
import { Chat } from "./Chat";
import { ChatSlot, HideChatScope, useHideChat } from "./hide-chat";

// No DOM library is installed, so these render to markup: effects do not run. What they check is
// the structure the shell depends on (the chat is always rendered, in one wrapper, and `hidden`
// is the only thing that changes) and the style of the closed button.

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
