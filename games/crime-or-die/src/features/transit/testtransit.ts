/**
 * Lines on paper, for the tests of who travels: two islands with the same lines on each, and nothing else. So a city takes a few
 * milliseconds, and somebody can stand exactly where it just counts, in the second in which the doors are open.
 *
 * Only the map is made up. The timetable, the floors of a station, who waits there and the plan of a trip are those of the game. Nothing
 * lies straight here, and the ground goes up to two sides, as in a real city: who forgets to turn, or takes the street for the sea, is seen.
 */
import { STEP } from "../../drive/car";
import { parkedIn } from "../../drive/parked";
import { testCity } from "../../level/testcity";
import { codeOf } from "../../map/code";
import type { Ride } from "../../map/journey";
import { EXPRESS_HIGH } from "../../map/overstation";
import type { Ferry, Landing } from "../../map/quays/kinds";
import { depthOf, inStation, onMap, railsOf } from "../../map/stations";
import { heightAt } from "../../map/terrain";
import {
  type City,
  type Island,
  type Kerbside,
  type Transit as Lines,
  ROAD,
  type Station,
  type StationFloor,
  type StationThing,
  type StationWay,
  type System,
  type Terrain,
  type TransitLine,
  type TransitStop,
} from "../../map/types";
import { Guide } from "../../play/guide";
import type { Stand } from "../../play/stationwalk";
import { World } from "../../play/world";
import type { Vehicles } from "../../traffic/departures";
import { FerryLine } from "../../traffic/ferries";
import { Flow } from "../../traffic/flow";
import { Rides } from "../../traffic/rides";
import { type Travel, Travels } from "./rules";
import { Transit } from "./rules-plan";

/** Which way every line runs, but for those that cross one. To its left is where the trains run that go along with it. */
const [DX, DY] = [0.6, -0.8] as const;
/** From the one island to the other, along the lines, and where the railway of both ends: in the middle of the sea. */
const [APART, SEA] = [4000, 2400] as const;
/** Metres to the left of the first line, for each of them. */
const ROWS = { metro: 0, express: 400, tram: 800, bus: 1200, train: 1600 } as const;
/** How deep the railway lies below the street, and how far from its middle that goes. */
const [DEEP, CUT] = [5, 24] as const;
/** The numbers of the lines on both islands, and of their stops. */
export const LINE = { m1: 0, m2: 1, e1: 2, t1: 3, t2: 4, b1: 5, train: 6 } as const;
export const STOP = {
  ...{ north: 0, market: 1, south: 2, deep: 3 },
  ...{ lane: 4, arch: 5, pier: 6 },
  ...{ elm: 7, cross: 8, oak: 9, kerb: 10, far: 11 },
  ...{ mill: 12, bridge: 13, lock: 14 },
  ...{ central: 15, halt: 16, bend: 17 },
} as const;

/** A spot on the map: metres along the lines, and to the left of the first one. */
export const spotAt = (along: number, left: number): [number, number] => [
  2000 + along * DX - left * DY,
  6000 + along * DY + left * DX,
];

/** It goes up to both sides, to the one more than to the other. Outside of it the ground is as high as the sea: so it is bigger than both islands. */
function slope(): Terrain {
  const [x, y, cell, wide, high] = [-1000, -1000, 100, 100, 100];
  const up = Float32Array.from({ length: wide * high }, (_, k) => {
    return 2 + ((k % wide) * cell) / 120 + (Math.floor(k / wide) * cell) / 250;
  });
  return { x, y, cell, wide, high, up } as Terrain;
}

interface Built {
  plan: Station["plan"];
  rails: number;
  apart: number;
  sidings?: number[];
  floors: StationFloor[];
  ways?: StationWay[];
  things?: StationThing[];
}
/** What is built at a stop. `street`: how high the street is at a spot of it, seen from its middle. */
type Plan = (street: (a: number, b: number) => number) => Built;

const floor = (
  kind: StationFloor["kind"],
  a: StationFloor["a"],
  b: StationFloor["b"],
  z: number,
): StationFloor => ({ kind, a, b, z });

