// @vitest-environment jsdom
/** What the big map points out: which marks, where, in which colour, and in which order. See `marks.test.tsx`. */
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { BigMap, type Pin } from "../draw/bigmap";
import type { Mark } from "../draw/minimap";
import type { Squares } from "../draw/squares";
import type { World } from "../play/world";
import { CityMap } from "./citymap";
import type { Leads } from "./navigate";
import {
  AIM,
  askedOf,
  at,
  BUOY,
  BUYER,
  drives,
  FOAM,
  HELP,
  HOME,
  HULL,
  hit,
  LINE,
  leadsOf,
  ME,
  marked,
  other,
  PLACES,
  PRICE,
  pad,
  type Rgb,
  RIVAL,
  SACK,
  SAIL,
  SHUT,
  THINGS,
  TODO,
  VAULT,
  vehicle,
  WATER,
  WAY,
  WHITE,
} from "./testmarks";

const { CITY, worldOf, BAGS, oneOfAll, paper, frames } = marked();

let root: Root;
let box: HTMLElement;
let clock = 0;
/** What went wrong in something that listens to a finger. Without this it would stop all tests, and not only its own. */
let broke: unknown = null;
const breaks = (e: ErrorEvent) => {
  e.preventDefault();
  broke ??= e.error;
};

beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
  let number = 0;
  frames.clear();
  clock = 1000;
  vi.stubGlobal("requestAnimationFrame", (call: FrameRequestCallback) => {
    frames.set(++number, call);
    return number;
  });
  vi.stubGlobal("cancelAnimationFrame", (n: number) => frames.delete(n));
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(paper.pen as never);
  Object.assign(Element.prototype, { setPointerCapture() {} });
  broke = null;
  window.addEventListener("error", breaks);
  // The big map takes this much of the page: two metres for a pixel when it opens.
  for (const [side, long] of [
    ["clientWidth", 700],
    ["clientHeight", 350],
  ] as const) {
    Object.defineProperty(HTMLCanvasElement.prototype, side, { value: long, configurable: true });
  }
  box = document.createElement("div");
  document.body.append(box);
  root = createRoot(box);
});
afterEach(() => {
  act(() => root.unmount());
  box.remove();
  paper.read();
  Reflect.deleteProperty(HTMLCanvasElement.prototype, "clientWidth");
  Reflect.deleteProperty(HTMLCanvasElement.prototype, "clientHeight");
  Reflect.deleteProperty(Element.prototype, "setPointerCapture");
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
  globalThis.IS_REACT_ACT_ENVIRONMENT = false;
  window.removeEventListener("error", breaks);
  expect(broke).toBeNull();
});
type OwnLeads = ReturnType<typeof leadsOf>;

