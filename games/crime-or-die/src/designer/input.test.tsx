// @vitest-environment jsdom
/**
 * What a finger, a mouse, a button and a controller do while somebody plays, how long something stays on the screen, and what of it
 * stays the same element. `hud.test.tsx` says what is on the screen, and what every key does.
 *
 * Each test is a story. After every step stands what the game was asked for, and what is different from the step before: what whoever
 * plays wants (`Wish`), the stick, the phone, the weapons. When a change is meant, store it again as `map/testpins.ts` says:
 * `PINS=write npx vitest run src/designer/input.test.tsx`.
 */
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { act, useEffect } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterAll, beforeAll, describe, expect, test, vi } from "vitest";
import type { TableView } from "../casino/table";
import { Studio } from "../draw/testview";
import { vehicleOf } from "../drive/vehicles";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import { pinsIn } from "../map/testpins";
import { ARMS, numberOfArm } from "../people/arms";
import type { DayNow } from "../play/daynow";
import { Coach } from "../play/hints";
import { DOES, type Does } from "../play/keys";
import { ALL_OUT, ARMY, noLaw } from "../play/law";
import type { Loose } from "../play/loose";
import { PLAIN, testSpot } from "../play/testspot";
import type { World } from "../play/world";
import { shopKind } from "../shops/kinds";
import { mixer } from "../sound/mixer";
import { setComfort } from "./comfort";
import type { Button } from "./controller";
import { HUD } from "./hudparts";
import { KeyList } from "./ownkeys";
import type { HudNow, HudPart } from "./part";
import type { App } from "./phone";
import { Play } from "./play";
import { type How, type SteersWith, useSteers } from "./steering";

vi.setConfig({ testTimeout: 60_000, hookTimeout: 120_000 });
// Not `new URL`: see `hud.test.tsx`.
const PINS = `${import.meta.dirname}/input.json`;
const holds = pinsIn(pathToFileURL(PINS) as never);
/** What is stored of every story in here. A pin that nobody asks for any more is one that sees nothing. */
const told = new Set<string>();
declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

/** Milliseconds after which the screen looks at the world again, and a bit. */
const BEAT = 130;
/** Every element is here, so it shows when something forgets where the screen begins. */
const AREA = { left: 10, top: 20, right: 650, bottom: 380, width: 640, height: 360, x: 10, y: 20 };
let studio: Studio;
let place: HTMLElement;
let root: Root;
let me: World;
let fingers = false;
let day: DayNow | null = null;
/** What the game was asked for in this step. */
let asked: string[] = [];

/** Only the controller gets pictures. What is heard asks for them too, and that has tests of its own. */
const pictures = { on: false, next: null as FrameRequestCallback | null };
const plugged = { in: false, down: new Set<Button>(), axes: [0, 0, 0, 0] };
const ORDER = "a b x y lb rb lt rt view menu l3 r3 up down left right".split(" ") as Button[];

beforeAll(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "setTimeout", "clearTimeout"] });
  vi.stubGlobal("matchMedia", (query: string) => ({
    ...{ matches: fingers && query.includes("coarse"), media: query },
    ...{ addEventListener() {}, removeEventListener() {} },
  }));
  vi.stubGlobal("requestAnimationFrame", (call: FrameRequestCallback) => {
    if (!pictures.on) return 0;
    pictures.next = call;
    return 1;
  });
  vi.stubGlobal("cancelAnimationFrame", (id: number) => {
    if (id === 1) pictures.next = null;
  });
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
  // This page has no pointers and no controllers of its own.
  Object.assign(Element.prototype, { setPointerCapture() {} });
  Object.assign(navigator, { getGamepads: () => (plugged.in ? [stateOfPad()] : []) });
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue(AREA as DOMRect);
  vi.spyOn(mixer, "play").mockImplementation((what) => void asked.push(`sound ${what}`));
  localStorage.clear();
  studio = new Studio(makeCity({ ...defaults(), ...PLAIN }));
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
});
afterAll(() => {
  studio.close();
  vi.mocked(mixer.play).mockRestore();
  vi.mocked(Element.prototype.getBoundingClientRect).mockRestore();
  Reflect.deleteProperty(Element.prototype, "setPointerCapture");
  Reflect.deleteProperty(navigator, "getGamepads");
  vi.useRealTimers();
  vi.unstubAllGlobals();
  localStorage.clear();
  globalThis.IS_REACT_ACT_ENVIRONMENT = false;
});

const stateOfPad = () => ({
  id: "",
  axes: plugged.axes,
  buttons: ORDER.map((b) => ({ pressed: plugged.down.has(b), value: plugged.down.has(b) ? 1 : 0 })),
});
/** The browser draws one picture, so the controller is looked at. */
const picture = () => {
  const { next } = pictures;
  Object.assign(pictures, { on: true, next: null });
  next?.(0);
  pictures.on = false;
};
const plugs = () => {
  Object.assign(plugged, { in: true, down: new Set<Button>(), axes: [0, 0, 0, 0] });
  pictures.on = true;
  window.dispatchEvent(new Event("gamepadconnected"));
  pictures.on = false;
};

const wait = (ms: number) => {
  studio.now += ms / 1000;
  vi.advanceTimersByTime(ms);
};
const beat = () => act(() => wait(BEAT));
const find = <T extends HTMLElement>(where: string) => place.querySelector<T>(where);
const the = (where: string): HTMLElement => {
  const el = find(where);
  if (!el) throw new Error(`There is no ${where}`);
  return el;
};

const car = (name = "merrow", more: Partial<Loose> = {}): Loose => {
  const { x, y } = me.hero;
  const own = me.town.free(vehicleOf(name), [200, 60, 60], 0.4, x, y, 0);
  return Object.assign(own, { driven: false }, more);
};
const sitsIn = (own: Loose) => {
  me.hero.car = own;
};
const is = (all: Partial<Record<keyof World, unknown>>) => {
  for (const [name, value] of Object.entries(all))
    studio.pretend(me, name as "score", value as never);
};
const law = (more: object) => is({ law: { ...noLaw(), ...more } });
const vitals = (more: object) =>
  is({ vitals: Object.assign(Object.create(Object.getPrototypeOf(me.vitals)), me.vitals, more) });
const night = () => {
  me.flow.hour = 23;
  studio.view.sky.hour = 23;
};
const PLACE = { name: "The Usual", slogan: "As always" };

/** Everything of a player that something on the screen can begin. Nothing of it happens. */
const ASKS = (
  "climbOver getOutOfBed use giveUp discharge takeWheel drop deposit enters sell overTheSide handles putDown rob wear " +
  "dims moors leave buy wears putsBack getUpFromTable getIn pickUp bet throwDice"
).split(" ");
/** `yes`: what they can really do here. All others say that there is nothing. */
function listens(yes: readonly string[] = []) {
  const says =
    (name: string, answer: boolean) =>
    (...about: unknown[]) => {
      asked.push([name, ...about.filter((a) => typeof a !== "object")].join(" "));
      return answer;
    };
  for (const name of ASKS) {
    expect(name in me, name).toBe(true);
    is({ [name]: says(name, yes.includes(name)) });
  }
  for (const name of ["take", "swap"] as const)
    studio.pretend(me.fight, name, says(name, true) as never);
  const zooms = (times: number) => void asked.push(`zoom ${word(times)}`);
  studio.pretend(studio.view, "zoomBy", zooms);
}

