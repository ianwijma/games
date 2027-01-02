/**
 * Step 6: blocks become lots, and every lot gets one building that lies fully inside it. What a block becomes is in `lots/whole.ts` and
 * `lots/rows.ts`, and what all of them share in `lots/works.ts`.
 */
import { dressWaters } from "./banks";
import { layGateRoads } from "./fieldedge";
import { layHarbour } from "./harbour";
import { crown, dressBuildings, givePlaces, openCasino } from "./lots/after";
import { layRows, verge } from "./lots/rows";
import { withTheme, type ZoneRules } from "./lots/rules";
import { choose, HANDLERS } from "./lots/whole";
import { COUNTRY, type Site, Works } from "./lots/works";
import type { Plan } from "./plan";
import { centroid, polyAt } from "./poly";
import type { Settings } from "./settings";
import { dressShore } from "./shore";
import { Land } from "./taken";
import { heightAt } from "./terrain";
import { THEMES } from "./themes";
import type { Bridge, Built, Coast, Ground, Terrain, Widths } from "./types";

export { polyAt };

export function buildLots(
  settings: Settings,
  plan: Plan,
  coasts: Coast[],
  bridges: Bridge[],
  ground: Ground,
  terrain: Terrain,
  widths: Widths,
  seed: number,
  pavement: number,
): Built {
  const w = new Works(settings, plan, ground, terrain, seed, pavement);
  const { extras, kinds } = w;
  const { blocks, waters } = ground;
  const coast = coasts[plan.index] as Coast;
  const sea = new Land(coasts, plan.index);
  dressShore(extras, settings, coast, bridges, waters, sea, plan.airport, w.dice(43));
  layGateRoads(extras, coast, widths);
  layHarbour(extras, settings, coast, bridges, waters, sea, w.dice(44));
  dressWaters(extras, settings, ground, widths, sea, w.dice(48));
  const shorePaths = extras.pathCount;

  const choices = choose(w);
  for (let b = 0; b < blocks.kind.length; b++) {
    const o = siteOf(w, b);
    if (o.land.x.length < 3) continue;
    verge(extras, o.kerb, o.zone, pavement);
    // A block without rules is a park, and the last handler takes those. So whatever is left has rules.
    if (!HANDLERS.some((takes) => takes(w, o, choices))) layRows(w, o, o.rules as ZoneRules);
  }

  crown(w);
  /** Buildings with a job. Nothing else comes on their roof. */
  const jobs = new Set<number>();
  const places = givePlaces(w, coast, bridges, jobs);
  if (plan.index === 0 && settings["grand-casino"] === true) openCasino(w, jobs);
  dressBuildings(w, jobs);
  return {
    index: plan.index,
    lots: w.lots.pack(),
    lotBuilding: Int32Array.from(w.lotBuilding),
    buildings: Float32Array.from(w.buildings),
    buildingKind: Uint8Array.from(kinds),
    buildingZone: Uint8Array.from(w.zones),
    lotPark: Uint8Array.from(w.lotPark),
    paths: extras.paths.pack(),
    lotPaths: Uint32Array.from(w.lotPaths),
    shorePaths,
    fields: extras.fields.take(),
    spots: extras.spots.take(),
    spotKind: extras.spotKind.take(),
    airfields: extras.airfields,
    places,
  };
}

/** What there is to know about a block before anything is built on it. */
function siteOf(w: Works, b: number): Site {
  const { ground, plan } = w;
  const zone = ground.blocks.kind[b] as number;
  const [kerb, land] = [polyAt(ground.blocks, b), w.landOf(b)];
  const district = ground.districts[ground.blockDistrict[b] as number];
  // A block that went over to the next zone does not follow the theme of its district.
  const theme = district?.zone === zone ? district.theme : -1;
  const [own, says] = [w.rules[zone] ?? null, THEMES[theme]];
  const rules = own && says ? withTheme(own, says) : own;
  const isHigh = () => heightAt(w.terrain, ...centroid(land)) > 9;
  const hilly = zone === COUNTRY && plan.hill !== null && land.x.length > 2 && isHigh();
  return { b, zone, kerb, land, district, theme, rules, hilly };
}
