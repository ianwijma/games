// @vitest-environment jsdom
/**
 * What the small map points out: which marks, where, in which colour, and in which order. The last one lies on top. It is drawn as in the
 * game, in a made-up city where everything stands at a round number of metres from whoever plays. The big map: `marks-big.test.tsx`.
 *
 * **The two maps differ on purpose,** and each difference has a line in one of these. What a mark looks like is in `draw/maps.test.ts`.
 */
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { drawMinimap, type Mark, windOn } from "../draw/minimap";
import type { Squares } from "../draw/squares";
import { Paper } from "../draw/testpaper";
import type { World } from "../play/world";
import { Minimap } from "./minimap";
import type { Leads } from "./navigate";
import {
  AIM,
  ARMY,
  askedOf,
  at,
  BUOY,
  BUYER,
  drives,
  FOAM,
  HELP,
  HOME,
  LAW,
  LINE,
  leadsOf,
  ME,
  marked,
  other,
  PLACES,
  type Rgb,
  RIVAL,
  SACK,
  SAIL,
  SHUT,
  SPIKES,
  THINGS,
  TODO,
  VAULT,
  vehicle,
  WATER,
  WAY,
  walker,
} from "./testmarks";

const { worldOf, BAGS, oneOfAll, paper, frames } = marked();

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

const mark = (kind: Mark["kind"], colour: Rgb | undefined, dx: number, dy = 0): Mark => {
  if (!colour) throw new Error("no colour");
  return { ...at(dx, dy), colour: colour as unknown as Mark["colour"], kind };
};

