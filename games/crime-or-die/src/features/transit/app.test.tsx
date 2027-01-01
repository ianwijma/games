// @vitest-environment jsdom
/**
 * Transit on the phone, word by word: the one line under the minimap, the app itself, and what leads somebody at all. The trips go over
 * lines on paper: `play/testtransit.ts`. What the plan decides: `play/tripplan.test.ts`.
 */
import { act, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import type { Hands, OwnNow } from "../../designer/apppart";
import { type Leads, useGuide } from "../../designer/navigate";
import { OWN_APPS } from "../../designer/ownapps";
import { outline } from "../../designer/testscreen";
import type { Journey, Leg, Ride } from "../../map/journey";
import type { Goal } from "../../play/goal";
import type { World } from "../../play/world";
import { sayTransit } from "./app-trip";
import type { Step, Transit } from "./rules-plan";
import { numberOn, paperFerry, planner, spotAt, turned } from "./testtransit";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}
const paper = paperFerry(turned);
const { city } = paper;

let box: HTMLElement;
let root: Root;
let time = 0;
beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
  time = 50_000;
  vi.spyOn(performance, "now").mockImplementation(() => time);
  box = document.createElement("div");
  document.body.append(box);
  root = createRoot(box);
});
afterEach(() => {
  act(() => root.unmount());
  box.remove();
  vi.restoreAllMocks();
  vi.useRealTimers();
  globalThis.IS_REACT_ACT_ENVIRONMENT = false;
});
const draws = (what: ReactElement) => act(() => root.render(what));
const shown = () => [...box.children].flatMap((el) => outline(el));

const place = (name: string, more = {}) => ({
  ...{ name, x: 0, y: 0, island: 0, stop: 1 },
  ...more,
});
/** A ride with one of the lines on paper. */
const rideOf = (line: number, more: Partial<Ride> = {}): Ride => ({
  ...{ kind: "ride", from: place("Alder North"), to: place("Alder South"), island: 0, line },
  ...{ system: "metro", title: "M1", towards: "Alder South", stops: 2, wait: 35, seconds: 103 },
  ...{ leaves: 0, every: 130, paths: [] },
  ...more,
});
const walkOf = (metres: number, more: Partial<Leg> = {}): Leg =>
  ({
    ...{ kind: "walk", from: place("Start", { stop: -1 }), to: place("Alder North") },
    ...{ metres, seconds: metres / 4, path: new Float32Array() },
    ...more,
  }) as Leg;
const M1 = "rgb(255 92 160)";
const FERRY = "rgb(28 158 158)";