/** A hall right below the street, and stairs from there to a platform on both sides. `layer`: see `TransitLine`. */
const sides =
  (layer: number, kerb: number): Plan =>
  (street) => {
    const rails = depthOf({ layer } as TransitLine);
    const z = rails + 1;
    const foot = 4 + (-5 - z) * 2.1;
    return {
      ...{ plan: "sides", rails, apart: 2.2 },
      floors: [
        floor("hall", [-12, 12], [-9, 9], -5),
        floor("platform", [-55, 55], [3.7, 9], z),
        floor("platform", [-55, 55], [-9, -3.7], z),
      ],
      ways: [
        { kind: "shaft", from: [27, 0, street(27, 0)], to: [11.5, 0, -5], wide: 1.8, kerb },
        { kind: "stairs", from: [4, 6.4, -5], to: [foot, 6.4, z], wide: 1.6 },
        { kind: "stairs", from: [4, -6.4, -5], to: [foot, -6.4, z], wide: 1.6 },
      ],
      things: [{ kind: "bench", a: [30, 33], b: [7.5, 8.5], z }],
    };
  };
/**
 * One platform between two tracks, deep below the hall of the line that crosses it. `kerb`: no hall lies above it, and stairs go from the
 * street to the platform itself.
 */
const between =
  (kerb?: number): Plan =>
  (street) => {
    const rails = depthOf({ layer: 1 } as TransitLine);
    const z = rails + 1;
    const foot = 54 + 2.1 * -z;
    const down: StationWay =
      kerb === undefined
        ? { kind: "stairs", from: [3, 3, -5], to: [3 + (-5 - z) * 2.1, 3, z], wide: 1.6 }
        : { kind: "shaft", from: [foot, 0, street(foot, 0)], to: [54, 0, z], wide: 1.8, kerb };
    return {
      ...{ plan: "island", rails, apart: 5.7, ways: [down] },
      floors: [floor("platform", [-55, 55], [-4, 4], z)],
    };
  };
/** An elevated station with one platform between its tracks, and stairs to the street at one end. */
const middle =
  (kerb: number): Plan =>
  (street) => {
    const z = EXPRESS_HIGH + 0.8;
    return {
      ...{ plan: "middle", rails: EXPRESS_HIGH, apart: 5.7 },
      floors: [floor("platform", [-42, 42], [-4, 4], z)],
      ways: [{ kind: "stairs", from: [58, 0, street(58, 0)], to: [41, 0, z], wide: 3, kerb }],
    };
  };
/** A stop of the tram with a platform on both sides of the tracks. */
const boulevard: Plan = () => ({
  ...{ plan: "boulevard", rails: 0, apart: 1.675 },
  floors: [
    floor("platform", [-18, 20], [3.2, 5.7], 0.3),
    floor("platform", [-18, 20], [-5.7, -3.2], 0.3),
  ],
});
/** One with a platform between them, a bit more to the one side. */
const islandStop: Plan = () => ({
  ...{ plan: "island-stop", rails: 0, apart: 3.3 },
  floors: [floor("platform", [-14, 20], [-1.4, 2.6], 0.3)],
});
/** One where nothing is built: people wait on the pavement, on both sides of the road. */
const road: Plan = () => ({
  ...{ plan: "road", rails: 0, apart: 1.675 },
  floors: [floor("refuge", [-16, 20], [8, 11], 0.1), floor("refuge", [-16, 20], [-11, -8], 0.1)],
});
/** A station of the railway, down in its cutting. The last platform lies beside tracks that no train of the line uses. */
const cutting =
  (plan: "central" | "halt", kerb: number): Plan =>
  (street) => {
    const z = -DEEP + 0.8;
    const spare = plan === "central";
    return {
      ...{ plan, rails: -DEEP, apart: 2.1, ...(spare && { sidings: [13.5] }) },
      floors: [
        floor("platform", [-48, 48], [3.8, 8], z),
        floor("platform", [-48, 48], [-8, -3.8], z),
        ...(spare ? [floor("platform", [-48, 48], [15.4, 19], z)] : []),
      ],
      ways: [{ kind: "stairs", from: [56, 5.9, street(56, 5.9)], to: [47, 5.9, z], wide: 2, kerb }],
    };
  };

interface Call {
  stop: number;
  name: string;
  /** Metres along the lines of this island, and to the left of its own row. */
  at: number;
  plan: Plan | null;
}
interface Draft {
  system: System;
  name: string;
  layer?: number;
  calls: Call[];
  /** From where to where its path goes. The railway ends at sea. */
  from: number;
  to: number;
  over?: string;
  /** It crosses the others here instead of running along with them: metres along those. */
  crosses?: number;
  row: number;
}

