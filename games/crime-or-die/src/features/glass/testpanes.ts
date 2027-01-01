/** For the tests of glass, `rules*.test.ts`: shops with windows that are made by hand, in a town that writes down what it is asked. */
import { expect, vi } from "vitest";
import { makeCity } from "../../map/generate";
import { hashText } from "../../map/num";
import { defaults } from "../../map/settings";
import type { Guest } from "../../play/guest";
import { policeTown } from "../../play/testpolice";
import { PLAIN, testSpot } from "../../play/testspot";
import { type Company, shopId } from "../../shops/company";
import { type Piece, SORTS } from "../../shops/pieces";
import type { Room } from "../../shops/room";
import type { Unit } from "../../shops/unit";
import { onMapOf } from "../../shops/units";
import { Glass } from "./rules";

export const NOW = 50;
/** No shop lies along the map, or half of the sums would be about nothing. */
export const TURNS = [0.6, 2.2, -1.9];
type Four = readonly [a0: number, a1: number, b0: number, b1: number];

export const piece = (key: string, [a0, a1, b0, b1]: Four, more: Partial<Piece> = {}): Piece => ({
  ...{ key, a0, a1, b0, b1, kind: SORTS.wall, wall: true, outer: true },
  ...{ less: 0, high: 9, takes: Number.POSITIVE_INFINITY },
  ...more,
});
/** A pane of glass. `outer: false`: between two shops of a mall. */
export const pane = (key: string, at: Four, more: Partial<Piece> = {}): Piece => {
  const [a0, a1, b0, b1] = at;
  return piece(`glass:${key}`, at, { kind: SORTS.glass, pane: { a0, a1, b0, b1 }, ...more });
};
/** In each of the walls of a shop of 10 by 12. The middle of every one is 0.1 from the outside. */
export const [FRONT, LEFT, RIGHT, BACK]: [Four, Four, Four, Four] = [
  [2, 5, 0, 0.2],
  [0, 0.2, 3, 6],
  [9.8, 10, 3, 6],
  [2, 5, 11.8, 12],
];

/** Somebody in a shop. */
export interface Body {
  a: number;
  b: number;
  down?: number;
  duty?: { here: boolean };
}
interface Making {
  pieces?: Piece[];
  /** Metres to the right of the first one, along the street. */
  along?: number;
  wide?: number;
  deep?: number;
  /** A safehouse. */
  den?: boolean;
  /** Turned another way than the first one. Then `at` says where its left corner is. */
  turn?: number;
  at?: { x: number; y: number };
  /** A floor of a mall. Only the one with number 0 has doors on the street. */
  level?: number;
}
export const near6 = (...all: number[]) => all.map((n) => expect.closeTo(n, 6));
/** Seconds that a piece of glass is in the air: so many metres is so fast. */
export const AIR = 0.55;
/** An explosion of 8 breaks glass up to 6 metres away. Two metres before it the glass flies 1 metre, and 0.55 for each of the 4 left. */
export const INTO = 3.2;

