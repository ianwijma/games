// @vitest-environment jsdom
import type { ChatChannel, ChatMessage, SessionPlayer } from "@games/game";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, test } from "vitest";
import { Chat, seatColour } from "./Chat";
import type { SeatColours } from "./types";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const messages: ChatMessage[] = [
  { id: "1", from: "ann", name: "Ann", text: "hi", at: 1 },
  { id: "2", from: "bo", name: "Bo", text: "yo", at: 2 },
  { id: "3", from: "cy", name: "Cy", text: "hey", at: 3 },
];
const channel: ChatChannel = {
  send: () => "sent",
  getSnapshot: () => messages,
  subscribe: () => () => {},
};
const players = [
  { id: "ann", name: "Ann" },
  { id: "bo", name: "Bo" },
  { id: "cy", name: "Cy" },
] as SessionPlayer[];

let host: HTMLElement;
let root: Root;

beforeEach(() => {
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

/** The `--c` of each message's token, in order. */
const colours = (value: SeatColours | undefined) => {
  act(() =>
    root.render(
      <Chat chat={channel} players={players} me="ann" now={() => 0} colours={value} inline />,
    ),
  );
  return [...host.querySelectorAll<HTMLElement>(".chat-msg .token")].map((el) =>
    el.style.getPropertyValue("--c"),
  );
};

test("an array colours by seat index and wraps", () => {
  expect(colours(["red", "blue"])).toEqual(["red", "blue", "red"]);
});

test("no colours, or an empty array: the shell's colour for the seat", () => {
  expect(colours(undefined)).toEqual(["var(--p1)", "var(--p2)", "var(--p3)"]);
  expect(colours([])).toEqual(["var(--p1)", "var(--p2)", "var(--p3)"]);
});

test("a function is given the player and the seat, and may colour by the player", () => {
  const seen: [string, number][] = [];
  const byPlayer = (player: string, seat: number) => {
    seen.push([player, seat]);
    return player === "bo" ? "gold" : `c-${player}`;
  };
  expect(colours(byPlayer)).toEqual(["c-ann", "gold", "c-cy"]);
  expect(seen).toContainEqual(["ann", 0]);
  expect(seen).toContainEqual(["bo", 1]);
  expect(seen).toContainEqual(["cy", 2]);
});

test("a function that returns undefined falls back to the shell's colour for that seat", () => {
  expect(colours((player) => (player === "bo" ? "gold" : undefined))).toEqual([
    "var(--p1)",
    "gold",
    "var(--p3)",
  ]);
});

test("seatColour: seats past 4 wrap the fallback, an array wraps by its own length", () => {
  expect(seatColour(undefined, "x", 5)).toBe("var(--p2)");
  expect(seatColour(["a", "b", "c"], "x", 4)).toBe("b");
  expect(seatColour(() => "z", "x", 9)).toBe("z");
});