/** So many stations of an island have stairs to the street. */
const STAIRS = 9;
const half = { metro: 0, express: 14, tram: 11, bus: 8, train: 0 } as const;

/** All lines of an island. `name`: of its stops. `own`: where it lies. `way`: -1 when its railway leaves it the other way. */
function island(terrain: Terrain, own: number, name: string, other: string, way: 1 | -1): Lines {
  const named = (stop: number, what: string, at: number, plan: Plan | null): Call => {
    return { stop, name: `${name} ${what}`, at, plan };
  };
  // The railway begins where it is furthest from the sea.
  const land = (at: number) => (way > 0 ? at : 1500 - at);
  const drafts: readonly Draft[] = [
    {
      ...{ system: "metro", name: "M1", row: ROWS.metro, from: 120, to: 1380 },
      calls: [
        named(STOP.north, "North", 200, sides(0, 0)),
        named(STOP.market, "Market", 750, sides(0, 1)),
        named(STOP.south, "South", 1300, sides(0, 2)),
      ],
    },
    {
      ...{ system: "metro", name: "M2", layer: 1, row: 0, crosses: 750, from: -80, to: 680 },
      calls: [
        named(STOP.market, "Market", 0, between()),
        named(STOP.deep, "Deep", 600, between(8)),
      ],
    },
    {
      ...{ system: "express", name: "E1", row: ROWS.express, from: 120, to: 1180 },
      calls: [
        named(STOP.lane, "Lane", 200, middle(3)),
        named(STOP.arch, "Arch", 560, middle(4)),
        named(STOP.pier, "Pier", 1100, middle(5)),
      ],
    },
    {
      ...{ system: "tram", name: "T1", row: ROWS.tram, from: 150, to: 1250 },
      calls: [
        named(STOP.elm, "Elm", 200, boulevard),
        named(STOP.cross, "Cross", 520, boulevard),
        named(STOP.oak, "Oak", 860, islandStop),
        named(STOP.kerb, "Kerb", 1200, road),
      ],
    },
    {
      // Its platforms lie a bit further on, past the road that it crosses.
      ...{ system: "tram", name: "T2", row: ROWS.tram, crosses: 520, from: -50, to: 380 },
      calls: [
        named(STOP.cross, "Cross", 30, boulevard),
        named(STOP.bend, "Bend", 180, road),
        named(STOP.far, "Far", 330, boulevard),
      ],
    },
    {
      ...{ system: "bus", name: "B1", row: ROWS.bus, from: 100, to: 1400 },
      calls: [
        named(STOP.mill, "Mill", 200, null),
        named(STOP.bridge, "Bridge", 700, null),
        named(STOP.lock, "Lock", 1300, null),
      ],
    },
    {
      ...{ system: "train", name: "R1", row: ROWS.train, over: other },
      ...{ from: land(120), to: SEA - own },
      calls: [
        named(STOP.central, "Central", land(200), cutting("central", 6)),
        named(STOP.halt, "Halt", land(900), cutting("halt", 7)),
      ],
    },
  ];
  const stops: TransitStop[] = [];
  const stations: Station[] = [];
  const kerbs: Kerbside[] = [];
  const lines = drafts.map((d, line): TransitLine => {
    const turned = d.crosses !== undefined;
    const back = d.to < d.from;
    const [dx, dy] = turned ? [-DY, DX] : back ? [-DX, -DY] : [DX, DY];
    const on = (at: number) =>
      turned ? spotAt(own + (d.crosses ?? 0), d.row + at) : spotAt(own + at, d.row);
    const path = Float32Array.from([...on(d.from), ...on((d.from + d.to) / 2), ...on(d.to)]);
    const long = Math.abs(d.to - d.from);
    const halts: { at: number; station: Station }[] = [];
    for (const { stop, name: called, at, plan } of d.calls) {
      const [x, y] = on(at);
      const ground = heightAt(terrain, x, y);
      const along = Math.abs(at - d.from);
      stops[stop] ??= {
        ...{ system: d.system, x, y, dx, dy, half: half[d.system], line, at: along },
        ...{ name: called, zone: 0, dice: 0.3 },
      };
      const base = { x, y, dx, dy };
      const street = (a: number, b: number) => heightAt(terrain, ...onMap(base, a, b)) - ground;
      const made = plan?.(street);
      const station = made && {
        ...{ stop, line, look: 0, ...base, ground, ways: [], things: [] },
        ...made,
      };
      if (station) {
        stations.push(station);
        halts.push({ at: along, station });
        for (const w of station.ways) {
          if (w.kerb === undefined) continue;
          const [kx, ky] = onMap(base, w.from[0], w.from[1]);
          const more = { block: -1, stop, exit: "A", leads: "Main Street", serves: 0 } as const;
          kerbs[w.kerb] = { system: d.system, x: kx, y: ky, dx, dy, ...more };
        }
      }
      if (d.system !== "bus" && d.system !== "tram") continue;
      // On both sides of the road, the pavement to the left of each.
      for (const side of [1, -1] as const) {
        const [kx, ky] = onMap(base, 0, side * half[d.system]);
        const more = { block: -1, stop, exit: "", leads: "", serves: 0 } as const;
        const own = { system: d.system, x: kx, y: ky, dx: dx * side, dy: dy * side, ...more };
        // Behind those with stairs, that say their number themselves.
        kerbs[STAIRS + kerbs.filter((_, k) => k >= STAIRS).length] = own;
      }
    }
    const layer = d.layer ?? 0;
    const high = { metro: -11 - 5 * layer, express: EXPRESS_HIGH, tram: 0, bus: 0, train: -DEEP };
    const rails =
      d.system === "bus"
        ? new Float32Array()
        : railsOf(path, long, halts, d.system, high[d.system], terrain);
    const last = { kind: "switch", from: long - 20, to: long - 2 } as const;
    return {
      ...{ system: d.system, name: d.name, layer, path, stops: d.calls.map((c) => c.stop) },
      ...{ parts: Float32Array.from([0, long, half[d.system]]), rails },
      ...(d.over !== undefined && { to: d.over }),
      ends:
        d.system === "bus"
          ? [{ kind: "road" }, { kind: "road" }]
          : [{ kind: "switch", from: 2, to: 20 }, d.over === undefined ? last : { kind: "sea" }],
    };
  });
  // So often that the first line has two trains, and both stand at its second stop at once: that one lies in the middle.
  const every = { tram: 110, express: 120, metro: 130, bus: 130, train: 160 };
  return { lines, stops, kerbs, stations, every };
}

