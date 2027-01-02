/**
 * What of a city goes to the graphics card: lists of numbers, part by part, as the map maker hands the city out. It knows no card and no
 * screen, so it runs in a worker too. `viewbuild.ts` puts them on the card, and knows how the numbers in each of them lie.
 */
import { isOffCourt } from "../map/beaches";
import type { City, Coast, Ground, Step, Terrain, Transit, Widths } from "../map/types";
import { lineColour } from "../traffic/linecolours";
import { fieldsOf } from "./bays";
import { bayMesh } from "./beaches";
import { bridgesMesh, crossingSolids } from "./bridges";
import { fringeTiles, mouthTiles } from "./fringes";
import {
  type Bounds,
  boxSide,
  type Field,
  type Run,
  runsOf,
  strideOf,
  type Tile,
  tileSide,
} from "./gl";
import {
  blockTiles,
  fenceTiles,
  hillMesh,
  laterTiles,
  lotTiles,
  markTiles,
  pathTiles,
  sideTiles,
} from "./ground";
import { coastMesh } from "./ground/coast";
import { coastRoadMesh, roadTiles } from "./ground/roads";
import { bigSolids, buildingTiles } from "./meshes";
import { railwaySolids } from "./railway";
import { type Solids, solidTiles } from "./solids";
import { trailTiles } from "./trails";
import { trackMesh, transitGlows, transitSolids } from "./transit";
import { undergroundSolids, waiting } from "./underground";
import { viaductSolids } from "./viaducts";
import { GROUND_FIELDS, ROAD_FIELDS } from "./viewfields";
import type { Laid } from "./viewstate";

/** Where a list goes: see `Laid`. */
export type BridgePlace = keyof NonNullable<Laid["bridges"]>;
export type Place = Exclude<keyof Laid, "bridges" | "dug"> | BridgePlace;
/** One list for the card. */
export interface List {
  to: Place;
  /** Only valid until the next list: many of them use the same memory. Who keeps it takes a copy. */
  data: Uint8Array<ArrayBuffer> | Float32Array<ArrayBuffer>;
  bounds: Bounds;
  /** Of one big list of flat things: its parts. */
  runs?: Run[];
  /** Of what you only see on its own floor and from above: see `map/floors.ts`. */
  floor?: number;
  /** It takes the place of the list with this number that is there already. */
  at?: number;
}

/** What is known of the city so far. */
export interface Told {
  terrain: Terrain;
  widths: Widths;
  pavement: number;
  /** All steps up to this one. */
  steps: readonly Step[];
  /** Round all coasts. */
  bounds: Bounds;
  /** Once it is complete, with its harbours. */
  city: City | null;
}

function boundsOf(points: Float32Array, margin: number): Bounds {
  const b = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  for (let i = 0; i < points.length; i += 2) {
    b.x0 = Math.min(b.x0, points[i] as number);
    b.x1 = Math.max(b.x1, points[i] as number);
    b.y0 = Math.min(b.y0, points[i + 1] as number);
    b.y1 = Math.max(b.y1, points[i + 1] as number);
  }
  return { x0: b.x0 - margin, y0: b.y0 - margin, x1: b.x1 + margin, y1: b.y1 + margin };
}

/** Round all coasts of a city. */
export function roundCoasts(coasts: readonly Coast[]): Bounds {
  const all: Bounds = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  for (const coast of coasts) {
    const own = boundsOf(coast.shore, 0);
    all.x0 = Math.min(all.x0, own.x0);
    all.y0 = Math.min(all.y0, own.y0);
    all.x1 = Math.max(all.x1, own.x1);
    all.y1 = Math.max(all.y1, own.y1);
  }
  return all;
}

