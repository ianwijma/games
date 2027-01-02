/**
 * Step 6: blocks become lots, and every lot gets one building that lies fully inside it. What a block becomes is in `lots/whole.ts` and
 * `lots/rows.ts`, and what all of them share in `lots/works.ts`.
 */
import { dressWaters } from "./banks";
import type { Extras, Point } from "./extras";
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
import { PATH } from "./types";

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
  if (coast.field) layGateRoads(extras, coast, widths);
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

/** Try-out of task 12: from each gate to the edge of the town, as asphalt. In the real thing it is a part of the road of the land. */
function layGateRoads(out: Extras, { city, field }: Coast, widths: Widths) {
  for (const { x, y, road } of field?.gates ?? []) {
    let [near, least]: [Point, number] = [[x, y], Infinity];
    for (let i = 0; i < city.length; i += 2) {
      const [cx, cy] = [city[i] as number, city[i + 1] as number];
      const d = (cx - x) * (cx - x) + (cy - y) * (cy - y);
      if (d < least) [near, least] = [[cx, cy], d];
    }
    const half = (widths[road] as number) / 2;
    // A bit further in than the edge, so there is no gap where that edge runs askew.
    const t = 1 + half / Math.max(1, Math.sqrt(least));
    const inner: Point = [x + (near[0] - x) * t, y + (near[1] - y) * t];
    out.stroke([inner, [x, y]], false, half, PATH.lot);
  }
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
