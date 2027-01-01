/**
 * A sea of paper, for the tests of the cars that take the ferry: two shores with one road each, straight across from each other, and
 * nothing else. So a whole city takes a few milliseconds, and somebody can be there in exactly the tick in which it just counts.
 *
 * Only the map is made up. The traffic, the town, the player, the timetable of the ferries and their decks are those of the game.
 */
// biome-ignore-all lint/complexity/useLiteralKeys: what is private there, and this is how TypeScript lets a test in.
import { HANDS_OFF, STEP } from "../../drive/car";
import { parkedIn } from "../../drive/parked";
import { vehicleOf } from "../../drive/vehicles";
import { testCity } from "../../level/testcity";
import { codeOf } from "../../map/code";
import type { Point } from "../../map/extras";
import { APRON } from "../../map/quays/ferries";
import type { Ferry, Landing } from "../../map/quays/kinds";
import { type City, type Island, ROAD } from "../../map/types";
import type { Loose } from "../../play/loose";
import { World } from "../../play/world";
import { CRAFT, FerryLine, onDeckFrom, onMapFrom } from "../../traffic/ferries";
import { onLanding } from "../../traffic/ferrylanes";
import { Flow } from "../../traffic/flow";
import type { FerryCars } from "./rules";

/** From the shore to the middle of its road, and to where you come in from that. */
const [INLAND, GATE] = [-33, -25] as const;
/** Half as long as the road along the shore, and metres between two of its points. The two roads behind it only make junctions of its ends. */
const [HALF, STRIDE] = [420, 30] as const;
/** To the right of the middle for who looks from the first shore to the second one: where each line sails. */
const LINES = [-100, 330, 110] as const;
/** The second line goes to an island without a road, so no car of the game takes that one. */
export const ROADLESS = 1;

/**
 * The map. `turn`: in radians, which way the second shore lies from the first one. In the game hardly anything lies straight, so a test
 * that only knows 0 does not see who forgets to turn.
 */
function seaCity(turn: number, wide: number): { city: City; ferries: Ferry[] } {
  const [c, s] = [Math.cos(turn), Math.sin(turn)];
  const at = (out: number, right: number): Point => [
    1000 + c * out - s * right,
    2000 + s * out + c * right,
  ];
  const base = testCity();
  const [, empty] = base.islands as [Island, Island];
  /** `way`: 1 when the sea is that way, and -1 on the other side. `front`: where the landings of that shore end. */
  const shore = (index: number, front: number, way: 1 | -1, middle: number, half: number) => {
    const road = front + way * (INLAND - APRON);
    const nodes: number[] = [...at(road, middle - half), ...at(road, middle + half)];
    const edges: number[] = [];
    // Three roads from the one end to the other: with two of them it would be no junction. The traffic only finds a road by its points, so
    // each has one every few metres, as in a real city.
    for (const back of [0, 90, 180]) {
      let last = 0;
      for (let right = -half + (back > 0 ? 0 : STRIDE); right < half + 1; right += STRIDE) {
        const isEnd = back === 0 && right > half - 1;
        const next = isEnd ? 1 : nodes.length / 2;
        if (!isEnd) nodes.push(...at(road - way * back, middle + right));
        edges.push(last, next, ROAD.avenue);
        last = next;
      }
      if (back > 0) edges.push(last, 1, ROAD.avenue);
    }
    const all = { nodes: Float32Array.from(nodes), edges: Uint32Array.from(edges) };
    const round = [
      ...at(front, middle - half - 60),
      ...at(front, middle + half + 60),
      ...at(road - way * 260, middle + half + 60),
      ...at(road - way * 260, middle - half - 60),
    ];
    const [x, y] = at(road, middle);
    return {
      ...empty,
      ...{ index, name: `Shore ${index}`, x, y, shore: Float32Array.from(round) },
      ...{ city: Float32Array.from(round), shoreKind: new Uint8Array(4) },
      ...{ sand: new Float32Array(4), rock: new Float32Array(4), drop: new Float32Array(4) },
      ...{ roads: all, streets: all },
    };
  };
  const bare = shore(2, wide, -1, LINES[ROADLESS] + 400, 60);
  const islands: Island[] = [
    shore(0, 0, 1, 0, HALF),
    shore(1, wide, -1, 0, HALF),
    { ...bare, roads: empty.roads, streets: empty.streets },
  ];
  const city = { ...base, islands, bridges: [] };
  const ferries = LINES.map((right, n): Ferry => {
    const landing = (front: number, way: 1 | -1, island: number): Landing => {
      const [x, y] = at(front, right);
      const inland = (out: number) => at(front + way * (out - APRON), right);
      const ends = { gate: inland(GATE), stop: inland(8), covers: [] };
      return { island, x, y, dx: c * way, dy: s * way, ...ends };
    };
    const landings = [landing(0, 1, 0), landing(wide, -1, n === ROADLESS ? 2 : 1)] as const;
    return { landings, path: [at(0, right), at(wide, right)], road: 9000, gain: 300 };
  });
  return { city: { ...city, code: codeOf(city) }, ferries };
}

