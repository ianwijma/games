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
import { damaged, missing } from "./error";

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
const WATERS = wordsOf<Water["kind"]>({ river: 1, channel: 1 });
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

function coastFits(c: Island): boolean {
  const points = c.shoreKind.length;
  const each = [c.sand, c.rock, c.drop].every((list) => list.length === points);
  const both = [c.shore, c.city].every((list) => list.length === points * 2);
  return each && both && c.quays.every((q) => within(q, points)) && within(c.groynes, points);
}

function transitFits({ transit, blocks }: Island): boolean {
  const { lines, stops, kerbs, stations } = transit;
  return (
    lines.every((l) => l.path.length % 2 === 0 && within(l.stops, stops.length)) &&
    within(
      stops.map((s) => s.line),
      lines.length,
    ) &&
    kerbs.every(
      (k) => within([k.stop], stops.length) && within([k.block], blocks.kind.length, -1),
    ) &&
    stations.every((s) => within([s.stop], stops.length) && within([s.line], lines.length))
  );
}

function builtFits(b: Island): boolean {
  const lots = b.lots.kind.length;
  const buildings = b.buildingKind.length;
  return (
    b.buildings.length === buildings * BUILDING_STRIDE &&
    b.buildingZone.length === buildings &&
    b.lotBuilding.length === lots &&
    within(b.lotBuilding, buildings, -1) &&
    b.lotPark.length === lots &&
    b.lotPaths.length === lots * 2 &&
    within([...b.lotPaths, b.shorePaths], b.paths.kind.length + 1) &&
    b.fields.length % FIELD_STRIDE === 0 &&
    b.spots.length === b.spotKind.length * SPOT_STRIDE &&
    within(
      b.places.map((p) => p.building),
      buildings,
      -1,
    )
  );
}

/** Lists that belong together are equally long, and what points at something points at something. */
export function checkFit({ islands, bridges, terrain, ...city }: City) {
  const { wide, high, cell, up } = terrain;
  const fits =
    within([wide, high], up.length + 1) &&
    up.length === wide * high &&
    cell > 0 &&
    typeof city.code === "string" &&
    bridges.every((b) => within([b.from, b.to], islands.length)) &&
    islands.every(
      (island, i) =>
        island.index === i &&
        [island.blocks, island.lots, island.paths].every(shapesFit) &&
        island.blockDistrict.length === island.blocks.kind.length &&
        within(island.blockDistrict, island.districts.length, -1) &&
        [island.roads, island.streets].every(networkFits) &&
        coastFits(island) &&
        transitFits(island) &&
        builtFits(island),
    );
  if (!fits) throw damaged();
}