interface Also {
  fingers?: boolean;
  day?: DayNow;
  yes?: readonly string[];
  /** As on the page of the map maker, with a way back to the map. */
  alone?: boolean;
}
let props: Parameters<typeof Play>[0];
const draw = () => act(() => root.render(<Play {...props} />));
function mounts() {
  place = document.createElement("div");
  // What the game takes for itself never comes here.
  place.addEventListener("keydown", () => asked.push("goes on"));
  document.body.append(place);
  root = createRoot(place);
  draw();
  beat();
}
const gone = () => {
  act(() => root.unmount());
  place.remove();
};
function shows(state: () => void, also: Also = {}) {
  // Nothing of the one before: which hints they had is kept for the whole page, the clock belongs to the city, and a story that went
  // wrong leaves its controller. `npx vitest run --sequence.shuffle.tests` shows it when something else stays behind.
  setComfort({ told: [] });
  plugged.in = false;
  const { x, y } = testSpot(studio.view.city as NonNullable<Studio["view"]["city"]>);
  me = studio.play(x, y).me;
  [me.flow.hour, studio.view.sky.hour] = [14, 14];
  [fingers, day] = [also.fingers === true, also.day ?? null];
  const [begin, today] = [() => me, () => day];
  props = { view: studio.view, begin, day: today };
  if (also.alone) props = { view: studio.view, onStop: () => void asked.push("stops") };
  mounts();
  // There somebody new begins, in the middle of the screen.
  me = studio.view.play ?? me;
  state();
  listens(also.yes);
  beat();
}

/** So many digits that a small mistake shows, and none that another machine has other ones of. */
const word = (v: unknown) => (typeof v === "number" ? `${Number(v.toFixed(6)) + 0}` : `${v}`);
/** All that a step can change. Asking what they want is also what the game does in every step, so a tap is told once. */
function look(): Record<string, string> {
  const [stick, knob, hit] = [
    ...[find(".cod-play-stick"), find(".cod-play-stick i"), find(".cod-play-hit i")],
  ];
  const { right, bottom } = studio.view.covered;
  return {
    ...Object.fromEntries(Object.entries(studio.view.wish()).map(([k, v]) => [k, word(v)])),
    stick: stick?.hidden ? "away" : `${stick?.style.translate} and ${knob?.style.translate}`,
    knob: hit?.style.translate || "still",
    thumbs: find(".cod-play > footer[data-thumbs]") ? "yes" : "no",
    phone: find(".cod-phone")?.getAttribute("aria-label") ?? "away",
    weapons: find(".cod-play-wheel")?.getAttribute("aria-expanded") ?? "none",
    radio: find(".cod-radio span")?.textContent ?? "none",
    covered: `${word(right)} ${word(bottom)}`,
  };
}
let before: Record<string, string> = {};
let lines: string[] = [];
/** One step of a story, and what came of it. */
function step(what: string, does: () => unknown) {
  asked = [];
  act(() => void does());
  const now = look();
  const other = Object.entries(now).flatMap(([k, v]) => (before[k] === v ? [] : [`${k}=${v}`]));
  before = now;
  lines.push(`${what}: ${[...asked, ...other].join(", ") || "nothing"}`);
}
const story = (name: string, state: () => void, also: Also, tells: () => void) => {
  told.add(name);
  test(name, () => {
    shows(state, also);
    before = look();
    const all = Object.entries(before).map(([k, v]) => `${k}=${v}`);
    lines = [`at first: ${all.join(", ")}`];
    try {
      tells();
      holds(name, lines);
    } finally {
      gone();
    }
  });
};

/** Says so when the browser may not do its own thing with it. */
const send = (el: EventTarget, e: Event) => {
  el.dispatchEvent(e);
  if (e.defaultPrevented) asked.push("not for the browser");
};
type Pointer = "pointerdown" | "pointermove" | "pointerup" | "pointercancel";
const BOTH = { bubbles: true, cancelable: true } as const;
const finger = (where: string, type: Pointer, x = 100, y = 200, id = 1) => {
  const own = { pointerId: id, pointerType: "touch", isPrimary: id === 1, clientX: x, clientY: y };
  send(the(where), new PointerEvent(type, { ...BOTH, ...own }));
};
const mouse = (type: Pointer, x: number, y: number, button = 0) => {
  const own = { pointerId: 9, pointerType: "mouse", isPrimary: true, clientX: x, clientY: y };
  send(the(".cod-play-pad"), new PointerEvent(type, { ...BOTH, ...own, button }));
};
const wheel = (where: string, deltaY: number, more: WheelEventInit = {}) =>
  send(the(where), new WheelEvent("wheel", { ...BOTH, deltaY, ...more }));
const key = (type: "keydown" | "keyup", code: string, more: KeyboardEventInit = {}) =>
  send(the(".cod-play"), new KeyboardEvent(type, { ...BOTH, code, key: code, ...more }));
/** With a mouse: from a keyboard it would be another click for some buttons. */
const click = (el: Element) => send(el, new MouseEvent("click", { ...BOTH, detail: 1 }));

function Picks({ what, how }: { what: SteersWith; how: How }) {
  const [, pick] = useSteers(what);
  // biome-ignore lint/correctness/useExhaustiveDependencies: once is enough
  useEffect(() => pick(how), []);
  return null;
}
/** They steer in another way than usual, as if they had picked that in the settings. */
function steers(what: SteersWith, how: How) {
  const own = createRoot(document.createElement("div"));
  act(() => own.render(<Picks {...{ what, how }} />));
  act(() => own.unmount());
}

/** They pick keys of their own in the settings, as a player does. Null: the usual ones again. */
function picksKeys(own: Partial<Record<Does, string>> | null) {
  const list = document.createElement("div");
  const root = createRoot(list);
  act(() => root.render(<KeyList has={() => true} />));
  const press = (which: (b: HTMLButtonElement) => boolean) => {
    const button = [...list.querySelectorAll("button")].find(which);
    if (!button) throw new Error("There is no such button");
    act(() => button.click());
  };
  if (!own) press((b) => b.textContent === "The usual keys");
  for (const [does, code] of Object.entries(own ?? {})) {
    press((b) => b.ariaLabel?.startsWith(`${DOES[does as Does].name}, key`) === true);
    act(() => window.dispatchEvent(new KeyboardEvent("keydown", { code, cancelable: true })));
  }
  act(() => root.unmount());
}

const PAD = ".cod-play-pad";