/** A road beside every line, and one across at every fifty metres: you can walk everywhere. */
function roadsOf(own: number): Island["roads"] {
  const rows = [0, 200, 400, 600, 800, 1000, 1200, 1400, 1600];
  const many = 30;
  const nodes = rows.flatMap((row) =>
    Array.from({ length: many + 1 }, (_, k) => spotAt(own + k * 50, row)).flat(),
  );
  const edges: number[] = [];
  rows.forEach((_, r) => {
    for (let k = 0; k <= many; k++) {
      const n = r * (many + 1) + k;
      if (k < many) edges.push(n, n + 1, ROAD.avenue);
      if (r + 1 < rows.length) edges.push(n, n + many + 1, ROAD.street);
    }
  });
  return { nodes: Float32Array.from(nodes), edges: Uint32Array.from(edges) };
}

/** What both islands are called. The stops begin with the same word. */
export const NAMES = ["Alder", "Birch"] as const;

function paperCity(): City {
  const base = testCity();
  const [, empty] = base.islands as [Island, Island];
  const terrain = slope();
  const islands = NAMES.map((name, index): Island => {
    const own = index * APART;
    const other = NAMES[1 - index] as string;
    const transit = island(terrain, own, name, other, index === 0 ? 1 : -1);
    const round = [
      ...[spotAt(own - 100, -200), spotAt(own + 1600, -200)],
      ...[spotAt(own + 1600, 1800), spotAt(own - 100, 1800)],
    ].flat();
    const [x, y] = spotAt(own + 750, 800);
    const roads = roadsOf(own);
    return {
      ...empty,
      ...{ index, name, x, y, shore: Float32Array.from(round), city: Float32Array.from(round) },
      ...{ shoreKind: new Uint8Array(4), sand: new Float32Array(4), rock: new Float32Array(4) },
      ...{ drop: new Float32Array(4), roads, streets: roads, transit },
    };
  });
  const city = { ...base, islands, bridges: [], terrain };
  return { ...city, code: codeOf(city) };
}

/** Metres that the ground lies below the street there: in the cutting of the railway, on both islands. */
export function belowAt(x: number, y: number): number {
  const left = (y - 6000) * DX - (x - 2000) * DY;
  return Math.abs(left - ROWS.train) < CUT ? DEEP : 0;
}

