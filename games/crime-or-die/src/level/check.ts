/**
 * Is this a city the rest of the game can work with? A level comes from anybody, and a number that
 * points past the end of a list would stop the page, or keep it busy for ever.
 */
import {
  BRIDGES,
  BUILDING_STRIDE,
  type City,
  FIELD_STRIDE,
  type Island,
  type LineEnd,
  type Network,
  type PlaceKind,
  SPOT_STRIDE,
  STATION_PLANS,
  STATION_THINGS,
  type StationFloor,
  type StationWay,
  SYSTEMS,
  type Water,
} from "../map/index";
import type { PolySet } from "../map/poly";
import { missing } from "./error";

/** All the words of a type. The compiler sees to it that none is left out. */
const wordsOf = <T extends string>(words: Record<T, 1>): readonly string[] => Object.keys(words);
const PLACES = wordsOf<PlaceKind>({
  bank: 1,
  safehouse: 1,
  jetty: 1,
  hospital: 1,
  police: 1,
  "chop-shop": 1,
  respray: 1,
  store: 1,
  jump: 1,
  ramp: 1,
});
const FLOORS = wordsOf<StationFloor["kind"]>({ platform: 1, hall: 1, refuge: 1, landing: 1 });
const WAYS = wordsOf<StationWay["kind"]>({
  stairs: 1,
  shaft: 1,
  passage: 1,
  bridge: 1,
  ramp: 1,
  crossing: 1,
});
const ENDS = wordsOf<LineEnd["kind"]>({ loop: 1, switch: 1, road: 1, sea: 1 });
const WATERS = wordsOf<Water["kind"]>({ river: 1, channel: 1, railway: 1 });
const PLANS: readonly string[] = Object.values(STATION_PLANS).flat();

function know(what: string, words: readonly string[], used: { kind: string }[]) {
  for (const { kind } of used) if (!words.includes(kind)) throw missing(what, String(kind));
}

/** Everything a city calls by its name exists in this version of the game. */
export function checkWords({ bridges, islands }: City) {
  know("bridge", BRIDGES, bridges);
  for (const { places, waters, transit } of islands) {
    know("place", PLACES, places);
    know("kind of water", WATERS, waters);
    const { lines, stops, kerbs, stations } = transit;
    const systems = [...lines, ...stops, ...kerbs].map((s) => ({ kind: s.system }));
    know("kind of transit", SYSTEMS, systems);
    for (const { ends } of lines) know("end of a line", ENDS, [...ends]);
    know(
      "station",
      PLANS,
      stations.map((s) => ({ kind: s.plan })),
    );
    for (const { floors, ways, things } of stations) {
      know("station floor", FLOORS, floors);
      know("way in a station", WAYS, ways);
      know("thing in a station", STATION_THINGS, things);
    }
  }
}

/** Whole numbers from 0 up to `end`, or from `least`. */
const within = (list: ArrayLike<number>, end: number, least = 0): boolean =>
  Array.prototype.every.call(list, (n) => Number.isInteger(n) && n >= least && n < end);

const shapesFit = ({ start, xy, tag, kind }: PolySet): boolean =>
  start.length === kind.length + 1 &&
  start[0] === 0 &&
  start.every((n, i) => i === 0 || n >= (start[i - 1] as number)) &&
  start[kind.length] === tag.length &&
  xy.length === tag.length * 2;

const networkFits = ({ nodes, edges }: Network): boolean =>
  nodes.length % 2 === 0 &&
  edges.length % 3 === 0 &&
  edges.every((n, i) => i % 3 === 2 || n < nodes.length / 2);

/** Lists about the same things are equally long. */
function listsFit(i: Island): boolean {
  const points = i.shoreKind.length;
  const lots = i.lots.kind.length;
  const buildings = i.buildingKind.length;
  const lengths: [ArrayLike<unknown>, number][] = [
    [i.shore, points * 2],
    [i.city, points * 2],
    [i.sand, points],
    [i.rock, points],
    [i.drop, points],
    [i.blockDistrict, i.blocks.kind.length],
    [i.lotBuilding, lots],
    [i.lotPark, lots],
    [i.lotPaths, lots * 2],
    [i.buildings, buildings * BUILDING_STRIDE],
    [i.buildingZone, buildings],
    [i.spots, i.spotKind.length * SPOT_STRIDE],
  ];
  return (
    lengths.every(([list, long]) => list.length === long) &&
    i.fields.length % FIELD_STRIDE === 0 &&
    i.transit.lines.every((l) => l.path.length % 2 === 0)
  );
}

/** Numbers that are a place in a list are really in that list. */
function pointersFit(i: Island): boolean {
  const { lines, stops, kerbs, stations } = i.transit;
  const points = i.shoreKind.length;
  const blocks = i.blocks.kind.length;
  const buildings = i.buildingKind.length;
  const paths = i.paths.kind.length;
  const always: [ArrayLike<number>, number][] = [
    // On a small island a quay can end between two points.
    [i.quays.flat().map(Math.floor), points],
    [i.groynes, points],
    [i.crossings.map((c) => c.water), i.waters.length],
    [lines.flatMap((l) => l.stops), stops.length],
    [stops.map((s) => s.line), lines.length],
    [kerbs.map((k) => k.stop), stops.length],
    [stations.map((s) => s.stop), stops.length],
    [stations.map((s) => s.line), lines.length],
    [
      stations.flatMap((s) => s.ways.flatMap((w) => [w.kerb ?? [], w.leads ?? []].flat())),
      kerbs.length,
    ],
    // These say where paths end, so they can be one further.
    [i.lotPaths, paths + 1],
    [[i.shorePaths], paths + 1],
  ];
  /** The same, where -1 stands for none. */
  const orNone: [ArrayLike<number>, number][] = [
    [i.blockDistrict, i.districts.length],
    [i.districts.map((d) => d.landmark), blocks],
    [[i.station], blocks],
    [kerbs.map((k) => k.block), blocks],
    [i.lotBuilding, buildings],
    [i.places.map((p) => p.building), buildings],
    [i.places.map((p) => p.block), blocks],
  ];
  return (
    always.every(([list, end]) => within(list, end)) &&
    orNone.every(([list, end]) => within(list, end, -1))
  );
}

/** Lists that belong together are equally long, and what points at something points at something. */
export function isWhole({ islands, bridges, terrain, ...city }: City): boolean {
  const { wide, high, cell, up } = terrain;
  return (
    within([wide, high], up.length + 1) &&
    up.length === wide * high &&
    cell > 0 &&
    typeof city.code === "string" &&
    bridges.every((b) => within([b.from, b.to], islands.length)) &&
    islands.every(
      (island, i) =>
        island.index === i &&
        [island.blocks, island.lots, island.paths].every(shapesFit) &&
        [island.roads, island.streets].every(networkFits) &&
        listsFit(island) &&
        pointersFit(island),
    )
  );
}