/** Everything in this part of the city, one list after the other. */
export function* listsOf(step: Step, told: Told): Generator<List> {
  switch (step.type) {
    case "coast": {
      for (const c of step.coasts) yield flat("coasts", coastMesh(c), GROUND_FIELDS);
      if (step.terrain.wide > 0) yield flat("hills", hillMesh(step.terrain), GROUND_FIELDS);
      const { banks, decks, lines, solids } = bridgesMesh(step.bridges, step.widths, step.coasts);
      yield flat("banks", banks, GROUND_FIELDS);
      yield flat("decks", decks, GROUND_FIELDS);
      yield flat("lines", lines, ROAD_FIELDS);
      yield* boxes("solids", solids, told.bounds);
      yield flat("coastRoads", coastRoadMesh(step.coasts, step.widths), ROAD_FIELDS);
      return;
    }
    case "ground": {
      const bounds = boundsOf(step.ground.blocks.xy, 40);
      const side = tileSide(Math.max(bounds.x1 - bounds.x0, bounds.y1 - bounds.y0));
      yield* pile("blocks", blockTiles(step.ground, told.terrain, side));
      yield* pile("roads", roadTiles(step.ground, told.widths, side));
      const crossings = crossingSolids(step.ground.crossings, told.widths);
      yield* boxes("crossings", crossings, bounds);
      const { transit } = step.ground;
      yield* rails(step.ground, told);
      yield flat("tracks", trackMesh(transit), ROAD_FIELDS);
      for (const { floor, big, small } of transitSolids(transit, told.terrain)) {
        yield* boxes("viaducts", big, bounds, floor);
        yield* boxes("stops", small, bounds, floor);
      }
      const high = viaductSolids(step.ground.viaducts, told.terrain);
      // The deck hides from below the street, like the railway.
      yield* boxes("viaducts", high.solids, bounds, 0);
      yield { to: "stopGlows", data: high.glows, bounds };
      yield { to: "stopGlows", data: transitGlows(transit), bounds };
      return;
    }
    case "built": {
      const { built } = step;
      // Piers and ships lie outside every lot.
      const wide = boundsOf(built.paths.xy, 150);
      const side = tileSide(Math.max(wide.x1 - wide.x0, wide.y1 - wide.y0));
      yield* pile("lots", lotTiles(built, told.terrain, side));
      const coast = told.steps
        .flatMap((s) => (s.type === "coast" ? s.coasts : []))
        .find((c) => c.index === built.index);
      yield* pile("lots", fringeTiles(built, coast, side));
      yield* pile("paths", pathTiles(built, told.terrain, side));
      yield* pile("fences", fenceTiles(built, told.terrain, side));
      yield* pile("marks", markTiles(built, told.terrain, side));
      // Only now it is known what lies beside every road.
      for (const own of told.steps) {
        if (own.type !== "ground" || own.ground.index !== built.index) continue;
        yield* pile("paths", mouthTiles(built, own.ground.blocks, side));
        const isle = { ...own.ground, ...built };
        const dirt = trailTiles(isle, told.widths, told.pavement, told.terrain, side);
        yield* pile("trails", dirt);
      }
      yield { to: "fields", data: fieldsOf(built), bounds: wide };
      yield* boxes("bigs", bigSolids(built, told.terrain), wide);
      const small = boxSide(Math.max(wide.x1 - wide.x0, wide.y1 - wide.y0));
      for (const { data, bounds: b } of buildingTiles(step.built, small)) {
        // Tall ones lean out far past the spot they stand on.
        const bounds = { x0: b.x0 - 200, y0: b.y0 - 200, x1: b.x1 + 200, y1: b.y1 + 200 };
        yield { to: "buildings", data, bounds };
      }
      return;
    }
    case "done": {
      // What kind of beach it is follows from the whole city, and so does where nobody plays volleyball.
      const { city } = told;
      if (!city) return;
      const land = bayMesh(city);
      if (land.length > 0) yield flat("bays", land, GROUND_FIELDS);
      // The harbours that were added to the finished map.
      for (const isle of city.islands) {
        yield* pile("piers", sideTiles(isle));
        if (!isle.later) continue;
        yield* pile("paths", laterTiles(isle, told.terrain));
        yield* boxes("bigs", bigSolids(isle, told.terrain, isle.later.spots), told.bounds);
      }
      const isles = told.steps.flatMap((s) => (s.type === "built" ? [s.built] : []));
      for (const [at, isle] of isles.entries()) {
        const data = fieldsOf(isle, (sport, x, y) => isOffCourt(city, sport, x, y));
        yield { to: "fields", data, bounds: boundsOf(isle.paths.xy, 150), at };
      }
    }
  }
}

/** The metro of one island, and who waits there. */
export function* metroOf(transit: Transit, terrain: Terrain): Generator<List> {
  const bounds = { x0: -Infinity, y0: -Infinity, x1: Infinity, y1: Infinity };
  for (const { floor, data } of undergroundSolids(transit)) {
    yield { to: "below", data, bounds, floor };
  }
  for (const { floor, data } of waiting(transit, terrain)) {
    yield { to: "waiting", data, bounds, floor };
  }
}

/** The railway of one island, with its half of the bridge. That lies far outside the blocks. */
function* rails({ transit, waters, crossings }: Ground, told: Told): Generator<List> {
  const line = transit.lines.find((l) => l.system === "train");
  if (!line) return;
  const area = boundsOf(line.path, 60);
  const { sunk, lids, open, roofs } = railwaySolids(
    ...([transit, waters, crossings, told.widths, told.terrain] as const),
    (l) => lineColour(l, transit.lines),
  );
  const list = (to: Place, s: Solids, floor?: number) => boxes(to, s.out.done(), area, floor);
  yield* list("sunk", sunk);
  yield* list("lids", lids);
  yield* list("viaducts", open, 0);
  yield* list("stops", roofs, 3);
}

/** Tiles of the ground, one by one. */
function* pile(to: Place, tiles: Iterable<Tile>): Generator<List> {
  for (const { data, bounds } of tiles) yield { to, data, bounds };
}

/** One list of flat things that keep their order. Only the runs of it that are on the screen are drawn. */
function flat(to: Place, data: Uint8Array<ArrayBuffer>, fields: Field[]): List {
  const runs = runsOf(data, strideOf(fields), fields === GROUND_FIELDS ? 11 : undefined);
  const bounds = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  for (const { bounds: b } of runs) {
    [bounds.x0, bounds.y0] = [Math.min(bounds.x0, b.x0), Math.min(bounds.y0, b.y0)];
    [bounds.x1, bounds.y1] = [Math.max(bounds.x1, b.x1), Math.max(bounds.y1, b.y1)];
  }
  return { to, data, bounds, runs };
}

/** What stands on the ground there, in tiles. */
function* boxes(
  to: Place,
  data: Uint8Array<ArrayBuffer>,
  area: Bounds,
  floor?: number,
): Generator<List> {
  const side = boxSide(Math.max(area.x1 - area.x0, area.y1 - area.y0));
  for (const { data: own, bounds } of solidTiles(data, side)) {
    yield { to, data: own, bounds, ...(floor !== undefined && { floor }) };
  }
}