/**
 * The city and its timetable. Nothing that somebody does changes them, so one is enough for a whole file. `change`: what is different in
 * this one, before anything drives.
 */
export function paperLines(change?: (city: City) => void) {
  const city = paperCity();
  change?.(city);
  return { city, rides: Rides.of(city) };
}
export type Paper = ReturnType<typeof paperLines>;

/**
 * On the second island every line has another number than on the first one, as in a real city: the railway comes first there. For
 * `paperLines`. Who looks up a line of the one island on the other finds something else, and so does who forgets to ask which island it is.
 */
export function turned({ islands }: City) {
  const { lines, stations, stops } = (islands[1] as Island).transit;
  lines.unshift(lines.pop() as TransitLine);
  for (const o of [...stations, ...stops]) o.line = numberOn(1, o.line);
}
/** The number of a line in such a city, by that of the first island. */
export const numberOn = (island: number, line: number): number =>
  island === 0 ? line : (line + 1) % Object.keys(LINE).length;
/**
 * The elevated station stands right above one of the metro, as in the middle of a real city. Both have stairs to the same pavement: those
 * up are 30 metres further along.
 */
export function stacked({ islands, terrain }: City) {
  for (const { transit } of islands) {
    const [low, high] = [STOP.north, STOP.lane].map((n) =>
      transit.stations.find((s) => s.stop === n),
    ) as [Station, Station];
    Object.assign(high, { x: low.x, y: low.y, ground: heightAt(terrain, low.x, low.y) });
    for (const w of high.ways) {
      const [a, b] = w.from;
      w.from = [a, b, heightAt(terrain, ...onMap(high, a, b)) - high.ground];
    }
  }
}

/** Somebody who travels. Each has a way of their own, as each player has: two of them only share the city and the trains. */
export function traveller({ city, rides }: Paper, vehicles: Vehicles = rides) {
  const travels = new Travels(city, vehicles, belowAt);
  const me = { x: 0, y: 0, dx: 1, dy: 0, v: 0, h: 0 };
  const transitOf = (island: number) => (city.islands[island] as Island).transit;
  const stationOf = (island: number, stop: number, line?: number): Station => {
    const own = transitOf(island).stations.find(
      (s) => s.stop === stop && (line === undefined || s.line === line),
    );
    if (!own) throw new Error(`There is no station at stop ${stop} of island ${island}`);
    return own;
  };
  /** On the street at a spot of a stop: metres along its line, and to the left of it. */
  const stand = (island: number, stop: number, a: number, b: number, line?: number) => {
    const { stops } = transitOf(island);
    const s = stops[stop] as TransitStop;
    const at = s.system === "bus" ? s : stationOf(island, stop, line);
    [me.x, me.y] = onMap(at, a, b);
    travels.now = null;
  };
  /** In a station, on that one of its floors. */
  const onFloor = (
    island: number,
    stop: number,
    n: number,
    a: number,
    b: number,
    line?: number,
  ) => {
    const station = stationOf(island, stop, line);
    const walk = travels.walkOf(island, stop);
    const free = walk.onPlatform(station, n, ...onMap(station, a, b));
    [me.x, me.y] = [free.x, free.y];
    travels.now = { kind: "station", island, stop, walk, at: free.at };
  };
  /** Down on the rails of a station: 1 is the track of what runs along with the line. */
  const onTrack = (island: number, stop: number, side: 1 | -1, a: number, line?: number) => {
    const station = stationOf(island, stop, line);
    const walk = travels.walkOf(island, stop);
    [me.x, me.y] = onMap(station, a, side * station.apart);
    const at = { on: { kind: "rails", station, side }, z: station.ground + station.rails + 0.12 };
    travels.now = { kind: "station", island, stop, walk, at: at as Stand };
  };
  /** Where they are in that station: metres along its line, and to the left. */
  const inside = (station: Station) => inStation(station, me.x, me.y);
  return { travels, me, stationOf, stand, onFloor, onTrack, inside };
}

export type Who = ReturnType<typeof traveller>;

const labels = ({ travels, me }: Pick<Who, "travels" | "me">, time: number) =>
  travels.choices(me, time).map((c) => c.label);
