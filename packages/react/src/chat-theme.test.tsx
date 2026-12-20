// @vitest-environment jsdom
/// <reference types="node" />
import { readFileSync } from "node:fs";
import type { ChatChannel, ChatMessage, SessionPlayer } from "@games/game";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, test } from "vitest";
import { Chat, themeStyle } from "./Chat";
import type { ChatTheme } from "./types";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const message: ChatMessage = { id: "1-1", from: "ann", name: "Ann", text: "hi", at: 10 };
const messages = [message];
const channel: ChatChannel = {
  send: () => "sent",
  getSnapshot: () => messages,
  subscribe: () => () => {},
};
const players = [{ id: "ann", name: "Ann" }] as SessionPlayer[];

let host: HTMLElement;
let root: Root;

beforeEach(() => {
  // A narrow screen: the chat opens as a sheet.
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
  Reflect.deleteProperty(window, "visualViewport");
});

const mount = (theme?: ChatTheme) =>
  act(() =>
    root.render(<Chat chat={channel} players={players} me="bo" now={() => 0} theme={theme} />),
  );
const open = () => act(() => host.querySelector<HTMLButtonElement>("button.chat-fab")?.click());
const panel = () => host.querySelector<HTMLElement>("dialog.chat") as HTMLElement;

/** A visual viewport that tests resize and scroll by hand. */
function mockViewport(height: number, offsetTop = 0) {
  const target = new EventTarget();
  const viewport = Object.assign(target, { height, offsetTop });
  Object.defineProperty(window, "visualViewport", { value: viewport, configurable: true });
  return {
    viewport,
    set(next: { height: number; offsetTop?: number }, type = "resize") {
      viewport.height = next.height;
      viewport.offsetTop = next.offsetTop ?? 0;
      act(() => {
        target.dispatchEvent(new Event(type));
      });
    },
  };
}

/** jsdom has no layout: the probe that finds the bottom of the fixed box reports `px` as its top. */
const realRect = HTMLElement.prototype.getBoundingClientRect;
afterEach(() => {
  HTMLElement.prototype.getBoundingClientRect = realRect;
});
const layoutHeight = (px: number) => {
  HTMLElement.prototype.getBoundingClientRect = function (this: HTMLElement) {
    if (this.classList.contains("chat-probe")) return new DOMRect(0, px, 0, 0);
    return realRect.call(this);
  };
};

test("no theme: no inline style on the closed button or the open panel", () => {
  mount();
  expect(host.querySelector("button.chat-fab")?.hasAttribute("style")).toBe(false);
  open();
  expect(panel().hasAttribute("style")).toBe(false);
  expect(themeStyle(undefined)).toBeUndefined();
  expect(themeStyle({})).toBeUndefined();
});

test("a theme becomes custom properties on the panel and on the closed button", () => {
  const theme: ChatTheme = { panel: "#111", text: "#eee", inputText: "#fff", button: "#222" };
  mount(theme);
  expect(
    host.querySelector<HTMLElement>("button.chat-fab")?.style.getPropertyValue("--chat-button"),
  ).toBe("#222");
  open();
  const style = panel().style;
  expect(style.getPropertyValue("--chat-panel")).toBe("#111");
  expect(style.getPropertyValue("--chat-text")).toBe("#eee");
  expect(style.getPropertyValue("--chat-input-text")).toBe("#fff");
  // What is left out stays unset, so the cream fallback applies.
  expect(style.getPropertyValue("--chat-border")).toBe("");
});

test("the panel's lip follows the skin's border colour, not the sand edge of the paper", () => {
  // jsdom does not apply the stylesheet, so read the rule: a themed chat has no light edge.
  const css = readFileSync("src/table.css", "utf8"); // vitest runs in the package folder
  const rule = css.match(/\.chat\.paper \{[^}]*\}/)?.[0] ?? "";
  expect(rule).toMatch(/box-shadow:\s*0 2px 0 var\(--chat-border, var\(--paper-edge\)\)/);
});

test("keyboard up: the panel sits on top of the keyboard and is capped to what is visible", () => {
  layoutHeight(800);
  const vv = mockViewport(800);
  mount();
  open();
  expect(panel().style.bottom).toBe("");
  expect(panel().style.maxHeight).toBe("");

  vv.set({ height: 450 });
  expect(panel().style.top).toBe("auto");
  expect(panel().style.bottom).toBe("358px");
  expect(panel().style.maxHeight).toBe("434px");
  expect(panel().style.getPropertyValue("--chat-kb")).toBe("350px");

  // The page panned up by the keyboard: its top edge moved, the keyboard top did too.
  vv.set({ height: 450, offsetTop: 100 }, "scroll");
  expect(panel().style.bottom).toBe("258px");

  // Keyboard gone: the stylesheet places the panel again.
  vv.set({ height: 800 });
  expect(panel().style.bottom).toBe("");
  expect(panel().style.top).toBe("");
  expect(panel().style.maxHeight).toBe("");
});

test("a browser that shrinks the layout viewport itself gets no extra lift", () => {
  layoutHeight(450);
  const vv = mockViewport(450);
  mount();
  open();
  vv.set({ height: 450 });
  expect(panel().style.bottom).toBe("");
});

test("without visualViewport the open chat still renders", () => {
  mount();
  open();
  expect(panel()).not.toBeNull();
  expect(panel().style.bottom).toBe("");
});

test("closing the chat or unmounting removes the viewport listeners", () => {
  layoutHeight(800);
  const vv = mockViewport(800);
  const removed: string[] = [];
  const remove = vv.viewport.removeEventListener.bind(vv.viewport);
  vv.viewport.removeEventListener = ((type: string, ...rest: [never]) => {
    removed.push(type);
    return remove(type, ...rest);
  }) as typeof remove;
  mount();
  open();
  act(() => root.unmount());
  expect(removed.sort()).toEqual(["resize", "scroll"]);
  root = createRoot(host);
});
