// @vitest-environment jsdom
/**
 * What the action wheel makes of the list of what somebody can do: which one its button shows and does, where each of them stands on the
 * wheel, what opens a wheel of its own, and the picture of each. What is in that list: `play/actions.test.ts`.
 */
import { act, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { hashText } from "../map/num";
import { ARMS, armOf } from "../people/arms";
import type { Action, Sign } from "../play/actions";
import { ActionWheel } from "./actionwheel";
import { REST, TAP } from "./flick";
import { ArmIcon } from "./hit";
import { SignIcon } from "./wheelsigns";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

let place: HTMLElement;
let root: Root;
/** What was done, one after the other. */
let did: string[] = [];
beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  vi.useFakeTimers({
    toFake: ["setInterval", "clearInterval", "setTimeout", "clearTimeout", "performance"],
  });
  Object.assign(Element.prototype, { setPointerCapture() {} });
  place = document.createElement("div");
  document.body.append(place);
  root = createRoot(place);
  did = [];
});
afterEach(() => {
  act(() => root.unmount());
  place.remove();
  Reflect.deleteProperty(Element.prototype, "setPointerCapture");
  vi.useRealTimers();
  globalThis.IS_REACT_ACT_ENVIRONMENT = false;
});

const does = (what: string) => () => void did.push(what);
const action = (short: string, own: Partial<Action> = {}): Action => ({
  ...{ place: "machine", sign: "crane", label: `${short} it`, short, act: does(short) },
  ...own,
});
const weapons = { armed: 0, gear: ARMS.map(() => 9), last: [], only: null };
/** `taps`: whether there is something that a short tap does. `armed`: the number of the weapon in their hands. */
const shows = (actions: readonly Action[], taps = true, armed = 0) =>
  act(() =>
    root.render(
      <ActionWheel
        {...{ actions, weapons: { ...weapons, armed } }}
        swap={(group) => did.push(`group ${group}`)}
        tap={() => {
          did.push("tap");
          return taps;
        }}
      />,
    ),
  );
const the = (where: string): HTMLElement => {
  const el = place.querySelector<HTMLElement>(where);
  if (!el) throw new Error(`There is no ${where}`);
  return el;
};
const button = () => the(".cod-play-act");
const press = (el: Element) => act(() => (el as HTMLElement).click());
const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms));
/** A thumb on the button. */
const thumb = (type: "pointerdown" | "pointermove" | "pointerup", x = 0, y = 0) =>
  act(() => {
    const how = { bubbles: true, cancelable: true, pointerId: 1, pointerType: "touch" };
    button().dispatchEvent(new PointerEvent(type, { ...how, clientX: x, clientY: y }));
  });
/** What stands on the wheel, with the clock. A dot: nothing. */
const wheel = (): string[] =>
  [...the(".cod-wheel").children]
    .filter((el) => el.matches("button:not(.cod-wheel-close), .cod-wheel-dot"))
    .map((el) =>
      el instanceof HTMLButtonElement
        ? `${el.getAttribute("aria-label")} (${el.textContent})${el.disabled ? ", off" : ""}`
        : ".",
    );
/** How something looks on its own, outside of the wheel. */
const drawn = (what: ReactElement): string => {
  const box = document.createElement("div");
  const alone = createRoot(box);
  act(() => alone.render(what));
  const html = box.innerHTML;
  act(() => alone.unmount());
  return html;
};
const on = (label: string) => the(`.cod-wheel button[aria-label="${label}"]`);
const isOpen = () => place.querySelector(".cod-wheel") !== null;

const TRAINS = action("Get on", {
  ...{ place: "transit", sign: "tram", label: "Get on to Vesper" },
  more: [
    { label: "Get on to Vesper", act: does("Vesper") },
    { label: "Get off", act: does("off") },
  ],
});