const stationIn = (now: Travel | null) => {
  if (now?.kind !== "station") throw new Error("They are in no station");
  return now;
};
/** What the tests of a trip ask of who travels over these lines. Two of them, mostly: `pair`. */
export function tripsOn(paper: Paper) {
  const { city, rides } = paper;
  /** A moment without a train at North, so nobody who walks over its rails meets one. */
  const empty = momentOf((t) => {
    const s = traveller(paper).stationOf(0, STOP.north);
    return [1, -1].every((side) =>
      [0, 20, 40].every((a) => !rides.over(...onMap(s, a, side * s.apart), t, "metro")),
    );
  }, 15);
  return {
    ...{ paper, city, rides, labels, stationIn },
    pair: (of: Paper = paper, vehicles?: Vehicles) =>
      [traveller(of, vehicles), traveller(of, vehicles)] as const,
    streetAt: ({ x, y }: { x: number; y: number }) => heightAt(city.terrain, x, y),
    transitOf: (island: number, of: City = city) => (of.islands[island] as Island).transit,
    signs: ({ travels, me }: Pick<Who, "travels" | "me">, time: number) =>
      travels.board(me, time)?.list.map((d) => `${d.title} ${d.towards}`) ?? null,
    act: (who: Pick<Who, "travels" | "me">, time: number, label: string) => {
      const own = who.travels.choices(who.me, time).find((c) => c.label === label);
      if (!own) throw new Error(`They cannot do that: ${label}, but ${labels(who, time)}`);
      own.act();
    },
    rideIn: (now: Travel | null) => {
      if (now?.kind !== "ride") throw new Error("They ride nothing");
      return now;
    },
    /** Which floor they stand on, or what else is under them. */
    under: ({ travels }: Pick<Who, "travels">): string | number => {
      const { on } = stationIn(travels.now).at;
      return on.kind === "floor" ? on.floor : on.kind;
    },
    /** Steps of a thirtieth of a second, until it is so. */
    walks: (who: Who, [ax, ay]: readonly number[], until: () => boolean, time = empty) => {
      for (let k = 0; k < 2000; k++) {
        if (until()) return k;
        who.travels.step(who.me, { ax: ax as number, ay: ay as number, v: 4 }, 1 / 30, time);
      }
      throw new Error("They never get there");
    },
    /** A direction on the map: so much along a station, and to its left. */
    wayIn: (s: { dx: number; dy: number }, a: number, b: number) => [
      a * s.dx - b * s.dy,
      a * s.dy + b * s.dx,
    ],
    /** Each has a train of their own before them. With one train there they are both offered that one: see issue 645. */
    bothIn: (ann: Who, bob: Who) => (t: number) => {
      const [own, other] = [labels(ann, t)[0], labels(bob, t)[0]];
      return own !== undefined && other !== undefined && own !== other;
    },
  };
}

/** Where the ferry leaves on both islands: metres along the lines, and to the left of the first one. */
export const PIERS = [
  [1610, 300],
  [3890, 300],
] as const;
/** A second line, from the second island to the first: what is its first end lies where the other one has its second. */
export const OTHER_PIERS = [
  [3890, 900],
  [1610, 900],
] as const;
type Pier = readonly [along: number, left: number];

/** A ferry between two spots on the coast. `from`: the island of the first one. */
function ferryOf(piers: readonly [Pier, Pier], from: 0 | 1): Ferry {
  const landing = (end: 0 | 1): Landing => {
    const [along, left] = piers[end];
    const island = end === 0 ? from : 1 - from;
    const out = island === 0 ? 1 : -1;
    const [x, y] = spotAt(along, left);
    const inland = (metres: number) => spotAt(along - out * metres, left);
    const ends = { gate: inland(40), stop: inland(6), covers: [] };
    return { island, x, y, dx: DX * out, dy: DY * out, ...ends };
  };
  const path = piers.map(([along, left]) => spotAt(along, left));
  return { landings: [landing(0), landing(1)], path, road: 9000, gain: 300 };
}

/**
 * A city with two ferries between its islands as well. Their ships have a timetable of their own, so a trip can go that way. Every landing
 * has a name of its own, as in the game: a trip knows a landing by that.
 */
export function paperFerry(change?: (city: City) => void) {
  const paper = paperLines(change);
  const { city, rides } = paper;
  const taken = new Set<number>();
  const line = new FerryLine(ferryOf(PIERS, 0), 0, city, taken);
  const other = new FerryLine(ferryOf(OTHER_PIERS, 1), line.many, city, taken);
  for (const end of other.ends) end.name = `${NAMES[end.island]} quay`;
  rides.sails = [line.sails, other.sails];
  return { ...paper, line, other };
}

