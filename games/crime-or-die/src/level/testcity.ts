/**
 * For tests: a city of two islands with a handful of numbers, made by hand, that uses every field and
 * every list of names. It makes no sense to look at. `format.test.ts` has it as a level file of version
 * 1, so do not change it: add a second one for what is new.
 */
import { codeOf } from "../map/code";
import { DESIGNS } from "../map/designs";
import type { PolySet } from "../map/poly";
import { ZONES, type ZoneName } from "../map/settings";
import { STATION_LOOKS } from "../map/stations";
import { THEMES } from "../map/themes";
import { THINGS } from "../map/things";
import {
  type City,
  type Island,
  PARK,
  PATH,
  ROAD,
  SHORE,
  SPORT,
  SPOT,
  type Station,
  type System,
  type TransitLine,
  type TransitStop,
} from "../map/types";

const f = (...n: number[]) => Float32Array.from(n);
const u = (...n: number[]) => Uint32Array.from(n);
const b = (...n: number[]) => Uint8Array.from(n);
const zone = (name: ZoneName) => ZONES.indexOf(name);
const design = (name: string) => DESIGNS.findIndex((d) => d.name === name);

/** A triangle and a square. */
const shapes = (kinds: [number, number], tags: number[]): PolySet => ({
  start: u(0, 3, 7),
  xy: f(0, 0, 10.5, 0, 5, 8.25, 20, 20, 30, 20, 30, 30.125, 20, 30),
  tag: Uint8Array.from(tags),
  kind: Uint8Array.from(kinds),
});

const stop = (system: System, line: number): TransitStop => ({
  ...{ system, x: 12.75, y: -3.5, dx: 1, dy: -0, half: 6, line, at: 40 },
  ...{ name: "Quince Plaza", zone: zone("poor-side"), dice: 0.123456789 },
});
const line = (system: System, name: string, stops: number[]): TransitLine => ({
  ...{ system, name, layer: 0, path: f(0, 0, 100, 0, 200, 50), stops },
  ...{ parts: f(0, 80, 5.5), rails: f(0, -12, 2.2, 200, -12, 2.2) },
  ends: [{ kind: "road" }, { kind: "sea" }],
});
const station = (at: number, plan: Station["plan"], look: number): Station => ({
  ...{ stop: at, line: at, plan, look, x: 12.75, y: -3.5, dx: 1, dy: 0, ground: 2.5 },
  ...{ rails: -12, apart: 2.2 },
  floors: [{ kind: "platform", a: [-55, 55], b: [4, 9], z: -11 }],
  ways: [
    { kind: "stairs", from: [0, 5, -11], to: [20, 5, 0], wide: 3, kerb: 0 },
    { kind: "passage", from: [0, 5, -11], to: [0, 30, -11], wide: 4, leads: 0 },
  ],
  things: [{ kind: "bench", a: [2, 4], b: [5, 5.5], z: -11 }],
});

const none: PolySet = { start: u(0), xy: f(), tag: b(), kind: b() };

