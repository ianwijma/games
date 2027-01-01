/** For the tests of driving into buildings, `rules*.test.ts`: a town with fronts that are made by hand, and that writes down what it is asked. */
import { expect, vi } from "vitest";
import { type Rgb, vehicleOf } from "../../drive/vehicles";
import type { House } from "../../map/finder";
import { makeCity } from "../../map/generate";
import { defaults } from "../../map/settings";
import type { Panel, Wall } from "../../play/kerb";
import type { Loose } from "../../play/loose";
import type { Nearby } from "../../play/nearby";
import { policeTown } from "../../play/testpolice";
import { PLAIN, testSpot } from "../../play/testspot";
import { type Piece, SORTS } from "../../shops/pieces";
import type { Room } from "../../shops/room";
import type { Unit } from "../../shops/unit";
import { onMapOf } from "../../shops/units";

export const RED: Rgb = [200, 60, 50];
export const STILL = { vx: 0, vy: 0, spin: 0, mass: 0 } as const;
/** No shop lies along the map, or half of the sums would be about nothing. */
export const TURNS = [0.6, 2.2, -1.9];
export const NOW = 50;

export const piece = (
  key: string,
  [a0, a1, b0, b1]: [number, number, number, number],
  sort: keyof typeof SORTS,
  more: Partial<Piece> = {},
): Piece => ({
  ...{ key, a0, a1, b0, b1, kind: SORTS[sort], wall: true, outer: true },
  ...{ less: 0, high: 9, takes: Number.POSITIVE_INFINITY },
  ...more,
});
export const PANE = { pane: { a0: 1, a1: 3.9, b0: 0, b1: 0.2 } };
/** The middle of each of those, for the middle of a nose. */
export const [GLASS, DOOR, WALL] = [2.45, 5, 8];

interface Making {
  pieces?: Piece[];
  room?: object;
  more?: object;
}
interface Way {
  /** The middle of its nose, in the measures of the shop. */
  a: number;
  b?: number;
  v: number;
  /** Radians to the left of straight in. */
  off?: number;
  /** Backwards: then its tail goes first. */
  back?: boolean;
  /** Seconds since it went through another wall. Otherwise that is long ago. */
  since?: number;
}
export type Front = Pick<Unit, "x" | "y" | "ux" | "uy">;
export function put(car: Loose, u: Front, { a, b = 0, v, off = 0, back = false }: Way) {
  const way = Math.atan2(u.ux, -u.uy) + off;
  const [c, s] = [Math.cos(way), Math.sin(way)];
  const [x, y] = onMapOf(u, a, b);
  const far = car.long / 2 + 0.3;
  const at = { x: x - c * far, y: y - s * far, dir: back ? way + Math.PI : way };
  Object.assign(car, at, { vx: c * v, vy: s * v });
}
export const close = (...all: number[]) => all.map((n) => expect.closeTo(n, 6));
export const near6 = (n: number) => expect.closeTo(n, 6);