describe("the big map", () => {
  /** What it was told at the last picture. */
  interface Told {
    pins: Pin[];
    me: { x: number; y: number; dir: number } | null;
    lines: boolean;
    way: readonly number[];
    later: unknown;
    hunt: unknown;
    areas: unknown;
    size: readonly [number, number];
    dense: number;
  }
  let told: Told[] = [];
  let camera = { x: 0, y: 0, height: 0 };
  /** One more picture, so many milliseconds later. */
  const picture = (ms = 100) => {
    clock += ms;
    const all = [...frames.values()];
    frames.clear();
    act(() => {
      for (const call of all) call(clock);
    });
  };
  function shows(world: World, leads: OwnLeads = leadsOf({}), more?: () => string) {
    told = [];
    vi.spyOn(BigMap.prototype, "draw").mockImplementation(function (
      this: BigMap,
      ...[, size, dense, me, pins, lines, way = [], later, hunt, areas]
    ) {
      camera = this.camera;
      // What the real one keeps, so a finger knows where it is.
      Object.assign(this, { size });
      told.push({ pins: [...pins], me, lines, way, later, hunt, areas, size, dense });
      return false;
    });
    const squares = {} as Squares;
    const own = leads as unknown as Leads;
    act(() => root.render(<CityMap {...{ world, squares, leads: own }} {...(more && { more })} />));
    picture();
    return leads;
  }
  const last = (): Told => told[told.length - 1] as Told;
  /** Every pin as a line of text. */
  const pins = () =>
    last().pins.map(({ kind, colour, x, y, name, friend, bag }) => {
      const who = [friend && `friend ${friend}`, bag !== undefined && `bag ${bag}`].filter(Boolean);
      return [
        ...[`${kind} ${Math.round(x - ME.x)},${Math.round(y - ME.y)}`, colour.join(" "), name],
        ...who,
      ].join(" | ");
    });
  const line = (kind: Mark["kind"], colour: Rgb | undefined, spot: string, ...more: string[]) =>
    [`${kind} ${spot}`, colour?.join(" ") ?? "", ...more].join(" | ");
  const tap = (dx: number, dy: number) => {
    const canvas = box.querySelector("canvas") as HTMLCanvasElement;
    const spot = { clientX: 350 + dx, clientY: 175 + dy, pointerId: 1, bubbles: true };
    act(() => {
      canvas.dispatchEvent(new PointerEvent("pointerdown", spot));
      canvas.dispatchEvent(new PointerEvent("pointerup", spot));
    });
  };
  const button = (name: string) =>
    [...box.querySelectorAll("button")].find(
      (b) => (b.getAttribute("aria-label") ?? b.textContent) === name,
    ) as HTMLButtonElement;
  const press = (name: string) => act(() => button(name).click());

  const everything = () => worldOf({ ...PLACES(), ...THINGS() }, { ...WATER(), bags: BAGS });

  test("everything in view with its name, and what is theirs wherever it is", () => {
    shows(everything());
    expect(pins()).toEqual([
      line("ship", FOAM, "30,0", "Ferry to Cove"),
      line("ship", FOAM, "200,0", "Ferry to Hub"),
      line("chop", BUYER, "60,0", "The Press"),
      line("chop", BUYER, "50,0", "Near Chop"),
      line("chop", BUYER, "600,0", "Far Chop"),
      line("sail", SAIL, "0,60", "Race harbour, 3 boats"),
      line("sail", SAIL, "0,160", "Marina, 1 boats"),
      line("ship", HOME, "90,0", "Far Den, from the water"),
      line("ring", LINE, "-70,0", "Boat races"),
      line("ring", WHITE, "20,0", "The Ward"),
      line("ring", WHITE, "130,0", "Hospital"),
      line("bank", VAULT, "40,0", "Near Bank"),
      line("bank", VAULT, "300,0", "Far Bank"),
      line("chop", HOME, "-90,0", "Your car"),
      line("chop", HOME, "-900,0", "Your other car"),
      line("ship", HOME, "-901,0", "Your bobber"),
      line("chop", PRICE, "91,0", "Wanted: Merrow"),
      line("talk", TODO, "-60,0", "Ann"),
      line("talk", TODO, "-160,0", "Bob"),
      line("bag", SACK, "0,-40", "Bag with $1,500", "bag 4"),
      line("bag", SACK, "0,-900", "Bag with $20", "bag 5"),
      line("aim", AIM, "-61,0", "A shop"),
      line("aim", AIM, "-161,0", "Another"),
    ]);
    expect(last().areas).toEqual([{ ...at(91), r: 90 }]);
  });
  test("one of everything, each in its place in the order", () => {
    const job = { marks: [["goal", ME.x + 48, ME.y]] };
    shows(oneOfAll({ job }), leadsOf({ guide: at(50), own: at(52) }));
    expect(pins()).toEqual([
      line("ship", FOAM, "14,0", "Ferry to Cove"),
      line("chop", BUYER, "2,0", "Press"),
      line("chop", BUYER, "4,0", "Chop"),
      line("ship", BUYER, "6,0", "Dock"),
      line("sail", SAIL, "12,0", "Marina, 1 boats"),
      line("ship", HOME, "26,0", "Den, from the water"),
      line("ring", LINE, "20,0", "Boat races"),
      line("ring", WHITE, "56,0", "The Ward"),
      line("ring", WHITE, "130,0", "Hospital"),
      line("bank", VAULT, "8,0", "Bank"),
      line("den", HOME, "24,0", "Den"),
      line("ship", HULL, "62,0", "Container ship"),
      line("shut", SHUT, "42,0", "Closed by the police"),
      line("chop", HOME, "10,0", "Your car"),
      line("ship", HOME, "22,0", "Your bobber"),
      line("chop", PRICE, "60,0", "Wanted: Merrow"),
      line("talk", TODO, "16,0", "Ann"),
      line("bag", SACK, "28,0", "Bag with $1,500", "bag 4"),
      line("aim", AIM, "18,0", "A shop"),
      line("haul", TODO, "48,0", "What you are after"),
      line("ship", RIVAL, "44,0", "Rival"),
      line("goal", BUOY, "46,0", "Next buoy"),
      line("mate", [10, 20, 30], "54,0", "Friend a", "friend a"),
      line("goal", WAY, "52,0", ""),
      line("goal", WAY, "50,0", ""),
    ]);
  });
  test("a pier where somebody buys boats is a ship, and any other buyer a car", () => {
    const all = [pad("press", "A press", 2), pad("chop", "A chop", 3), pad("dock", "A dock", 1)];
    shows(worldOf({ dealers: { all } }));
    expect(pins().map((p) => p.split(" ")[0])).toEqual(["chop", "chop", "ship", "ring", "ring"]);
  });
  test("what stands still is only there from less than 3000 metres, and in view: 700 metres to each side, 350 up and down", () => {
    const all = [
      at(699),
      at(700),
      at(-699),
      at(-700),
      at(0, 349),
      at(0, 350),
      at(0, -349),
      at(0, -350),
    ];
    const list = all.map((s, k) => ({ what: "chop", name: `${k}`, ...s }));
    const ships = all.map((s) => ({ ...s }));
    const flow = { ...worldOf().flow, rounds: { ships: (t: number) => (t === 7 ? ships : []) } };
    const own = { ...worldOf().flow.city, islands: [{ ...CITY.islands[0], places: [] }] };
    const world = worldOf({ dealers: { all: list }, flow: { ...flow, city: own } });
    shows(world);
    const spots = ["699,0", "-699,0", "0,349", "0,-349"];
    const boats = spots.map((s) => line("ship", HULL, s, "Container ship"));
    const names = ["0", "2", "4", "6"];
    const chops = spots.map((s, k) => line("chop", BUYER, s, names[k] as string));
    expect(pins()).toEqual([...chops, ...boats]);
    camera.height = 2999;
    picture();
    expect(pins()).toHaveLength(16);
    camera.height = 3000;
    picture();
    expect(pins()).toHaveLength(8);
    expect(pins()[0]).toBe(line("ship", HULL, "699,0", "Container ship"));
  });
  test("the ships that sail their round, and then those that somebody is close to", () => {
    const flow = { ...worldOf().flow, rounds: { ships: () => [at(5)] } };
    const own = { ...worldOf().flow.city, islands: [{ ...CITY.islands[0], places: [] }] };
    const ships = { all: [{ car: at(6) }] };
    shows(worldOf({ flow: { ...flow, city: own } }, { ships }));
    expect(pins()).toEqual(["5,0", "6,0"].map((s) => line("ship", HULL, s, "Container ship")));
  });
  test("bridges that are closed, tasks, a race and friends, in this order", () => {
    const race = { mine: true, phase: "on", foes: [6] };
    const town = {
      systems: { races: { course: { start: at(5000) } } },
      ...{ numbered: () => at(800), closed: [at(5001)] },
    };
    const world = worldOf(
      {
        ...{ race, nextMark: at(600), job: { marks: [["foe", ME.x + 9, ME.y]] } },
        hits: [hit("A shop", 2)],
        givers: [{ name: "Ann", ...at(3) }],
        friends: [other("a", "drive", 4), other("b", "down", 5)],
      },
      town,
    );
    camera.height = 700;
    shows(world);
    expect(pins().slice(2)).toEqual([
      line("shut", SHUT, "5001,0", "Closed by the police"),
      line("talk", TODO, "3,0", "Ann"),
      line("aim", AIM, "2,0", "A shop"),
      line("spikes", TODO, "9,0", "Rivals"),
      line("ship", RIVAL, "800,0", "Rival"),
      line("goal", BUOY, "600,0", "Next buoy"),
      line("mate", [10, 20, 30], "4,0", "Friend a", "friend a"),
      line("hurt", HELP, "5,0", "Friend b", "friend b"),
    ]);
  });
  test("not the police themselves: those are only on the small map", () => {
    const loose = [{ vehicle: vehicle("patrol"), damage: 0, ...at(10) }];
    const town = { hasSiren: () => true, strips: [{ out: true, ...at(60) }], flying: at(5) };
    shows(worldOf({ loose }, town));
    expect(pins()).toHaveLength(2);
  });
  test("what stands still is looked up when it opens, and everything else every time", () => {
    const world = everything();
    const now = world as unknown as Record<string, unknown>;
    // And a job that ends while the map is open.
    now.job = { marks: [["goal", ME.x + 9, ME.y]] };
    shows(world);
    expect(pins()).toHaveLength(24);
    expect(pins().at(-1)).toBe(line("haul", TODO, "9,0", "What you are after"));
    now.job = null;
    Object.assign(world.town, { marinas: [], waterDoors: [] });
    Object.assign(world.town.systems.finds, { marks: [] });
    Object.assign(world.town.systems.races, { course: null });
    Object.assign(now, { ...PLACES(), banks: [], dens: [], hospitals: [], landings: [] });
    Object.assign(now, {
      dealers: { all: [] },
      ownCars: [],
      ownBoat: null,
      wanted: [],
      givers: [],
    });
    Object.assign(now, { hits: [] });
    picture();
    expect(pins()).toHaveLength(13);
    expect(last().areas).toEqual([]);
  });
  test("what it asks when it opens, and what it asks every time", () => {
    const { world, read } = askedOf(everything());
    shows(world);
    const first = read();
    picture();
    const every = read();
    expect(every).toEqual([
      ...["flow", "friends", "givers", "hits", "job", "ownBoat", "ownCars", "race"],
      ...["town.finds.marks", "town.systems", "wanted"],
    ]);
    expect(first.filter((name) => !every.includes(name))).toEqual([
      ...["banks", "dealers", "dens", "hospitals", "landings", "town.marinas", "town.waterDoors"],
    ]);
  });
  test("where they go: their waypoint, and what leads them there, also when a friend moves on", () => {
    const friends = [other("a", "drive", 77)];
    const own = { name: "Friend a", ...at(1), friend: "a" };
    const leads = leadsOf({ guide: { name: "B", ...at(20) }, own, way: [1, 2, 3, 4] });
    shows(worldOf({ friends }), leads);
    const flags = () => pins().filter((p) => p.startsWith("goal"));
    // Only a friend gives that flag a name.
    const [friend, spot] = [line("goal", WAY, "77,0", "Friend a"), line("goal", WAY, "20,0", "")];
    expect(flags()).toEqual([friend, spot]);
    // Both lie on top of all other pins.
    expect(pins().slice(-2)).toEqual([friend, spot]);
    expect(last().way).toEqual([1, 2, 3, 4]);
    // With Transit it is where that goes.
    leads.transit.goal = { name: "C", ...at(30) };
    picture();
    expect(flags()[1]).toBe(line("goal", WAY, "30,0", ""));
  });
  test("of a trip what comes after the walk that they are on", () => {
    const leads = leadsOf({});
    const [walk, ride] = [{ kind: "walk" }, { kind: "ride" }];
    leads.transit.journey = { legs: [walk, ride, walk] };
    shows(worldOf(), leads);
    expect(last().later).toEqual([ride, walk]);
    leads.transit.at = 1;
    picture();
    expect(last().later).toEqual([ride, walk]);
    leads.transit.at = 2;
    picture();
    expect(last().later).toEqual([]);
  });
  test("where they search, and only when somebody is after them", () => {
    const circle = { ...at(10), r: 200 };
    const law = { heat: 0, circle };
    shows(worldOf({ law }));
    expect(last().hunt).toBeNull();
    law.heat = 1;
    picture();
    expect(last().hunt).toEqual(circle);
  });
  test("who plays here: the way they walk, or the way of their car", () => {
    const world = worldOf();
    shows(world);
    expect(last().me).toEqual({ ...ME, dir: Math.PI / 2 });
    Object.assign(world.hero, { car: drives(3) });
    picture();
    expect(last().me).toEqual({ ...ME, dir: 2 });
  });
  test("a tap picks the pin under it with all that it knows, and else that spot", () => {
    const world = worldOf({ friends: [other("a", "drive", 100)] }, { bags: BAGS });
    const { waypoint } = shows(world);
    // Two metres for a pixel.
    tap(50, 0);
    expect(waypoint.set).toHaveBeenLastCalledWith({ name: "Friend a", ...at(100), friend: "a" });
    tap(0, -20);
    expect(waypoint.set).toHaveBeenLastCalledWith({
      name: "Bag with $1,500",
      ...at(0, -40),
      bag: 4,
    });
    tap(-200, 100);
    expect(waypoint.set).toHaveBeenLastCalledWith({ name: "Your spot", ...at(-400, 200) });
    expect(box.querySelector(".cod-citymap-goal")?.textContent).toContain(
      "Your spotMint Row, 450 m",
    );
    // The flag of that spot is no pin: a tap right beside it is another spot.
    picture();
    expect(pins().at(-1)).toBe(line("goal", WAY, "-400,200", ""));
    tap(-195, 100);
    expect(waypoint.set).toHaveBeenLastCalledWith({ name: "Your spot", ...at(-390, 200) });
  });
  test("a tap picks the closest pin, and of two that are just as close the first one", () => {
    const friends = [other("a", "drive", 100), other("b", "drive", 100), other("c", "drive", 110)];
    const { waypoint } = shows(worldOf({ friends }));
    tap(50, 0);
    expect(waypoint.set).toHaveBeenLastCalledWith(expect.objectContaining({ friend: "a" }));
    tap(54, 0);
    expect(waypoint.set).toHaveBeenLastCalledWith(expect.objectContaining({ friend: "c" }));
  });
  test("what it says of the spot they picked, and where its buttons lead", () => {
    const leads = shows(
      worldOf({ friends: [other("a", "drive", 100)] }),
      leadsOf({}),
      () => "more",
    );
    expect(box.querySelector(".cod-citymap-goal")?.textContent).toBe(
      "Tap a spot to set your waypoint",
    );
    tap(50, 0);
    // Of a friend not in which part of town they are: they move.
    const says = "Friend a100 m✕NavigateTransitmore";
    expect(box.querySelector(".cod-citymap-goal")?.textContent).toBe(says);
    press("Transit");
    const goal = expect.objectContaining({ name: "Friend a", ...at(100), friend: "a" });
    expect(leads.go).toHaveBeenLastCalledWith("transit", goal);
    expect(leads.waypoint.goal).toBeNull();
    tap(50, 0);
    press("Navigate");
    expect(leads.go).toHaveBeenLastCalledWith("navigate", goal);
    tap(50, 0);
    press("Take the waypoint away");
    expect(leads.waypoint.goal).toBeNull();
    expect(leads.go).toHaveBeenCalledTimes(2);
  });
  test("where something leads them, with a way to stop that. Not when they are there", () => {
    const leads = {
      ...leadsOf({}),
      going: { by: "navigate", title: "200 m", about: "Bank", end: null },
    };
    shows(worldOf(), leads as unknown as OwnLeads);
    expect(box.querySelector(".cod-citymap-goal")?.textContent).toBe("200 mBankStop");
    press("Stop");
    expect(leads.stop).toHaveBeenCalledTimes(1);
    Object.assign(leads, { going: { ...leads.going, end: "there" } });
    act(() =>
      root.render(
        <CityMap world={worldOf()} squares={{} as Squares} leads={leads as unknown as Leads} />,
      ),
    );
    expect(button("Stop")).toBeUndefined();
  });
  test("it stays with them until they drag it away, and its buttons", () => {
    let spot = ME;
    const world = worldOf({ focus: () => spot });
    shows(world);
    expect(camera).toEqual({ ...ME, height: 700 });
    spot = at(10);
    picture();
    expect(camera).toEqual({ ...at(10), height: 700 });
    const canvas = box.querySelector("canvas") as HTMLCanvasElement;
    const finger = (type: string, x: number) =>
      act(() => {
        const own = { clientX: x, clientY: 100, pointerId: 1, bubbles: true };
        canvas.dispatchEvent(new PointerEvent(type, own));
      });
    finger("pointerdown", 100);
    finger("pointermove", 105);
    // Too little: it goes back to them.
    picture();
    expect(camera.x).toBe(at(10).x);
    finger("pointermove", 150);
    finger("pointerup", 150);
    picture();
    expect(camera.x).toBeCloseTo(at(10).x - 90);
    expect(button("Me").getAttribute("aria-pressed")).toBe("false");
    press("Me");
    picture();
    expect(camera.x).toBe(at(10).x);
    press("Closer");
    expect(camera.height).toBeCloseTo(420);
    press("Further away");
    expect(camera.height).toBeCloseTo(700);
    press("The whole city");
    picture();
    expect(button("Me").getAttribute("aria-pressed")).toBe("false");
    // All land and 4% of sea round it: as high as it is wide, on a screen that is twice as wide.
    expect(camera).toEqual({ x: 0, y: 0, height: 19440 });
    expect(last().lines).toBe(true);
    press("Lines");
    picture();
    expect(last().lines).toBe(false);
  });
  test("ten pictures in a second, and at once when somebody touches it", () => {
    shows(worldOf());
    told = [];
    picture(99);
    expect(told).toHaveLength(0);
    picture(1);
    expect(told).toHaveLength(1);
    const canvas = box.querySelector("canvas") as HTMLCanvasElement;
    act(() => void canvas.dispatchEvent(new WheelEvent("wheel", { deltaY: 1, cancelable: true })));
    picture(1);
    expect(told).toHaveLength(2);
    act(() => root.unmount());
    root = createRoot(box);
    picture();
    expect(told).toHaveLength(2);
  });
});
