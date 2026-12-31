/** What more than one scene on the water does. */
import type { City, Loose, Vessel } from "../door";
import { type Door, EMPTY, PLAIN, type Stage } from "../kit";

/** The plain city without traffic. It has harbours, ferries, ships and beaches, and it is the quickest one to play. */
export const CALM = { ...PLAIN, ...EMPTY };
/** How low a boat lies: the water is that much below the street. */
const AFLOAT = -1.1;

export interface Spot {
  x: number;
  y: number;
}
export const far = (a: Spot, b: Spot): number => Math.hypot(a.x - b.x, a.y - b.y);
export const wayTo = (from: Spot, to: Spot): number => Math.atan2(to.y - from.y, to.x - from.x);
/** The one with the lowest number. */
export function least<T>(all: Iterable<T>, of: (one: T) => number): T {
  let [best, low] = [null as T | null, Number.POSITIVE_INFINITY];
  for (const one of all) if (of(one) < low) [best, low] = [one, of(one)];
  if (best === null) throw new Error("There is none in this city");
  return best;
}
/** The harbour with the long wooden piers, where many boats lie. */
export function harbourOf(city: City, { quaysOf, withQuays }: Door): Spot {
  const quay = quaysOf(withQuays(city)).find((q) => q.kind === "boats");
  if (!quay) throw new Error("No boat harbour in this city");
  return { x: quay.x, y: quay.y };
}

/** An empty boat on the water for everybody. */
export function boatAt(on: Stage, name: string, { x, y }: Spot, dir: number): Loose {
  return Object.assign(on.car(name, x, y, dir), { h: AFLOAT });
}
/** Puts a player in the water, on their own page and in the town. */
export function swims(on: Stage, n: number, { x, y }: Spot) {
  on.put(n, x, y);
  for (const { hero } of [on.me(n), on.guest(n)]) hero.swims = true;
}
/** They swim to that boat and take it. */
export function takes(on: Stage, n: number, boat: Loose) {
  swims(on, n, boat);
  on.run(0.3);
  on.does(n, `Steal ${boat.vehicle.label}`);
  on.run(0.3);
  on.sure(`player ${n} at the wheel`, on.guest(n).hero.car === boat);
}
/** The boat or the car that somebody steers, on their own page: that page says where it is. */
export function own(on: Stage, n: number): Loose {
  const { car } = on.me(n).hero;
  if (!car) throw new Error(`Player ${n} steers nothing`);
  return car;
}
/** Puts what somebody steers somewhere else, so many metres per second fast. */
export function jumps(on: Stage, n: number, { x, y }: Spot, dir: number, v = 0) {
  const moves = { vx: Math.cos(dir) * v, vy: Math.sin(dir) * v, spin: 0 };
  Object.assign(own(on, n), { x, y, dir }, moves);
  Object.assign(on.me(n).hero, { x, y });
}
/** Puts a player on a deck, so many metres above the water, on their own page and in the town. */
export function lands(
  on: Stage,
  { walkedThere }: Door,
  n: number,
  [x, y]: readonly number[],
  h: number,
) {
  on.put(n, x ?? 0, y ?? 0);
  for (const { hero } of [on.me(n), on.guest(n)]) Object.assign(hero, { h, swims: false });
  walkedThere(on.me(n));
}
/** Of a button with more than one choice behind it: this one. */
export function picks(on: Stage, { actionsOf }: Door, n: number, label: string, choice: string) {
  const one = actionsOf(on.me(n)).find((a) => a.label === label);
  const more = one?.more?.find((m) => m.label === choice);
  on.sure(`player ${n} can choose "${choice}" behind "${label}"`, more !== undefined);
  more?.act();
}
/**
 * Everybody swims beside a container ship. Then it is no picture on its round any more, but a real one. `side`: metres from its
 * middle.
 */
export function shipBeside(on: Stage, { waterOf }: Door, side: number): Vessel {
  const { rounds, ships } = waterOf(on.town);
  const r = least(rounds.ships(on.room.live.time), (o) => far(o, on.spot));
  for (const n of on.room.pages.keys()) {
    swims(on, n, { x: r.x - r.dy * (side + n * 3), y: r.y + r.dx * (side + n * 3) });
  }
  on.until("a real ship", 1, () => ships.all.length > 0);
  // Every page has to hear of it.
  on.run(0.2);
  return ships.all[0] as Vessel;
}