describe("fingers and a mouse on the map", () => {
  story(
    "one finger",
    () => {},
    {},
    () => {
      step("a finger comes down", () => finger(PAD, "pointerdown", 100, 200));
      step("it trembles", () => finger(PAD, "pointermove", 105, 200));
      step("it goes to the right", () => finger(PAD, "pointermove", 140, 200));
      step("and all the way down", () => finger(PAD, "pointermove", 100, 330));
      step("a second one, much later", () => {
        wait(400);
        finger(PAD, "pointerdown", 400, 200, 2);
      });
      step("the second one moves", () => finger(PAD, "pointermove", 440, 200, 2));
      step("the second one goes", () => finger(PAD, "pointerup", 440, 200, 2));
      step("the first one goes", () => finger(PAD, "pointerup", 100, 330));
      step("a finger again", () => finger(PAD, "pointerdown", 300, 100));
      step("up", () => finger(PAD, "pointermove", 300, 60));
      step("the browser takes it away", () => finger(PAD, "pointercancel", 300, 60));
    },
  );
  story(
    "two fingers that zoom",
    () => {},
    { fingers: true },
    () => {
      step("two come down together", () => {
        finger(PAD, "pointerdown", 100, 200);
        finger(PAD, "pointerdown", 200, 200, 2);
      });
      step("they go apart", () => finger(PAD, "pointermove", 300, 200, 2));
      step("and closer", () => finger(PAD, "pointermove", 150, 200, 2));
      step("one goes", () => finger(PAD, "pointerup", 150, 200, 2));
      step("the other moves", () => finger(PAD, "pointermove", 160, 200));
    },
  );
  const drives = () => {
    me.hero.car = car("merrow");
  };
  story("a finger at the wheel", drives, { fingers: true }, () => {
    step("a finger comes down", () => finger(PAD, "pointerdown", 300, 200));
    step("to the left and up", () => finger(PAD, "pointermove", 270, 170));
    step("it goes", () => finger(PAD, "pointerup", 270, 170));
  });
  story("a finger that is a wheel with pedals", drives, { fingers: true }, () => {
    steers("thumb", "turns");
    try {
      step("a finger comes down", () => finger(PAD, "pointerdown", 300, 200));
      step("to the left and up", () => finger(PAD, "pointermove", 270, 170));
      step("to the right and down", () => finger(PAD, "pointermove", 362, 240));
      step("it goes", () => finger(PAD, "pointerup", 362, 240));
      step("they get out", () => {
        me.hero.car = null;
      });
      step("on foot a finger comes down", () => finger(PAD, "pointerdown", 300, 200));
      step("and still points where they walk", () => finger(PAD, "pointermove", 270, 170));
    } finally {
      steers("thumb", "points");
    }
  });

  story(
    "a mouse on foot",
    () => {},
    { fingers: true },
    () => {
      step("it moves", () => mouse("pointermove", 500, 200));
      step("its button goes down", () => mouse("pointerdown", 500, 200));
      step("and stays down", () => mouse("pointermove", 200, 300));
      step("its button goes up", () => mouse("pointerup", 200, 300));
      step("another button", () => mouse("pointerdown", 200, 300, 2));
      step("a finger instead", () => finger(PAD, "pointerdown", 100, 200));
      step("it goes", () => finger(PAD, "pointerup", 100, 200));
      step("the button of the mouse again", () => mouse("pointerdown", 500, 200));
      step("another window", () => window.dispatchEvent(new Event("blur")));
    },
  );
  story("a mouse at the wheel", drives, {}, () => {
    step("it moves", () => mouse("pointermove", 500, 200));
    step("its button goes down", () => mouse("pointerdown", 500, 200));
    step("its button goes up", () => mouse("pointerup", 500, 200));
    step("it still moves", () => mouse("pointermove", 450, 220));
    step("just before they look at the road again", () => wait(490));
    step("they look at the road", () => wait(20));
  });
  const inTank = () => {
    me.hero.car = car("army-tank");
    me.fight.wear(ARMS.map(() => 9));
    me.fight.armed = ARMS.findIndex((a) => a.mounted);
  };
  story("a mouse in a tank", inTank, {}, () => {
    step("it moves", () => mouse("pointermove", 500, 200));
    step("and moves", () => mouse("pointermove", 200, 100));
  });

  const waits = () =>
    is({ board: () => ({ name: "Vesper", list: [], ends: true }), team: null, score: 7 });
  story("the wheel of a mouse", waits, {}, () => {
    me.fight.wear(ARMS.map(() => 9));
    beat();
    step("one notch", () => wheel(PAD, 100));
    step("back", () => wheel(PAD, -40));
    step("a lot at once", () => wheel(PAD, 900));
    step("in lines", () => wheel(PAD, 3, { deltaMode: 1 }));
    step("two fingers on a touchpad", () => wheel(PAD, 10, { ctrlKey: true }));
    step("over a list", () => wheel(".cod-play-board", 100));
    step("the weapons open", () => key("keydown", "KeyQ"));
    step("one notch now", () => {
      wait(200);
      wheel(PAD, 100);
    });
    step("the weapons close", () => key("keyup", "KeyQ"));
    step("the phone comes out", () => key("keydown", "Tab"));
    step("over the phone", () => wheel(".cod-phone", 100));
  });

  story("what a touch may begin", waits, { fingers: true }, () => {
    is({ special: () => "Water" });
    beat();
    const touch = (where: string) =>
      step(where, () => send(the(where), new Event("touchstart", BOTH)));
    for (const where of [PAD, ".cod-play-hit", ".cod-play-act", ".cod-play-held"]) touch(where);
    for (const where of [".cod-clock", ".cod-play-board", ".cod-cash"]) touch(where);
    step("one that nobody can stop", () =>
      send(the(PAD), new Event("touchstart", { bubbles: true })),
    );
    step("the phone comes out", () => click(the(".cod-clock")));
    for (const where of [".cod-phone", ".cod-phone-x"]) touch(where);
  });
});

