/**
 * Everything that the maps point out, one entry for each kind, for the small and the big map together. **Written by hand.** Nothing adds
 * itself when its file loads. What an entry may do is in `markpart.ts`, and the entries are in `mapmarks/`, a file for each thing that they
 * are about. A feature has its own in `marks.ts` of its folder.
 *
 * **There are two lists, because the order is part of the picture:** what comes later lies on top, and that is another one on each map. On
 * the big map a tap also takes the first of two that are just as close. So a line never changes its place. An entry with `small` has a line
 * in `SMALL`, and one with `big` in `BIG`: `mapmarks.test.ts` is red when one is missing.
 *
 * **Friends and where somebody goes are in neither.** Each map puts those on top of its list itself: the small one first where they go and
 * then the friends, as one of them can be the goal, and the big one the other way round. So nothing in here ever lies over them.
 *
 * `marks.ts` is something else: what stands round a player in the city.
 */
import { army } from "../features/army/marks";
import { banks } from "../features/banks/marks";
import { marinas, ownBoat } from "../features/boats/marks";
import { chops, docks, wanted, yards } from "../features/dealers/marks";
import { landings } from "../features/ferrycars/marks";
import { bags } from "../features/finds/marks";
import { ownCars } from "../features/garages/marks";
import { hospitals } from "../features/health/marks";
import { helicopter } from "../features/helicopters/marks";
import { hits } from "../features/hitlist/marks";
import { givers, job } from "../features/jobs/marks";
import { officers, patrols, shut, sirens, spikes } from "../features/police/marks";
import { race, start } from "../features/races/marks";
import { dens, waterDoors } from "../features/safehouses/marks";
import { ships } from "../features/ships/marks";
import type { BigPart, SmallPart } from "./markpart";

export const SMALL: readonly SmallPart[] = [
  docks,
  chops,
  banks,
  ownCars,
  marinas,
  landings,
  givers,
  hits,
  start,
  ownBoat,
  dens,
  waterDoors,
  bags,
  sirens,
  army,
  patrols,
  helicopter,
  officers,
  spikes,
  shut,
  race,
  job,
];

export const BIG: readonly BigPart[] = [
  landings,
  yards,
  chops,
  docks,
  marinas,
  waterDoors,
  start,
  hospitals,
  banks,
  dens,
  ships,
  shut,
  ownCars,
  ownBoat,
  wanted,
  givers,
  bags,
  hits,
  job,
  race,
];