/**
 * Somebody with a phone that plans their trip, in a town of their own. Who they are, the guide over the streets and the plans are those of
 * the game. Only where they are is up to the test: `obeys` puts them where the phone sends them, and lets the time pass.
 */
export function planner(
  { city, rides, line, other }: Paper & { line?: FerryLine; other?: FerryLine },
  now = 200.013,
) {
  const flow = new Flow(city);
  if (line && other) {
    Object.assign(flow.ferries, { lines: [line, other], many: line.many + other.many });
  }
  Object.assign(flow, { cars: 0, walkers: 0, hour: 14 });
  const world = new World(flow, ...spotAt(100, 30), parkedIn, undefined, rides);
  const guide = new Guide(world);
  const plan = new Transit(world, guide);
  const { hero } = world;
  // The phone has a clock of its own, that began long before that of the trains: who takes the one for the other is hours off. Here it is
  // added for the test, so all that stands in a test is the clock of the trains.
  for (const own of [guide, plan]) {
    const look = own.look.bind(own);
    own.look = (time) => look(time + 7000);
  }
  const travels = world.travels as Travels;
  const clock = { now };
  world.time = now;
  const puts = (x: number, y: number) => {
    travels.now = null;
    Object.assign(hero, { x, y, v: 0 });
  };
  /** The time goes on, and the phone looks again. Who is on board goes along. */
  const pass = (seconds: number) => {
    clock.now += seconds;
    world.time = clock.now;
    if (travels.now?.kind === "ride") {
      travels.step(hero, { ax: 0, ay: 0, v: 0 }, STEP, clock.now);
    }
    guide.look(clock.now);
    plan.look(clock.now);
  };
  /** To the platform or the kerb where it says that they have to get on. Gives back whether there is one. */
  const boards = (ride: Ride): boolean => {
    const { island, stop } = ride.from;
    const t = (city.islands[island] as Island).transit;
    const isRight = () => {
      plan.look(clock.now);
      return plan.step.do === "wait" && !plan.step.over;
    };
    for (const s of t.stations.filter((o) => o.stop === stop && o.line === ride.line)) {
      for (const [n, f] of s.floors.entries()) {
        for (const b of f.kind === "hall" ? [] : [f.b[1] - 0.8, f.b[0] + 0.8]) {
          const [x, y] = onMap(s, 6, b);
          puts(x, y);
          if (f.kind === "platform" && t.stops[stop]?.system !== "tram") {
            const walk = travels.walkOf(island, stop);
            const free = walk.onPlatform(s, n, x, y);
            [hero.x, hero.y] = [free.x, free.y];
            travels.now = { kind: "station", island, stop, walk, at: free.at };
          }
          if (isRight()) return true;
        }
      }
    }
    for (const k of t.kerbs.filter((o) => o.stop === stop && o.system === "bus")) {
      puts(k.x - k.dy, k.y + k.dx);
      if (isRight()) return true;
    }
    return false;
  };
  /** One second of doing what it says. */
  const obeys = () => {
    const { step } = plan;
    if (step.do === "walk" || step.do === "last") {
      if (guide.goal) puts(guide.goal.x, guide.goal.y);
    } else if (step.do === "platform" || step.do === "wait") {
      if (!boards(step.ride)) throw new Error(`There is no way on at ${step.ride.from.name}`);
      const title = `Get on ${step.ride.title} to`;
      const can = world.choices().filter((c) => c.label.startsWith(title));
      if (plan.step.do === "wait" && plan.step.seconds === 0) can[0]?.act();
    } else if (step.do === "off" || (step.do === "ride" && step.stops === 0)) {
      for (const c of world.choices()) if (c.label === "Get off") c.act();
    }
    pass(1);
  };
  return { world, hero, travels, flow, guide, plan, clock, puts, pass, boards, obeys };
}
export type Planning = ReturnType<typeof planner>;

/** The first moment from `from` on that this is so, in tenths of a second. */
export function momentOf(is: (time: number) => boolean, from = 0, most = 2000): number {
  for (let k = 1; k < most * 10; k++) {
    // Never exactly on a tick: then the last digit of a sine would decide.
    const time = from + k / 10 + 0.013;
    if (is(time)) return time;
  }
  throw new Error("That moment never comes");
}