describe("the buttons", () => {
  /** Each with everything that can be pressed at that moment. */
  const STATES: Record<string, readonly [state: () => void, also?: Also]> = {
    "with keys: on foot": [
      () => {
        me.score = 300;
        me.fight.wear(ARMS.map(() => 9));
        is({ canClimb: () => true, gown: "gown", woke: 1, special: () => "Lift" });
      },
    ],
    "with keys: beside a friend": [
      () => is({ patient: () => ({ name: "Ann" }), tending: { id: "p1", t: 1 }, aids: 4 }),
    ],
    "with keys: in a car": [() => sitsIn(car("merrow"))],
    "with fingers: on foot": [() => {}, { fingers: true }],
    "with fingers: before a fence": [() => is({ canClimb: () => true }), { fingers: true }],
    "with fingers: on a fence they can climb": [
      () => is({ canClimb: () => true }),
      { fingers: true, yes: ["climbOver"] },
    ],
    "with fingers: beside a friend": [
      () => is({ patient: () => ({ name: "Ann" }), tending: { id: "p1", t: 1 }, aids: 4 }),
      { fingers: true },
    ],
    "with fingers: in a boat at night": [
      () => {
        me.hero.car = car("bobber", { h: -1.1 });
        night();
        const boat = me.hero.car;
        is({ special: () => "Water", canMoor: () => ({ does: "anchor", car: boat }) });
      },
      { fingers: true },
    ],
    "with fingers: in a car that sinks": [
      () => {
        me.hero.car = car("merrow");
        is({ sinking: { left: 0.4, under: false } });
      },
      { fingers: true },
    ],
    "in handcuffs": [() => law({ heat: 2, cuffs: true })],
    down: [() => vitals({ condition: "down", left: 12, health: 0 })],
    "in a bed": [
      () =>
        is({
          ...{ inBed: { shop: { unit: { title: PLACE } }, bed: {}, t: 0, mends: null } },
          ...{ gown: "gown", lost: 90, woke: 1 },
        }),
    ],
    "at a till": [
      () =>
        is({
          score: 5000,
          offer: () => ({
            shop: PLACE.name,
            slogan: "",
            goods: shopKind("guns").goods.slice(0, 3),
          }),
        }),
    ],
    "which colour": [
      () => is({ fitting: { name: "T-shirt", price: 40, worn: "top", now: 2, own: [10, 20, 30] } }),
    ],
    "at a table": [
      () =>
        is({
          seat: { shop: {}, place: {}, stool: 0, t: 0, idle: 0 },
          ...{ place: () => PLACE, table: null },
        }),
    ],
  };
  const buttons = () => [...place.querySelectorAll<HTMLButtonElement>(".cod-play button")];
  const nameOf = (el: Element) => el.getAttribute("aria-label") ?? el.textContent?.trim() ?? "";
  for (const name of Object.keys(STATES)) told.add(`buttons ${name}`);
  test.each(Object.keys(STATES))("%s", (name) => {
    const [state, also] = STATES[name] as (typeof STATES)[string];
    shows(state, also);
    lines = [];
    try {
      const many = buttons().length;
      for (let n = 0; n < many; n++) {
        // The same moment for each of them, with a screen on which nothing was pressed.
        gone();
        mounts();
        beat();
        before = look();
        const el = buttons()[n];
        if (!el) throw new Error(`${name}: button ${n} is gone`);
        const own = nameOf(el);
        const at = {
          pointerId: 1,
          pointerType: "touch",
          isPrimary: true,
          clientX: 90,
          clientY: 90,
        };
        const press = (type: Pointer) => send(el, new PointerEvent(type, { ...BOTH, ...at }));
        step(`${own}, down`, () => press("pointerdown"));
        step(`${own}, up`, () => press("pointerup"));
        step(`${own}, a click`, () => click(el));
      }
      holds(`buttons ${name}`, lines);
    } finally {
      gone();
    }
  });

  /** All that counts for as long as it is held, with what takes it away. */
  const HELD: Record<string, readonly [where: string, state: () => void, also: Also]> = {
    "the horn": [".cod-play-held", () => sitsIn(car("merrow")), { fingers: true }],
    "something special": [".cod-play-held", () => is({ special: () => "Water" }), {}],
    "the handbrake": [
      ".cod-play-main:not(.cod-play-hit)",
      () => sitsIn(car("merrow")),
      { fingers: true },
    ],
    "help with a button": [
      ".cod-play-help",
      () => is({ patient: () => ({ name: "Ann" }), tending: { id: "p1", t: 1 }, aids: 4 }),
      {},
    ],
    "help with a thumb": [
      ".cod-play-main:not(.cod-play-hit)",
      () => is({ patient: () => ({ name: "Ann" }), tending: { id: "p1", t: 1 }, aids: 4 }),
      { fingers: true },
    ],
    "a blow": [".cod-play-hit", () => {}, { fingers: true }],
  };
  for (const [name, [where, state, also]] of Object.entries(HELD)) {
    story(`held: ${name}`, state, also, () => {
      const down = () => finger(where, "pointerdown", 500, 300, 2);
      step("down", down);
      step("the browser takes it away", () => finger(where, "pointercancel", 500, 300, 2));
      step("down again", down);
      step("a first finger somewhere else", () => finger(".cod-cash", "pointerdown", 20, 20));
      step("down once more", down);
      step("another window", () => window.dispatchEvent(new Event("blur")));
      step("down once more", down);
      // A key would say that they no longer play with their fingers, and then this button is gone.
      step("the phone comes out", () =>
        also.fingers ? click(the(".cod-clock")) : key("keydown", "Tab"),
      );
      step("and goes away", () => click(the(".cod-phone-away")));
      step("down for the last time", down);
      step("they fall over", () => vitals({ condition: "down", left: 9, health: 0 }));
      step("a moment later", () => wait(BEAT));
    });
  }
  story(
    "held: what a car could do",
    () => is({ special: () => "Water" }),
    {},
    () => {
      step("down", () => finger(".cod-play-held", "pointerdown", 500, 300));
      step("it can no longer", () => is({ special: () => null }));
      step("a moment later", () => wait(BEAT));
      step("the next one can", () => is({ special: () => "Lift" }));
      step("a moment later", () => wait(BEAT));
    },
  );
  story(
    "held: a stick when they fall over",
    () => {},
    { fingers: true },
    () => {
      step("a finger comes down", () => finger(PAD, "pointerdown", 100, 200));
      step("it walks", () => finger(PAD, "pointermove", 160, 200));
      step("they fall over", () => vitals({ condition: "down", left: 9, health: 0 }));
      step("they are up again", () => vitals({ condition: "up", health: 50 }));
    },
  );
});

describe("the keys, one after another", () => {
  story(
    "keys that are held",
    () => {},
    {},
    () => {
      step("up", () => key("keydown", "KeyW"));
      step("and to the right", () => key("keydown", "KeyD"));
      step("up again", () => key("keyup", "KeyW"));
      step("another window", () => window.dispatchEvent(new Event("blur")));
      step("run", () => key("keydown", "ShiftLeft"));
      step("the map comes out", () => key("keydown", "KeyM"));
      step("a key for the game", () => key("keydown", "KeyW"));
      step("the map goes away", () => key("keydown", "KeyM"));
      step("for the browser", () => key("keydown", "KeyW", { ctrlKey: true }));
      step("and with Alt", () => key("keydown", "KeyW", { altKey: true }));
      step("use", () => key("keydown", "KeyE"));
      step("use, still down", () => key("keydown", "KeyE", { repeat: true }));
      step("closer", () => key("keydown", "Equal"));
      step("closer, still down", () => key("keydown", "Equal", { repeat: true }));
      step("a plus on another keyboard", () => key("keydown", "KeyÜ", { key: "+" }));
      step("a minus on another keyboard", () => key("keydown", "KeyÜ", { key: "-" }));
      step("a number", () => key("keydown", "Digit3"));
      step("a number, still down", () => key("keydown", "Digit3", { repeat: true }));
      step("a number on the right", () => key("keydown", "Numpad0"));
    },
  );
  const drives = () => {
    me.hero.car = car("merrow");
    is({ nitro: { full: 0.5 } });
  };
  story("keys at the wheel, that turn it softly", drives, {}, () => {
    step("to the right", () => key("keydown", "KeyD"));
    for (const n of [2, 3]) step(`step ${n}`, () => {});
    step("and let go", () => key("keyup", "KeyD"));
    for (const n of [2, 3]) step(`step ${n}`, () => {});
    step("the key to run is for the nitro", () => key("keydown", "ShiftLeft"));
    step("and up", () => key("keyup", "ShiftLeft"));
  });
  const beside = () =>
    is({ patient: () => ({ name: "Ann" }), tending: { id: "p1", t: 1 }, aids: 4 });
  story("a key that helps", beside, {}, () => {
    step("down", () => key("keydown", "KeyE"));
    step("another one goes down", () => key("keydown", "KeyW"));
    step("and up", () => key("keyup", "KeyW"));
    step("up", () => key("keyup", "KeyE"));
  });
  const door = () => is({ breakHere: () => ({ lock: { number: 212 }, what: "lock" }) });
  story("a key that works at a door", door, {}, () => {
    step("down", () => key("keydown", "KeyE"));
    step("up", () => key("keyup", "KeyE"));
  });
  const carries = () => is({ hauls: true });
  story("a key that puts a sack down", carries, { yes: ["handles"] }, () => {
    step("G", () => key("keydown", "KeyG"));
  });
  story("keys that nobody has until they pick one", drives, {}, () => {
    me.fight.wear(ARMS.map(() => 9));
    picksKeys({ vehicle: "KeyJ", pick: "KeyK", ride: "KeyU", next: "KeyO", previous: "KeyP" });
    const press = (does: Does, code: string) => {
      step(does, () => key("keydown", code));
      step(`${does}, up`, () => key("keyup", code));
    };
    try {
      press("vehicle", "KeyJ");
      press("pick", "KeyK");
      press("ride", "KeyU");
      step("they get out", () => {
        me.hero.car = null;
      });
      press("next", "KeyO");
      press("previous", "KeyP");
    } finally {
      picksKeys(null);
    }
  });
  const tram = () => {
    const act = () => void asked.push("gets on line 3");
    is({ choices: () => [{ label: "Line 3", act }], boards: () => null });
  };
  story("a key that only gets on, beside a tram", tram, {}, () => {
    picksKeys({ ride: "KeyU" });
    try {
      step("ride", () => key("keydown", "KeyU"));
      step("ride, still down", () => key("keydown", "KeyU", { repeat: true }));
      step("ride, up", () => key("keyup", "KeyU"));
    } finally {
      picksKeys(null);
    }
  });
  const CAN = "giveUp takeWheel deposit".split(" ");
  story(
    "a key does the first thing that works",
    () => {},
    { yes: CAN },
    () => {
      for (const code of ["KeyX", "KeyQ", "KeyR", "KeyG"]) step(code, () => key("keydown", code));
    },
  );
  const LATER = "discharge drop enters putDown".split(" ");
  story(
    "or the second",
    () => {},
    { yes: LATER },
    () => {
      for (const code of ["KeyX", "KeyQ", "KeyR", "KeyG"]) step(code, () => key("keydown", code));
    },
  );
  const armed = () => {
    me.fight.wear(ARMS.map(() => 9));
    me.fight.armed = numberOfArm("rifle");
  };
  story("the key of the weapons", armed, {}, () => {
    step("a tap", () => key("keydown", "KeyQ"));
    step("up", () => {
      wait(100);
      key("keyup", "KeyQ");
    });
    step("another tap", () => key("keydown", "KeyQ"));
    step("up", () => key("keyup", "KeyQ"));
    step("Escape while they are open", () => {
      key("keydown", "KeyQ");
      key("keydown", "Escape");
    });
  });
  const buys = () =>
    is({
      score: 5000,
      offer: () => ({ shop: PLACE.name, slogan: "", goods: shopKind("guns").goods }),
    });
  story("numbers at a till", buys, {}, () => {
    step("2", () => key("keydown", "Digit2"));
    step("Escape", () => key("keydown", "Escape"));
  });
  const picks = () =>
    is({ fitting: { name: "T-shirt", price: 40, worn: "top", now: 2, own: [10, 20, 30] } });
  story("numbers for a colour", picks, {}, () => {
    step("2", () => key("keydown", "Digit2"));
    step("Escape", () => key("keydown", "Escape"));
  });
  const TABLE = {
    ...{ game: "blackjack", round: 0, left: null, chips: [5, 10, 25, 100], most: 100, seat: 1 },
    ...{ sum: 0, mates: [] },
    cards: {
      ...{ round: 0, phase: "bet", seats: [], dealer: [] },
      shoe: { left: 104, of: 104, shuffles: 0 },
    },
  } as unknown as TableView;
  const sits = () =>
    is({
      seat: { shop: {}, place: {}, stool: 0, t: 0, idle: 0 },
      ...{ place: () => PLACE, table: TABLE, score: 500 },
    });
  story("keys at a table", sits, { fingers: true }, () => {
    step("one that is for the table", () => key("keydown", "Space"));
    step("the same, still down", () => key("keydown", "Space", { repeat: true }));
    step("one that is not", () => key("keydown", "KeyM"));
    step("the phone goes away", () => click(the(".cod-phone-away")));
    step("Escape", () => key("keydown", "Escape"));
    step("they stand up", () => is({ seat: null, table: null }));
    step("a moment later", () => wait(BEAT));
  });
});

