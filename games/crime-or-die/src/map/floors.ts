/**
 * The floors you can look at. There is no fixed list of them: a place has the floors that are there.
 * Outside those are what hangs over the street. In the metro every line has a floor of its own. In the
 * game it depends on where you stand, and a building you walk into will bring its own floors.
 *
 * A floor is a number: 0 is the street, higher is above it. -1 are the halls of the metro, and below
 * that comes one floor per line, however many there are.
 */
import type { Settings } from "./settings";
import type { Transit, TransitLine } from "./types";

export interface Floor {
  /** Its name in a link, for the setting `show-level`. */
  value: string;
  floor: number;
  /** What the sign in the lift says. */
  name: string;
}

/** Floors that belong together, from the top down. You see all of those when you are in one of them. */
export interface Storeys {
  name: string;
  floors: Floor[];
}

const ROOFS: Floor = { value: "all", floor: 3, name: "Roofs" };
const TRAINS: Floor = { value: "trains", floor: 2, name: "Trains" };
const HALLS: Floor = { value: "halls", floor: 1, name: "Halls" };
const STREET: Floor = { value: "street", floor: 0, name: "Street" };
const METRO: Floor = { value: "metro", floor: -1, name: "Metro halls" };
const NAMED = [ROOFS, TRAINS, HALLS, STREET, METRO];

/** The values of the floors of the metro lines: "metro-1" is the first one below the halls. */
export const LINE_FLOORS = "metro-[1-9][0-9]{0,2}";
const linkFor = (floor: number): string => `metro-${-1 - floor}`;

/** The floor you look at. */
export function floorOf(look: Settings): number {
  const value = String(look["show-level"]);
  const line = new RegExp(`^${LINE_FLOORS}$`).test(value) ? Number(value.slice(6)) : 0;
  return line > 0 ? -1 - line : (NAMED.find((f) => f.value === value) ?? ROOFS).floor;
}

/** Whether you see something of one floor when you look at another. */
export function isSeen(own: number, floor: number): boolean {
  if (own >= 0) return floor >= own;
  // The halls of the metro lie over its platforms.
  if (own === -1) return floor === -1;
  return floor < 0 && own <= Math.min(floor, -2);
}

/** On which floor you see what drives on a line. */
export function floorOfLine({ system, layer }: TransitLine): number {
  return system === "metro" ? -2 - layer : system === "express" ? 2 : 0;
}

export interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** Whether a line runs through a box. */
function passes(path: Float32Array, { x0, y0, x1, y1 }: Box): boolean {
  for (let i = 0; i + 3 < path.length; i += 2) {
    const [ax, ay] = [path[i] as number, path[i + 1] as number];
    const [ex, ey] = [(path[i + 2] as number) - ax, (path[i + 3] as number) - ay];
    let [from, to] = [0, 1];
    for (const [a, e, low, high] of [
      [ax, ex, x0, x1],
      [ay, ey, y0, y1],
    ] as const) {
      if (e === 0) {
        if (a < low || a > high) to = -1;
        continue;
      }
      const [p, q] = [(low - a) / e, (high - a) / e];
      from = Math.max(from, Math.min(p, q));
      to = Math.min(to, Math.max(p, q));
    }
    if (from <= to) return true;
  }
  return false;
}

const metroOf = (t: Transit): TransitLine[] => t.lines.filter((l) => l.system === "metro");

/**
 * The floors of what is on the screen: outside, and in the metro when there is one. Every metro line
 * that runs there is one floor. The floor you are on now stays in the list, also when its line is not
 * on the screen for a moment.
 */
export function storeysAt(all: Transit[], view: Box, now: number): Storeys[] {
  const inside = (x: number, y: number) =>
    x > view.x0 && x < view.x1 && y > view.y0 && y < view.y1;
  const over = all.some((t) => t.lines.some((l) => l.system === "express" && passes(l.path, view)));
  const halls = all.some((t) =>
    t.stations.some((s) => s.plan === "hall-below" && inside(s.x, s.y)),
  );
  // With nothing over the street there is only the street.
  const several = over || halls || (now >= 0 && now < ROOFS.floor);
  const outside = several
    ? [
        ROOFS,
        ...(over || now === TRAINS.floor ? [TRAINS] : []),
        ...(halls || now === HALLS.floor ? [HALLS] : []),
        STREET,
      ]
    : [{ ...ROOFS, name: STREET.name }];
  const out: Storeys[] = [{ name: "Street", floors: outside }];

  // Two islands can both have an M2, so it is always about one of them: the closest.
  const [cx, cy] = [(view.x0 + view.x1) / 2, (view.y0 + view.y1) / 2];
  let [island, least]: [Transit | null, number] = [null, Infinity];
  for (const t of all) {
    const lines = metroOf(t);
    if (lines.length === 0 || (now >= 0 && !lines.some((l) => passes(l.path, view)))) continue;
    for (const s of t.stops) {
      const d = (s.x - cx) * (s.x - cx) + (s.y - cy) * (s.y - cy);
      if (s.system === "metro" && d < least) [island, least] = [t, d];
    }
  }
  if (!island) return out;
  const floors = metroOf(island)
    .filter((l) => floorOfLine(l) === now || passes(l.path, view))
    .map((l): Floor => {
      const floor = floorOfLine(l);
      return { value: linkFor(floor), floor, name: l.to === undefined ? l.name : `To ${l.to}` };
    });
  if (now < METRO.floor && !floors.some((f) => f.floor === now)) {
    floors.push({ value: linkFor(now), floor: now, name: "Nothing here" });
  }
  floors.sort((a, b) => b.floor - a.floor);
  out.push({ name: "Metro", floors: [METRO, ...floors] });
  return out;
}

/** The floor to look at on a new map: the same one, or the deepest it has. */
export function landOn(all: Transit[], look: Settings): string {
  const now = floorOf(look);
  if (now >= 0) return String(look["show-level"]);
  const deepest = Math.min(0, ...all.flatMap((t) => metroOf(t).map(floorOfLine)));
  if (deepest === 0) return ROOFS.value;
  return now === METRO.floor ? METRO.value : linkFor(Math.max(now, deepest));
}
