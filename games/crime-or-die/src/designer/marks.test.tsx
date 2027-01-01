// @vitest-environment jsdom
/**
 * What the small map and the big map point out: which marks, where, in which colour, and in which order. The last one lies on top. Both
 * are drawn as in the game, in a made-up city where everything stands at a round number of metres from whoever plays.
 *
 * **The two maps differ on purpose,** and each difference has a line here. What a mark looks like is in `draw/maps.test.ts`.
 */
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { BigMap, type Pin } from "../draw/bigmap";
import { drawMinimap, type Mark, windOn } from "../draw/minimap";
import type { Squares } from "../draw/squares";
import { Paper } from "../draw/testpaper";
import type { World } from "../play/world";
import { bankDoor } from "../shops/bank";
import { civicDoor } from "../shops/civic";
import { denDoor } from "../shops/den";
import type { Unit } from "../shops/unit";
import { CityMap } from "./citymap";
import { Minimap } from "./minimap";
import type { Leads } from "./navigate";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

type Rgb = readonly [number, number, number];
/** Written out, so another colour is another number here. */
const [BUYER, HOME, SAIL, FOAM]: readonly Rgb[] = [
  ...([
    [255, 150, 60],
    [206, 156, 255],
    [116, 214, 240],
    [236, 242, 250],
  ] as const),
];
const [VAULT, SACK, TODO, AIM, WAY]: readonly Rgb[] = [
  ...([
    [92, 196, 118],
    [255, 222, 110],
    [255, 214, 92],
    [255, 104, 88],
    [255, 92, 200],
  ] as const),
];
const [LAW, ARMY, SPIKES, SHUT, HELP]: readonly Rgb[] = [
  ...([
    [96, 156, 255],
    [166, 224, 74],
    [255, 176, 40],
    [232, 62, 58],
    [255, 84, 76],
  ] as const),
];
const [LINE, BUOY, RIVAL, WHITE, HULL, PRICE]: readonly Rgb[] = [
  ...([
    [120, 220, 255],
    [255, 224, 80],
    [255, 122, 74],
    [255, 255, 255],
    [226, 150, 110],
    [143, 224, 154],
  ] as const),
];

/** Whoever plays stands here. Everything else is counted from there. */
const ME = { x: 1000, y: 500 };
const at = (dx: number, dy = 0) => ({ x: ME.x + dx, y: ME.y + dy });
/** A shop whose door is there. */
function unitAt(door: (u: Unit) => [number, number], name: string, dx: number, dy = 0) {
  const own = {
    x: 0,
    y: 0,
    ux: 1,
    uy: 0,
    wide: 12,
    title: { name },
    house: { island: 0, index: 3 },
  };
  const [ox, oy] = door(own as unknown as Unit);
  return { ...own, x: ME.x + dx - ox, y: ME.y + dy - oy };
}
const pad = (what: string, name: string, dx: number, dy = 0) => ({ what, name, ...at(dx, dy) });
const walker = (name: string, state: string, dx: number) => ({ kind: { name }, state, ...at(dx) });
const other = (id: string, state: string, dx: number) => ({
  ...{ id, name: `Friend ${id}`, colour: [10, 20, 30], state },
  ...at(dx),
});
const vehicle = (name: string, family = "car") => ({ name, family });
/** What they sit in, at so many metres in a second. */
const drives = (vx: number, family = "car") => ({
  vehicle: vehicle("x", family),
  vx,
  vy: 0,
  dir: 2,
});
const place = (kind: string, building: number, dx: number) => ({ kind, building, ...at(dx) });
const CITY = {
  islands: [
    {
      ...{ shore: [-9000, -9000, 9000, 9000], labels: [], transit: { lines: [], stops: [] } },
      // One that you can go into, one that you cannot, and something else.
      places: [place("hospital", 3, 7), place("hospital", 4, 130), place("stadium", 3, 5)],
    },
  ],
};

