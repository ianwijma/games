/**
 * Boats that lie somewhere because of what is there, and not because the map maker put them there: one at the jetty of every
 * safehouse (feedback 290), and all those in the harbours of `quays.ts`. Worked out from the finished map, so a city that
 * somebody has already gets them too, and its code stays the same.
 */
import { hash, hashText, unit } from "./num";
import { quaysOf } from "./quays";
import { type City, SPOT, SPOT_STRIDE } from "./types";

export interface Mooring {
  /** Its name, for when somebody took it. */
  key: string;
  /** Which boat it is: see `FLOATS` in `drive/vehicles.ts`. */
  name: string;
  x: number;
  y: number;
  /** Which way its bow looks. */
  dx: number;
  dy: number;
  dice: number;
}

/**
 * Metres from the shore end of that jetty to a boat along its head, on the side of the open water. Not beside the jetty itself:
 * there its bow would be shut in by the head.
 */
const OUTSIDE = 15.6;
/** No second one where a boat lies already, in metres. */
const ROOM = 5;

const known = new WeakMap<City, readonly Mooring[]>();
export function mooringsOf(city: City): readonly Mooring[] {
  const old = known.get(city);
  if (old) return old;
  const all: Mooring[] = [];
  city.islands.forEach(({ spots, spotKind }, island) => {
    const at = (n: number, k: number) => spots[n * SPOT_STRIDE + k] as number;
    const next = (from: number) => spotKind.indexOf(SPOT.waterdoor, from);
    for (let n = next(0); n >= 0; n = next(n + 1)) {
      const [dx, dy] = [at(n, 2), at(n, 3)];
      const [x, y] = [at(n, 0) + dx * OUTSIDE, at(n, 1) + dy * OUTSIDE];
      const taken = spotKind.some((kind, m) => {
        const [ex, ey] = [at(m, 0) - x, at(m, 1) - y];
        return kind === SPOT.boat && ex * ex + ey * ey < ROOM * ROOM;
      });
      if (taken) continue;
      const dice = unit(hash(city.thingSeed, island, n, 290));
      const side = dice < 0.5 ? 1 : -1;
      const key = `moor:${island}:${n}`;
      all.push({ key, name: "bobber", x, y, dx: -dy * side, dy: dx * side, dice });
    }
  });
  for (const { kind, island, berths } of quaysOf(city)) {
    berths.forEach((berth, n) => {
      const dice = unit(hash(city.thingSeed, island, n, hashText(kind)));
      all.push({ ...berth, key: `moor:${kind}:${n}`, dice });
    });
  }
  known.set(city, all);
  return all;
}
