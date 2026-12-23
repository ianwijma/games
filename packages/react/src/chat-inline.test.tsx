// @vitest-environment jsdom
import type { ChatChannel, ChatMessage, SessionSnapshot } from "@games/game";
import type { RealtimeBoardProps, RealtimeSession, RealtimeView } from "@games/realtime";
import { act, useEffect, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { RealtimePlay } from "./RealtimePlay";
import type { RealtimeGameModule } from "./types";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// -- a fake channel shared by the floating chat and the inline one ------------------------

function makeChannel() {
  let messages: ChatMessage[] = [];
  const listeners = new Set<() => void>();
  const channel: ChatChannel = {
    send(text) {
      messages = [...messages, { id: `m${messages.length}`, from: "me", name: "Me", text, at: 1 }];
      for (const listener of listeners) listener();
      return "sent";
    },
    getSnapshot: () => messages,
    subscribe(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
  return channel;
}

// -- a board that opens a report with the chat inline, and moves on WASD ------------------

const setControls = vi.fn();

type Props = RealtimeBoardProps<unknown, unknown, never, unknown, unknown, unknown>;

let boardChat: Props["chat"];

function Board({ chat, handle }: Props) {
  boardChat = chat;
  const [report, setReport] = useState(false);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ("wasd".includes(event.key)) handle.setControls({ key: event.key });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [handle]);
  return (
    <div>
      <button type="button" id="open-report" onClick={() => setReport((r) => !r)}>
        report
      </button>
      {report && <div id="report-slot">{chat?.inline()}</div>}
    </div>
  );
}

const game = {
  kind: "realtime",
  definition: { id: "inline-test" },
  title: "t",
  description: "d",
  Board,
  createWorker: () => new Worker("x"),
  chatLift: "112px",
  chatTheme: { panel: "#111", text: "#eee" },
} as unknown as RealtimeGameModule<unknown, unknown, never, unknown>;

function makeSession(channel: ChatChannel) {
  const handle = { setControls, detach: vi.fn(), act: vi.fn(), frame: vi.fn(), follow: vi.fn() };
  return {
    chat: channel,
    serverNow: () => 0,
    attach: () => handle,
    backToLobby: () => Promise.resolve(),
    kept: { get: () => ({ state: "missing" }), keys: () => [] },
  } as unknown as RealtimeSession<unknown, unknown, never, unknown, unknown, unknown>;
}

const snap = {
  status: "connected",
  phase: "playing",
  me: "me",
  isOwner: true,
  config: {},
  players: [{ id: "me", name: "Me", isYou: true, connected: true }],
  view: { seat: 0 } as unknown as RealtimeView<unknown>,
} as unknown as SessionSnapshot<RealtimeView<unknown>, unknown>;

let host: HTMLElement;
let root: Root;

beforeEach(() => {
  // jsdom has no matchMedia: a narrow, touch-less screen, so the floating chat opens as a sheet.
  window.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia;
  setControls.mockClear();
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const mount = (channel: ChatChannel) =>
  act(() =>
    root.render(
      <RealtimePlay
        game={game}
        session={makeSession(channel)}
        snap={snap}
        leave={() => Promise.resolve()}
      />,
    ),
  );

const fab = () => host.querySelector<HTMLButtonElement>("button.chat-fab");
const reachable = (selector: string) =>
  [...host.querySelectorAll<HTMLElement>(selector)].filter((el) => el.closest("[hidden]") === null);
const inputs = () => reachable('input[aria-label="Message"]');
const openReport = () => act(() => host.querySelector<HTMLButtonElement>("#open-report")?.click());

function type(field: HTMLInputElement, text: string) {
  act(() => {
    // React tracks the value: set it through the native setter, then fire the event it listens to.
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
    set?.call(field, text);
    field.dispatchEvent(new Event("input", { bubbles: true }));
  });
}
const send = (field: HTMLInputElement) =>
  act(() => {
    field.form?.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
  });

test("in play the floating chat sits above the inventory button and opens a sheet", () => {
  mount(makeChannel());
  expect(fab()?.style.top).toBe("auto");
  expect(fab()?.getAttribute("style")).toContain(
    "bottom: calc(112px + env(safe-area-inset-bottom, 0px))",
  );
  expect(inputs()).toHaveLength(0);
  act(() => fab()?.click());
  expect(host.querySelector("dialog.chat.sheet")).not.toBeNull();
  expect(inputs()).toHaveLength(1);
});

test("with chat.inline() mounted the floating chat is gone and only one input exists", () => {
  mount(makeChannel());
  expect(reachable("button.chat-fab")).toHaveLength(1);
  openReport();
  expect(reachable("button.chat-fab")).toHaveLength(0);
  expect(reachable("dialog.chat")).toHaveLength(0);
  expect(inputs()).toHaveLength(1);
  expect(host.querySelector("#report-slot section.chat.inline")).not.toBeNull();
  // No button, no close, no sheet in the inline one.
  expect(host.querySelector("#report-slot .chat-x")).toBeNull();
  // The game's theme reaches it.
  expect(
    host.querySelector<HTMLElement>("#report-slot section")?.style.getPropertyValue("--chat-panel"),
  ).toBe("#111");

  // Closing the report brings the floating chat back.
  openReport();
  expect(reachable("button.chat-fab")).toHaveLength(1);
  expect(inputs()).toHaveLength(0);
});

test("a message sent in the day shows in the report and the other way round", () => {
  mount(makeChannel());
  act(() => fab()?.click());
  const floating = inputs()[0] as HTMLInputElement;
  type(floating, "from the day");
  send(floating);
  expect(host.textContent).toContain("from the day");

  // The report: the same transcript, one copy of the message, and a new message from there.
  openReport();
  expect(host.querySelectorAll("#report-slot .chat-msg")).toHaveLength(1);
  expect(host.querySelector("#report-slot .chat-msg")?.textContent).toContain("from the day");
  const inline = inputs()[0] as HTMLInputElement;
  type(inline, "from the report");
  send(inline);
  expect(host.querySelectorAll("#report-slot .chat-msg")).toHaveLength(2);

  // Back in the day, the floating chat has both, once each.
  openReport();
  const log = host.querySelector('dialog.chat [role="log"]');
  expect(log?.querySelectorAll(".chat-msg")).toHaveLength(2);
  expect(log?.textContent).toContain("from the report");
});

test("the board can read the room's messages", () => {
  const channel = makeChannel();
  mount(channel);
  const messages = boardChat?.messages;
  expect(messages?.getSnapshot()).toEqual([]);
  const heard = vi.fn();
  const stop = messages?.subscribe(heard);
  act(() => void channel.send("hello"));
  expect(heard).toHaveBeenCalledTimes(1);
  expect(messages?.getSnapshot().map((m) => m.text)).toEqual(["hello"]);
  stop?.();
});

test("typing wasd in the composer sends no controls", () => {
  mount(makeChannel());
  // The board does listen: a key outside the chat reaches it.
  act(() => {
    document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "w", bubbles: true }));
  });
  expect(setControls).toHaveBeenCalledTimes(1);
  setControls.mockClear();

  const keys = (field: Element) =>
    act(() => {
      for (const key of "wasd") {
        for (const type of ["keydown", "keyup"]) {
          field.dispatchEvent(new KeyboardEvent(type, { key, bubbles: true }));
        }
      }
    });

  // In the floating chat, and in the report's.
  act(() => fab()?.click());
  keys(inputs()[0] as HTMLInputElement);
  act(() => host.querySelector<HTMLButtonElement>(".chat-x")?.click());
  openReport();
  keys(inputs()[0] as HTMLInputElement);
  expect(setControls).not.toHaveBeenCalled();
});