describe("a controller", () => {
  const push = (b: Button) => plugged.down.add(b);
  const free = (b: Button) => plugged.down.delete(b);
  const puts = () => {
    if (find(".cod-phone-away")) act(() => click(the(".cod-phone-away")));
    before = look();
  };
  const drives = () => {
    me.hero.car = car("merrow");
    is({ special: () => "Water" });
  };
  const walks = () => me.fight.wear(ARMS.map(() => 9));
  const PLAYS: Record<string, () => void> = { "on foot": walks, "at the wheel": drives };
  for (const [name, state] of Object.entries(PLAYS)) {
    story(`every button, ${name}`, state, { fingers: true }, () => {
      step("it is there", plugs);
      step("they touch it", () => {
        push("a");
        picture();
      });
      step("and let go", () => {
        free("a");
        picture();
      });
      for (const b of ORDER) {
        puts();
        step(`${b}, down`, () => {
          push(b);
          picture();
        });
        // Some have to stay down for a moment first.
        step(`${b}, for a while`, () => {
          wait(450);
          picture();
        });
        step(`${b}, up`, () => {
          free(b);
          picture();
        });
      }
      puts();
      step("it is pulled out", () => {
        plugged.in = false;
        picture();
        picture();
      });
    });
    story(`the sticks, ${name}`, state, {}, () => {
      const sticks = (...axes: number[]) => {
        Object.assign(plugged, { axes });
        picture();
      };
      step("it is there", plugs);
      step("left, half", () => sticks(0.5, 0, 0, 0));
      step("left, all the way", () => sticks(-0.6, 0.8, 0, 0));
      step("right, a hand that rests", () => sticks(0, 0, 0.3, 0));
      step("right, a bit", () => sticks(0, 0, 0.45, 0));
      step("right", () => sticks(0, 0, 0, 1));
      step("the weapons open", () => {
        push("lb");
        picture();
      });
      step("right, for the weapons", () => sticks(0, 0, 1, 0));
      step("the weapons close", () => {
        free("lb");
        picture();
      });
      step("both let go", () => sticks(0, 0, 0, 0));
      step("a mouse does not aim meanwhile", () => mouse("pointermove", 500, 200));
      step("it is pulled out", () => {
        plugged.in = false;
        picture();
        picture();
      });
    });
  }
  story("buttons that are only tapped", walks, {}, () => {
    const tap = (what: string, b: Button) => {
      step(`${what}, down`, () => {
        push(b);
        picture();
      });
      step(`${what}, up`, () => {
        free(b);
        picture();
      });
    };
    step("it is there", plugs);
    tap("the weapons: that is the next one", "lb");
    tap("one that has to stay down", "down");
    step("and does nothing later", () => {
      wait(450);
      picture();
    });
    step("now it stays down", () => {
      push("down");
      picture();
      wait(450);
      picture();
    });
    step("still, and that was once", () => {
      wait(450);
      picture();
    });
    step("up", () => {
      free("down");
      picture();
    });
    step("climb, with the button", () => {
      push("a");
      picture();
    });
    step("up", () => {
      free("a");
      picture();
    });
    step("climb, with a key", () => key("keydown", "Space"));
    step("the button has nothing to do with that", picture);
    step("it is pulled out", () => {
      plugged.in = false;
      picture();
      picture();
    });
  });
  story("the sticks point where a car should go", drives, {}, () => {
    steers("stick", "points");
    steers("keys", "points");
    try {
      step("it is there", plugs);
      step("left", () => {
        plugged.axes = [0, 1, 0, 0];
        picture();
      });
      step("backwards", () => {
        push("lt");
        picture();
      });
      step("it is pulled out", () => {
        plugged.in = false;
        picture();
        picture();
      });
      step("a key", () => key("keydown", "KeyD"));
      step("and one more", () => key("keydown", "KeyW"));
      step("the other way, and that is no brake", () => {
        key("keyup", "KeyW");
        key("keydown", "KeyS");
      });
      step("on foot those keys only walk", () => {
        me.hero.car = null;
      });
    } finally {
      steers("stick", "turns");
      steers("keys", "turns");
    }
  });
});

