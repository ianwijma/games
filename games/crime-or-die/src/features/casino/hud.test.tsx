// @vitest-environment jsdom
/**
 * What somebody in a casino is told about who works there, and when the name of the shop makes room for that. Where it stands between all the
 * rest: `designer/hud.test.tsx`.
 */
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, test } from "vitest";
import { HUD } from "../../designer/hudparts";
import type { HudNow } from "../../designer/part";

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

const partOf = (id: string) => {
  const part = HUD.find((p) => p.id === id);
  if (!part) throw new Error(`There is no ${id}`);
  return part;
};
const QUIET = { grip: 0, caller: null, heat: 0, lost: false, news: null, guards: null };
const SIGN = { key: "1", over: "You are in", name: "Lemons", under: null, small: false };
type Casino = HudNow["seen"]["casino"];
type Watched = NonNullable<Casino["watched"]>;

/** What stands there, and whether the name of the shop does. */
function shows(casino: Partial<Casino>, more: object = {}) {
  const own = { watched: null, plays: false, evicted: false, ...casino };
  const seen = { casino: own, law: QUIET, unwanted: null, sign: SIGN, sinking: null, ...more };
  const now = { seen } as unknown as HudNow;
  const textOf = (id: string) => {
    const { Show } = partOf(id);
    act(() => root.render(<Show key={id} {...now} />));
    return place.firstElementChild;
  };
  const isNamed = textOf("enter sign") !== null;
  const box = textOf("who stares");
  const says = [...(box?.querySelectorAll("strong, span") ?? [])].map((e) => e.textContent);
  const cards = box?.querySelectorAll(".cod-card").length ?? 0;
  const kind = box?.getAttribute("data-kind") ?? null;
  return [box ? says : null, kind, cards, isNamed ? "named" : "no name"];
}
const sees = (more: Partial<Watched>, casino: Partial<Casino> = {}, rest?: object) =>
  shows(
    { watched: { nerves: 0, blind: false, card: null, told: false, ...more }, ...casino },
    rest,
  );
const NOTHING = [null, null, 0, "named"];

test("nothing, as long as nobody minds them", () => {
  expect(shows({})).toEqual(NOTHING);
  expect(sees({})).toEqual(NOTHING);
});
test("how much they are looked at, and that nobody looks goes before that", () => {
  const WATCHING = "They are watching you";
  const STARE = "Everybody stares at you. Walk away";
  const BLIND = "Nobody looks at the tables now!";
  expect(sees({ nerves: 1 })).toEqual([[WATCHING], "seen", 0, "no name"]);
  expect(sees({ nerves: 2 })).toEqual([[STARE], "seen", 0, "no name"]);
  expect(sees({ nerves: 2, blind: true })).toEqual([[BLIND], "blind", 0, "no name"]);
  // Also for who plays.
  expect(sees({ nerves: 1 }, { plays: true })).toEqual([[WATCHING], "seen", 0, "no name"]);
});
test("the hidden card from behind the dealer, and not for who plays", () => {
  expect(sees({ card: 0 })).toEqual([["Hidden: A of spades"], null, 1, "no name"]);
  expect(sees({ card: 51, nerves: 1 })).toEqual([
    ...[["Hidden: K of diamonds", "They are watching you"], "seen", 1, "no name"],
  ]);
  expect(sees({ card: -1 })).toEqual([
    ...[["Here you see the dealer's hidden card"], null, 0, "no name"],
  ]);
  expect(sees({ card: -1, nerves: 1 })).toEqual([["They are watching you"], "seen", 0, "no name"]);
  expect(sees({ card: 5 }, { plays: true })).toEqual(NOTHING);
});
test("that they were thrown out, before all else", () => {
  const out = ["Thrown out for cheating", "Come back in other clothes, or later"];
  expect(shows({ evicted: true })).toEqual([out, "out", 0, "no name"]);
  expect(sees({ card: 3, nerves: 2 }, { evicted: true })).toEqual([out, "out", 0, "no name"]);
});
test("nothing while the police say something, or a door stays shut", () => {
  const law = { ...QUIET, grip: 1 };
  expect(sees({ nerves: 2 }, {}, { law })[0]).toBeNull();
  expect(shows({ evicted: true }, { unwanted: "cheat" })[0]).toBeNull();
});