/** Of everything there is something close by and something far away. The small map shows 115 metres to the left and the right. */
function worldOf(
  more: Partial<Record<string, unknown>> = {},
  {
    flying = null,
    ships = { all: [] },
    systems = {},
    bags = [],
    ...town
  }: Partial<Record<string, object | null>> = {},
): World {
  const { hero, ...rest } = more;
  const own = {
    hero: { ...ME, dx: 0, dy: 1, car: null, rides: null, swims: false, ...(hero as object) },
    focus: () => ME,
    law: { heat: 0, circle: { ...at(10), r: 200 } },
    ...{ job: null, race: null, nextMark: null, ownBoat: null, loose: [], friends: [] },
    ...{ banks: [], dens: [], hospitals: [], landings: [], ownCars: [], givers: [], hits: [] },
    ...{ wanted: [], dealers: { all: [] } },
    flow: {
      ...{ city: CITY, time: 7, bodies: [], people: { walkers: [] } },
      rounds: { ships: () => [] },
      finder: { areaAt: () => ({ name: "Mint Row" }) },
    },
    town: {
      ...{ marinas: [], waterDoors: [], closed: [], strips: [] },
      sea: { wind: [3, 4] },
      systems: {
        ...{ races: { course: null }, helicopters: { flying }, ships, finds: { marks: bags } },
        ...systems,
      },
      ...{ numbered: () => null, hasSiren: () => false, crewed: () => false },
      ...town,
    },
  };
  return { ...own, ...rest } as unknown as World;
}
/** The same world, that writes down what a map asks of it. Working some of these out takes a while. */
function askedOf(world: World) {
  const asked = new Set<string>();
  const writes = (of: object, before: string) => {
    for (const [name, value] of Object.entries(of)) {
      const get = () => {
        asked.add(before + name);
        return value;
      };
      Object.defineProperty(of, name, { get, configurable: true });
    }
  };
  writes(world.town.systems.finds, "town.finds.");
  writes(world.town, "town.");
  writes(world, "");
  const read = () => {
    const all = [...asked].filter((name) => !/^(?:hero|focus|town|law)$/.test(name)).sort();
    asked.clear();
    return all;
  };
  return { world, read };
}
/** Everything that stands still. */
const PLACES = () => ({
  banks: [unitAt(bankDoor, "Near Bank", 40), unitAt(bankDoor, "Far Bank", 300)],
  dens: [unitAt(denDoor, "Far Den", 0, 400), unitAt(denDoor, "Further Den", 0, 500)],
  hospitals: [unitAt(civicDoor, "The Ward", 20)],
  landings: [
    { to: "Cove", ...at(30) },
    { to: "Hub", ...at(200) },
  ],
  dealers: {
    all: [
      // In the order of the game: the harbour, the city, and then the piers.
      pad("press", "The Press", 60),
      ...[pad("chop", "Near Chop", 50), pad("chop", "Far Chop", 600)],
      ...[pad("dock", "Far Dock", 700), pad("dock", "Further Dock", 800)],
    ],
  },
});
const WATER = () => ({
  marinas: [
    { name: "Race harbour", boats: [1, 2, 3], ...at(0, 60) },
    { name: "Marina", boats: [1], ...at(0, 160) },
  ],
  waterDoors: [{ unit: { title: { name: "Far Den" } }, ...at(90) }],
  systems: { races: { course: { start: at(-70) } } },
});
const hit = (name: string, dx: number, more: object = {}) => ({
  ...{ kind: "store", state: "open", text: 0, name, ...at(dx) },
  ...more,
});
/** What they own, what is wanted, and who wants something from them. */
const THINGS = () => ({
  ownCars: [
    { name: "Your car", ...at(-90) },
    { name: "Your other car", ...at(-900) },
  ],
  ownBoat: { name: "bobber", ...at(-901) },
  wanted: [{ name: "merrow", ...at(91) }],
  givers: [
    { name: "Ann", ...at(-60) },
    { name: "Bob", ...at(-160) },
  ],
  hits: [hit("A shop", -61), hit("Another", -161), hit("Nowhere", 1, { kind: "escape" })],
});
const BAGS = [
  { id: 4, much: 1500, ...at(0, -40) },
  { id: 5, much: 20, ...at(0, -900) },
];

/** One of everything, all close by and each at its own number of metres. So the order of every two neighbours shows. */
const oneOfAll = (more: Partial<Record<string, unknown>> = {}) =>
  worldOf(
    {
      dealers: { all: [pad("press", "Press", 2), pad("chop", "Chop", 4), pad("dock", "Dock", 6)] },
      ...{ banks: [unitAt(bankDoor, "Bank", 8)], ownCars: [{ name: "Your car", ...at(10) }] },
      ...{ landings: [{ to: "Cove", ...at(14) }], givers: [{ name: "Ann", ...at(16) }] },
      ...{ hits: [hit("A shop", 18)], ownBoat: { name: "bobber", ...at(22) } },
      ...{ dens: [unitAt(denDoor, "Den", 24)], hospitals: [unitAt(civicDoor, "The Ward", 56)] },
      ...{ wanted: [{ name: "merrow", ...at(60) }], friends: [other("a", "drive", 54)] },
      ...{ race: { mine: true, phase: "on", foes: [6] }, nextMark: at(46) },
      loose: [
        { vehicle: vehicle("merrow"), damage: 0, ...at(30) },
        { vehicle: vehicle("army-carrier"), damage: 0, crew: true, ...at(32) },
      ],
      flow: {
        ...worldOf().flow,
        bodies: [{ vehicle: vehicle("patrol"), stop: 1, ...at(34) }],
        people: { walkers: [walker("officer", "work", 38)] },
      },
      ...more,
    },
    {
      marinas: [{ name: "Marina", boats: [1], ...at(12) }],
      bags: [{ ...BAGS[0], ...at(28) }],
      ...{ waterDoors: [{ unit: { title: { name: "Den" } }, ...at(26) }], closed: [at(42)] },
      ...{ strips: [{ out: true, ...at(40) }], flying: { army: false, ...at(36) } },
      ...{ systems: { races: { course: { start: at(20) } } }, numbered: () => at(44) },
      ...{ ships: { all: [{ car: at(62) }] } },
      hasSiren: (c: { vehicle: { name: string } }) => c.vehicle.name === "merrow",
      crewed: (c: { crew?: boolean }) => c.crew === true,
    },
  );

let root: Root;
let box: HTMLElement;
const paper = new Paper();
/** Every picture that the browser still has to make, by its number. */
const frames = new Map<number, FrameRequestCallback>();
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

/** Where something leads them, for both maps. */
function leadsOf({
  way = [] as number[],
  guide = null as object | null,
  own = null as object | null,
}) {
  const waypoint = {
    goal: own,
    set: vi.fn((goal: object | null) => {
      waypoint.goal = goal;
    }),
  };
  return {
    ...{ guide: { goal: guide, way }, waypoint, going: null, go: vi.fn(), stop: vi.fn() },
    transit: { goal: null as object | null, at: 0, journey: null as object | null },
  };
}
type OwnLeads = ReturnType<typeof leadsOf>;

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
      ...["town.closed", "town.finds.marks", "town.strips"],
      "town.systems",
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
      ...["town.closed", "town.finds.marks", "town.systems", "wanted"],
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