type Known = NonNullable<FerryCars["known"]>["lines"][number];
/** What is private in there, for who looks at it or puts something in its place. */
type Open = Pick<Known, "keeps"> & {
  sides: Known["sides"];
  ships: Known["ships"];
  wants: Known["wants"];
  somebody: Known["somebody"];
  lines: Known["lines"];
  stolen: Known["stolen"];
  tripOf: Known["tripOf"];
  nextTrip: Known["nextTrip"];
};
/** The cars of the line with this number in `LINES`. `make`: also when nobody asked for them yet. */
export function lineOf(game: FerryCars, line: number, make = false): Open {
  const all = (make ? game["lines"] : game["known"]?.lines) ?? [];
  // The one to the island without a road is not in there.
  const own = all.find((l) => l["line"].first === line * 2);
  if (!own) throw new Error(`There are no cars of line ${line}`);
  return own as unknown as Open;
}
/** Who of the game stands on the deck of that ship. */
export const aboardOf = (game: FerryCars, line: number, n: number) =>
  lineOf(game, line).ships.get(n)?.aboard ?? [];

export interface Sea {
  turn?: number;
  /** Metres from the one front to the other. Not given: so far that two ships sail on each line. */
  wide?: number;
  /** Cars per kilometre of road, and the hour of the day. */
  cars?: number;
  hour?: number;
  /** Which landing the player stands beside: of which line, and on which shore. */
  line?: number;
  end?: 0 | 1;
  /** Seconds until a ferry comes in there. Below zero: it lies there for so long already. */
  before?: number;
}

/** A player beside the lanes of a landing, and everything that the game has going on around them. */
export function sea(about: Sea = {}) {
  const { turn = 0, wide = 700, cars = 0, hour = 14, line = 0, end = 0, before = 5 } = about;
  const { city, ferries: all } = seaCity(turn, wide);
  const flow = new Flow(city);
  const { taken } = flow.ferries;
  let many = 0;
  const lines = all.map((ferry) => {
    const made = new FerryLine(ferry, many, city, taken);
    many += made.many;
    return made;
  });
  Object.assign(flow.ferries, { lines, many });
  Object.assign(flow, { cars, walkers: 0, hour });
  const own = lines[line] as FerryLine;
  const landing = own.ferry.landings[end];
  // The first ship of a line comes in at the first landing at 0.
  const comes = own.cycle * 4 + (end * own.cycle) / 2;
  let now = comes - before;
  const spot = onLanding(landing, -14, 20);
  const look = (x: number, y: number) => ({ x0: x - 60, y0: y - 40, x1: x + 60, y1: y + 40 });
  flow.advance(now, look(...spot));
  const world = new World(flow, ...spot, parkedIn);
  const { town, hero } = world;
  const put = (x: number, y: number, h = 0) => {
    Object.assign(hero, { x, y, h, v: 0 });
    Object.assign(world, { was: { x, y }, stood: null });
  };
  put(...spot);
  const game: FerryCars = town.systems.ferrycars;
  /** The game goes on for so long. `each`: after every step. */
  const run = (seconds: number, each?: () => void) => {
    for (let t = 0; t < seconds - 1e-6; t += STEP) {
      now += STEP;
      const { x, y } = world.focus();
      flow.advance(now, look(x, y));
      world.step({ ...HANDS_OFF, run: false });
      each?.();
    }
  };
  /** Where a ship is, and a spot on its deck. */
  const ship = (n: number) => flow.ferries.at(n, flow.now);
  const onDeck = (n: number, a: number, b: number): Point => onMapFrom(ship(n), a, b);
  const deckOf = (n: number, o: { x: number; y: number }): Point => onDeckFrom(ship(n), o.x, o.y);
  /** A car without anybody in it, on the deck of that ship. */
  const parks = (n: number, a: number, b: number): Loose => {
    const car = town.free(vehicleOf("merrow"), [200, 60, 60], 0.4, ...onDeck(n, a, b), ship(n).dir);
    return Object.assign(car, { h: CRAFT.deck, aboard: [], driven: false });
  };
  /** One more player in the same town. */
  const joins = (x: number, y: number): World => {
    const one = new World(flow, x, y, parkedIn, undefined, null, town);
    Object.assign(one.hero, { x, y, h: 0 });
    if (!town.guests.includes(one)) town.guests.push(one);
    return one;
  };
  return {
    ...{ city, flow, town, world, hero, game, lines, own, landing, run, put, ship, onDeck, deckOf },
    ...{ parks, joins, now: () => now },
  };
}