describe("the small map", () => {
  interface Sees {
    marks: Mark[];
    /** Metres from left to right. On foot, and before it had time to change, 230. */
    metres?: number;
    way?: number[];
    hunt?: { x: number; y: number; r: number };
    dir?: number;
    wind?: [number, number];
    from?: { x: number; y: number };
  }
  const EMPTY = { paint: () => false } as unknown as Squares;
  /** What stands on the paper has to be a map with exactly these marks. */
  function sees({ marks, metres = 230, way = [], hunt, dir = Math.PI / 2, wind, from = ME }: Sees) {
    const own = new Paper();
    drawMinimap(own.pen, EMPTY, [132, 84], { ...from, dir }, metres, marks, way, hunt ?? null);
    if (wind) windOn(own.pen, [132, 84], wind);
    expect(paper.read()).toEqual(own.read());
  }
  function shows(world: World, { banks = true, leads = leadsOf({}) } = {}) {
    const { guide, waypoint } = leads as unknown as Leads;
    act(() => root.render(<Minimap {...{ world, squares: EMPTY, guide, waypoint, banks }} />));
  }
  const beat = () => {
    paper.read();
    vi.advanceTimersByTime(90);
  };

  test("on foot: what is close, and of banks, cars, safehouses and bags the closest one too", () => {
    const world = worldOf({ ...PLACES(), ...THINGS() }, { ...WATER(), bags: BAGS });
    const leads = leadsOf({ way: [1000, 500, 1010, 520], guide: at(20, 20), own: at(-20, 20) });
    shows(world, { leads });
    sees({
      marks: [
        mark("bank", VAULT, 40),
        mark("chop", HOME, -90),
        mark("sail", SAIL, 0, 60),
        mark("ship", FOAM, 30),
        mark("talk", TODO, -60),
        mark("aim", AIM, -61),
        mark("ring", LINE, -70),
        mark("ship", HOME, -901),
        mark("den", HOME, 0, 400),
        mark("bag", SACK, 0, -40),
        mark("goal", WAY, 20, 20),
        mark("goal", WAY, -20, 20),
      ],
      way: [1000, 500, 1010, 520],
    });
  });
  test("without a hint about banks there are none", () => {
    shows(worldOf(PLACES()), { banks: false });
    sees({ marks: [mark("ship", FOAM, 30), mark("den", HOME, 0, 400)] });
    const { width, height } = box.querySelector("canvas") as HTMLCanvasElement;
    expect([width, height]).toEqual([132, 84]);
  });
  test("of what is further away only the closest one, and all that fit on the map", () => {
    const ownCars = [116, 115, -115, 40].map((dx) => ({ name: "", ...at(dx) }));
    shows(worldOf({ ownCars }));
    sees({ marks: [115, -115, 40].map((dx) => mark("chop", HOME, dx)) });
    act(() => root.unmount());
    root = createRoot(box);
    paper.read();
    shows(worldOf({ ownCars: [500, 300, 400].map((dx) => ({ name: "", ...at(dx) })) }));
    sees({ marks: [mark("chop", HOME, 300)] });
  });
  test("what only counts close by is gone at 115 metres, to all four sides", () => {
    const spots = [
      at(114),
      at(115),
      at(-114),
      at(-115),
      at(0, 114),
      at(0, 115),
      at(0, -114),
      at(0, -115),
    ];
    shows(worldOf({ givers: spots.map((s) => ({ name: "", ...s })) }));
    sees({
      marks: [
        ...[mark("talk", TODO, 114), mark("talk", TODO, -114)],
        ...[mark("talk", TODO, 0, 114), mark("talk", TODO, 0, -114)],
      ],
    });
  });
  test("in a car who buys cars, and more of the city the faster they go", () => {
    const world = worldOf({ ...PLACES(), banks: [], hero: { car: drives(8) } });
    shows(world);
    // On its way from 230 to 375 metres: 8% of what is left, every time.
    const marks = [mark("chop", BUYER, 50), mark("ship", FOAM, 30), mark("den", HOME, 0, 400)];
    sees({ marks, metres: 241.6, dir: 2 });
    beat();
    sees({ marks, metres: 252.272, dir: 2 });
  });
  test("along with somebody it is the same, and at most 520 metres", () => {
    const world = worldOf({ ...PLACES(), dens: [], landings: [], hero: { rides: drives(90) } });
    shows(world, { banks: false });
    sees({ marks: [mark("chop", BUYER, 50)], metres: 253.2, dir: 2 });
  });
  test("in a boat who buys boats, the doors at the water, and the wind", () => {
    const world = worldOf({ ...PLACES(), hero: { car: drives(0, "boat") } }, WATER());
    shows(world, { banks: false });
    sees({
      marks: [
        mark("ship", BUYER, 700),
        mark("sail", SAIL, 0, 60),
        mark("ship", FOAM, 30),
        mark("ring", LINE, -70),
        mark("den", HOME, 90),
      ],
      ...{ metres: 235.8, dir: 2, wind: [3, 4] },
    });
  });
  test("who swims sees the doors at the water too, but sells nothing and has no wind", () => {
    shows(worldOf({ ...PLACES(), landings: [], hero: { swims: true } }, WATER()), { banks: false });
    sees({
      marks: [mark("sail", SAIL, 0, 60), mark("ring", LINE, -70), mark("den", HOME, 90)],
    });
  });
  test("in a job of the group only that counts, and what they cannot do without", () => {
    const marks = (["goal", "door", "place", "prize", "drop", "loot", "ship", "foe"] as const).map(
      (what, k) => [what, ME.x + 200 + k, ME.y],
    );
    const world = worldOf(
      { ...PLACES(), ...THINGS(), job: { marks }, hero: { car: drives(0) } },
      { ...WATER(), bags: BAGS },
    );
    shows(world);
    const kinds = ["haul", "haul", "hall", "haul", "drop", "bag", "ship", "spikes"] as const;
    sees({
      marks: [
        mark("ship", HOME, -901),
        mark("den", HOME, 0, 400),
        mark("bag", SACK, 0, -40),
        ...kinds.map((kind, k) => mark(kind, TODO, 200 + k)),
      ],
      ...{ metres: 235.8, dir: 2 },
    });
  });
  test("the police that are close, and every bridge that they closed", () => {
    const siren = { vehicle: vehicle("merrow"), damage: 0, ...at(10) };
    const army = (dx: number, more: object) => ({
      ...{ vehicle: vehicle("army-carrier"), damage: 0, crew: true, ...at(dx) },
      ...more,
    });
    const flow = {
      ...worldOf().flow,
      bodies: [
        { vehicle: vehicle("patrol"), stop: 1, ...at(30) },
        { vehicle: vehicle("patrol-van"), stop: null, ...at(31) },
        { vehicle: vehicle("merrow"), stop: 1, ...at(32) },
        { vehicle: null, stop: null, ...at(33) },
        { vehicle: vehicle("army-tank"), stop: null, ...at(34) },
      ],
      people: {
        walkers: [
          ...[walker("soldier", "work", 40), walker("soldier", "walk", 41)],
          ...[walker("officer", "fight", 42), walker("agent", "work", 43)],
          ...[walker("officer", "walk", 44), walker("nurse", "work", 45)],
        ],
      },
    };
    const loose = [
      ...[siren, { ...siren, ...at(300) }],
      ...[army(20, {}), army(21, { damage: 100 }), army(22, { crew: false })],
      // Somebody sits in it, but it is not of the army.
      army(23, { vehicle: vehicle("zizzer") }),
    ];
    const town = {
      hasSiren: (c: { vehicle: { name: string } }) => c.vehicle.name === "merrow",
      crewed: (c: { crew?: boolean }) => c.crew === true,
      flying: { army: false, ...at(50) },
      strips: [
        { out: true, ...at(60) },
        { out: false, ...at(61) },
      ],
      closed: [at(70), at(5000)],
    };
    const marks = (heli: Rgb | undefined) => [
      mark("law", LAW, 10),
      ...[mark("law", ARMY, 20), mark("law", ARMY, 34), mark("law", ARMY, 40)],
      ...[mark("law", LAW, 30), mark("law", heli, 50)],
      ...[mark("law", LAW, 42), mark("law", LAW, 43), mark("spikes", SPIKES, 60)],
      ...[mark("shut", SHUT, 70), mark("shut", SHUT, 5000)],
    ];
    shows(worldOf({ flow, loose }, town));
    sees({ marks: marks(LAW) });
    town.flying.army = true;
    act(() => root.unmount());
    root = createRoot(box);
    paper.read();
    shows(worldOf({ flow, loose }, town));
    sees({ marks: marks(ARMY) });
  });
  test("where they search, with all of that circle on the map, and only when somebody is after them", () => {
    const circle = { ...at(10), r: 200 };
    shows(worldOf({ law: { heat: 1, circle } }));
    sees({ marks: [], metres: 251.6, hunt: circle });
  });
  test("a race, however far away: the others and the next buoy", () => {
    const race = { mine: true, phase: "on", foes: [6, 7] };
    const town = {
      systems: { races: { course: { start: at(400) } } },
      numbered: (n: number) => (n === 6 ? at(800) : null),
    };
    shows(worldOf({ race, nextMark: at(600) }, town));
    sees({ marks: [mark("ship", RIVAL, 800), mark("goal", BUOY, 600)] });
  });
  test("friends lie on top of everything, and who is down is red with a cross", () => {
    const friends = [other("a", "drive", 500), other("b", "down", 5), other("c", "help", 6)];
    shows(worldOf({ friends }), { leads: leadsOf({ own: at(3) }) });
    sees({
      marks: [
        mark("goal", WAY, 3),
        mark("mate", [10, 20, 30], 500),
        mark("hurt", HELP, 5),
        mark("mate", [10, 20, 30], 6),
      ],
    });
  });
  test.each([
    ["a car", "car"],
    ["a boat", "boat"],
    ["a job of the group", "job"],
    ["a boat, in a job of the group", "boat job"],
  ])("one of everything, each in its place in the order: in %s", (_, what) => {
    const [boat, busy] = [what.includes("boat"), what.includes("job")];
    const job = busy ? { marks: [["goal", ME.x + 48, ME.y]] } : null;
    const world = oneOfAll({ job, hero: { car: drives(0, boat ? "boat" : "car") } });
    shows(world, { leads: leadsOf({ guide: at(50), own: at(52) }) });
    const free = [
      boat ? mark("ship", BUYER, 6) : mark("chop", BUYER, 4),
      ...[mark("bank", VAULT, 8), mark("chop", HOME, 10), mark("sail", SAIL, 12)],
      ...[mark("ship", FOAM, 14), mark("talk", TODO, 16), mark("aim", AIM, 18)],
      mark("ring", LINE, 20),
    ];
    sees({
      marks: [
        ...(busy ? [] : free),
        ...[mark("ship", HOME, 22), mark("den", HOME, boat ? 26 : 24), mark("bag", SACK, 28)],
        ...[mark("law", LAW, 30), mark("law", ARMY, 32), mark("law", LAW, 34)],
        ...[mark("law", LAW, 36), mark("law", LAW, 38), mark("spikes", SPIKES, 40)],
        ...[mark("shut", SHUT, 42), mark("ship", RIVAL, 44), mark("goal", BUOY, 46)],
        ...(busy ? [mark("haul", TODO, 48)] : []),
        ...[mark("goal", WAY, 50), mark("goal", WAY, 52), mark("mate", [10, 20, 30], 54)],
      ],
      ...{ metres: 235.8, dir: 2, ...(boat && { wind: [3, 4] }) },
    });
  });
  test("the middle is where they look: at the hook of a crane, and not at themselves", () => {
    shows(
      worldOf({
        focus: () => at(50),
        givers: [
          { name: "", ...at(-66) },
          { name: "", ...at(164) },
        ],
      }),
    );
    sees({ marks: [mark("talk", TODO, 164)], from: at(50) });
  });
  test("what stands still is looked up once, and everything else every time", () => {
    // A job of the group that ends while the map is open: its mark goes away, and what it left out is there again.
    const job = { marks: [["goal", ME.x + 9, ME.y]] };
    const world = worldOf({ ...PLACES(), ...THINGS(), job }, { ...WATER(), bags: [...BAGS] });
    shows(world);
    sees({
      marks: [
        ...[mark("ship", HOME, -901), mark("den", HOME, 0, 400), mark("bag", SACK, 0, -40)],
        mark("haul", TODO, 9),
      ],
    });
    const { town } = world;
    // New ones in all lists. Only of what can change something shows.
    const now = world as unknown as Record<string, unknown>;
    now.job = null;
    Object.assign(town, { marinas: [] });
    Object.assign(town.systems.finds, { marks: [] });
    Object.assign(now, { banks: [], dens: [], landings: [], ownCars: [], givers: [], hits: [] });
    Object.assign(now, { ownBoat: null, dealers: { all: [] } });
    Object.assign(town.systems.races, { course: null });
    beat();
    sees({
      marks: [
        ...[mark("bank", VAULT, 40), mark("sail", SAIL, 0, 60), mark("ship", FOAM, 30)],
        mark("den", HOME, 0, 400),
      ],
    });
  });
  test("what it asks when it comes on the screen, and what it asks every time", () => {
    const own = worldOf({ ...PLACES(), ...THINGS() }, { ...WATER(), bags: BAGS });
    const { world, read } = askedOf(own);
    shows(world);
    const first = read();
    beat();
    const every = read();
    expect(every).toEqual([
      ...["flow", "friends", "givers", "hits", "job", "loose", "ownBoat", "ownCars", "race"],
      ...["town.finds.marks", "town.systems"],
    ]);
    expect(first.filter((name) => !every.includes(name))).toEqual([
      ...["banks", "dealers", "dens", "landings", "town.marinas", "town.waterDoors"],
    ]);
  });
  test("it stops when it leaves the screen", () => {
    shows(worldOf());
    act(() => root.unmount());
    root = createRoot(box);
    beat();
    expect(paper.read()).toEqual([]);
  });
});
