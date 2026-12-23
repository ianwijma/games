/**
 * Draws a city on a canvas, from the whole map down to one street. It knows nothing about panels or
 * React, so the game can use it as it is: give it the steps of `generate` or a finished city, set the
 * camera, call `draw` every frame.
 */
import {
  type City,
  defaults,
  heightAt,
  type Label,
  type Life,
  measure,
  numberOf,
  type Settings,
  SKIES,
  type Sky,
  type Step,
  type Terrain,
  type Totals,
  type Widths,
} from "../map/index";
import { LOOK_COLUMNS, lightAt, looksTexture, SURFACE } from "./art";
import { bridgesMesh } from "./bridges";
import {
  dropMesh,
  type Field,
  type Mesh,
  makeMesh,
  makeProgram,
  makeShape,
  type Program,
  type Shape,
} from "./gl";
import { blocksMesh, coastMesh, coastRoadMesh, lotsMesh, pathsMesh, roadsMesh } from "./ground";
import {
  BUILDING_PATCH,
  bigSolids,
  boxShape,
  buildingPatches,
  indexPatches,
  type PatchIndex,
  thingPatch,
} from "./meshes";
import {
  BUILDING_FRAGMENT,
  BUILDING_VERTEX,
  FIELD_FRAGMENT,
  FIELD_VERTEX,
  GLOW_FRAGMENT,
  GLOW_VERTEX,
  GROUND_FRAGMENT,
  GROUND_VERTEX,
  ROAD_FRAGMENT,
  ROAD_VERTEX,
  SHADOW_FRAGMENT,
  SHADOW_VERTEX,
  SOLID_FRAGMENT,
  SOLID_SHADOW_VERTEX,
  SOLID_VERTEX,
  SPRITE_FRAGMENT,
  SPRITE_VERTEX,
} from "./shaders";
import { SOLID_BYTES, type Solids } from "./solids";
import { drawSprites } from "./sprites";
import { structures } from "./structures";
import { WEATHER_FRAGMENT, WEATHER_VERTEX } from "./weather";

export interface Camera {
  x: number;
  y: number;
  /** Metres from the top to the bottom of the screen. */
  height: number;
}

export interface Bounds {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** What was drawn in the last frame. */
export interface Stats {
  calls: number;
  triangles: number;
  things: number;
  /** Patches of small things that are still to be worked out. */
  waiting: number;
}

const GROUND_FIELDS: Field[] = [
  { place: 0, size: 2 },
  { place: 1, size: 4, bytes: true },
];
const ROAD_FIELDS: Field[] = [
  { place: 0, size: 2 },
  { place: 1, size: 4 },
  { place: 2, size: 1 },
  { place: 3, size: 4, bytes: true },
];
const BOX_FIELDS: Field[] = [
  { place: 0, size: 3 },
  { place: 1, size: 3 },
];
const BUILDING_FIELDS: Field[] = [
  { place: 2, size: 4 },
  { place: 3, size: 4 },
  { place: 4, size: 4 },
];
const SQUARE_FIELDS: Field[] = [{ place: 0, size: 2 }];
const SPRITE_FIELDS: Field[] = [
  { place: 1, size: 4 },
  { place: 2, size: 4 },
  { place: 3, size: 4, bytes: true },
];
const SOLID_FIELDS: Field[] = [
  { place: 2, size: 4 },
  { place: 3, size: 4 },
  { place: 4, size: 1 },
  { place: 5, size: 4, bytes: true },
];
const SPORT_FIELDS: Field[] = [
  { place: 1, size: 4 },
  { place: 2, size: 3 },
];
const GLOW_FIELDS: Field[] = [
  { place: 1, size: 4 },
  { place: 2, size: 3 },
  { place: 3, size: 4, bytes: true },
];

interface Layer {
  mesh: Mesh;
  bounds: Bounds;
}
interface Patch extends Layer {
  born: number;
}
interface Things {
  sprites: Mesh;
  shades: Mesh;
  upTo: { size: number; count: number }[];
  glows: Mesh;
  solids: Mesh;
  used: number;
  born: number;
}

/** Milliseconds a new building takes to rise. */
const RISE = 900;
/** From higher than this, in metres of map on the screen, cranes and ships are left out. */
const BIG_THINGS = 9000;
const PATCHES_PER_FRAME = 5;
const KEEP_PATCHES = 260;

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

export class CityView {
  camera: Camera = { x: 0, y: 0, height: 12_000 };
  look: Settings = defaults();
  stats: Stats = { calls: 0, triangles: 0, things: 0, waiting: 0 };
  labels: Label[] = [];
  bounds: Bounds = { x0: -4000, y0: -4000, x1: 4000, y1: 4000 };
  /** "local" is the weather that belongs to the nature there. `much` runs from 0 to 1. */
  weather: { sky: Sky | "local"; much: number } = { sky: "clear", much: 0 };
  /** What moves, such as a car. Filled in again for every frame. */
  moving: Solids | null = null;
  /** Show what moves through trees, hills and houses: it is in a tunnel. */
  through = false;