/** A town for one test file: call it once, at the top. `start` puts it back for each test. */
export function frontTown() {
  const city = makeCity({ ...defaults(), ...PLAIN });
  const HERE = testSpot(city);
  /** From left to right: a bit of wall, a window, the door, and a long wall. */
  const FRONT = [
    piece("wall:left", [0, 1, 0, 0.2], "wall"),
    piece("glass:front", [1, 3.9, 0, 0.2], "glass", PANE),
    piece("wall:right", [6.1, 10, 0, 0.2], "wall"),
  ];
  /** A front with nothing but wall. */
  const SOLID = { pieces: [piece("wall:all", [0, 10, 0, 0.2], "wall")], room: { door: 90 } };
  /** One for all tests: with a new one for each, the spies on them keep more alive than there is room for. */
  const TOWN = policeTown(city, HERE);
  /** Nobody around, and a town that writes down what breaks and changes nothing itself. It is as new every time. */
  function start() {
    vi.restoreAllMocks();
    const { town, me } = TOWN;
    Object.assign(town, { now: NOW, breaks: "walls" });
    town.systems.drivein.fronts = false;
    town.stands.taken.clear();
    town.loose.length = 0;
    me.shake = 0;
    const torn = vi.spyOn(town, "tearDown").mockImplementation(() => {});
    const crime = vi.spyOn(town.police, "crime").mockImplementation(() => {});
    const bumped = vi.spyOn(me, "bumped").mockImplementation(() => {});
    const show = vi.spyOn(town, "show").mockImplementation(() => {});
    const rooms = new Map<Unit, { room: Room; pieces: Piece[] }>();
    const open = new Set<Unit>();
    vi.spyOn(town.stands, "roomIn").mockImplementation((u) => rooms.get(u) as never);
    vi.spyOn(town.stands, "isOpen").mockImplementation((u) => open.has(u));
    const walls: Wall[] = [];
    const look = vi.fn();
    const near = {
      ...{ doors: [] as Unit[], houses: [] as House[], panels: [] as Panel[] },
      ...{ look, wallsAt: (_h: number) => walls },
    };
    const nearby = near as unknown as Nearby;
    vi.spyOn(town, "nearTo").mockReturnValue(nearby);
    /** A shop of ten metres wide and twelve deep, with its left corner there. */
    const shop = (key: string, turn: number, making: Making = {}, { x, y } = HERE): Unit => {
      const { pieces = FRONT, room = {}, more = {} } = making;
      const size = { wide: 10, deep: 12 };
      const u = { key, x, y, ux: Math.cos(turn), uy: Math.sin(turn), ...size, ...more } as Unit;
      rooms.set(u, { room: { ...size, door: DOOR, half: 0.9, ...room } as Room, pieces });
      near.doors.push(u);
      return u;
    };
    /** The next one along the street, to its right. */
    const beside = (u: Unit, key: string, making: Making = {}): Unit => {
      const [x, y] = onMapOf(u, 10, 0);
      return shop(key, Math.atan2(u.uy, u.ux), making, { x, y });
    };
    const car = town.free(vehicleOf("merrow"), RED, 0.5, HERE.x, HERE.y, 0);
    Object.assign(car, { driven: false, aboard: [], broke: 0, walled: 0, damage: 0 });
    /** What breaks when it goes like that. */
    const goes = (u: Front, way: Way) => {
      torn.mockClear();
      crime.mockClear();
      put(car, u, way);
      Object.assign(car, { broke: 0, walled: NOW - (way.since ?? NOW) });
      town.systems.drivein.breakIn(car, nearby, me);
      return torn.mock.calls.map(([key]) => key);
    };
    return {
      ...{ ...TOWN, car, near, nearby, walls, look, open, shop, beside },
      ...{ torn, crime, bumped, show, goes },
    };
  }

  // --- A bite out of a house ---

  const [WIDE, DEEP] = [10, 12];
  /** A house that nobody can walk into: one block, with three bites along its front and as many along its sides. */
  function house(
    all: ReturnType<typeof start>,
    turn: number,
    index = 1,
    more: Partial<House> = {},
  ) {
    const { town, near } = all;
    const [ux, uy] = [Math.cos(turn), Math.sin(turn)];
    const [width, depth] = [WIDE, DEEP];
    const h: House = { ...{ island: 0, index, ux, uy, width, depth, height: 8 }, ...HERE, ...more };
    const [a1, b1] = [WIDE / 2, DEEP / 2];
    vi.spyOn(town.stands, "blocksOf").mockReturnValue([
      { a0: -a1, a1, b0: -b1, b1, part: 0, walls: 6, high: 8 },
    ]);
    near.houses.push(h);
    town.systems.drivein.fronts = true;
    /** The same measures as a shop: from its left corner, along its front and in. */
    const [x, y] = onMapOf(h, -a1, -b1);
    return { h, front: { x, y, ux, uy } };
  }
  return { HERE, SOLID, start, house };
}