describe("under the minimap", () => {
  const says = (
    step: Step,
    { inside = false, at = 0, legs = [walkOf(300)], goal = "Home", metres = 320 } = {},
  ) => {
    const world = {
      flow: { city },
      travels: inside ? { now: { kind: "station" } } : { now: null },
    };
    const plan = { goal: goal ? { name: goal } : null, step, journey: { legs }, at };
    return sayTransit(world as unknown as World, plan as unknown as Transit, { metres } as never);
  };
  const line = (title: string, about: string, colour?: string) => ({
    ...{ by: "transit", title, about, end: null },
    ...(colour && { colour }),
  });
  const ride = rideOf(0);

  test("nothing when they go nowhere", () => {
    expect(says({ do: "last" }, { goal: "" })).toBeNull();
  });

  test("how far it is to the stop, and by which exit. Out of a station first the way out", () => {
    const to = { do: "walk", to: "Alder North" } as const;
    expect(says(to)).toEqual(line("320 m", "To Alder North"));
    expect(says({ ...to, exit: "B" }, { metres: 1240 })).toEqual(
      line("1.2 km", "To Alder North, exit B"),
    );
    expect(says(to, { inside: true })).toEqual(line("Go out", "To Alder North"));
    const legs = [walkOf(1), ride, walkOf(200, { from: place("Alder South", { exit: "C" }) })];
    expect(says({ do: "last" }, { inside: true, legs, at: 2 })).toEqual(
      line("Out by exit C", "Home"),
    );
    expect(says({ do: "last" }, { legs, at: 2 })).toEqual(line("320 m", "Home"));
    // The exit is that of the leg they are at.
    expect(says({ do: "last" }, { inside: true, legs })).toEqual(line("Go out", "Home"));
  });

  test("what to wait for and how long, in the colour of its line", () => {
    const wait = { do: "wait", ride, towards: "Alder South", seconds: 65, over: false } as const;
    expect(says(wait)).toEqual(line("M1 in 1:05", "To Alder South", M1));
    expect(says({ ...wait, seconds: 0 })).toEqual(line("Get on M1", "To Alder South", M1));
    expect(says({ ...wait, seconds: 0, over: true })).toEqual(
      line("On the other side", "M1 to Alder South", M1),
    );
    const tram = rideOf(3, { system: "tram", title: "T1" });
    expect(says({ do: "platform", ride: tram, towards: "Alder Kerb" })).toEqual(
      line("Go to the platform", "T1 to Alder Kerb", "rgb(246 178 62)"),
    );
    const bus = rideOf(5, { system: "bus", title: "Bus B1" });
    expect(says({ ...wait, ride: bus, towards: "Alder Lock" })?.title).toBe("Bus B1 in 1:05");
    // On the other island the same line has another number, and that number is another line here.
    const there = rideOf(numberOn(1, 2), { island: 1, system: "express", title: "E1" });
    expect(says({ ...wait, ride: there, towards: "Birch Pier" })?.title).toBe("E1 in 1:05");
  });

  test("when to get off", () => {
    const on = (stops: number) => says({ do: "ride", ride, stops })?.title;
    expect([on(0), on(1), on(2), on(7)]).toEqual([
      ...["Get off here", "Off at the next stop", "Off in 2 stops", "Off in 7 stops"],
    ]);
    expect(says({ do: "ride", ride, stops: 1 })).toEqual(
      line("Off at the next stop", "Alder South", M1),
    );
    expect(says({ do: "off", at: "Alder Market" })).toEqual(
      line("Off at the next stop", "Alder Market"),
    );
    expect(says({ do: "nothing" })).toEqual(line("No way there", "Home"));
  });

  test("the ferry is no line of an island, and has its own colour", () => {
    const sail = rideOf(7, {
      ...{ system: "ferry", title: "Ferry", towards: "Birch", to: place("Birch landing") },
    });
    expect(says({ do: "board", ride: sail, here: true, seconds: 20 })).toEqual(
      line("Go on board", "Leaves in 0:20", FERRY),
    );
    expect(says({ do: "board", ride: sail, here: false, seconds: 80 })).toEqual(
      line("Ferry in 1:20", "To Birch", FERRY),
    );
    expect(says({ do: "sail", ride: sail, seconds: 45 })).toEqual(
      line("There in 0:45", "Birch landing", FERRY),
    );
    expect(says({ do: "sail", ride: sail, seconds: 0 })?.title).toBe("Get off here");
  });
});