  private readonly gl: WebGL2RenderingContext;
  private readonly programs: Record<
    | "ground"
    | "road"
    | "field"
    | "building"
    | "shadow"
    | "solid"
    | "solidShadow"
    | "sprite"
    | "glow"
    | "weather",
    Program
  >;
  private readonly box: Shape;
  private readonly square: Shape;
  private readonly sheet: WebGLTexture;
  private readonly looks: WebGLTexture;
  private readonly sea: Mesh;
  private actors: Mesh | null = null;
  /** All of the screen, for the weather. */
  private readonly screen: Mesh;
  private coasts: Layer[] = [];
  private blocks: Layer[] = [];
  private lots: Layer[] = [];
  private paths: Layer[] = [];
  private fields: Layer[] = [];
  private roads: Layer[] = [];
  private bridges: { decks: Mesh; lines: Mesh; solids: Mesh; coastRoads: Mesh } | null = null;
  /** Cranes, ships and towers, per island. */
  private bigs: Layer[] = [];
  private buildings: Patch[] = [];
  private things = new Map<string, Things>();
  /** Which examples the patches above were made with. */
  private examples = "";
  private city: City | null = null;
  private totals: Totals | null = null;
  private index: PatchIndex = new Map();
  private widths: Widths = [];
  private terrain: Terrain | undefined;
  private readonly land: WebGLTexture;
  /** The longest side of a triangle on the ground, in metres. */
  private finest = Number.POSITIVE_INFINITY;
  /** Nothing at all round the map, instead of the sea. */
  private endless = false;
  private frame = 0;
  private width = 0;
  private height = 0;