function town(): Island {
  return {
    index: 0,
    name: "Vesper Island",
    theme: -1,
    ...{ x: 0, y: 0 },
    shore: f(-90, -90, 90, -90, 90, 90),
    shoreKind: b(SHORE.sand, SHORE.quay, SHORE.cliff),
    city: f(-80, -80, 80, -80, 80, 80),
    ...{ sand: f(10, 0, 0), rock: f(0, 0, 4.5), drop: f(0, 1, 8) },
    quays: [[1, 2]],
    groynes: [0],
    blocks: shapes(
      [zone("downtown"), zone("industry")],
      [ROAD.none, ROAD.highway, ROAD.boulevard, ROAD.avenue, ROAD.street, ROAD.street, ROAD.none],
    ),
    waters: [
      {
        ...{ kind: "river", line: f(-90, 0, 8, 0, 1, 0, -1, 90, 0, 12, 0, 1, 0, -1) },
        ...{ banks: [14, 15.5], road: ROAD.avenue, town: [0, 1], rises: true, wild: 1, deep: 3 },
        ramps: [],
      },
      {
        ...{ kind: "channel", line: f(0, -90, 6, 1, 0, -1, 0, 0, 90, 6, 1, 0, -1, 0) },
        ...{ banks: [9, 9], road: ROAD.street, town: [0, 1], rises: false, wild: 0, deep: 5 },
        ramps: [{ top: 0.25, foot: 0.75, side: -1 }],
      },
    ],
    crossings: [
      { ax: -5, ay: 9, bx: 5, by: 9, skew: 0.1, road: ROAD.boulevard, water: 0, below: true },
      { ax: 9, ay: -5, bx: 9, by: 5, skew: 0, road: ROAD.street, water: 1 },
    ],
    districts: [
      {
        ...{ name: "Copper Plaza", zone: zone("downtown") },
        ...{ theme: THEMES.findIndex((t) => t.name === "Money Row"), landmark: 1, x: 5, y: 4 },
      },
      { name: "Gull End", zone: zone("industry"), theme: -1, landmark: -1, x: 25, y: 25 },
    ],
    blockDistrict: Int16Array.from([0, -1]),
    roads: { nodes: f(0, 0, 45, 0, 90, 10), edges: u(0, 1, ROAD.highway, 1, 2, ROAD.avenue) },
    streets: { nodes: f(0, 0, 45, 0), edges: u(0, 1, ROAD.street) },
    transit: {
      lines: [
        line("metro", "M1", [0]),
        {
          ...line("express", "X1", [1]),
          to: "Little Heron",
          legs: f(50, 0, 1, 0, 3),
          ends: [
            { kind: "loop", path: f(0, 0, -20, 5, 0, 10), high: 8, legs: f(-20, 5, 0, 1) },
            { kind: "switch", from: 180.5, to: 195 },
          ],
        },
        line("tram", "T1", [2]),
        { ...line("bus", "B1", [3]), layer: 0 },
      ],
      stops: [stop("metro", 0), stop("express", 1), stop("tram", 2), stop("bus", 3)],
      kerbs: [
        {
          ...{ system: "metro", x: 12, y: 3, dx: 1, dy: 0, block: 1, stop: 0 },
          ...{ exit: "B", leads: "Market side", serves: -1 },
        },
      ],
      stations: [
        station(0, "two-doors", STATION_LOOKS.metro.indexOf("cave")),
        station(1, "footbridge", STATION_LOOKS.express.indexOf("brick")),
        station(2, "thin", STATION_LOOKS.tram.indexOf("green")),
      ],
      every: { tram: 150, express: 180, metro: 140, bus: 200, train: 240 },
    },
    viaducts: [
      {
        ...{ line: f(0, 0, 6, 90, 0, 6), ring: false, half: 9, legs: f(45, 0, 1, 0, 6) },
        ramps: [{ way: -1, off: true, from: 10, to: 60, path: f(10, 9, 6, 60, 14, 0) }],
      },
    ],
    station: -1,
    labels: [
      { text: "Vesper Island", x: 0, y: 0, big: true },
      { text: "Copper Plaza", x: 5, y: 4, big: false, sub: "Money Row" },
    ],
    places: [
      { kind: "bank", x: 4, y: 5, dx: 0, dy: 1, building: 0, block: -1 },
      { kind: "ramp", x: 0, y: 20, dx: 1, dy: 0, building: -1, block: 1, deep: 5 },
    ],
    airfields: [
      {
        ...{ small: true, ax: 60, ay: 60, bx: 70, by: 85 },
        gates: [{ x: 61, y: 66, dx: 0, dy: -1, out: f(61, 66, 60, 60), into: f(70, 85, 61, 66) }],
        bridges: [f(60, 60, 60, 95)],
      },
    ],
    lots: shapes(
      [zone("parks"), zone("suburbs")],
      [ROAD.none, ROAD.none, ROAD.street, ROAD.highway, ROAD.none, ROAD.avenue, ROAD.none],
    ),
    lotBuilding: Int32Array.from([-1, 1]),
    buildings: f(5, 4, 1, 0, 12, 9.5, 24, 0.25, 0, 25, 25, 0, 1, 8, 8, 6, 0.75, 3),
    buildingKind: b(design("tower"), design("bungalow")),
    buildingZone: b(zone("downtown"), zone("suburbs")),
    lotPark: b(PARK.walking, PARK.none),
    // The tags of the second one say how deep its corners lie.
    paths: shapes([PATH.paved, PATH.river], [0, 1, 0, 12, 12, 140, 140]),
    lotPaths: u(1, 2, 2, 2),
    shorePaths: 1,
    fields: f(5, 4, 1, 0, 28, 15, SPORT.basketball, 25, 25, 0, 1, 34, 16, SPORT.tennis),
    spots: f(1, 2, 1, 0, 0, 3, 4, 0, -1, 24, -88, 0, 0.6, 0.8, -3),
    spotKind: b(SPOT.tree, SPOT.aircon, SPOT.trawler),
  };
}

function islet(): Island {
  const roads = { nodes: f(), edges: u() };
  return {
    ...{ index: 1, name: "Little Heron", theme: zone("parks"), x: 300, y: -200 },
    ...{ shore: f(290, -200, 310, -200, 300, -190), city: f(295, -200, 305, -200, 300, -195) },
    shoreKind: b(SHORE.park, SHORE.rocks, SHORE.marsh),
    ...{ sand: f(0, 0, 0), rock: f(1, 2, 3), drop: f(0.5, 0.5, 0.5), quays: [], groynes: [] },
    ...{ blocks: none, waters: [], crossings: [], districts: [], roads, streets: roads },
    blockDistrict: new Int16Array(0),
    transit: {
      ...{ lines: [], stops: [], kerbs: [], stations: [] },
      every: { tram: 150, express: 180, metro: 140, bus: 200, train: 240 },
    },
    ...{ viaducts: [], station: -1, labels: [], places: [], airfields: [], lots: none },
    ...{ lotBuilding: new Int32Array(0), buildings: f(), buildingKind: b(), buildingZone: b() },
    ...{ lotPark: b(), paths: none, lotPaths: u(), shorePaths: 0, fields: f(), spots: f() },
    spotKind: b(),
  };
}

export function testCity(): City {
  const city = {
    islands: [town(), islet()],
    bridges: [
      {
        kind: "arch" as const,
        from: 0,
        to: 1,
        line: f(90, 0, 9, 290, -200, 9),
        road: ROAD.highway,
      },
    ],
    terrain: { x: -100, y: -100, cell: 50, wide: 3, high: 2, up: f(0, 1.5, 0, 2.25, 12, 0) },
    widths: [0, 26, 22, 16, 11],
    ...{ pavement: 3.5, parkedOver: 0.45, trafficLights: 60, thingSeed: 4_021_337_001 },
    thingCounts: THINGS.map((t) => (t.setting === "street-lamps" ? 1200 : 0)),
  };
  return { ...city, code: codeOf(city) };
}
