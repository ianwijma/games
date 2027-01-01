/** The rules of each zone for its lots, and how wide its pavement is. */
import { numberOf, type Settings, ZONES } from "../settings";
import type { Theme } from "../themes";
import { ROAD } from "../types";

export interface ZoneRules {
  floorsMin: number;
  floorsMax: number;
  lotWidth: number;
  lotDepth: number;
  cover: number;
  garden: number;
  alleys: number;
  back: number;
  courts: number;
  empty: number;
  floorHeight: number;
}

export function rulesFor(settings: Settings, zone: number): ZoneRules {
  const at = (what: string) => numberOf(settings, `${ZONES[zone]}-${what}`);
  return {
    floorsMin: at("floors-min"),
    floorsMax: Math.max(at("floors-min"), at("floors-max")),
    lotWidth: at("lot-width"),
    lotDepth: at("lot-depth"),
    cover: at("building-cover") / 100,
    garden: at("front-garden"),
    alleys: at("alleys"),
    back: at("back-alleys"),
    courts: at("courts"),
    empty: at("empty-lots"),
    floorHeight: ZONES[zone] === "industry" ? 8 : 3.5,
  };
}

/** The rules of a zone, with what the theme of the district says instead. */
export const withTheme = (r: ZoneRules, t: Theme): ZoneRules => ({
  ...r,
  empty: t.empty ?? r.empty,
  alleys: t.alleys ?? r.alleys,
  courts: t.courts ?? r.courts,
  floorsMax: Math.max(r.floorsMin, r.floorsMax * (t.tall ?? 1)),
  floorsMin: r.floorsMin * Math.min(1, t.tall ?? 1),
});

/** Next to a highway it is a verge with a crash barrier instead of a pavement. */
export const pavementOf = (tag: number, pavement: number, zone = -1): number => {
  if (tag === ROAD.highway) return pavement * 1.4;
  // Shopping streets have room for tables outside.
  const shops = SHOPPING[zone] ?? 1;
  return pavement * Math.max(tag === ROAD.boulevard ? 1.6 : 1, shops);
};
/** How wide the pavement is in each zone, compared with a normal one, in the order of `ZONES`. */
const SHOPPING = [1.75, 1.55, 1.25, 1.35, 1, 1, 1.75, 1, 1, 1];