  constructor(readonly canvas: HTMLCanvasElement) {
    const gl = canvas.getContext("webgl2", {
      antialias: false,
      alpha: false,
      powerPreference: "high-performance",
    });
    if (!gl) throw new Error("This browser cannot draw the map: it has no WebGL 2.");
    this.gl = gl;
    this.programs = {
      ground: makeProgram(gl, GROUND_VERTEX, GROUND_FRAGMENT),
      road: makeProgram(gl, ROAD_VERTEX, ROAD_FRAGMENT),
      field: makeProgram(gl, FIELD_VERTEX, FIELD_FRAGMENT),
      building: makeProgram(gl, BUILDING_VERTEX, BUILDING_FRAGMENT),
      shadow: makeProgram(gl, SHADOW_VERTEX, SHADOW_FRAGMENT),
      solid: makeProgram(gl, SOLID_VERTEX, SOLID_FRAGMENT),
      solidShadow: makeProgram(gl, SOLID_SHADOW_VERTEX, SHADOW_FRAGMENT),
      sprite: makeProgram(gl, SPRITE_VERTEX, SPRITE_FRAGMENT),
      glow: makeProgram(gl, GLOW_VERTEX, GLOW_FRAGMENT),
      weather: makeProgram(gl, WEATHER_VERTEX, WEATHER_FRAGMENT),
    };
    this.box = makeShape(gl, boxShape(), BOX_FIELDS);
    const h = 0.5;
    const corners = Float32Array.from([-h, -h, h, -h, h, h, -h, -h, h, h, -h, h]);
    this.square = makeShape(gl, corners, SQUARE_FIELDS);
    this.screen = makeMesh(gl, corners, SQUARE_FIELDS);
    this.sheet = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.sheet);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, drawSprites());
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    this.looks = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.looks);
    const rows = looksTexture();
    const lines = rows.length / 4 / LOOK_COLUMNS;
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, LOOK_COLUMNS, lines, 0, gl.RGBA, gl.FLOAT, rows);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    this.land = gl.createTexture();
    this.setTerrain(undefined);
    // The sea follows the camera; its corners are filled in every frame.
    this.sea = makeMesh(gl, new Uint8Array(6 * 12), GROUND_FIELDS);
  }

  /** Forgets the city, for a new one. */
  clear() {
    const { gl } = this;
    for (const list of [
      this.coasts,
      this.blocks,
      this.lots,
      this.paths,
      this.fields,
      this.roads,
      this.bigs,
      this.buildings,
    ]) {
      for (const l of list) dropMesh(gl, l.mesh);
      list.length = 0;
    }
    if (this.bridges) for (const mesh of Object.values(this.bridges)) dropMesh(gl, mesh);
    this.dropThings();
    this.bridges = null;
    this.city = null;
    this.totals = null;
    this.index = new Map();
    this.labels = [];
  }

  private dropPatch(t: Things) {
    for (const mesh of [t.sprites, t.shades, t.glows, t.solids]) dropMesh(this.gl, mesh);
  }

  private dropThings() {
    for (const t of this.things.values()) this.dropPatch(t);
    this.things.clear();
  }

  /** Hills and nature as a texture, so every shader can look them up. */
  private setTerrain(terrain: Terrain | undefined) {
    const { gl } = this;
    this.terrain = terrain;
    // Somewhat coarser than the grid itself: enough to follow it, and light enough for a phone.
    this.finest = terrain ? Math.max(20, terrain.cell * 1.6) : Number.POSITIVE_INFINITY;
    const { across, down, heights, zones } = terrain ?? {
      across: 1,
      down: 1,
      heights: new Float32Array(1),
      zones: new Uint8Array(1),
    };
    const data = new Float32Array(across * down * 2);
    for (let i = 0; i < across * down; i++) {
      data[i * 2] = heights[i] as number;
      data[i * 2 + 1] = zones[i] as number;
    }
    gl.bindTexture(gl.TEXTURE_2D, this.land);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG32F, across, down, 0, gl.RG, gl.FLOAT, data);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  }

  /** Adds a part of the city as the map maker hands it out. */
  add(step: Step) {
    const { gl } = this;
    switch (step.type) {
      case "coast": {
        this.clear();
        this.endless = step.coasts.some((c) => c.edge === "void");
        this.setTerrain(step.terrain);
        this.widths = step.widths;
        const all: Bounds = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
        for (const coast of step.coasts) {
          const own = boundsOf(coast.shore, 0);
          all.x0 = Math.min(all.x0, own.x0);
          all.y0 = Math.min(all.y0, own.y0);
          all.x1 = Math.max(all.x1, own.x1);
          all.y1 = Math.max(all.y1, own.y1);
          const margin = (own.x1 - own.x0) * 0.1 + 200;
          this.coasts.push({
            mesh: makeMesh(gl, coastMesh(coast, this.finest), GROUND_FIELDS),
            bounds: boundsOf(coast.shore, margin),
          });
        }
        this.bounds = all;
        const { decks, lines, solids } = bridgesMesh(step.bridges, step.widths);
        this.bridges = {
          decks: makeMesh(gl, decks, GROUND_FIELDS),
          lines: makeMesh(gl, lines, ROAD_FIELDS),
          solids: makeMesh(gl, solids, SOLID_FIELDS, this.box),
          coastRoads: makeMesh(gl, coastRoadMesh(step.coasts, step.widths), ROAD_FIELDS),
        };
        return;
      }
      case "ground": {
        const bounds = boundsOf(step.ground.blocks.xy, 40);
        const { finest } = this;
        this.blocks.push({
          mesh: makeMesh(gl, blocksMesh(step.ground, finest), GROUND_FIELDS),
          bounds,
        });
        this.roads.push({
          mesh: makeMesh(gl, roadsMesh(step.ground, this.widths, finest), ROAD_FIELDS),
          bounds,
        });
        this.labels = [...this.labels, ...step.ground.labels];
        return;
      }
      case "built": {
        const { built } = step;
        const bounds = boundsOf(built.lots.xy, 10);
        const lots = lotsMesh(built, this.finest);
        this.lots.push({ mesh: makeMesh(gl, lots, GROUND_FIELDS), bounds });
        // Piers and ships lie outside every lot.
        const wide = boundsOf(built.paths.xy, 150);
        const paths = pathsMesh(built, this.finest);
        this.paths.push({ mesh: makeMesh(gl, paths, GROUND_FIELDS), bounds: wide });
        this.fields.push({
          mesh: makeMesh(gl, built.fields.slice(), SPORT_FIELDS, this.square),
          bounds: wide,
        });
        this.bigs.push({
          mesh: makeMesh(gl, bigSolids(built), SOLID_FIELDS, this.box),
          bounds: wide,
        });
        const roads = structures(built, this.terrain);
        if (roads.length > 0) {
          this.bigs.push({ mesh: makeMesh(gl, roads, SOLID_FIELDS, this.box), bounds: wide });
        }
        const now = performance.now();
        for (const [key, data] of buildingPatches(step.built)) {
          const [px, py] = key.split(",").map(Number) as [number, number];
          this.buildings.push({
            mesh: makeMesh(gl, data.done(), BUILDING_FIELDS, this.box),
            bounds: {
              x0: px * BUILDING_PATCH - 200,
              y0: py * BUILDING_PATCH - 200,
              x1: (px + 1) * BUILDING_PATCH + 200,
              y1: (py + 1) * BUILDING_PATCH + 200,
            },
            // Patches rise one after the other, so you see the city grow.
            born: now + (this.buildings.length % 40) * 25,
          });
        }
        return;
      }
      case "done":
        this.city = step.city;
        this.totals = measure(step.city.islands);
        this.index = indexPatches(step.city);
        return;
    }
  }

  /** A finished city in one go. */
  addCity(city: City) {
    const { islands, bridges, widths, pavement } = city;
    const { terrain } = city;
    this.add({ type: "coast", coasts: islands, bridges, widths, pavement, terrain });
    for (const island of islands) {
      this.add({ type: "ground", ground: island });
      this.add({ type: "built", built: island });
    }
    this.add({ type: "done", city });
  }

  /** The whole map fits on the screen. */
  showAll() {
    const { x0, y0, x1, y1 } = this.bounds;
    const wide = this.canvas.clientWidth / Math.max(1, this.canvas.clientHeight);
    this.camera = {
      x: (x0 + x1) / 2,
      y: (y0 + y1) / 2,
      height: Math.max((y1 - y0) * 1.12, ((x1 - x0) * 1.08) / wide),
    };
  }

  /** From a spot on the screen (in CSS pixels) to a spot on the map, and back. */
  toMap(px: number, py: number): [number, number] {
    const scale = this.camera.height / this.canvas.clientHeight;
    return [
      this.camera.x + (px - this.canvas.clientWidth / 2) * scale,
      this.camera.y + (py - this.canvas.clientHeight / 2) * scale,
    ];
  }
  toScreen(x: number, y: number): [number, number] {
    const scale = this.canvas.clientHeight / this.camera.height;
    return [
      (x - this.camera.x) * scale + this.canvas.clientWidth / 2,
      (y - this.camera.y) * scale + this.canvas.clientHeight / 2,
    ];
  }

  private resize() {
    const { canvas, camera } = this;
    const near = numberOf(this.look, "pixel-size");
    const sharp = 1 / Math.min(2, window.devicePixelRatio || 1);
    // Chunky pixels up close, a sharp map from far away.
    const pixel =
      camera.height < 450 ? near : camera.height < 1400 ? Math.max(sharp, near / 2) : sharp;
    const w = Math.max(1, Math.round(canvas.clientWidth / pixel));
    const h = Math.max(1, Math.round(canvas.clientHeight / pixel));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    this.width = w;
    this.height = h;
  }

  draw(now: number) {
    const { gl, camera, look } = this;
    if (gl.isContextLost() || this.canvas.clientHeight === 0) return;
    this.resize();
    this.frame++;
    this.stats = { calls: 0, triangles: 0, things: 0, waiting: 0 };
    const on = (name: string) => look[name] === true;
    const share = (name: string) => numberOf(look, name) / 100;
    const wide = this.width / this.height;
    const halfH = camera.height / 2;
    const halfW = halfH * wide;
    // Land that lies lower than the middle is further away, so more of it fits on the screen.
    const more = this.terrain ? 1.6 : 1;
    const view: Bounds = {
      x0: camera.x - halfW * more,
      y0: camera.y - halfH * more,
      x1: camera.x + halfW * more,
      y1: camera.y + halfH * more,
    };
    const base = heightAt(this.terrain, camera.x, camera.y);
    const { x, y, cell } = this.terrain ?? { x: 0, y: 0, cell: 1 };
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, this.land);
    // A camera far away with a narrow lens sees no lean; close by with a wide lens a lot.
    const lens = 0.06 + share("building-lean") * 1.3;
    const eye = halfH / lens;
    const mpp = camera.height / this.height;
    const { tint, dark } = lightAt(numberOf(look, "time-of-day"));
    // From far away the dusk is too dark to read a map.
    const bright =
      share("brightness") * (camera.height > 2500 ? 1.3 : 1 + (camera.height / 2500) * 0.3);
    const zones = on("show-zones") ? 0.7 : 0;
    const { weather } = this;
    const sky = weather.sky === "local" ? -1 : SKIES.indexOf(weather.sky);
    // Only a map with land of its own moves; the map generator page stands still.
    const seconds = this.terrain ? (now / 1000) % 1000 : 0;

    const begin = (p: Program): Program => {
      // biome-ignore lint/correctness/useHookAtTopLevel: a WebGL call, not a React hook
      gl.useProgram(p.handle);
      gl.uniform3f(p.at("uEye"), camera.x, camera.y, eye);
      gl.uniform2f(p.at("uZoom"), eye / halfW, eye / halfH);
      gl.uniform1f(p.at("uTall"), share("building-height"));
      gl.uniform3f(p.at("uTint"), tint[0] * bright, tint[1] * bright, tint[2] * bright);
      gl.uniform1f(p.at("uDark"), dark);
      gl.uniform1f(p.at("uMpp"), mpp);
      gl.uniform1f(p.at("uZones"), zones);
      gl.uniform1i(p.at("uLand"), 2);
      gl.uniform4f(p.at("uLandAt"), x, y, cell, this.terrain ? (this.terrain.red ? 2 : 1) : 0);
      gl.uniform1f(p.at("uBase"), base);
      gl.uniform1i(p.at("uSky"), sky);
      gl.uniform1f(p.at("uMuch"), weather.much);
      gl.uniform1f(p.at("uTime"), seconds);
      return p;
    };
    const visible = (b: Bounds) =>
      b.x1 > view.x0 && b.x0 < view.x1 && b.y1 > view.y0 && b.y0 < view.y1;
    const triangles = (mesh: Mesh) => {
      if (mesh.count === 0) return;
      gl.bindVertexArray(mesh.array);
      gl.drawArrays(gl.TRIANGLES, 0, mesh.count);
      this.stats.calls++;
      this.stats.triangles += mesh.count / 3;
    };
    const copies = (mesh: Mesh, points: number, count = mesh.count) => {
      if (count === 0) return;
      gl.bindVertexArray(mesh.array);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, points, count);
      this.stats.calls++;
      this.stats.triangles += (points / 3) * count;
    };
    const layer = (list: Layer[]) => {
      for (const l of list) if (visible(l.bounds)) triangles(l.mesh);
    };

    gl.viewport(0, 0, this.width, this.height);
    gl.depthMask(true);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    // Flat things lie on top of each other in this order, without depth.
    gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    begin(this.programs.ground);
    if (!this.endless) {
      this.fillSea(view);
      triangles(this.sea);
    }
    layer(this.coasts);
    layer(this.blocks);
    layer(this.lots);
    layer(this.paths);
    const lines = begin(this.programs.field);
    // Too far away for small things: the containers in the harbour are painted on the ground.
    const far = !on("show-things") || camera.height > numberOf(look, "detail-distance");
    gl.uniform1f(lines.at("uFar"), far && on("show-things") ? 1 : 0);
    for (const f of this.fields) if (visible(f.bounds)) copies(f.mesh, this.square.count);
    if (on("show-markings")) {
      begin(this.programs.road);
      if (this.bridges) triangles(this.bridges.coastRoads);
      layer(this.roads);
    }
    if (this.bridges) {
      begin(this.programs.ground);
      triangles(this.bridges.decks);
      if (on("show-markings")) {
        begin(this.programs.road);
        triangles(this.bridges.lines);
      }
    }

    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LESS);
    const grow = (born: number) => {
      const t = Math.min(1, Math.max(0, (now - born) / RISE));
      return 1 - (1 - t) * (1 - t) * (1 - t);
    };
    const buildings = on("show-buildings") ? this.buildings.filter((b) => visible(b.bounds)) : [];
    const things = on("show-things") ? this.visibleThings(view, now) : [];
    const solids: Mesh[] = things.map((t) => t.solids);
    if (on("show-things") && camera.height < BIG_THINGS) {
      for (const b of this.bigs) if (visible(b.bounds)) solids.push(b.mesh);
    }
    if (on("show-buildings") && this.bridges) solids.push(this.bridges.solids);
    if (this.moving) {
      const data = this.moving.out.done();
      this.actors ??= makeMesh(gl, new Uint8Array(0), SOLID_FIELDS, this.box);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.actors.buffer);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
      this.actors.count = data.length / SOLID_BYTES;
      if (!this.through) solids.push(this.actors);
    }
    if (on("show-shadows")) {
      // All shadows lie at one height, so where two overlap it does not get darker.
      for (const program of [this.programs.shadow, this.programs.solidShadow]) {
        const p = begin(program);
        gl.uniform2f(p.at("uSun"), 0.55, 0.65);
        gl.uniform1f(p.at("uShade"), 0.42);
        if (program === this.programs.solidShadow) {
          for (const mesh of solids) copies(mesh, this.box.count);
          continue;
        }
        for (const b of buildings) {
          gl.uniform1f(p.at("uGrow"), grow(b.born));
          copies(b.mesh, this.box.count);
        }
      }
    }
    if (things.length > 0) {
      const p = begin(this.programs.sprite);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.sheet);
      gl.uniform1i(p.at("uSheet"), 0);
      gl.uniform1f(p.at("uGrow"), 1);
      if (on("show-shadows")) for (const t of things) copies(t.shades, this.square.count);
      gl.disable(gl.BLEND);
      for (const t of things) {
        // Anything smaller than a pixel is left out.
        let count = 0;
        for (const u of t.upTo) if (u.size > mpp * 1.2) count = u.count;
        gl.uniform1f(p.at("uGrow"), Math.min(1, 0.4 + (now - t.born) / 500));
        copies(t.sprites, this.square.count, count);
        this.stats.things += count;
      }
    }
    gl.disable(gl.BLEND);
    if (buildings.length > 0) {
      const p = begin(this.programs.building);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, this.looks);
      gl.uniform1i(p.at("uLooks"), 1);
      gl.uniform1f(p.at("uLit"), share("lit-windows") * (0.25 + 0.75 * dark));
      for (const b of buildings) {
        gl.uniform1f(p.at("uGrow"), grow(b.born));
        copies(b.mesh, this.box.count);
      }
    }
    if (solids.length > 0) {
      begin(this.programs.solid);
      for (const mesh of solids) copies(mesh, this.box.count);
    }
    const glow = share("lamp-glow") * dark;
    if (things.length > 0 && glow > 0.01) {
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.depthMask(false);
      const p = begin(this.programs.glow);
      gl.uniform1f(p.at("uGlow"), glow);
      for (const t of things) copies(t.glows, this.square.count);
      gl.depthMask(true);
    }
    if (this.moving && this.through && this.actors) {
      gl.disable(gl.BLEND);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      begin(this.programs.solid);
      copies(this.actors, this.box.count);
    }
    if (sky !== 0 && weather.much > 0.01) {
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.disable(gl.DEPTH_TEST);
      const p = begin(this.programs.weather);
      gl.uniform4f(p.at("uView"), camera.x, camera.y, camera.height, wide);
      gl.uniform1i(p.at("uEdge"), this.endless ? 1 : 0);
      triangles(this.screen);
    }
    gl.bindVertexArray(null);
  }

  private fillSea(view: Bounds) {
    const data = new ArrayBuffer(6 * 12);
    const f = new Float32Array(data);
    const b = new Uint8Array(data);
    const points = [
      [view.x0, view.y0],
      [view.x1, view.y0],
      [view.x1, view.y1],
      [view.x0, view.y0],
      [view.x1, view.y1],
      [view.x0, view.y1],
    ];
    points.forEach(([x, y], i) => {
      f[i * 3] = x as number;
      f[i * 3 + 1] = y as number;
      // The water inside a map made from a sketch looks like this too, so you see no border.
      b.set([this.terrain ? SURFACE.basin : SURFACE.sea, 255, 255, 0], i * 12 + 8);
    });
    this.gl.bindBuffer(this.gl.ARRAY_BUFFER, this.sea.buffer);
    this.gl.bufferSubData(this.gl.ARRAY_BUFFER, 0, data);
  }

  /** The patches of small things on the screen. New ones are worked out a few per frame. */
  private visibleThings(view: Bounds, now: number): Things[] {
    const { city, totals, camera } = this;
    if (!city || !totals || camera.height > numberOf(this.look, "detail-distance")) return [];
    const examples: Life[] = [];
    if (this.look["show-cars"] === true) examples.push("cars");
    if (this.look["show-people"] === true) examples.push("people");
    if (examples.join() !== this.examples) {
      this.examples = examples.join();
      this.dropThings();
    }
    const out: Things[] = [];
    let made = 0;
    const wanted: { key: string; far: number }[] = [];
    for (const [key, p] of this.index) {
      // A bit of room for glows and tree tops that reach past the edge.
      if (p.x1 < view.x0 - 20 || p.x0 > view.x1 + 20) continue;
      if (p.y1 < view.y0 - 20 || p.y0 > view.y1 + 20) continue;
      const dx = (p.x0 + p.x1) / 2 - camera.x;
      const dy = (p.y0 + p.y1) / 2 - camera.y;
      wanted.push({ key, far: dx * dx + dy * dy });
    }
    wanted.sort((a, b) => a.far - b.far);
    for (const { key } of wanted) {
      let t = this.things.get(key);
      if (!t && made < PATCHES_PER_FRAME) {
        made++;
        const p = thingPatch(city, totals, this.index, key, examples);
        t = {
          sprites: makeMesh(this.gl, p.sprites, SPRITE_FIELDS, this.square),
          upTo: p.upTo,
          shades: makeMesh(this.gl, p.shades, SPRITE_FIELDS, this.square),
          glows: makeMesh(this.gl, p.glows, GLOW_FIELDS, this.square),
          solids: makeMesh(this.gl, p.solids, SOLID_FIELDS, this.box),
          used: 0,
          born: now,
        };
        this.things.set(key, t);
      }
      if (t) {
        t.used = this.frame;
        out.push(t);
      } else this.stats.waiting++;
    }
    if (this.things.size > Math.max(KEEP_PATCHES, wanted.length * 2)) {
      for (const [key, t] of this.things) {
        if (t.used > this.frame - 120) continue;
        this.dropPatch(t);
        this.things.delete(key);
      }
    }
    return out;
  }

  /** Everything that is still rising stands at once. */
  settle() {
    for (const b of this.buildings) b.born = Number.NEGATIVE_INFINITY;
  }
}