/** A town for one test file: call it once, at the top. `start` puts it back for each test. */
export function paneTown() {
  const city = makeCity({ ...defaults(), ...PLAIN });
  const HERE = testSpot(city);
  /** One for all tests: with a new one for each, the spies on them keep more alive than there is room for. */
  const TOWN = policeTown(city, HERE);

  /** Nobody around, and a town that writes down what it is asked. It is as new every time. */
  function start(turn = 0.6) {
    vi.restoreAllMocks();
    const { town, flow } = TOWN;
    const { stands, systems } = town;
    const { spread } = systems.fire;
    town.now = NOW;
    town.friendlyFire = true;
    town.guests.length = 0;
    town.brawls.clear();
    stands.taken.clear();
    flow.people.walkers.length = 0;
    const [ux, uy] = [Math.cos(turn), Math.sin(turn)];
    const units: Unit[] = [];
    const rooms = new Map<Unit, { room: Room; pieces: Piece[] }>();
    const dens = new Set<number>();
    const idOf = (u: Unit) => shopId(hashText(u.key));
    /** In the measures of a shop: a spot, and a way. */
    const wayIn = (x: number, y: number, u: Pick<Unit, "ux" | "uy"> = { ux, uy }) =>
      [x * u.ux + y * u.uy, y * u.ux - x * u.uy] as const;
    const spotIn = (u: Unit, x: number, y: number) => wayIn(x - u.x, y - u.y, u);

    const log: string[] = [];
    const gone: [key: string, x: number, y: number][] = [];
    const take = vi.spyOn(stands, "take").mockImplementation((key, x, y) => {
      log.push(`take ${key}`);
      stands.taken.add(key);
      gone.push([key, x, y]);
    });
    const torn = vi.spyOn(town, "tearDown").mockImplementation((key) => {
      log.push(`tear ${key}`);
      stands.taken.add(key);
    });
    const rubble = vi.spyOn(town, "rubble").mockImplementation(() => {});
    const cut = vi.spyOn(town, "cut").mockImplementation(() => {});
    const punch = vi.spyOn(town, "punch").mockImplementation((w) => {
      // Who falls can go off the list, and that skips nobody.
      flow.people.walkers.splice(flow.people.walkers.indexOf(w), 1);
      return true;
    });
    const catches = vi.spyOn(spread, "catches").mockImplementation(() => {});
    const light = vi.spyOn(spread, "light").mockImplementation(() => {});
    const burnsIn = vi.spyOn(spread, "burnsIn").mockReturnValue(false);

    vi.spyOn(stands, "roomIn").mockImplementation((u) => rooms.get(u) as never);
    vi.spyOn(stands, "isDen").mockImplementation((id) => dens.has(id));
    // As in the game: what has something within reach, and of a mall only the floor with the doors. And of a shop its number, on any floor.
    const within = (x: number, y: number, reach: number) =>
      units.filter((u) => {
        const [a, b] = spotIn(u, x, y);
        return Math.hypot(Math.max(0, -a, a - u.wide), Math.max(0, -b, b - u.deep)) < reach;
      });
    vi.spyOn(stands, "unitsNear").mockImplementation((x, y, reach) =>
      within(x, y, reach).filter((u) => !u.mall?.level),
    );
    vi.spyOn(stands, "unitOf").mockImplementation(
      (id, x, y) => within(x, y, 2).find((u) => idOf(u) === id) ?? null,
    );

    const shop = (key: string, making: Making = {}): Unit => {
      const { pieces = [pane(`${key}:f`, FRONT)], along = 0, wide = 10, deep = 12 } = making;
      const { at = { x: HERE.x + along * ux, y: HERE.y + along * uy }, level } = making;
      const way = making.turn ?? turn;
      const u = {
        ...{ key, ...at, ux: Math.cos(way), uy: Math.sin(way), wide, deep, house: { key } },
        ...(level !== undefined && { mall: { level } }),
      } as unknown as Unit;
      rooms.set(u, { room: { wide, deep } as Room, pieces });
      units.push(u);
      if (making.den) dens.add(idOf(u));
      return u;
    };
    const glass = new Glass(town);
    const me = { name: "me" } as unknown as Guest;
    /** Whose page knows who is in all of these shops. They are far away themselves. */
    const places = new Map<number, Company>();
    const empty = (id: number) => ({ id, people: [] }) as unknown as Company;
    const looksOn = { shop: 0, knows: (id: number) => places.get(id) ?? empty(id) };
    town.guests.push(looksOn as unknown as Guest);
    /** Who is in that shop. */
    const lives = (u: Unit, ...people: Body[]) => {
      const all = people.map((p) => ({ down: 0, ...p }));
      places.set(idOf(u), { id: idOf(u), people: all } as unknown as Company);
    };
    /** Something explodes at a spot in the measures of that shop, on the street. */
    const bang = (u: Unit, a: number, b: number, size = 8, by: Guest | null = me, car = false) => {
      const [x, y] = onMapOf(u, a, b);
      glass.blast(x, y, 0, size, by, car);
    };
    /** The same, in that shop itself. */
    const inside = (u: Unit, a: number, b: number, size = 8) => {
      const [x, y] = onMapOf(u, a, b);
      glass.blast(x, y, idOf(u), size, me);
    };
    /** What breaks from now on, and how it flies, in metres a second in the measures of that shop. */
    const flown = (u: Unit) =>
      torn.mock.calls
        .splice(0)
        .map(([key, x, y, vx, vy]) => ({ key, at: spotIn(u, x, y), way: wayIn(vx, vy, u) }));
    return {
      ...{ town, flow, stands, glass, me, units, log, gone, idOf, spotIn, wayIn },
      ...{ take, torn, rubble, cut, punch, catches, light, burnsIn },
      ...{ shop, lives, bang, inside, flown },
    };
  }
  type Start = ReturnType<typeof start>;
  return { city, TOWN, start };
}
