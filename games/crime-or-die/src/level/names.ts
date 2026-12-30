/**
 * Many numbers in a city are the place of a name in a list: building 12 is the twelfth one in
 * `DESIGNS`. Those lists change, a level does not. So a level has the lists of its own day with it,
 * and here its numbers are changed into the ones of another day.
 */
import { DESIGNS } from "../map/designs";
import type { PolySet } from "../map/poly";
import { ZONES } from "../map/settings";
import { STATION_LOOKS } from "../map/stations";
import { THEMES } from "../map/themes";
import { THINGS } from "../map/things";
import {
  type City,
  FIELD_STRIDE,
  type Network,
  PARK,
  PATH,
  ROAD,
  SHORE,
  SPORT,
  SPOT,
  type Transit,
} from "../map/types";
import { damaged, missing } from "./error";

/** Every list, and what one thing in it is called when a player has to read about it. */
const LISTS = {
  road: "road",
  shore: "kind of shore",
  zone: "zone",
  theme: "district",
  design: "building",
  spot: "thing",
  path: "kind of ground",
  park: "park",
  sport: "field",
  thing: "street thing",
  metroLook: "metro station",
  expressLook: "elevated station",
  tramLook: "tram stop",
  trainLook: "train station",
} as const;
type ListName = keyof typeof LISTS;
export const LIST_NAMES = Object.keys(LISTS) as ListName[];

/** Per list the names, each on the place of its number. "" is a number that nothing has. */
export type Names = Record<ListName, readonly string[]>;

function inOrder(numbers: Readonly<Record<string, number>>): string[] {
  const names = new Map(Object.entries(numbers).map(([name, n]) => [n, name]));
  return Array.from({ length: Math.max(...names.keys()) + 1 }, (_, n) => names.get(n) ?? "");
}

/** The lists of this version of the game. */
export const NAMES: Names = {
  road: inOrder(ROAD),
  shore: inOrder(SHORE),
  zone: ZONES,
  theme: THEMES.map((t) => t.name),
  design: DESIGNS.map((d) => d.name),
  spot: inOrder(SPOT),
  path: inOrder(PATH),
  park: inOrder(PARK),
  sport: inOrder(SPORT),
  thing: THINGS.map((t) => t.setting),
  metroLook: STATION_LOOKS.metro,
  expressLook: STATION_LOOKS.express,
  tramLook: STATION_LOOKS.tram,
  trainLook: STATION_LOOKS.train,
};

/** Changes numbers from one list into those of another. */
class Turn {
  private readonly next: (number | undefined)[];
  private readonly moved: boolean;
  constructor(
    private readonly list: ListName,
    private readonly from: readonly string[],
    private readonly to: readonly string[],
  ) {
    const places = new Map(to.map((name, n) => [name, n]));
    places.delete("");
    this.next = from.map((name) => places.get(name));
    this.moved = this.next.some((now, n) => now !== n);
  }

  one = (n: number): number => {
    const now = this.next[n];
    if (now !== undefined) return now;
    const name = this.from[n];
    throw name ? missing(LISTS[this.list], name) : damaged();
  };

  /** The same, where -1 stands for none. */
  orNone = (n: number): number => (n === -1 ? -1 : this.one(n));

  /** A whole list. When nothing moved it only looks whether every number is a name. */
  all(numbers: Uint8Array): Uint8Array {
    if (this.moved) return numbers.map(this.one);
    if (numbers.some((n) => !this.from[n])) throw damaged();
    return numbers;
  }

  /** One number out of every so many. */
  every<T extends Float32Array | Uint32Array>(numbers: T, stride: number, at: number): T {
    const out = this.moved ? (numbers.slice() as T) : numbers;
    for (let i = at; i < out.length; i += stride) out[i] = this.one(numbers[i] as number);
    return out;
  }

  /** A list with one number per name. Names that are new since then get 0. */
  perName(numbers: readonly number[]): number[] {
    if (numbers.length !== this.from.length) throw damaged();
    if (!this.moved && this.to.length === this.from.length) return [...numbers];
    const out = this.to.map(() => 0);
    numbers.forEach((n, i) => {
      if (n !== 0) out[this.one(i)] = n;
    });
    return out;
  }
}

/** The same city, with its numbers from the lists `from` changed into those of `to`. */
export function renumber(city: City, from: Names, to: Names): City {
  const turn = Object.fromEntries(
    LIST_NAMES.map((list) => [list, new Turn(list, from[list], to[list])]),
  ) as Record<ListName, Turn>;
  const { road, shore, zone, theme, design, spot, path, park, sport, thing } = turn;

  const network = (net: Network): Network => ({ ...net, edges: road.every(net.edges, 3, 2) });
  /** Blocks and lots: a zone, with the road along every edge. */
  const land = (set: PolySet): PolySet => ({
    ...set,
    kind: zone.all(set.kind),
    tag: road.all(set.tag),
  });
  const stations = ({ lines, stations: all }: Transit) =>
    all.map((s) => {
      const system = lines[s.line]?.system;
      if (!system || system === "bus") throw damaged();
      return { ...s, look: turn[`${system}Look`].one(s.look) };
    });

  return {
    ...city,
    widths: road.perName(city.widths),
    thingCounts: thing.perName(city.thingCounts),
    bridges: city.bridges.map((b) => ({ ...b, road: road.one(b.road) })),
    islands: city.islands.map((island) => ({
      ...island,
      // An islet is one zone all over, and that is its theme.
      theme: zone.orNone(island.theme),
      shoreKind: shore.all(island.shoreKind),
      blocks: land(island.blocks),
      waters: island.waters.map((w) => ({ ...w, road: road.one(w.road) })),
      crossings: island.crossings.map((c) => ({ ...c, road: road.one(c.road) })),
      districts: island.districts.map((d) => ({
        ...d,
        zone: zone.one(d.zone),
        theme: theme.orNone(d.theme),
      })),
      roads: network(island.roads),
      streets: network(island.streets),
      transit: {
        ...island.transit,
        stops: island.transit.stops.map((s) => ({ ...s, zone: zone.one(s.zone) })),
        stations: stations(island.transit),
      },
      lots: land(island.lots),
      buildingKind: design.all(island.buildingKind),
      buildingZone: zone.all(island.buildingZone),
      lotPark: park.all(island.lotPark),
      // The tags of these are depths and walls, no roads.
      paths: { ...island.paths, kind: path.all(island.paths.kind) },
      fields: sport.every(island.fields, FIELD_STRIDE, FIELD_STRIDE - 1),
      spotKind: spot.all(island.spotKind),
    })),
  };
}
