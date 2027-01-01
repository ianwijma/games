// @vitest-environment jsdom
/** What somebody found in a room of a hotel, on their screen. Where it stands between the rest: `designer/hud.test.tsx`. */
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, test } from "vitest";
import type { HudNow } from "../../designer/part";
import { BURGLARY } from "./hud";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

let place: HTMLElement;
let root: Root;
beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  place = document.createElement("div");
  root = createRoot(place);
});
afterEach(() => act(() => root.unmount()));

/** The notice after the screen looked at the game again. */
function shows(haul: HudNow["seen"]["haul"]): Element | null {
  const now = { seen: { haul } } as HudNow;
  act(() => root.render(<BURGLARY.Show {...now} />));
  return place.firstElementChild;
}

test("says what it was, for as long as there is something to say", () => {
  expect(shows(null)).toBeNull();
  expect(shows({ text: "A ring, worth $40", times: 1 })?.textContent).toBe("A ring, worth $40");
  expect(shows(null)).toBeNull();
});

/** It fades by itself, and only a new element begins with that again. */
test("comes up again for the next room, also when the same thing was in there", () => {
  const text = "Nothing but a towel";
  const first = shows({ text, times: 1 });
  expect(shows({ text, times: 1 }), "the same room, a look later").toBe(first);
  const second = shows({ text, times: 2 });
  expect(second?.textContent).toBe(text);
  expect(second).not.toBe(first);
});