describe("what comes and goes", () => {
  /** What the police line says, and when that changes, in milliseconds. */
  const reads = (seconds: number) => {
    let last = "";
    for (let t = 0; t < seconds * 1000; t += BEAT) {
      beat();
      const own = [...place.querySelectorAll<HTMLElement>(".cod-law strong, .cod-caller")];
      const says = own.map((e) => e.textContent || `a caller at ${e.style.translate}`).join(", ");
      if (says !== last) lines.push(`  ${t}: ${says || "nothing"}`);
      last = says;
    }
  };
  const flies = (more: object | null) =>
    studio.pretend(me.town.systems.helicopters, "flying", more as never);
  story(
    "news of the police",
    () => law({ heat: 2, seen: true }),
    {},
    () => {
      const then = (what: string, does: () => void, seconds = 5) => {
        lines.push(what);
        act(does);
        reads(seconds);
      };
      then("flat tyres", () => sitsIn(car("merrow", { flat: true })));
      then("another car with flat tyres", () => sitsIn(car("merrow", { flat: true })));
      then("a bridge", () =>
        me.town.systems.desk.closed.push({ x: 0, y: 0, dx: 1, dy: 0, half: 9 }),
      );
      const calm = () => {
        law({ heat: 0 });
        me.town.systems.desk.closed.push({ x: 0, y: 0, dx: 1, dy: 0, half: 9 });
      };
      then("another bridge while nobody is after them", calm, 1);
      then("that is no news when somebody is, right after it", () => law({ heat: 2, seen: true }));
      then("nobody again", () => law({ heat: 0 }));
      then("heat 5", () => law({ heat: ALL_OUT, seen: true }));
      then("the light is on them, but nobody sees them", () => {
        law({ heat: ALL_OUT, seen: false });
        flies({ sees: true, army: false });
      });
      then("somebody does", () => law({ heat: ALL_OUT, seen: true }));
      then("it goes", () => flies(null), 1);
      then("the helicopter comes", () => flies({ sees: false, army: false }), 1);
      then("it sees them", () => flies({ sees: true, army: false }));
      then("it loses them", () => flies({ sees: false, army: false }), 1);
      then("it sees them again", () => flies({ sees: true, army: false }), 1);
      then("it goes", () => flies(null), 1);
      then("heat 6", () => law({ heat: ARMY, seen: true }));
      then("one of the army sees them", () => flies({ sees: true, army: true }));
      then("two things at once: the last one counts", () => {
        flies(null);
        law({ heat: 2, seen: true });
      });
      then("they lost them", () => law({ heat: 0 }));
      then("heat again, and caught", () => law({ heat: 2, seen: true }), 1);
      then("in handcuffs", () => law({ heat: 2, cuffs: true }), 1);
      then("and free", () => law({ heat: 0 }), 1);
      then("heat once more", () => law({ heat: 2, seen: true }), 1);
      then("it goes while they are in a shop", () => {
        // Of the shop itself nothing counts here, only that they are in one. So nothing is for sale, and nobody asks for more.
        const none = () => null;
        is({ inside: { unit: { title: PLACE }, room: {} }, held: true, whereabouts: () => ({}) });
        is({ offer: none, place: none, board: none, tillHere: none, breakHere: none });
        is({ canLeap: () => false, canClimb: () => false, unwanted: null, watched: null });
        law({ heat: 0 });
      });
      then("an officer has them", () => {
        is({ inside: null, held: false });
        law({ heat: 2, seen: true, grip: 0.5 });
      });
      then("and that is it", () => is({ arrested: true }), 1);
    },
  );
  story(
    "who holds on to them, and who calls",
    () => law({ heat: 2, seen: true, grip: 0.5 }),
    {},
    () => {
      const then = (what: string, does: () => void) => {
        lines.push(what);
        act(does);
        reads(0.2);
      };
      then("on foot", () => {});
      then("in a car", () => sitsIn(car("merrow")));
      then("in a boat", () => sitsIn(car("bobber", { h: -1.1 })));
      then("in the water", () => Object.assign(me.hero, { car: null, swims: true }));
      then("in a station", () => {
        law({ heat: 2, seen: true });
        Object.assign(me.hero, { swims: false });
        is({ grab: 0.4 });
      });
      then("somebody far away calls", () => {
        is({ grab: 0 });
        law({ caller: { x: me.hero.x + 500, y: me.hero.y - 100, left: 3 } });
      });
      then("guards", () => {
        law({});
        is({ security: { news: { what: "after", at: me.now } } });
      });
      then("nobody", () => is({ security: { news: { what: "after", at: me.now - 5 } } }));
    },
  );

  /** Of what is on the screen, all that was not there a step before. Of something new only its top. */
  story(
    "what is a new element",
    () => {},
    { fingers: true },
    () => {
      const known = new WeakSet<Element>();
      const fresh = (): string[] => {
        const all = [...place.querySelectorAll("*")].filter((el) => !known.has(el));
        const tops = all.filter((el) => !el.parentElement || known.has(el.parentElement));
        for (const el of all) known.add(el);
        const nameOf = (el: Element) => [el.tagName.toLowerCase(), ...el.classList].join(".");
        return tops.map(nameOf);
      };
      known.add(place);
      fresh();
      const then = (what: string, does: () => void) => {
        act(does);
        beat();
        lines.push(`${what}: ${fresh().join(", ") || "nothing"}`);
      };
      const comes = (name: string) =>
        is({ whereabouts: () => ({ shop: { ...PLACE, name, sort: "Burgers" }, area: null }) });
      const wins = (times: number) => is({ combo: { times, part: 0.5 } });
      const finds = (times: number) => is({ found: { what: "cash", times } });
      const hauls = (times: number) => is({ haul: { text: "A watch", times } });
      then("nothing happens", () => {});
      then("a shop", () => comes("One"));
      then("the same shop", () => comes("One"));
      then("another shop", () => comes("Two"));
      then("something found", () => finds(1));
      then("the same thing again", () => finds(2));
      then("a room of a hotel", () => hauls(1));
      then("the next room", () => hauls(2));
      then("a combo", () => wins(2));
      then("it goes on", () => is({ combo: { times: 2, part: 0.2 } }));
      then("a longer one", () => wins(3));
      then("an empty gun", () => {
        me.fight.wear(ARMS.map(() => 0));
        Object.assign(me.fight, { armed: numberOfArm("rifle"), clicks: 1 });
      });
      then("it clicks again", () => Object.assign(me.fight, { clicks: 2 }));
      then("the phone comes out", () => click(the(".cod-clock")));
      then("another shop meanwhile", () => comes("Three"));
      then("the phone goes away", () => click(the(".cod-phone-away")));
      then("they get in", () => sitsIn(car("merrow")));
      then("beside a friend", () =>
        is({ patient: () => ({ name: "Ann" }), tending: { id: "p1", t: 1 }, aids: 4 }),
      );
      then("the friend is up", () => is({ patient: () => null, tending: null }));
      then("the car sinks", () => is({ sinking: { left: 0.4, under: false } }));
      then("they get out", () => {
        me.hero.car = null;
        is({ sinking: null });
      });
      then("a fence", () => is({ canClimb: () => true }));
      then("no fence", () => is({ canClimb: () => false }));
      then("with keys", () => key("keydown", "KeyW"));
      then("the weapons open", () => key("keydown", "KeyQ"));
      then("another shop while they are open", () => comes("Four"));
      lines.push(`they are still open: ${look().weapons}`);
      then("a finger instead", () => finger(PAD, "pointerdown"));
      then("a guard stares", () =>
        is({ watched: { nerves: 2, blind: false, card: 1, told: false } }),
      );
      then("they are thrown out", () => is({ watched: null, evicted: true }));
      then("down", () => vitals({ condition: "down", left: 9, health: 0 }));
      then("up", () => vitals({ condition: "up", health: 50 }));
    },
  );
});

