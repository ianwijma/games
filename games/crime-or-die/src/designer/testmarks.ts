/** For the tests of what the maps point out, `marks*.test.tsx`: a made-up city where everything stands at a round number of metres. */
import { vi } from "vitest";
import { Paper } from "../draw/testpaper";
import type { World } from "../play/world";
import { bankDoor } from "../shops/bank";
import { civicDoor } from "../shops/civic";
import { denDoor } from "../shops/den";
import type { Unit } from "../shops/unit";

export type Rgb = readonly [number, number, number];
/** Written out, so another colour is another number here. */
export const [BUYER, HOME, SAIL, FOAM]: readonly Rgb[] = [
  ...([
    [255, 150, 60],
    [206, 156, 255],
    [116, 214, 240],
    [236, 242, 250],
  ] as const),
];
export const [VAULT, SACK, TODO, AIM, WAY]: readonly Rgb[] = [
  ...([
    [92, 196, 118],
    [255, 222, 110],
    [255, 214, 92],
    [255, 104, 88],
    [255, 92, 200],
  ] as const),
];
export const [LAW, ARMY, SPIKES, SHUT, HELP]: readonly Rgb[] = [
  ...([
    [96, 156, 255],
    [166, 224, 74],
    [255, 176, 40],
    [232, 62, 58],
    [255, 84, 76],
  ] as const),
];
export const [LINE, BUOY, RIVAL, WHITE, HULL, PRICE]: readonly Rgb[] = [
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
export const ME = { x: 1000, y: 500 };
export const at = (dx: number, dy = 0) => ({ x: ME.x + dx, y: ME.y + dy });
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
export const pad = (what: string, name: string, dx: number, dy = 0) => ({
  what,
  name,
  ...at(dx, dy),
});
export const walker = (name: string, state: string, dx: number) => ({
  kind: { name },
  state,
  ...at(dx),
});
export const other = (id: string, state: string, dx: number) => ({
  ...{ id, name: `Friend ${id}`, colour: [10, 20, 30], state },
  ...at(dx),
});
export const vehicle = (name: string, family = "car") => ({ name, family });
/** What they sit in, at so many metres in a second. */
export const drives = (vx: number, family = "car") => ({
  vehicle: vehicle("x", family),
  vx,
  vy: 0,
  dir: 2,
});
const place = (kind: string, building: number, dx: number) => ({ kind, building, ...at(dx) });
/** The same world, that writes down what a map asks of it. Working some of these out takes a while. */
export function askedOf(world: World) {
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
export const PLACES = () => ({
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
export const WATER = () => ({
  marinas: [
    { name: "Race harbour", boats: [1, 2, 3], ...at(0, 60) },
    { name: "Marina", boats: [1], ...at(0, 160) },
  ],
  waterDoors: [{ unit: { title: { name: "Far Den" } }, ...at(90) }],
  systems: { races: { course: { start: at(-70) } } },
});
export const hit = (name: string, dx: number, more: object = {}) => ({
  ...{ kind: "store", state: "open", text: 0, name, ...at(dx) },
  ...more,
});
/** What they own, what is wanted, and who wants something from them. */
export const THINGS = () => ({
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

/** Where something leads them, for both maps. */
export function leadsOf({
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

/** What lies there, new for each test file: call it once, at the top. */
export function marked() {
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
      closed = [],
      strips = [],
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
        ...{ marinas: [], waterDoors: [] },
        sea: { wind: [3, 4] },
        systems: {
          ...{ races: { course: null }, helicopters: { flying }, ships, finds: { marks: bags } },
          desk: { closed, strips },
          ...systems,
        },
        ...{ numbered: () => null, hasSiren: () => false, crewed: () => false },
        ...town,
      },
    };
    return { ...own, ...rest } as unknown as World;
  }
  const BAGS = [
    { id: 4, much: 1500, ...at(0, -40) },
    { id: 5, much: 20, ...at(0, -900) },
  ];

  /** One of everything, all close by and each at its own number of metres. So the order of every two neighbours shows. */
  const oneOfAll = (more: Partial<Record<string, unknown>> = {}) =>
    worldOf(
      {
        dealers: {
          all: [pad("press", "Press", 2), pad("chop", "Chop", 4), pad("dock", "Dock", 6)],
        },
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
  const paper = new Paper();
  /** Every picture that the browser still has to make, by its number. */
  const frames = new Map<number, FrameRequestCallback>();
  return { CITY, worldOf, BAGS, oneOfAll, paper, frames };
}
