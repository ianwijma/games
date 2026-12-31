/**
 * Puts a city on the graphics card, part by part, as the map maker hands it out. Also what is the same for every city, and the metro
 * once somebody looks at it. It fills `kit` and `laid` of the view, from what is in `known`.
 */
import { isOffCourt } from "../map/beaches";
import type { Ground, Step } from "../map/types";
import { lineColour } from "../traffic/linecolours";
import { LOOK_COLUMNS, looksTexture } from "./art";
import { fieldsOf } from "./bays";
import { bayMesh } from "./beaches";
import { bridgesMesh, crossingSolids } from "./bridges";
import { fringeTiles, mouthTiles } from "./fringes";
import { boxSide, dropMesh, makeMesh, makeProgram, makeShape, runsOf, strideOf, tileSide, type Bounds, type Field, type Tile } from "./gl";
import { blockTiles, coastMesh, coastRoadMesh, fenceTiles, hillMesh, laterTiles, lotTiles, markTiles, pathTiles, roadTiles, sideTiles } from "./ground";
import { bigSolids, boxShape, buildingTiles, wholeBoxShape } from "./meshes";
import { railwaySolids } from "./railway";
import { BUILDING_FRAGMENT, BUILDING_VERTEX, FIELD_FRAGMENT, FIELD_VERTEX, GLOW_FRAGMENT, GLOW_VERTEX, GROUND_FRAGMENT, GROUND_VERTEX, ROAD_FRAGMENT, ROAD_VERTEX, SHADOW_FRAGMENT, SHADOW_VERTEX, SIGNS_FRAGMENT, SIGNS_VERTEX, SOLID_FRAGMENT, SOLID_SHADOW_VERTEX, SOLID_VERTEX, SPRITE_FRAGMENT, SPRITE_VERTEX } from "./shaders";
import { signSheet } from "./signs";
import { FALL_FRAGMENT, FALL_VERTEX } from "./skyshaders";
import { solidTiles, type Solids } from "./solids";
import { drawSprites } from "./sprites";
import { trailTiles } from "./trails";
import { trackMesh, transitGlows, transitSolids } from "./transit";
import { undergroundSolids, waiting } from "./underground";
import { viaductSolids } from "./viaducts";
import { BOX_FIELDS, BUILDING_FIELDS, GLOW_FIELDS, GROUND_FIELDS, ROAD_FIELDS, SOLID_FIELDS, SPORT_FIELDS, SPRITE_FIELDS, SQUARE_FIELDS, TILTED_FIELDS } from "./viewfields";
import type { Layer } from "./viewstate";
import { Waves } from "./water";
import type { CityView } from "./view";