describe("the phone", () => {
  const goal = () => ({ name: "The bank", x: me.hero.x + 200, y: me.hero.y });
  const own: App = {
    ...{ id: "chat", name: "Chat", colour: "#fff", icon: <g /> },
    screen: (_, open, lead) => (
      <>
        <button type="button" id="leads" onClick={() => lead(goal())} />
        <button type="button" id="opens" onClick={() => open("station")} />
      </>
    ),
  };
  story(
    "what its apps do",
    () => {},
    {},
    () => {
      props = { ...props, apps: [own] };
      step("the apps of the room come in", draw);
      const opens = (name: string) =>
        step(name, () => {
          if (!find(".cod-phone")) click(the(".cod-clock"));
        });
      const taps = (what: string, where: string) => step(what, () => click(the(where)));
      const app = (n: number) => `.cod-apps li:nth-child(${n}) button`;
      opens("out it comes");
      taps("the second app", app(2));
      taps("pick a spot", ".cod-pick-spot");
      taps("away", ".cod-phone-x");
      opens("out it comes");
      taps("the second app", app(2));
      taps("the first place in its list", ".cod-places button");
      step("a moment later", () => wait(BEAT));
      lines.push(`they go to: ${find(".cod-going small")?.textContent}`);
      opens("out it comes");
      taps("the third app", app(3));
      taps("pick a spot", ".cod-pick-spot");
      taps("back", ".cod-phone-bar button");
      taps("the radio", app(4));
      taps("the second station", ".cod-stations label:nth-child(3) input");
      step("a moment later", () => wait(BEAT));
      taps("back", ".cod-phone-bar button");
      taps("one of the room", app(5));
      taps("it opens another one", "#opens");
      taps("back", ".cod-phone-bar button");
      taps("one of the room", app(5));
      taps("it leads them somewhere", "#leads");
      step("a moment later", () => wait(BEAT));
      lines.push(`they go to: ${find(".cod-going small")?.textContent}`);
      taps("what leads them", ".cod-going");
      taps("away", ".cod-phone-away");
      taps("the small map", ".cod-minimap");
      taps("away", ".cod-phone-away");
      step("the next station", () => key("keydown", "KeyC"));
      step("a moment later", () => wait(BEAT));
      taps("the button of the radio", ".cod-radio");
      step("a moment later", () => wait(BEAT));
    },
  );
  story(
    "what it sounds like when somebody writes",
    () => {},
    {},
    () => {
      const says = (news: number) => () => {
        props = { ...props, apps: [{ ...own, news }] };
        draw();
      };
      step("nothing new", says(0));
      step("two new ones", says(2));
      step("the same", says(2));
      step("one was read", says(1));
      step("and one more", says(2));
      step("one while the phone comes out", () => {
        click(the(".cod-clock"));
        props = { ...props, apps: [{ ...own, news: 3 }] };
        root.render(<Play {...props} />);
      });
    },
  );
  test("something new is another clock, so it shakes again", () => {
    shows(() => {});
    const says = (news: number) => {
      props = { ...props, apps: [{ ...own, news }] };
      draw();
      return the(".cod-clock");
    };
    const none = the(".cod-clock");
    const one = says(1);
    expect(one).not.toBe(none);
    beat();
    expect(says(1)).toBe(one);
    expect(says(2)).not.toBe(one);
    gone();
  });
  test("what was there before they came in is not heard", () => {
    shows(() => {});
    gone();
    props = { ...props, apps: [{ ...own, news: 2 }] };
    asked = [];
    mounts();
    expect(the(".cod-clock").dataset.news).toBe("true");
    expect(asked.filter((one) => one.startsWith("sound"))).toEqual([]);
    gone();
  });
  test("what leads them opens the app that does so", () => {
    shows(() => {});
    const app = (n: number) => `.cod-apps li:nth-child(${n}) button`;
    for (const [n, name] of [
      [2, "Navigate"],
      [3, "Transit"],
    ] as const) {
      for (const where of [".cod-clock", app(n), ".cod-places button"])
        act(() => click(the(where)));
      // Navigate puts the phone away by itself, and Transit stays there. What leads them has to take it out.
      const away = find(".cod-phone-away");
      if (away) act(() => click(away));
      expect(find(".cod-phone")).toBeNull();
      for (let k = 0; k < 20 && !find(".cod-going"); k++) beat();
      beat();
      act(() => click(the(".cod-going")));
      expect(the(".cod-phone").getAttribute("aria-label")).toBe(name);
      act(() => click(the(".cod-phone-away")));
    }
    gone();
  });
});

describe("in a shop and at a table", () => {
  const FIT = { name: "T-shirt", price: 40, worn: "top", now: 2, own: [10, 20, 30] };
  const GOODS = shopKind("burger")
    .goods.slice(0, 2)
    .map((g) => ({ ...g, price: 40 }));
  /** Both cost $40. */
  const SOLD: Record<string, object> = {
    "a colour": { fitting: FIT },
    "what is for sale": { offer: () => ({ shop: PLACE.name, slogan: "", goods: GOODS }) },
  };
  const LIST = ".cod-play-goods";
  /** Without the colour that they wear already, and the way back. */
  const mayBuy = () => {
    const all = [...place.querySelectorAll<HTMLButtonElement>(`${LIST} button:not([data-now])`)];
    return all.filter((b) => !b.disabled && !b.closest("[data-back]")).length > 0;
  };
  /** A controller says by itself what its buttons do. So where it is used, no number of a key stands there. */
  const numbers = (where: string) => {
    const many = () => place.querySelectorAll(`${where} kbd`).length;
    const before = many();
    act(plugs);
    act(() => {
      plugged.down.add("l3");
      picture();
    });
    const now = many();
    act(() => {
      plugged.in = false;
      picture();
      picture();
    });
    return { before, now };
  };
  test.each(Object.keys(SOLD))("the team pays for %s, or they do it themselves", (name) => {
    shows(() => is({ ...SOLD[name], team: null, score: 40 }));
    const mayWith = (team: number | null, score: number) => {
      act(() => is({ team, score }));
      beat();
      return mayBuy();
    };
    expect(mayBuy()).toBe(true);
    expect(mayWith(null, 39)).toBe(false);
    expect(mayWith(40, 0)).toBe(true);
    expect(mayWith(39, 500)).toBe(false);
    const { before, now } = numbers(LIST);
    expect(before).toBeGreaterThan(1);
    expect(now).toBe(0);
    gone();
  });
  test("a table knows the names of who else sits there, and with what they play", () => {
    const table = {
      ...{ game: "moneywheel", way: "colours", phase: "bet", turn: 0, swings: false, n: 0 },
      ...{ hangs: { at: 0, peg: 0 }, roll: null, seat: 0, left: null, of: 20, chips: [5, 10] },
      ...{ most: 100, ready: false, again: 0, round: 0, won: 0, bet: 0, gain: 0, sum: 0 },
      ...{ mine: [], before: [], mates: [[1, "p2"]] },
      others: [{ seat: 1, bets: [[0, 10]], ready: false, gain: 0 }],
    } as unknown as TableView;
    // There is no graphics card in here, so the wheel says that it needs a newer browser. The buttons are there.
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      shows(() => {
        const seat = { shop: {}, place: {}, stool: 0, t: 0, idle: 0 };
        is({ seat, place: () => PLACE, table, score: 500 });
        const ann = { id: "p2", name: "Ann", colour: [90, 200, 120] };
        studio.pretend(studio.view, "others", [ann] as never);
      });
      expect(the(".cod-bigwheel-low button").getAttribute("aria-label")).toContain("Ann has $10");
      const { before, now } = numbers(".cod-bettable-bar");
      expect(before).toBeGreaterThan(1);
      expect(now).toBe(0);
    } finally {
      gone();
      error.mockRestore();
    }
  });
});

