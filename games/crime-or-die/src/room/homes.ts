/**
 * Where a team begins its day, and where somebody who roams free comes in: the safehouses of the city (rows 43, 55 and
 * 306). Every device finds the same ones in the same order, so on the line they are only a number.
 */
import { ZONES } from "../map/settings";
import type { City } from "../map/types";
import { jobsOf } from "../play/joblist";
import type { JobBoard } from "../play/jobsight";
import type { Strength } from "../play/law";
import type { Run } from "./run";

export interface Spot {
  x: number;
  y: number;
}

/** In the middle of downtown there is always something to see, and to steal. */
export function middleOf(city: City): Spot {
  const hub = city.islands[0] as City["islands"][0];
  const { x, y } = hub.districts.find((d) => ZONES[d.zone] === "downtown") ?? hub;
  return { x, y };
}

/** What decides about the jobs of today: see `Head`. */
interface Now {
  run: Pick<Run, "day" | "place"> | null;
  jobs: Pick<JobBoard, "done" | "rests">;
  police: Strength;
}
/** The jobs of today, and where the people who have one like to be around: the same on every device. */
export function todayOf(city: City, { run, jobs, police }: Now) {
  const homes = homesOf(city);
  const home = homes[run?.place ?? 0] ?? (homes[0] as Spot);
  const day = run?.day ?? null;
  return { day, home, ...jobsOf(city.code, day, police !== "off", jobs) };
}

const known = new WeakMap<City, readonly Spot[]>();
/** Those of the biggest island first. Never none: a map without safehouses has its downtown. */
export function homesOf(city: City): readonly Spot[] {
  let own = known.get(city);
  if (!own) {
    const all = city.islands.flatMap((i) => i.places.filter((p) => p.kind === "safehouse"));
    own = all.length > 0 ? all.map(({ x, y }) => ({ x, y })) : [middleOf(city)];
    known.set(city, own);
  }
  return own;
}
