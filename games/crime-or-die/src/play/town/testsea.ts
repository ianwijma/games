/**
 * For the tests of piers and boats: a town whose sea, piers and boats are made by hand, and one list of all that it asks for, in the order in
 * which it does. Nothing runs along the map, so who takes `x` for `y` comes somewhere else.
 */
import { vi } from "vitest";
import { type Rgb, vehicleOf } from "../../drive/vehicles";
import { makeCity } from "../../map/generate";
import type { Poly } from "../../map/poly";
import { defaults } from "../../map/settings";
import type { City } from "../../map/types";
import { type Plank, Planks } from "../../traffic/planks";
import type { Walker } from "../../traffic/walker";
import type { Guest } from "../guest";
import type { Kerb } from "../kerb";
import type { Loose } from "../loose";
import type { Systems } from "../systems";
import { policeTown } from "../testpolice";
import { PLAIN, testSpot } from "../testspot";

/** A part of a pier that floats. By way of the list, because this helper stays when the rafts have their folder. */
export type Raft = Systems["rafts"]["all"][number];
const EMPTY = { islands: [] } as unknown as City;
const RED: Rgb = [200, 60, 50];
/** Where this sea begins, and which way its piers run. */
export const DIR = 0.6;
const [X0, Y0, C, S] = [5000, 3000, Math.cos(DIR), Math.sin(DIR)];

/** So many metres out to sea, and to the right of that. On land the first one is below zero. */
export const at = (a: number, b = 0) => ({ x: X0 + C * a - S * b, y: Y0 + S * a + C * b });
export const seaward = (x: number, y: number) => ({
  a: (x - X0) * C + (y - Y0) * S,
  b: (y - Y0) * C - (x - X0) * S,
});
/** A deck from one corner to the other one. */
export function deck(a0: number, b0: number, a1: number, b1: number): Poly {
  const all = [at(a0, b0), at(a1, b0), at(a1, b1), at(a0, b1)];
  return { x: all.map((p) => p.x), y: all.map((p) => p.y), tag: [0, 0, 0, 0] };
}
/** Eleven pieces of three by three metres in a row. The first one stands on land. */
const JETTY = [["j", deck(-3, 0, 30, 3)]] as const;

/** Somebody who plays, and only what a boat and a pier ask of them. */
export const guest = (more: object = {}) =>
  ({
    shake: 0,
    hero: { car: null },
    bumped: vi.fn(),
    holds: () => false,
    ...more,
  }) as unknown as Guest;

/** One for all tests: with a new one for each, the spies on them keep more alive than there is room for. */
const city = makeCity({ ...defaults(), ...PLAIN });
const TOWN = policeTown(city, testSpot(city));
const GONE = [...TOWN.town.stands.taken];

type Call = [name: string, ...given: unknown[]];
type Does = (...given: never[]) => unknown;

/** Nobody around, no boats and one pier. It is as new every time. */
export function start(decks: readonly (readonly [string, Poly])[] = JETTY) {
  vi.restoreAllMocks();
  const { town, me, flow } = TOWN;
  const { ground, stands, sea } = town;
  const { rafts } = town.systems;
  /** Everything that `listens` looks at, in the order in which it was asked. */
  const log: Call[] = [];
  const listens = (of: object, name: string, does?: Does) => {
    const spy = vi.spyOn(of as Record<string, Does>, name as never);
    (spy as unknown as { mockImplementation(d: Does): void }).mockImplementation(
      (...given: never[]) => {
        log.push([name, ...given]);
        return does?.(...given);
      },
    );
    return spy;
  };

  const open = (x: number, y: number) => seaward(x, y).a > 0;
  const planks = new Planks(EMPTY, open, decks);
  Object.assign(ground, { pieces: planks });
  Object.assign(ground, { wet: (x: number, y: number) => open(x, y) && planks.at(x, y) === null });
  vi.spyOn(ground, "out").mockReturnValue({ x: 0, y: 0 });
  sea.wind = [0, 0];

  stands.taken.clear();
  for (const key of GONE) stands.taken.add(key);
  const kerbs: Kerb[] = [];
  const moored: Kerb[] = [];
  Object.assign(stands, { moored });
  const kerbsNear = vi.spyOn(stands, "kerbsNear").mockImplementation(() => [...kerbs]);
  Object.assign(town, { now: 50, byWater: null, havens: null });
  rafts.sturdy = null;
  town.berths.clear();
  town.systems.boats.moored.clear();
  town.systems.boats.sailed.clear();
  town.loose.length = 0;
  town.systems.fire.all.length = 0;
  rafts.all.length = 0;
  rafts.floated.clear();
  town.guests.splice(0, 9, me);
  Object.assign(me, { shake: 0 });
  me.hero.car = null;
  flow.people.walkers = [];
  const roundsAt = vi.spyOn(flow.rounds, "at").mockReturnValue([]);

  /** Something on the street or on a pier. */
  const thing = (a: number, b: number, more: Partial<Kerb> = {}): Kerb => ({
    ...{ key: `thing:${a}:${b}`, ...at(a, b), dx: C, dy: S, dice: 0.5, zone: "downtown" },
    ...{ what: "loose", h: 0.2 },
    ...more,
  });
  const lays = (a: number, b: number, more: Partial<Kerb> = {}) => {
    const k = thing(a, b, more);
    kerbs.push(k);
    return k;
  };
  /** A boat at its pier, that nobody took yet. It lies along the pier. */
  const berths = (a: number, b: number, more: Partial<Kerb> = {}) => {
    const k = thing(a, b, { key: `moor:${a}:${b}`, what: "car", name: "splashback", ...more });
    moored.push(k);
    return k;
  };
  /** Somebody on foot. Whoever leaves is out of the list at once. */
  const walks = (a: number, b: number, more: object = {}): Walker => {
    const own = { low: 0, state: "walk", look: { dice: a / 100 } };
    const w = { ...at(a, b), ...own, ...more } as unknown as Walker;
    flow.people.walkers.push(w);
    return w;
  };
  /** A loose one without anybody in it, that lies still. */
  const boat = (a: number, b: number, more: Partial<Loose> = {}, name = "splashback"): Loose => {
    const { x, y } = at(a, b);
    const car = town.free(vehicleOf(name), RED, 0.5, x, y, DIR);
    const still = { vx: 0, vy: 0, spin: 0, h: -1.1, vh: 0, damage: 0 };
    return Object.assign(car, still, { driven: false, aboard: [], by: null }, more);
  };
  const [ply, piece] = [[...planks.all], (n: number) => ply[n] as Plank];
  /** The pieces from the one to the other float, and say so in the town. */
  const floats = (from: number, to: number): Raft => {
    const part = ply.slice(from, to + 1);
    for (const p of part) stands.take(p.key, p.x, p.y);
    return rafts.launch(part);
  };
  const asked = { log, listens, kerbsNear, roundsAt };
  const makes = { thing, lays, berths, walks, boat, piece, floats };
  return { town, me, flow, ground, stands, rafts, sea, kerbs, moored, planks, ...asked, ...makes };
}
export type Sea = ReturnType<typeof start>;

/** What is private in the town, or was before it moved. */
export interface Inner {
  docks(): { x: number; y: number; dx: number; dy: number; foot: { x: number; y: number } }[];
}
export const inner = ({ town }: Sea) => town as unknown as Inner;
