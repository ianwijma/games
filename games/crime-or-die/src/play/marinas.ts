/**
 * Where many boats lie together (feedback 291): the marinas and the long quays of a city, for the maps and for "Go to". Found from
 * the boats themselves, so it is right for every city. No screen.
 */
import type { QuayKind } from "../map/quays/kinds";
import type { Kerb } from "./kerb";

export interface Marina {
  /** What it says on the maps: those of `map/quays.ts` are not all the same. */
  name: string;
  /** The boats that lie there, also those that somebody took. */
  boats: readonly Kerb[];
  /** Its middle. */
  x: number;
  y: number;
}
/** Metres between two boats that belong together, and how many make it a place to go to. */
const [CLOSE, MANY] = [32, 8] as const;

const NAMES: Readonly<Record<QuayKind, string>> = {
  ...{ boats: "Boat harbour", race: "Race harbour", yachts: "Yacht marina" },
};
/** By the names of the boats that belong there: see `map/moorings.ts`. */
function nameOf(boats: readonly Kerb[]): string {
  for (const [kind, name] of Object.entries(NAMES)) {
    const own = boats.filter((k) => k.key.startsWith(`moor:${kind}:`));
    if (own.length * 2 > boats.length) return name;
  }
  return "Marina";
}

/** The biggest ones first. */
export function marinasOf(moored: readonly Kerb[]): Marina[] {
  const cells = new Map<string, Kerb[]>();
  const cellOf = (v: number) => Math.floor(v / CLOSE);
  for (const k of moored) {
    const key = `${cellOf(k.x)},${cellOf(k.y)}`;
    const list = cells.get(key) ?? [];
    if (list.length === 0) cells.set(key, list);
    list.push(k);
  }
  const seen = new Set<Kerb>();
  const out: Marina[] = [];
  for (const first of moored) {
    if (seen.has(first)) continue;
    seen.add(first);
    const boats = [first];
    // Everybody close to one of them, and close to those again.
    for (const k of boats) {
      for (let i = -1; i <= 1; i++) {
        for (let j = -1; j <= 1; j++) {
          for (const o of cells.get(`${cellOf(k.x) + i},${cellOf(k.y) + j}`) ?? []) {
            if (seen.has(o) || Math.hypot(o.x - k.x, o.y - k.y) > CLOSE) continue;
            seen.add(o);
            boats.push(o);
          }
        }
      }
    }
    if (boats.length < MANY) continue;
    const middle = (pick: (k: Kerb) => number) =>
      boats.reduce((sum, k) => sum + pick(k), 0) / boats.length;
    out.push({ name: nameOf(boats), boats, x: middle((k) => k.x), y: middle((k) => k.y) });
  }
  return out.sort((a, b) => b.boats.length - a.boats.length);
}
