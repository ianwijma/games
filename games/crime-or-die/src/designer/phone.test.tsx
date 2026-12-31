// @vitest-environment jsdom
/** The phone with made-up apps: its keys, the way back, and the red numbers. What is really on it: `room/board.test.tsx`. */
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { type App, Phone } from "./phone";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

const LOOK = { colour: "#fff", icon: <path d="" /> };
/** Two that have a key of their own, one without, and a screen behind that. */
const APPS: readonly App[] = [
  { ...LOOK, id: "map", name: "Map", screen: () => <p>The map</p> },
  { ...LOOK, id: "navigate", name: "Navigate", news: 9, screen: () => <input aria-label="to" /> },
  { ...LOOK, id: "settings", name: "Settings", news: 10, screen: () => <p>All of them</p> },
  { ...LOOK, id: "keys", name: "Keys", under: "settings", screen: () => <p>A list</p> },
];
let box: HTMLElement;
let game: HTMLElement;
let root: Root;
const close = vi.fn();
const shows = (first: string | null = null) => {
  const own = { apps: APPS, clock: "12:00", close, lead: () => {} };
  act(() => root.render(<Phone {...own} first={first} />));
};
const at = () => box.querySelector(".cod-phone")?.getAttribute("aria-label");
/** True: the phone took the key, and the game does not get it. */
const press = (code: string, more: KeyboardEventInit = {}, on: EventTarget = window) => {
  const key = code.replace("Key", "").toLowerCase();
  const e = new KeyboardEvent("keydown", {
    ...{ code, key: code === "Tab" || code === "Escape" ? code : key },
    ...{ bubbles: true, cancelable: true, ...more },
  });
  act(() => void on.dispatchEvent(e));
  return e.defaultPrevented;
};

beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  box = document.createElement("div");
  game = document.createElement("button");
  document.body.append(game, box);
  game.focus();
  root = createRoot(box);
});
afterEach(() => {
  act(() => root.unmount());
  box.remove();
  game.remove();
  close.mockClear();
  globalThis.IS_REACT_ACT_ENVIRONMENT = false;
});

test("Escape goes one screen back, and from all apps out of the phone", () => {
  shows("keys");
  expect(at()).toBe("Keys");
  expect(press("Escape")).toBe(true);
  expect(at()).toBe("Settings");
  press("Escape");
  expect(at()).toBe("Phone");
  expect(close).not.toHaveBeenCalled();
  press("Escape");
  expect(close).toHaveBeenCalledTimes(1);
});
test("the key of an app opens it from any other, and puts the phone away when it is open", () => {
  shows();
  expect(press("KeyM")).toBe(true);
  expect(at()).toBe("Map");
  press("KeyN");
  expect(at()).toBe("Navigate");
  press("KeyN", { repeat: true });
  expect(close).not.toHaveBeenCalled();
  press("KeyN");
  expect(close).toHaveBeenCalledTimes(1);
  // That of the phone itself does so from every app.
  press("Tab");
  expect(close).toHaveBeenCalledTimes(2);
});
test("a key that is of no app here, or that the browser wants, is not for the phone", () => {
  shows();
  // Transit is not on this one.
  expect(press("KeyT")).toBe(false);
  for (const own of ["ctrlKey", "metaKey", "altKey", "shiftKey"]) {
    expect(press("KeyM", { [own]: true }), own).toBe(false);
  }
  expect(press("Tab", { shiftKey: true })).toBe(false);
  expect(at()).toBe("Phone");
  expect(close).not.toHaveBeenCalled();
});
test("a letter is for what they write, and Escape and the key of the phone are not", () => {
  shows("navigate");
  const field = box.querySelector("input") as HTMLElement;
  expect(press("KeyM", {}, field)).toBe(false);
  expect(at()).toBe("Navigate");
  expect(press("Tab", {}, field)).toBe(true);
  expect(close).toHaveBeenCalledTimes(1);
  press("Escape", {}, field);
  expect(at()).toBe("Phone");
});
test("an app that is not there opens all of them", () => {
  shows("chat");
  expect(at()).toBe("Phone");
});
test("more than nine new things are 9+, and none is no number", () => {
  shows();
  const tiles = [...box.querySelectorAll(".cod-apps button")];
  expect(tiles.map((b) => b.querySelector(".cod-news")?.textContent)).toEqual([
    ...[undefined, "9 new", "9+ new"],
  ]);
  expect(tiles.map((b) => b.getAttribute("aria-label"))).toEqual([
    ...["Map", "Navigate, 9 new", "Settings, 10 new"],
  ]);
});
test("whoever uses a keyboard is in the phone, and back in the game after it", () => {
  shows();
  expect(document.activeElement).toBe(box.querySelector(".cod-phone"));
  act(() => root.render(null));
  expect(document.activeElement).toBe(game);
  // And the phone does not listen any more.
  expect(press("KeyM")).toBe(false);
});