describe("the app", () => {
  const app = OWN_APPS.find((a) => a.id === "transit");
  if (!app) throw new Error("It is not on the phone");
  const { Screen } = app;
  const opens = (transit: object, going: object | null, world: object = planner(paper).world) => {
    const [stop, go, open] = [vi.fn(), vi.fn(), vi.fn()];
    const leads = { transit: { goal: null, journey: null, at: 0, ...transit }, going, go, stop };
    draws(<Screen {...({ world, leads, open } as unknown as OwnNow & Hands)} />);
    return { stop, go, open };
  };
  const button = (name: string) => {
    const own = [...box.querySelectorAll("button")].find((b) => b.textContent?.startsWith(name));
    if (!own) throw new Error(`There is no button ${name}`);
    return own;
  };
  const press = (name: string) => act(() => button(name).click());

  test("its tile", () => {
    const { id, name, colour, icon } = app;
    expect([id, name, colour]).toEqual(["transit", "Transit", "#ff9f43"]);
    draws(<svg aria-hidden="true">{icon}</svg>);
    expect(box.querySelector("path")?.getAttribute("d")).toMatch(/^M7 1.500h10a3 3 0 0 1 3 3V16/);
  });

  test("on their way: what to do now, the whole trip, and the map", () => {
    const journey: Journey = {
      ...{ seconds: 205, onFoot: 311 },
      legs: [
        walkOf(60),
        rideOf(0),
        walkOf(38, { from: place("Alder South"), to: place("x", { stop: -1 }) }),
      ],
    };
    const going = { title: "M1 in 0:20", about: "To Alder South", colour: M1 };
    const { stop, open } = opens({ goal: { name: "Home" }, journey, at: 1 }, going);
    const text = shown();
    expect(text.slice(0, 6)).toEqual([
      `div.cod-under-way[style=border-color: rgb(255, 92, 160);]`,
      "  p",
      `    small "To Home"`,
      `    b "M1 in 0:20"`,
      `    span "To Alder South"`,
      `  button "Stop"`,
    ]);
    expect(box.querySelector(".cod-app-note")?.textContent).toBe("3:25 in all, 5:11 on foot");
    const legs = [...box.querySelectorAll(".cod-legs > li")];
    expect(legs.map((l) => l.getAttribute("aria-current"))).toEqual([null, "step", null]);
    expect(legs[2]?.textContent).toContain("To Home");
    press("Stop");
    expect(stop).toHaveBeenCalledTimes(1);
    press("See it on the map");
    act(() => legs[1]?.querySelector("button")?.click());
    expect(open.mock.calls).toEqual([["map"], ["map"]]);
  });

  test("before there is a plan, when only walking is left, and where nobody can walk", () => {
    opens({ goal: { name: "Home" } }, null);
    expect(shown()).toEqual([
      "div.cod-under-way",
      "  p",
      `    small "To Home"`,
      `    b "One moment"`,
      "    span",
      `  button "Stop"`,
      `button.cod-pick-spot "See it on the map"`,
    ]);
    const note = (journey: Partial<Journey>) => {
      opens({ goal: { name: "Home" }, journey: { seconds: 90, onFoot: 90, ...journey } }, null);
      return box.querySelector(".cod-app-note")?.textContent;
    };
    expect(note({ legs: [walkOf(360)] })).toBe(
      "Walking is quicker than anything that drives there.",
    );
    expect(note({ onFoot: null, legs: [walkOf(9), rideOf(0)] })).toBe("1:30 in all");
  });

  test("without a trip: pick a place, or a spot on the map", () => {
    const { world, hero, travels } = planner(paper);
    hero.x += 1;
    const { go, open } = opens({}, null, world);
    expect(box.querySelector(".cod-app-note")?.textContent).toBe(
      "Pick where to go. It says what to take, and where to get off.",
    );
    press("Pick a spot on the map");
    expect(open.mock.calls).toEqual([["map"]]);
    press("Metro");
    const at = travels.closest("metro", hero.x, hero.y);
    expect(go.mock.calls).toEqual([["transit", { name: "Metro", x: at?.x, y: at?.y }]]);
    expect(box.querySelector("[role=status]")).toBeNull();
    // What is not in this city is not in the list to go to.
    vi.spyOn(travels, "closest").mockReturnValue(null);
    press("Tram");
    expect(go).toHaveBeenCalledTimes(1);
    expect(box.querySelector("[role=status]")?.textContent).toBe("Tram is not in this city");
  });
});

let leads: Leads | null = null;
function Lead({ world }: { world: World | null }) {
  leads = useGuide(world, sayTransit);
  return null;
}

