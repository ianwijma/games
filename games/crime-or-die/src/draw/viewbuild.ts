/**
 * Puts a city on the graphics card, part by part, as the map maker hands it out. Also what is the same for every city, and the metro
 * once somebody looks at it. It fills `kit` and `laid` of the view. What is in the lists: `viewlists.ts`.
 */
import type { Step } from "../map/types";
import { LOOK_COLUMNS, looksTexture } from "./art";
import { dropMesh, type Field, makeMesh, makeProgram, makeShape } from "./gl";
import { boxShape, wholeBoxShape } from "./meshes";
import {
  BUILDING_FRAGMENT,
  BUILDING_VERTEX,
  SHADOW_FRAGMENT,
  SHADOW_VERTEX,
} from "./shaders/building";
import { FIELD_FRAGMENT, FIELD_VERTEX } from "./shaders/field";
import {
  GLOW_FRAGMENT,
  GLOW_VERTEX,
  SIGNS_FRAGMENT,
  SIGNS_VERTEX,
  SPRITE_FRAGMENT,
  SPRITE_VERTEX,
} from "./shaders/flat";
import { GROUND_FRAGMENT, GROUND_VERTEX } from "./shaders/ground";
import { ROAD_FRAGMENT, ROAD_VERTEX } from "./shaders/road";
import { SOLID_FRAGMENT, SOLID_SHADOW_VERTEX, SOLID_VERTEX } from "./shaders/solid";
import { signSheet } from "./signs";
import { FALL_FRAGMENT, FALL_VERTEX } from "./skyshaders";
import { drawSprites } from "./sprites";
import {
  BOX_FIELDS,
  BUILDING_FIELDS,
  GLOW_FIELDS,
  GROUND_FIELDS,
  ROAD_FIELDS,
  SOLID_FIELDS,
  SPORT_FIELDS,
  SPRITE_FIELDS,
  SQUARE_FIELDS,
  TILTED_FIELDS,
} from "./viewfields";
import { type BridgePlace, type List, listsOf, metroOf, type Place } from "./viewlists";
import type { Laid, Layer, Viewed } from "./viewstate";
import { Waves } from "./water";

export { boundsOf } from "./viewlists";

/** How the numbers of each list lie, and of what they are copies. Without that they are triangles. */
const KINDS: Record<Place, { fields: Field[]; shape?: "box" | "square" }> = {
  ...{ hills: { fields: GROUND_FIELDS }, coasts: { fields: GROUND_FIELDS } },
  ...{ bays: { fields: GROUND_FIELDS }, blocks: { fields: GROUND_FIELDS } },
  ...{ lots: { fields: GROUND_FIELDS }, paths: { fields: GROUND_FIELDS } },
  ...{ piers: { fields: GROUND_FIELDS }, fences: { fields: GROUND_FIELDS } },
  ...{ marks: { fields: GROUND_FIELDS }, trails: { fields: GROUND_FIELDS } },
  ...{ banks: { fields: GROUND_FIELDS }, decks: { fields: GROUND_FIELDS } },
  ...{ roads: { fields: ROAD_FIELDS }, tracks: { fields: ROAD_FIELDS } },
  ...{ lines: { fields: ROAD_FIELDS }, coastRoads: { fields: ROAD_FIELDS } },
  crossings: { fields: SOLID_FIELDS, shape: "box" },
  viaducts: { fields: SOLID_FIELDS, shape: "box" },
  stops: { fields: SOLID_FIELDS, shape: "box" },
  sunk: { fields: SOLID_FIELDS, shape: "box" },
  lids: { fields: SOLID_FIELDS, shape: "box" },
  solids: { fields: SOLID_FIELDS, shape: "box" },
  below: { fields: SOLID_FIELDS, shape: "box" },
  bigs: { fields: SOLID_FIELDS, shape: "box" },
  buildings: { fields: BUILDING_FIELDS, shape: "box" },
  fields: { fields: SPORT_FIELDS, shape: "square" },
  stopGlows: { fields: GLOW_FIELDS, shape: "square" },
  waiting: { fields: SPRITE_FIELDS, shape: "square" },
};

/** Everything on the graphics card that is the same for every city. */
export function setUp(me: Viewed) {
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
export function layers(me: Viewed): Layer[][] {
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
export function build(me: Viewed, step: Step) {
  if (step.type === "coast") fillLand(me);
  const { terrain, widths, pavement, steps } = me.known;
  const { bounds, city } = me;
  lay(me, listsOf(step, { terrain, widths, pavement, steps, bounds, city }));
}

type Bridges = NonNullable<Laid["bridges"]>;
const BRIDGES: readonly string[] = ["banks", "decks", "lines", "solids", "coastRoads"];
const isOfBridge = (to: Place): to is BridgePlace => BRIDGES.includes(to);

/** Puts these lists on the graphics card, each behind what is in its place already. */
function lay(me: Viewed, lists: Iterable<List>) {
  const { gl, kit, laid } = me;
  const over: Partial<Bridges> = {};
  let now = Number.NaN;
  for (const { to, data, bounds, runs, floor, at } of lists) {
    const { fields, shape } = KINDS[to];
    const mesh = makeMesh(gl, data, fields, shape && kit[shape]);
    const layer: Layer = { mesh, bounds, ...(runs && { runs }) };
    if (to === "solids") over.solids = [...(over.solids ?? []), layer];
    else if (isOfBridge(to)) over[to] = layer;
    else if (to === "buildings") {
      if (Number.isNaN(now)) now = performance.now();
      // Tiles rise one after the other, so you see the city grow.
      laid.buildings.push({ mesh, bounds, born: now + (laid.buildings.length % 40) * 25 });
    } else {
      const list: Layer[] = laid[to];
      const old = at === undefined ? undefined : list[at];
      if (old) {
        dropMesh(gl, old.mesh);
        old.mesh = mesh;
      } else list.push(floor === undefined ? layer : Object.assign(layer, { floor }));
    }
  }
  // All of these come together, in the first part of a city.
  if (over.banks) laid.bridges = { ...(over as Bridges), solids: over.solids ?? [] };
}

/** Hands the hills to the graphics card: per point the height, and how much light it catches. */
function fillLand(me: Viewed) {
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

/** Builds the metro of the islands that have none yet. Only when someone looks at it. */
export function metro(me: Viewed) {
  for (const t of me.transit.slice(me.laid.dug)) lay(me, metroOf(t, me.known.terrain));
  me.laid.dug = me.transit.length;
}
