/**
 * What airports look like: seven plans in `airplans/`, drawn by hand after 80 real ones. Only numbers, no code. How
 * they came about is in docs/crime-or-die/research/25-airports.md.
 *
 * Metres. x runs along the main runway and y inland, so the sea lies at the lowest y. A plan is
 * stretched along x to the length its runway should have. Buildings and parked planes keep their
 * size: only their middle moves.
 */
import { AIRFIELD } from "./airplans/airfield";
import { CROSSED } from "./airplans/crossed";
import { BIG_HUB, HUB } from "./airplans/hub";
import type { AirPlan } from "./airplans/kinds";
import { SEA } from "./airplans/sea";
import { SHORT_STRIP, STRIP } from "./airplans/strip";

export const AIR_PLANS = {
  airfield: AIRFIELD,
  "short-strip": SHORT_STRIP,
  strip: STRIP,
  crossed: CROSSED,
  sea: SEA,
  hub: HUB,
  "big-hub": BIG_HUB,
} as const satisfies Record<string, AirPlan>;
export type AirPlanName = keyof typeof AIR_PLANS;
