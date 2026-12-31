/**
 * The whole way of a bullet, also when that goes from the street into a shop or out of one: through a window, a door or a hole
 * in the wall (feedback 284, 285, 344 and 345). One half of it is in `shots.ts` each time: on the street, and in a shop. No
 * screen.
 */
import type { Friend } from "../people/health";
import type { Inside } from "../shops/inside";
import type { Unit } from "../shops/units";
import type { Loose } from "./loose";
import type { Muzzle } from "./muzzle";
import type { Stands } from "./nearby";
import { atFront, entryOf, exitOf, type Stop, trace, traceInside } from "./shots";
import type { World } from "./world";

/** Whether this floor has the street before its door. A safehouse lies below it, and what is upstairs too high. */
export const isAtStreet = ({ mall }: Unit): boolean => !mall?.den && (mall?.level ?? 0) === 0;

/** After how many metres a line from inside of a shop is out on the street. Null: it stays in there. */
export function leaves(stands: Stands, unit: Unit, from: Muzzle, reach: number): number | null {
  if (!isAtStreet(unit)) return null;
  const { pieces } = stands.roomIn(unit);
  return exitOf(unit, pieces, stands.taken, stands.wallsOf(unit.house), from, reach);
}
/** The same way, from so many metres further on. */
export const further = ({ x, y, h, dir }: Muzzle, far: number): Muzzle => {
  return { x: x + Math.cos(dir) * far, y: y + Math.sin(dir) * far, h, dir };
};

/** Everybody it can hit in there, and then on the street when it comes out. */
function outwards(
  me: World,
  inside: Inside,
  from: Muzzle,
  reach: number,
  friends: readonly Friend[],
): Stop {
  const goes = leaves(me.town.stands, inside.unit, from, reach);
  const own = friends.filter((f) => f.shop === inside.id);
  const glass = goes === null ? null : "outer";
  const stop = traceInside(inside, from, goes ?? reach, own, me.raiders, glass);
  if (goes === null || stop.far < goes) return stop;
  const others = friends.filter((f) => f.shop === 0);
  const street = trace(me, further(from, goes), reach - goes, others);
  const { panes, grazed } = stop;
  const passed = { ...(panes && { panes }), ...(grazed && { grazed }) };
  return { ...street, ...passed, far: goes + street.far, out: goes };
}

/**
 * The first thing on the way of a bullet, for whoever plays on this page. `friends`: the other players it can hit, wherever they
 * are. `car`: the one it comes out of.
 */
export function wayOf(
  me: World,
  from: Muzzle,
  reach: number,
  friends: readonly Friend[],
  car: Loose | null,
): Stop {
  const { inside, hall, town } = me;
  if (hall) return hall.trace(from, reach, friends, me.raiders);
  if (inside?.holds(inside.toRoom(from.x, from.y))) {
    return outwards(me, inside, from, reach, friends);
  }
  const others = friends.filter((f) => f.shop === 0);
  const stop = trace(me, from, reach, others, car);
  // The shop that they look into. Or they are in one, and somebody on the street shoots.
  const place = inside ?? me.hole;
  if (!place || !isAtStreet(place.unit)) return stop;
  const own = friends.filter((f) => f.shop === place.id);
  if (inside || !place.open) {
    // Through a window or the door of it. For the street that is a wall.
    const entry = entryOf(place.unit, place.pieces, town.stands.taken, from, reach);
    if (entry === null || !atFront(stop, entry)) return stop;
    return { ...traceInside(place, from, reach, own, me.visitors(place), "all"), place };
  }
  // Into a shop that somebody drove into. What is left of its walls stopped it on the street already.
  const there = traceInside(place, from, Math.min(reach, stop.far + 0.05), own);
  if (there.person !== undefined || there.friend || there.piece) return { ...there, place };
  return there.grazed ? { ...stop, grazed: there.grazed, place } : stop;
}