describe("what leads somebody", () => {
  const own = (): Leads => {
    if (!leads) throw new Error("Nobody leads them");
    return leads;
  };
  /** The screen looks again, so many seconds later. */
  const beat = (who: ReturnType<typeof planner>, seconds = 0.12) => {
    time += seconds * 1000;
    who.world.time = who.clock.now += seconds;
    act(() => void vi.advanceTimersByTime(120));
  };
  const goalAt = (along: number, left: number): Goal => {
    const [x, y] = spotAt(along, left);
    return { name: "Home", x, y };
  };

  test("the same plan for as long as they are in this world, and another one in the next", () => {
    const [ann, bob] = [planner(paper), planner(paper)];
    draws(<Lead world={null} />);
    expect(leads).toBeNull();
    draws(<Lead world={ann.world} />);
    const { transit, guide } = own();
    own().go("transit", goalAt(1290, 30));
    beat(ann);
    draws(<Lead world={ann.world} />);
    beat(ann, 1);
    expect([own().transit, own().guide]).toEqual([transit, guide]);
    expect(own().transit).toBe(transit);
    const { journey } = transit;
    expect(journey).not.toBeNull();
    draws(<Lead world={bob.world} />);
    expect(own().transit).not.toBe(transit);
    expect([own().transit.goal, own().transit.journey]).toEqual([null, null]);
    // The one of before is still there, but nobody looks at it any more.
    beat(ann, 30);
    expect(transit.journey).toBe(journey);
  });

  test("one app at a time, and it says who leads and what comes of it", () => {
    const ann = planner(paper);
    draws(<Lead world={ann.world} />);
    ann.puts(...spotAt(150, 20));
    own().waypoint.set(goalAt(900, 900));
    own().go("transit", goalAt(1290, 30));
    beat(ann);
    expect(own().waypoint.goal).toBeNull();
    expect(own().going).toMatchObject({ by: "transit", end: null });
    expect([own().transit.goal?.name, own().guide.goal?.name]).toEqual(["Home", "Alder North"]);
    // Navigate takes over, and Transit forgets its trip.
    own().go("navigate", goalAt(300, 200));
    beat(ann);
    expect([own().transit.goal, own().guide.goal?.name]).toEqual([null, "Home"]);
    expect(own().going).toMatchObject({ by: "navigate", about: "Home", end: null });
    own().stop();
    beat(ann);
    expect([own().guide.goal, own().going]).toEqual([null, null]);
  });

  test("it says for five seconds that they are there, for the app that led them", () => {
    const ann = planner(paper);
    draws(<Lead world={ann.world} />);
    const goal = goalAt(300, 200);
    own().go("transit", goal);
    beat(ann);
    ann.puts(goal.x, goal.y);
    // At the first look: the guide looks first, and then the trip knows of it already.
    beat(ann);
    const there = { by: "transit", title: "You are there", about: "Home", end: "there" };
    expect(own().going).toEqual(there);
    beat(ann, 4.5);
    expect(own().going).toEqual(there);
    beat(ann, 0.6);
    expect(own().going).toBeNull();
  });

  test("a friend who leaves is gone, and the line is drawn again only when it says something else", () => {
    const ann = planner(paper);
    const [x, y] = spotAt(300, 200);
    const bo = { id: "b", name: "Bo", x, y, h: 0, shop: 0, state: "walk" } as const;
    ann.world.friends = [bo];
    draws(<Lead world={ann.world} />);
    own().go("transit", { name: "Bo", friend: "b", x, y });
    beat(ann);
    beat(ann);
    const { going } = own();
    expect(going).toMatchObject({ by: "transit", about: "Bo" });
    beat(ann);
    expect(own().going).toBe(going);
    ann.hero.x += 200;
    beat(ann);
    expect(own().going).not.toEqual(going);
    ann.world.friends = [];
    beat(ann);
    expect(own().going).toEqual({
      ...{ by: "transit", title: "Left the city", about: "Bo", end: "gone" },
    });
  });

  test("a job or a map leads them through the world, until the screen is gone", () => {
    const ann = planner(paper);
    const explores = vi.spyOn(ann.world, "explore");
    draws(<Lead world={ann.world} />);
    act(() => ann.world.lead?.(goalAt(300, 200)));
    beat(ann);
    expect([own().guide.goal?.name, own().transit.goal]).toEqual(["Home", null]);
    act(() => ann.world.mark?.(goalAt(700, 200)));
    expect(own().waypoint.goal).toMatchObject({ name: "Home" });
    // The pin goes once they are there.
    ann.puts(...spotAt(700, 200));
    beat(ann);
    expect(own().waypoint.goal).toBeNull();
    // At every look a few houses are worked out as well.
    expect(explores.mock.calls).toEqual([[4], [4]]);
    draws(<Lead world={null} />);
    expect([ann.world.lead, ann.world.mark]).toEqual([null, null]);
    beat(ann);
    expect(explores).toHaveBeenCalledTimes(2);
  });
});