describe("the button", () => {
  test("shows the first that is not off and not rare, and why something is off", () => {
    shows([
      action("Bank", { off: true, label: "No cash on you" }),
      action("Belt off", { rare: true }),
      action("Steal", { sign: "car" }),
      action("Crane"),
    ]);
    expect(the(".cod-tap").textContent).toBe("No cash on youSteal it");
    expect(button().getAttribute("aria-label")).toBe("Steal it. Hold for more");
    expect(button().hasAttribute("data-tap")).toBe(true);
    const [sign] = button().querySelectorAll("svg");
    act(() => root.render(<SignIcon sign="car" />));
    expect(sign?.outerHTML).toBe(the("svg").outerHTML);
  });

  test("it says why something is off, also when that is not the first of them", () => {
    shows([
      action("Crane"),
      action("Bank", { off: true, label: "No cash on you" }),
      action("Sell", { off: true, label: "Not that one" }),
    ]);
    expect(the(".cod-tap small").textContent).toBe("No cash on you");
    expect(the(".cod-tap").textContent).toBe("No cash on youCrane it");
  });

  test("with nothing that they clearly want it only shows a wheel", () => {
    shows([action("Belt off", { rare: true })]);
    expect(place.querySelector(".cod-tap")).toBeNull();
    expect(button().getAttribute("aria-label")).toBe("What you can do");
    expect(button().hasAttribute("data-tap")).toBe(false);
    expect(button().querySelector(".cod-sign")).toBeNull();
  });

  test("a short tap does what they want most, and opens the wheel when there is nothing", () => {
    shows([action("Crane")]);
    thumb("pointerdown");
    thumb("pointerup");
    expect([did, isOpen()]).toEqual([["tap"], false]);
    shows([], false);
    press(button());
    expect([did, isOpen()]).toEqual([["tap", "tap"], true]);
  });
});

describe("the wheel", () => {
  const open = (actions: readonly Action[]) => {
    shows(actions, false);
    press(button());
    did = [];
  };

  test("every place is always the same one, and of two at one place it is the first", () => {
    open([
      action("Crane"),
      action("Play"),
      action("Take cash", { place: "friend", sign: "rob" }),
      action("Bank", { place: "deal", sign: "bank", off: true }),
      action("Sell", { place: "deal", sign: "sell" }),
      action("Get out", { place: "vehicle", sign: "out" }),
      action("Belt off", { place: "pick up", sign: "belt", rare: true }),
      action("Drop bag", { place: "put down", sign: "put" }),
      action("Get on", { place: "transit", sign: "tram" }),
    ]);
    expect(wheel()).toEqual([
      ...["Weapons (Weapons)", "Get on it (Get on)", "Get out it (Get out)", "Bank it (Bank), off"],
      ...["Belt off it (Belt off)", "Drop bag it (Drop bag)", "Take cash it (Take cash)"],
      "Crane it (Crane)",
    ]);
    // Each with its own picture.
    const signs = ["tram", "out", "bank", "belt", "put", "rob", "crane"] as const;
    const shown = [...place.querySelectorAll(".cod-wheel .cod-sign")].map((svg) => svg.outerHTML);
    expect(shown).toEqual(signs.map((sign) => drawn(<SignIcon sign={sign} />)));
    press(on("Crane it"));
    expect([did, isOpen()]).toEqual([["Crane"], false]);
  });

  test("a dot where there is nothing", () => {
    open([action("Crane")]);
    expect(wheel()).toEqual(["Weapons (Weapons)", ...Array(6).fill("."), "Crane it (Crane)"]);
  });

  test("more of the same open a wheel of their own, that says where each goes to", () => {
    open([TRAINS, action("Crane")]);
    const sign = on("Get on to Vesper").querySelector("svg")?.outerHTML;
    press(on("Get on to Vesper"));
    expect(did).toEqual([]);
    expect(wheel()).toEqual(["Get on to Vesper (Vesper)", "Get off (Get off)"]);
    expect(on("Get off").querySelector("svg")?.outerHTML).toBe(sign);
    press(on("Get off"));
    expect([did, isOpen()]).toEqual([["off"], false]);
  });

  const RACE = action("Race", {
    ...{ place: "deal", sign: "race" },
    more: [{ label: "Against the clock", act: does("clock") }],
  });
  test("each opens its own, with its own picture", () => {
    open([RACE]);
    press(on("Race it"));
    expect(wheel()).toEqual(["Against the clock (Against the clock)"]);
    const [svg] = on("Against the clock").querySelectorAll("svg");
    expect(svg?.outerHTML).toBe(drawn(<SignIcon sign="race" />));
    press(on("Against the clock"));
    expect(did).toEqual(["clock"]);
  });

  // Never in the game today: the trams are for who is on foot, and a race for who has a boat. Whoever makes a second one that can be
  // there together with another has to change that first.
  test("when two of them have more, both open the wheel of the first", () => {
    open([TRAINS, RACE]);
    press(on("Race it"));
    expect(wheel()).toEqual(["Get on to Vesper (Vesper)", "Get off (Get off)"]);
  });

  test("the weapons show the one that is in their hands", () => {
    const pictures = [0, 3].map((armed) => {
      act(() => root.render(<ArmIcon id={armOf(armed).id} />));
      return the("svg").outerHTML;
    });
    expect(pictures[0]).not.toBe(pictures[1]);
    act(() => root.render(null));
    shows([], false);
    press(button());
    expect(on("Weapons").querySelector("svg")?.outerHTML).toBe(pictures[0]);
    shows([], false, 3);
    expect(on("Weapons").querySelector("svg")?.outerHTML).toBe(pictures[1]);
  });

  test("the weapons are always there, and stay for the next one", () => {
    open([]);
    press(on("Weapons"));
    expect(the(".cod-wheel").getAttribute("aria-label")).toBe("Weapons");
    press(the('.cod-wheel button[data-group="smg"]'));
    expect([did, isOpen()]).toEqual([["group 2"], true]);
    wait(5000);
    expect(isOpen()).toBe(false);
  });

  test("a thumb that holds it opens it, and lets go where it points", () => {
    shows([TRAINS, action("Crane")]);
    thumb("pointerdown");
    wait(TAP + 10);
    expect(isOpen()).toBe(true);
    // To the left and up is the last place.
    thumb("pointermove", -60, -60);
    expect(on("Crane it").hasAttribute("data-on")).toBe(true);
    expect(the(".cod-wheel strong").textContent).toBe("Crane it");
    thumb("pointerup", -60, -60);
    expect([did, isOpen()]).toEqual([["Crane"], false]);
  });

  test("a thumb that rests on more of the same gets that wheel, and one on something that is off nothing", () => {
    shows([TRAINS, action("Crane", { off: true })]);
    thumb("pointerdown");
    thumb("pointermove", -60, -60);
    expect(the(".cod-wheel strong").textContent).toBe("");
    thumb("pointermove", 60, -60);
    wait(REST + 100);
    expect(wheel()).toEqual(["Get on to Vesper (Vesper)", "Get off (Get off)"]);
    thumb("pointermove", 60, 0);
    thumb("pointerup", 60, 0);
    expect(isOpen()).toBe(false);
  });
});