describe("the parts of the screen", () => {
  test("no two have the same name in the list: React would mix them up", () => {
    expect(new Set(HUD.map(({ id }) => id)).size).toBe(HUD.length);
  });
  test("another hint is another box, so it comes in again", () => {
    shows(() => {});
    let now = "";
    studio.pretend(Coach.prototype, "look", () => now as never);
    const says = (id: string) => {
      now = id;
      beat();
      return the(".cod-hint");
    };
    const first = says("steal");
    expect(says("steal")).toBe(first);
    expect(says("cash")).not.toBe(first);
    gone();
  });
  test("the police say nothing to somebody whose car goes down", () => {
    shows(() => {
      sitsIn(car("merrow"));
      law({ heat: 2, seen: true, grip: 0.5 });
    });
    const says = () =>
      [...place.querySelectorAll<HTMLElement>(".cod-law")].map((e) => e.dataset.kind);
    expect(says()).toEqual(["grip"]);
    act(() => is({ sinking: { left: 0.4, under: false } }));
    beat();
    expect(says()).toEqual(["water"]);
    gone();
  });
  test("a mouse takes nothing from a finger that holds a button", () => {
    shows(() => is({ special: () => "Water" }));
    act(() => finger(".cod-play-held", "pointerdown", 500, 300));
    expect(studio.view.wish().special).toBe(true);
    act(() => mouse("pointerdown", 200, 200));
    expect(studio.view.wish().special).toBe(true);
    gone();
  });
});

/** A part of the screen that writes down which input it got, and how often its effect began. */
const probed = { got: [] as HudNow["input"][], begins: 0 };
function Probe({ input }: HudNow) {
  probed.got.push(input);
  // biome-ignore lint/correctness/useExhaustiveDependencies: this is what it counts
  useEffect(() => void probed.begins++, [input]);
  return null;
}

describe("how it begins and ends", () => {
  /** Who listens, and what repeats, in the order in which it begins and ends. */
  function hears(during: () => void): string[] {
    const heard: string[] = [];
    const all = [window, document] as const;
    const back = all.flatMap((on) =>
      (["addEventListener", "removeEventListener"] as const).map((does) => {
        const real = on[does].bind(on) as (...all: unknown[]) => void;
        const spy = vi.spyOn(on, does as "addEventListener").mockImplementation(((
          type: string,
          call: unknown,
          how: unknown,
        ) => {
          const first =
            how === true || (how as { capture?: boolean } | undefined)?.capture === true;
          const where = on === window ? "window" : "document";
          heard.push(`${does.slice(0, -13)} ${where} ${type}${first ? ", before all others" : ""}`);
          real(type, call, how);
        }) as never);
        return () => spy.mockRestore();
      }),
    );
    // On an element only that of the touches counts: React listens to everything else.
    const { addEventListener: adds } = EventTarget.prototype;
    const whole = function (this: HTMLElement, ...all: Parameters<typeof adds>) {
      if (all[0] === "touchstart" && this.matches(".cod-play")) heard.push("add screen touchstart");
      adds.apply(this, all);
    };
    Object.assign(HTMLElement.prototype, { addEventListener: whole });
    const [every, stop] = [globalThis.setInterval, globalThis.clearInterval];
    globalThis.setInterval = ((call: () => void, ms: number) => {
      heard.push(`every ${ms}`);
      return every(call, ms);
    }) as never;
    globalThis.clearInterval = ((id: number) => {
      heard.push("no longer every so often");
      stop(id);
    }) as never;
    try {
      during();
    } finally {
      for (const b of back) b();
      Reflect.deleteProperty(HTMLElement.prototype, "addEventListener");
      Object.assign(globalThis, { setInterval: every, clearInterval: stop });
    }
    return heard;
  }
  told.add("who listens");
  test("who listens, in their order", () => {
    shows(() => {});
    gone();
    const begins = hears(mounts);
    const ends = hears(gone);
    holds("who listens", ["it begins", ...begins, "it ends", ...ends]);
  });
  test("in a room they go on when this closes, and on the page of the map maker they do not", () => {
    shows(() => {});
    expect(studio.view.play).toBe(me);
    gone();
    expect(studio.view.play).toBe(me);
    shows(() => {}, { alone: true });
    expect(studio.view.play).not.toBeNull();
    gone();
    expect(studio.view.play).toBeNull();
  });
  story(
    "back to the map",
    () => {},
    { alone: true },
    () => {
      step("Escape", () => key("keydown", "Escape"));
      step("the phone comes out", () => click(the(".cod-clock")));
      step("its last app", () => click(the(".cod-apps li:last-child button")));
    },
  );
  test("the day is that of the newest answer, and nobody to play with is no reason to fall over", () => {
    const DAY: DayNow = { day: 3, left: 95, banked: 1200, quota: 5000 };
    shows(() => {}, { day: DAY });
    expect(the(".cod-clock small").textContent).toBe("Day 3");
    props = { ...props, day: () => ({ ...DAY, day: 4 }) };
    draw();
    beat();
    expect(the(".cod-clock small").textContent).toBe("Day 4");
    gone();
    props = { ...props, begin: () => null };
    mounts();
    expect(the(".cod-play > footer").querySelectorAll("button").length).toBe(0);
    gone();
  });
  test("whoever leaves with a key down does not walk on", () => {
    shows(() => {});
    act(() => {
      key("keydown", "KeyW");
      key("keydown", "ShiftLeft");
    });
    expect(studio.view.wish()).toMatchObject({ gas: 1, run: true });
    const { wish } = studio.view;
    gone();
    expect(wish()).toMatchObject({ gas: 0, run: false });
  });
  test("a table in a casino measures itself once, and not at every look at the game", () => {
    const seat = { shop: {}, place: {}, stool: 0, t: 0, idle: 0 };
    shows(() => is({ seat, place: () => PLACE, table: null }));
    const { covered } = studio.view;
    expect(covered).toEqual({ right: 0, bottom: 1 });
    for (let n = 0; n < 3; n++) beat();
    expect(studio.view.covered).toBe(covered);
    gone();
  });

  test("a part gets the same input every time, so its effects do not begin again", () => {
    const list = HUD as HudPart[];
    list.push({ id: "probe", Show: Probe });
    try {
      shows(() => {});
      act(() => key("keydown", "KeyW"));
      act(() => finger(PAD, "pointerdown"));
      act(() => click(the(".cod-clock")));
      for (let n = 0; n < 3; n++) beat();
      expect(probed.got.length).toBeGreaterThan(5);
      expect([new Set(probed.got).size, probed.begins]).toEqual([1, 1]);
      // Whoever holds on to it after that gets no radio that nobody hears.
      expect(probed.got[0]?.listens.current).not.toBeNull();
    } finally {
      list.pop();
      gone();
    }
    expect(probed.got[0]?.listens.current).toBeNull();
  });
});

test("every stored story is still told", () => {
  const stored = Object.keys(JSON.parse(readFileSync(PINS, "utf8")));
  // Whose name is only in there: its story is gone. Take it out, or look for what stopped telling it.
  expect(stored.filter((name) => !told.has(name))).toEqual([]);
  expect(told.size).toBeGreaterThan(50);
});