export function boundsOf(points: Float32Array, margin: number): Bounds {
  const b = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  for (let i = 0; i < points.length; i += 2) {
    b.x0 = Math.min(b.x0, points[i] as number);
    b.x1 = Math.max(b.x1, points[i] as number);
    b.y0 = Math.min(b.y0, points[i + 1] as number);
    b.y1 = Math.max(b.y1, points[i + 1] as number);
  }
  return { x0: b.x0 - margin, y0: b.y0 - margin, x1: b.x1 + margin, y1: b.y1 + margin };
}

  /** Everything on the graphics card that is the same for every city. */
  export function setUp(me: CityView) {
    const { gl } = me;
    me.kit.programs = {
      ground: makeProgram(gl, GROUND_VERTEX, GROUND_FRAGMENT),
      road: makeProgram(gl, ROAD_VERTEX, ROAD_FRAGMENT),
      field: makeProgram(gl, FIELD_VERTEX, FIELD_FRAGMENT),
      building: makeProgram(gl, BUILDING_VERTEX, BUILDING_FRAGMENT),
      shadow: makeProgram(gl, SHADOW_VERTEX, SHADOW_FRAGMENT),
      solid: makeProgram(gl, SOLID_VERTEX, SOLID_FRAGMENT),
      solidShadow: makeProgram(gl, SOLID_SHADOW_VERTEX, SHADOW_FRAGMENT),
      sprite: makeProgram(gl, SPRITE_VERTEX, SPRITE_FRAGMENT),
      glow: makeProgram(gl, GLOW_VERTEX, GLOW_FRAGMENT),
      sign: makeProgram(gl, SIGNS_VERTEX, SIGNS_FRAGMENT),
      fall: makeProgram(gl, FALL_VERTEX, FALL_FRAGMENT),
    };
    me.kit.box = makeShape(gl, boxShape(), BOX_FIELDS);
    const h = 0.5;
    me.kit.square = makeShape(
      gl,
      Float32Array.from([-h, -h, h, -h, h, h, -h, -h, h, h, -h, h]),
      SQUARE_FIELDS,
    );
    me.kit.drop = makeMesh(gl, new Uint8Array(0), [], me.kit.square);
    me.kit.sheet = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, me.kit.sheet);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, drawSprites());
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    me.kit.signs = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, me.kit.signs);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, signSheet());
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    me.kit.looks = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, me.kit.looks);
    const rows = looksTexture();
    const lines = rows.length / 4 / LOOK_COLUMNS;
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, LOOK_COLUMNS, lines, 0, gl.RGBA, gl.FLOAT, rows);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    me.kit.landSheet = gl.createTexture();
    fillLand(me);
    // The sea follows the camera; its corners are filled in every frame.
    me.drawn.sea = makeMesh(gl, new Uint8Array(6 * 12), GROUND_FIELDS);
    me.drawn.washes = makeMesh(gl, new Uint8Array(0), GROUND_FIELDS);
    me.drawn.torn = makeMesh(gl, new Uint8Array(0), GROUND_FIELDS);
    me.drawn.waves = new Waves(gl);
    me.drawn.riding = makeMesh(gl, new Uint8Array(0), SOLID_FIELDS, me.kit.box);
    me.drawn.diving = makeMesh(gl, new Uint8Array(0), SOLID_FIELDS, me.kit.box);
    me.live.living = makeMesh(gl, new Uint8Array(0), SOLID_FIELDS, me.kit.box);
    me.drawn.movers = makeMesh(gl, new Uint8Array(0), SOLID_FIELDS, me.kit.box);
    me.live.low = makeMesh(gl, new Uint8Array(0), SOLID_FIELDS, me.kit.box);
    me.live.ghost = makeMesh(gl, new Uint8Array(0), SOLID_FIELDS, me.kit.box);
    me.live.beams = makeMesh(gl, new Uint8Array(0), GLOW_FIELDS, me.kit.square);
    me.live.inner = makeMesh(gl, new Uint8Array(0), SOLID_FIELDS, me.kit.box);
    me.live.above = makeMesh(gl, new Uint8Array(0), SOLID_FIELDS, me.kit.box);
    me.kit.wholeBox = makeShape(gl, wholeBoxShape(), BOX_FIELDS);
    const tipped = () => makeMesh(gl, new Uint8Array(0), TILTED_FIELDS, me.kit.wholeBox);
    me.live.tipped = { living: tipped(), low: tipped(), inner: tipped() };
  }

  /** Every list of things of this city that are on the graphics card. */
  export function layers(me: CityView): Layer[][] {
    return [
      me.laid.coasts,
      me.laid.bays,
      me.laid.piers,
      me.laid.hills,
      me.laid.blocks,
      me.laid.lots,
      me.laid.paths,
      me.laid.fences,
      me.laid.marks,
      me.laid.fields,
      me.laid.roads,
      me.laid.trails,
      me.laid.crossings,
      me.laid.tracks,
      me.laid.viaducts,
      me.laid.stops,
      me.laid.sunk,
      me.laid.lids,
      me.laid.stopGlows,
      me.laid.below,
      me.laid.waiting,
      me.laid.bigs,
      me.laid.buildings,
    ];
  }

  /** Puts a part of the city on the graphics card. */
  export function build(me: CityView, step: Step) {
    const { gl } = me;
    switch (step.type) {
      case "coast": {
        for (const c of step.coasts) me.laid.coasts.push(flat(me, coastMesh(c), GROUND_FIELDS));
        fillLand(me);
        if (step.terrain.wide > 0) {
          me.laid.hills.push(flat(me, hillMesh(step.terrain), GROUND_FIELDS));
        }
        const { banks, decks, lines, solids } = bridgesMesh(step.bridges, step.widths, step.coasts);
        me.laid.bridges = {
          banks: flat(me, banks, GROUND_FIELDS),
          decks: flat(me, decks, GROUND_FIELDS),
          lines: flat(me, lines, ROAD_FIELDS),
          solids: boxes(me, solids, me.bounds),
          coastRoads: flat(me, coastRoadMesh(step.coasts, step.widths), ROAD_FIELDS),
        };
        return;
      }
      case "ground": {
        const bounds = boundsOf(step.ground.blocks.xy, 40);
        const side = tileSide(Math.max(bounds.x1 - bounds.x0, bounds.y1 - bounds.y0));
        pile(me, 
          me.laid.blocks,
          blockTiles(step.ground, me.known.terrain, side),
          GROUND_FIELDS,
        );
        pile(me, me.laid.roads, roadTiles(step.ground, me.known.widths, side), ROAD_FIELDS);
        const crossings = crossingSolids(step.ground.crossings, me.known.widths);
        me.laid.crossings.push(...boxes(me, crossings, bounds));
        const { transit } = step.ground;
        layRails(me, step.ground);
        me.laid.tracks.push(flat(me, trackMesh(transit), ROAD_FIELDS));
        for (const { floor, big, small } of transitSolids(transit, me.known.terrain)) {
          for (const l of boxes(me, big, bounds)) me.laid.viaducts.push({ ...l, floor });
          for (const l of boxes(me, small, bounds)) me.laid.stops.push({ ...l, floor });
        }
        const high = viaductSolids(step.ground.viaducts, me.known.terrain);
        // The deck hides from below the street, like the railway.
        for (const l of boxes(me, high.solids, bounds))
          me.laid.viaducts.push({ ...l, floor: 0 });
        me.laid.stopGlows.push({
          mesh: makeMesh(gl, high.glows, GLOW_FIELDS, me.kit.square),
          bounds,
        });
        const light = transitGlows(transit);
        me.laid.stopGlows.push({
          mesh: makeMesh(gl, light, GLOW_FIELDS, me.kit.square),
          bounds,
        });
        return;
      }
      case "built": {
        const { built } = step;
        // Piers and ships lie outside every lot.
        const wide = boundsOf(built.paths.xy, 150);
        const side = tileSide(Math.max(wide.x1 - wide.x0, wide.y1 - wide.y0));
        pile(me, me.laid.lots, lotTiles(built, me.known.terrain, side), GROUND_FIELDS);
        const coast = me.known.steps
          .flatMap((s) => (s.type === "coast" ? s.coasts : []))
          .find((c) => c.index === built.index);
        pile(me, me.laid.lots, fringeTiles(built, coast, side), GROUND_FIELDS);
        pile(me, me.laid.paths, pathTiles(built, me.known.terrain, side), GROUND_FIELDS);
        pile(me, me.laid.fences, fenceTiles(built, me.known.terrain, side), GROUND_FIELDS);
        pile(me, me.laid.marks, markTiles(built, me.known.terrain, side), GROUND_FIELDS);
        // Only now it is known what lies beside every road.
        for (const own of me.known.steps) {
          if (own.type !== "ground" || own.ground.index !== built.index) continue;
          pile(me, me.laid.paths, mouthTiles(built, own.ground.blocks, side), GROUND_FIELDS);
          const isle = { ...own.ground, ...built };
          const dirt = trailTiles(
            isle,
            me.known.widths,
            me.known.pavement,
            me.known.terrain,
            side,
          );
          pile(me, me.laid.trails, dirt, GROUND_FIELDS);
        }
        me.laid.fields.push({
          mesh: makeMesh(gl, fieldsOf(built), SPORT_FIELDS, me.kit.square),
          bounds: wide,
        });
        me.laid.bigs.push(...boxes(me, bigSolids(built, me.known.terrain), wide));
        const now = performance.now();
        const small = boxSide(Math.max(wide.x1 - wide.x0, wide.y1 - wide.y0));
        for (const { data, bounds: b } of buildingTiles(step.built, small)) {
          me.laid.buildings.push({
            mesh: makeMesh(gl, data, BUILDING_FIELDS, me.kit.box),
            // Tall ones lean out far past the spot they stand on.
            bounds: { x0: b.x0 - 200, y0: b.y0 - 200, x1: b.x1 + 200, y1: b.y1 + 200 },
            // Tiles rise one after the other, so you see the city grow.
            born: now + (me.laid.buildings.length % 40) * 25,
          });
        }
        return;
      }
      case "done": {
        // What kind of beach it is follows from the whole city, and so does where nobody plays volleyball.
        const { city } = me;
        if (!city) return;
        const land = bayMesh(city);
        if (land.length > 0) me.laid.bays.push(flat(me, land, GROUND_FIELDS));
        // The harbours that were added to the finished map.
        for (const isle of city.islands) {
          pile(me, me.laid.piers, sideTiles(isle), GROUND_FIELDS);
          if (!isle.later) continue;
          pile(me, me.laid.paths, laterTiles(isle, me.known.terrain), GROUND_FIELDS);
          const big = bigSolids(isle, me.known.terrain, isle.later.spots);
          me.laid.bigs.push(...boxes(me, big, me.bounds));
        }
        const isles = me.known.steps.flatMap((s) => (s.type === "built" ? [s.built] : []));
        for (const [n, field] of me.laid.fields.entries()) {
          const isle = isles[n];
          if (!isle) continue;
          const lines = fieldsOf(isle, (sport, x, y) => isOffCourt(city, sport, x, y));
          dropMesh(gl, field.mesh);
          field.mesh = makeMesh(gl, lines, SPORT_FIELDS, me.kit.square);
        }
      }
    }
  }

  /** The railway of one island, with its half of the bridge. That lies far outside the blocks. */
  function layRails(me: CityView, { transit, waters, crossings }: Ground) {
    const line = transit.lines.find((l) => l.system === "train");
    if (!line) return;
    const area = boundsOf(line.path, 60);
    const { sunk, lids, open, roofs } = railwaySolids(
      ...([transit, waters, crossings, me.known.widths, me.known.terrain] as const),
      (l) => lineColour(l, transit.lines),
    );
    const list = (s: Solids) => boxes(me, s.out.done(), area);
    me.laid.sunk.push(...list(sunk));
    me.laid.lids.push(...list(lids));
    me.laid.viaducts.push(...list(open).map((l) => ({ ...l, floor: 0 })));
    me.laid.stops.push(...list(roofs).map((l) => ({ ...l, floor: 3 })));
  }

  /** Hands the hills to the graphics card: per point the height, and how much light it catches. */
  function fillLand(me: CityView) {
    const { gl } = me;
    const { terrain: t } = me.known;
    const [w, h] = [Math.max(1, t.wide), Math.max(1, t.high)];
    const data = new Float32Array(w * h * 2);
    const up = (i: number, j: number) =>
      t.up[Math.min(h - 1, Math.max(0, j)) * w + Math.min(w - 1, Math.max(0, i))] ?? 0;
    for (let j = 0; j < h; j++) {
      for (let i = 0; i < w; i++) {
        const east = (up(i + 1, j) - up(i - 1, j)) / (2 * t.cell);
        const south = (up(i, j + 1) - up(i, j - 1)) / (2 * t.cell);
        // The sun stands in the north-west: what rises towards the south-east faces it.
        const light = (east * 0.65 + south * 0.76) * 3.4;
        data[(j * w + i) * 2] = up(i, j);
        data[(j * w + i) * 2 + 1] = Math.max(-0.5, Math.min(0.34, light));
      }
    }
    gl.bindTexture(gl.TEXTURE_2D, me.kit.landSheet);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG32F, w, h, 0, gl.RG, gl.FLOAT, data);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  }

  /** Puts tiles on the graphics card one by one. */
  function pile(me: CityView, list: Layer[], tiles: Iterable<Tile>, fields: Field[]) {
    for (const { data, bounds } of tiles) {
      list.push({ mesh: makeMesh(me.gl, data, fields), bounds });
    }
  }

  /** One mesh of flat things that keep their order. Only the runs of it that are on the screen are drawn. */
  function flat(me: CityView, data: Uint8Array<ArrayBuffer>, fields: Field[]): Layer {
    const runs = runsOf(data, strideOf(fields), fields === GROUND_FIELDS ? 11 : undefined);
    const bounds = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
    for (const { bounds: b } of runs) {
      [bounds.x0, bounds.y0] = [Math.min(bounds.x0, b.x0), Math.min(bounds.y0, b.y0)];
      [bounds.x1, bounds.y1] = [Math.max(bounds.x1, b.x1), Math.max(bounds.y1, b.y1)];
    }
    return { mesh: makeMesh(me.gl, data, fields), bounds, runs };
  }
  /** What stands on the ground there, in tiles. */
  function boxes(me: CityView, data: Uint8Array<ArrayBuffer>, area: Bounds): Layer[] {
    const side = boxSide(Math.max(area.x1 - area.x0, area.y1 - area.y0));
    return Array.from(solidTiles(data, side), ({ data: own, bounds }) => ({
      mesh: makeMesh(me.gl, own, SOLID_FIELDS, me.kit.box),
      bounds,
    }));
  }

  /** Builds the metro of the islands that have none yet. Only when someone looks at it. */
  export function metro(me: CityView) {
    const { gl } = me;
    for (const t of me.transit.slice(me.laid.dug)) {
      const bounds = { x0: -Infinity, y0: -Infinity, x1: Infinity, y1: Infinity };
      for (const { floor, data } of undergroundSolids(t)) {
        me.laid.below.push({
          mesh: makeMesh(gl, data, SOLID_FIELDS, me.kit.box),
          bounds,
          floor,
        });
      }
      for (const { floor, data } of waiting(t, me.known.terrain)) {
        me.laid.waiting.push({
          mesh: makeMesh(gl, data, SPRITE_FIELDS, me.kit.square),
          bounds,
          floor,
        });
      }
    }
    me.laid.dug = me.transit.length;
  }