/**
 * How each picture looks, as a number, for when one moves to the folder of its feature. Two that are the same would say nothing.
 * **A new picture needs no number here:** that there is one, the types say already.
 */
const PICTURES: Readonly<Partial<Record<Sign, string>>> = {
  ...{ tram: "hwsgsk", car: "2zkr4k", seat: "1r18suj", out: "y2zxk", sell: "1fu6mk4" },
  ...{ bank: "1v914uv", bag: "1cul2f2", put: "9fcuci", rob: "1plw3zg", crane: "zlj2nk" },
  ...{ down: "7mco6l", trailer: "1lposh1", wheel: "14k4myh", play: "1tcshj6", cough: "sb9m3" },
  ...{ sack: "1xpmn70", gate: "13i9n5w", ladder: "165pmhx", report: "q03vwf", talk: "ugdif5" },
  ...{ belt: "1lbo8sx", helmet: "xoaxhw", hatch: "zi2dfb", race: "apkuka", anchor: "1srkfj6" },
};

test("the picture of every action", () => {
  const drawn = Object.keys(PICTURES).map((sign) => {
    act(() => root.render(<SignIcon sign={sign as Sign} />));
    const svg = the("svg");
    expect(svg.childElementCount, sign).toBeGreaterThan(0);
    return [sign, hashText(svg.outerHTML).toString(36)];
  });
  expect(Object.fromEntries(drawn)).toEqual(PICTURES);
  expect(new Set(drawn.map(([, code]) => code)).size).toBe(drawn.length);
});
