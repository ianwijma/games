/**
 * Draws a city on a canvas, from the whole map down to one street. It knows nothing about panels or
 * React, so the game can use it as it is: give it the steps of `generate` or a finished city, set the
 * camera, call `draw` every frame.
 */
import { HANDS_OFF, STEP } from "../drive/car";
import { parkedIn } from "../drive/parked";
import { isOffCourt } from "../map/beaches";
import type { House } from "../map/finder";
import { floorOf, isSeen, type Storeys, storeysAt } from "../map/floors";
import { Assembly, stepsOf } from "../map/generate";
import type { Timetable } from "../map/journey";
import { withQuays } from "../map/quays";
import { defaults, numberOf, type Settings } from "../map/settings";
import { diceOf } from "../map/spotdice";
import { heightAt } from "../map/terrain";
import { type Life, measure, type Totals } from "../map/things";
import type {
  Bridge,
  City,
  Ground,
  Label,
  Place,
  Step,
  Terrain,
  Transit,
  Widths,
} from "../map/types";
import type { Bite } from "../play/bites";
import { garageOnRight } from "../play/chops";
import { carOf } from "../play/guest";
import { type Wish, World } from "../play/world";
import { asksSide } from "../shops/den";
import { roomOf } from "../shops/floors";
import type { Garage } from "../shops/garages";
import { Inside } from "../shops/inside";
import { nextDoor } from "../shops/nextdoor";
import type { Unit } from "../shops/units";
import { gripOf } from "../sky/weather";
import { Flow } from "../traffic/flow";
import { animalsAt } from "../traffic/herds";
import { lineColour } from "../traffic/linecolours";
import { planesAt } from "../traffic/planes";
import type { RideId, Rides } from "../traffic/rides";
import { drawAnimal } from "./animals";
import { LOOK_COLUMNS, looksTexture } from "./art";
import { fieldsOf } from "./bays";
import { bayMesh } from "./beaches";
import { cutOf, drawBite } from "./bites";
import { type Flare, flaresOf, MOST_FLARES } from "./blast";
import { drawPoles, setBreeze } from "./breeze";
import { bridgesMesh, crossingSolids } from "./bridges";
import { firelight } from "./burning";
import { drawGarage } from "./den";
import { type Detail, detailOf, USUAL_DETAIL } from "./detail";
import { fringeTiles, mouthTiles } from "./fringes";
import { garageSolids, nextFloor, rampSolids, roofOf, roofOver, shownFloor } from "./garage";
import {
  type Bounds,
  boxSide,
  dropMesh,
  type Field,
  type Mesh,
  makeMesh,
  makeProgram,
  makeShape,
  Packer,
  type Program,
  type Run,
  runsOf,
  type Shape,
  strideOf,
  type Tile,
  tileSide,
} from "./gl";
import {
  blockTiles,
  coastMesh,
  coastRoadMesh,
  fenceTiles,
  hillMesh,
  laterTiles,
  lotTiles,
  markTiles,
  pathTiles,
  roadTiles,
  sideTiles,
} from "./ground";
import { drawBars } from "./guardpost";
import { Life as LifeSolids } from "./life";
import {
  bigSolids,
  boxShape,
  buildingTiles,
  indexPatches,
  layPatch,
  type PatchEntry,
  type PatchIndex,
  wholeBoxShape,
} from "./meshes";
import { drawRafts, drawStumps, holeMesh, holesIn } from "./piers";
import { drawPlane } from "./planes";
import { drawBelow, drawOthers, drawPlay, type Other, reachOf } from "./play";
import { railwaySolids } from "./railway";
import { DrawnRides } from "./rides";
import { drawHoles, drawInside, restSolids, roomSolids } from "./room";
import {
  BUILDING_FRAGMENT,
  BUILDING_VERTEX,
  FIELD_FRAGMENT,
  FIELD_VERTEX,
  GLOW_FRAGMENT,
  GLOW_VERTEX,
  GROUND_FRAGMENT,
  GROUND_VERTEX,
  MOST_BITES,
  ROAD_FRAGMENT,
  ROAD_VERTEX,
  SHADOW_FRAGMENT,
  SHADOW_VERTEX,
  SIGNS_FRAGMENT,
  SIGNS_VERTEX,
  SOLID_FRAGMENT,
  SOLID_SHADOW_VERTEX,
  SOLID_VERTEX,
  SPRITE_FRAGMENT,
  SPRITE_VERTEX,
} from "./shaders";
import { signSheet } from "./signs";
import { FALL_FRAGMENT, FALL_VERTEX } from "./skyshaders";
import { SOLID_BYTES, Solids, solidTiles, TILTED_BYTES } from "./solids";
import { drawOil, drawOilFire, oilLight } from "./spill";
import { drawSprites } from "./sprites";
import { trailTiles } from "./trails";
import { trackMesh, transitGlows, transitSolids } from "./transit";
import { undergroundSolids, waiting } from "./underground";
import { viaductSolids } from "./viaducts";
import { Spray, Waves, wakesOf } from "./water";
import { drawHatch } from "./waterdoor";
import { type Eye, type Seer, Sky } from "./weather";
import { drawWorks } from "./works";

export interface Camera {
  x: number;
  y: number;
  /** Metres from the top to the bottom of the screen. */
  height: number;
}

/** What was drawn in the last frame. */
export interface Stats {
  calls: number;
  triangles: number;
  things: number;
  /** Patches of small things that are still to be worked out. */
  waiting: number;
  /** Cars, trams, buses and people that move, and the milliseconds they took. */
  alive: number;
  living: number;
}
const NO_STATS: Stats = { calls: 0, triangles: 0, things: 0, waiting: 0, alive: 0, living: 0 };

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
  { place: 6, size: 1 },
  { place: 5, size: 4, bytes: true },
];
/** The same for what is turned in space: also its side and its top. */
const TILTED_FIELDS: Field[] = [
  ...SOLID_FIELDS.slice(0, 4),
  { place: 7, size: 3 },
  { place: 8, size: 3 },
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

const SIGN_FIELDS: Field[] = [
  { place: 1, size: 4 },
  { place: 2, size: 4 },
  { place: 3, size: 4 },
  { place: 4, size: 4, bytes: true },
];

interface Layer {
  mesh: Mesh;
  bounds: Bounds;
  /** For one big mesh of flat things: its parts, to leave out what is off the screen. */
  runs?: Run[];
}
/** For what moves: it was picked for this screen already. */
const EVERYWHERE: Bounds = { x0: -Infinity, y0: -Infinity, x1: Infinity, y1: Infinity };
/** Something you only see when you look at its floor, or at one above it. See `map/floors.ts`. */
interface Stacked extends Layer {
  floor: number;
}
interface Patch extends Layer {
  born: number;
}
interface Things {
  sprites: Mesh;
  shades: Mesh;
  upTo: { size: number; count: number }[];
  glows: Mesh;
  signs: Mesh;
  solids: Mesh;
  bounds: Bounds;
  used: number;
  born: number;
}

/** Bytes of one pool of light: see `GLOW_FIELDS`. */
const GLOW_BYTES = 32;
/** Milliseconds a new building takes to rise. */
const RISE = 900;
/** From higher than this, in metres of map on the screen, cranes and ships are left out. */
const BIG_THINGS = 9000;
/** The same for tram stops, poles and stairs, and for trams and buses. */
const STOPS = 2600;
const RIDES = 1600;
/** The same for animals. */
const HERDS = 700;
/** Seconds a zoom has to stay on one side of a border before the picture gets sharper or chunkier. */
const RESTS = 0.15;
/**
 * Whoever wakes up in a hospital or a cell sees themselves from so many metres first (feedback 189). So many seconds
 * later the camera goes up, and it takes so many seconds for that.
 */
const WAKES = { near: 4.5, waits: 1, lasts: 3.4 } as const;
/** Seconds after somebody aimed that the camera stays further away. */
const STAYS = 2;
/**
 * Seconds between two times that a shop is drawn anew because something broke, and at least so many times what the last time
 * took: a whole mall that burns is a lot of work for a phone. And metres from which its holes are seen.
 */
const [AGAIN, SPARES, FAR_HOLES] = [0.12, 25, 70];
/** Seconds in which one floor turns into the next while you walk down. */
const FADE = 0.5;
/** How bright a floor of the metro is below the one you are on: seen from the halls, and from a line. */
const [UNDER_HALLS, DEEPER] = [0.6, 0.3];
const KEEP_PATCHES = 700;
/** From lower than this small things are made ahead, and how far from the middle of the screen, in metres. */
const [SOON, CLOSE] = [2600, 260];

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
  /** How good the picture is. The streets are made again when it changes. */
  detail: Detail = detailOf(USUAL_DETAIL);
  stats: Stats = { ...NO_STATS };
  labels: Label[] = [];
  /** Banks, hospitals, jumps and so on, of the islands that are there. */
  places: Place[] = [];
  /** Trams, trains and buses, per island that is there. */
  transit: Transit[] = [];
  bounds: Bounds = { x0: -4000, y0: -4000, x1: 4000, y1: 4000 };

  private readonly gl: WebGL2RenderingContext;
  private programs!: Record<
    | "ground"
    | "road"
    | "field"
    | "building"
    | "shadow"
    | "solid"
    | "solidShadow"
    | "sprite"
    | "glow"
    | "sign"
    | "fall",
    Program
  >;
  private box!: Shape;
  private square!: Shape;
  /** One drop of rain or flake of snow. Its copies work out their own place. */
  private drop!: Mesh;
  /** The clock, the light and the weather. */
  readonly sky = new Sky();
  private sheet!: WebGLTexture;
  private looks!: WebGLTexture;
  private landSheet!: WebGLTexture;
  private terrain: Terrain = {
    x: 0,
    y: 0,
    cell: 1,
    wide: 0,
    high: 0,
    up: new Float32Array(0),
  };
  /** Asphalt under the hills. */
  private hills: Layer[] = [];
  private sea!: Mesh;
  /** What boats leave behind on it, and the waves of the weather. */
  private washes!: Mesh;
  /** Holes in piers, and the planks beside them. */
  private torn!: Mesh;
  private readonly wakePack = new Packer();
  private waves!: Waves;
  private readonly spray = new Spray();
  private sprayed = 0;
  private coasts: Layer[] = [];
  /** Dunes and rough grass behind some of the beaches. */
  private bays: Layer[] = [];
  private blocks: Layer[] = [];
  private lots: Layer[] = [];
  private paths: Layer[] = [];
  /** The sides of piers and quays, and what stands below them. */
  private piers: Layer[] = [];
  private fences: Layer[] = [];
  /** Thin lines that are only paint. */
  private marks: Layer[] = [];
  private fields: Layer[] = [];
  private roads: Layer[] = [];
  /** Dirt roads, over the avenues that they were. */
  private trails: Layer[] = [];
  private bridges:
    | (Record<"banks" | "decks" | "lines" | "coastRoads", Layer> & { solids: Layer[] })
    | null = null;
  /** What stands on the low bridges over rivers, per island. */
  private crossings: Layer[] = [];
  /** Per island: tram tracks, the elevated railway, stops and stairs, and their light. */
  private tracks: Layer[] = [];
  private viaducts: Stacked[] = [];
  private stops: Stacked[] = [];
  /** The railway in its cutting, the roads over it that hide what is there, and the trains between them. */
  private sunk: Layer[] = [];
  private lids: Layer[] = [];
  private diving!: Mesh;
  private stopGlows: Layer[] = [];
  /** The metro under the ground and the people there, per floor. Empty until someone looks. */
  private below: Stacked[] = [];
  private waiting: Stacked[] = [];
  /** Of how many islands the metro is in those. */
  private dug = 0;
  private readonly rides = new DrawnRides();
  /** Where they go over the water. */
  private spans: readonly Bridge[] = [];
  /** The tram, train or bus the camera stays with. */
  follow: RideId | null = null;
  /** When the last picture was made, for who taps on something that moves. */
  private moment = 0;
  /** What drives at this moment. Filled again in every frame. */
  private riding!: Mesh;
  /** Cars, people and traffic lights near the camera. There once the city is complete. */
  flow: Flow | null = null;
  private alive: LifeSolids | null = null;
  private living!: Mesh;
  /** The arms and hooks of cranes, and diggers. */
  private movers!: Mesh;
  private readonly moving = new Solids((x, y) => (this.terrain ? heightAt(this.terrain, x, y) : 0));
  /** What is down in a storm drain, and what is below a bridge there. */
  private low!: Mesh;
  private ghost!: Mesh;
  /** Cars that lean, fly or lie on their roof: on the street, below it, and in a car park. */
  private tipped!: { living: Mesh; low: Mesh; inner: Mesh };
  private wholeBox!: Shape;
  private beams!: Mesh;
  /** Words on awnings and roofs. */
  private signs!: WebGLTexture;
  /** The shops close to who plays, and who and what moves in the one they are in. */
  private readonly rooms = new Map<
    string,
    { mesh: Mesh; broken: number; since: number; waits: number }
  >();
  /** The rest of the building round it, and for which shops. */
  private rest: { of: string; mesh: Mesh } | null = null;
  private inner!: Mesh;
  /** What hangs in the air: see `Life.above`. */
  private above!: Mesh;
  /** The shop they are in or just left, and how far its building is gone, from 0 to 1. */
  private shop: Inside | null = null;
  private gone = 0;
  /** Cranes, ships and towers, per island. */
  private bigs: Layer[] = [];
  private buildings: Patch[] = [];
  private things = new Map<string, Things>();
  /** Patches where something was taken or broken. The old one stays on the screen until the new one is there. */
  private readonly stale = new Set<string>();
  /** The patch that was not ready in time for the last picture. */
  private half: { key: string; work: ReturnType<typeof layPatch> } | null = null;
  /** Which examples the patches above were made with. */
  private examples = "";
  /** The city, once it is complete, and the parts of it that came in so far. */
  city: City | null = null;
  private parts = new Assembly();
  /** The same parts as they came in, for `revive`. They share their lists with the city. */
  private steps: Step[] = [];
  private totals: Totals | null = null;
  private index: PatchIndex = new Map();
  private widths: Widths = [];
  private pavement = 0;
  private frame = 0;
  private width = 0;
  private height = 0;
  /**
   * Milliseconds of one picture for what can also wait for the next: small things that come on the screen,
   * and cars far down the street. A phone draws 60 a second, so a whole one has 16. `Infinity` has all of it
   * there at once, for a photo.
   */
  spare = 4;
  /** The moment this picture has used those. */
  private until = 0;

  constructor(readonly canvas: HTMLCanvasElement) {
    const gl = canvas.getContext("webgl2", {
      antialias: false,
      alpha: false,
      powerPreference: "high-performance",
    });
    if (!gl) throw new Error("This browser cannot draw the map: it has no WebGL 2.");
    this.gl = gl;
    this.setUp();
  }

  /**
   * The browser took the graphics memory back, and now there is some again, but it is empty. The city itself
   * is still here, so it goes over once more. Nobody has to make a map or load a page again.
   */
  revive() {
    // What these point at is gone already.
    for (const list of this.layers()) list.length = 0;
    for (const kept of [this.things, this.stale, this.rooms, this.parkParts]) kept.clear();
    [this.bridges, this.parking, this.dug, this.half, this.rest] = [null, null, 0, null, null];
    this.setUp();
    for (const step of this.steps) this.build(step);
    this.settle();
  }

  /** Everything on the graphics card that is the same for every city. */
  private setUp() {
    const { gl } = this;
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
      sign: makeProgram(gl, SIGNS_VERTEX, SIGNS_FRAGMENT),
      fall: makeProgram(gl, FALL_VERTEX, FALL_FRAGMENT),
    };
    this.box = makeShape(gl, boxShape(), BOX_FIELDS);
    const h = 0.5;
    this.square = makeShape(
      gl,
      Float32Array.from([-h, -h, h, -h, h, h, -h, -h, h, h, -h, h]),
      SQUARE_FIELDS,
    );
    this.drop = makeMesh(gl, new Uint8Array(0), [], this.square);
    this.sheet = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.sheet);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, drawSprites());
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    this.signs = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.signs);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, signSheet());
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    this.looks = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.looks);
    const rows = looksTexture();
    const lines = rows.length / 4 / LOOK_COLUMNS;
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, LOOK_COLUMNS, lines, 0, gl.RGBA, gl.FLOAT, rows);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    this.landSheet = gl.createTexture();
    this.fillLand();
    // The sea follows the camera; its corners are filled in every frame.
    this.sea = makeMesh(gl, new Uint8Array(6 * 12), GROUND_FIELDS);
    this.washes = makeMesh(gl, new Uint8Array(0), GROUND_FIELDS);
    this.torn = makeMesh(gl, new Uint8Array(0), GROUND_FIELDS);
    this.waves = new Waves(gl);
    this.riding = makeMesh(gl, new Uint8Array(0), SOLID_FIELDS, this.box);
    this.diving = makeMesh(gl, new Uint8Array(0), SOLID_FIELDS, this.box);
    this.living = makeMesh(gl, new Uint8Array(0), SOLID_FIELDS, this.box);
    this.movers = makeMesh(gl, new Uint8Array(0), SOLID_FIELDS, this.box);
    this.low = makeMesh(gl, new Uint8Array(0), SOLID_FIELDS, this.box);
    this.ghost = makeMesh(gl, new Uint8Array(0), SOLID_FIELDS, this.box);
    this.beams = makeMesh(gl, new Uint8Array(0), GLOW_FIELDS, this.square);
    this.inner = makeMesh(gl, new Uint8Array(0), SOLID_FIELDS, this.box);
    this.above = makeMesh(gl, new Uint8Array(0), SOLID_FIELDS, this.box);
    this.wholeBox = makeShape(gl, wholeBoxShape(), BOX_FIELDS);
    const tipped = () => makeMesh(gl, new Uint8Array(0), TILTED_FIELDS, this.wholeBox);
    this.tipped = { living: tipped(), low: tipped(), inner: tipped() };
  }

  /** Gives a mesh that changes every frame what it has to draw now. */
  private refill(mesh: Mesh, data: Uint8Array<ArrayBuffer>, stride: number) {
    const { gl } = this;
    mesh.count = data.byteLength / stride;
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.buffer);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
  }

  /** Every list of things of this city that are on the graphics card. */
  private layers(): Layer[][] {
    return [
      this.coasts,
      this.bays,
      this.piers,
      this.hills,
      this.blocks,
      this.lots,
      this.paths,
      this.fences,
      this.marks,
      this.fields,
      this.roads,
      this.trails,
      this.crossings,
      this.tracks,
      this.viaducts,
      this.stops,
      this.sunk,
      this.lids,
      this.stopGlows,
      this.below,
      this.waiting,
      this.bigs,
      this.buildings,
    ];
  }

  /** Forgets the city, for a new one. */
  clear() {
    const { gl } = this;
    for (const list of this.layers()) {
      for (const l of list) dropMesh(gl, l.mesh);
      list.length = 0;
    }
    for (const l of Object.values(this.bridges ?? {}).flat()) dropMesh(gl, l.mesh);
    this.dropThings();
    this.bridges = null;
    this.city = null;
    this.parts = new Assembly();
    this.steps = [];
    this.totals = null;
    this.index = new Map();
    this.labels = [];
    this.places = [];
    this.transit = [];
    this.dug = 0;
    this.rides.clear();
    this.rides.live = null;
    this.stopPlay();
    [this.flow, this.ready] = [null, null];
    this.alive = null;
    this.follow = null;
  }

  private dropPatch(t: Things) {
    for (const mesh of [t.sprites, t.shades, t.glows, t.solids, t.signs]) dropMesh(this.gl, mesh);
  }

  private dropThing(key: string) {
    const t = this.things.get(key);
    if (t) this.dropPatch(t);
    this.things.delete(key);
    this.stale.delete(key);
  }

  private dropThings() {
    for (const t of this.things.values()) this.dropPatch(t);
    this.things.clear();
    this.stale.clear();
    this.half = null;
  }

  /** Adds a part of the city as the map maker hands it out. */
  add(step: Step) {
    if (step.type === "coast") this.clear();
    const whole = this.parts.add(step);
    this.city = whole && withQuays(whole);
    this.steps.push(step);
    switch (step.type) {
      case "coast": {
        [this.widths, this.pavement] = [step.widths, step.pavement];
        this.terrain = step.terrain;
        this.spans = step.bridges;
        const all: Bounds = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
        for (const coast of step.coasts) {
          const own = boundsOf(coast.shore, 0);
          all.x0 = Math.min(all.x0, own.x0);
          all.y0 = Math.min(all.y0, own.y0);
          all.x1 = Math.max(all.x1, own.x1);
          all.y1 = Math.max(all.y1, own.y1);
        }
        this.bounds = all;
        break;
      }
      case "ground":
        this.transit = [...this.transit, step.ground.transit];
        this.rides.add(step.ground.transit, this.terrain, this.spans);
        this.labels = [...this.labels, ...step.ground.labels];
        break;
      case "built":
        this.places = [...this.places, ...step.built.places];
        break;
      case "done": {
        const { city } = this;
        if (!city) return;
        // The page of the map maker draws safehouses without a town.
        asksSide(garageOnRight);
        this.totals = measure(city.islands);
        this.index = indexPatches(city);
        this.flow = this.trafficOf(city, this.rides);
        this.flow.enough = () => performance.now() > this.until;
        this.rides.live = this.flow;
        this.rides.sails = this.flow.ferries.sails;
        this.alive = new LifeSolids(city.terrain);
      }
    }
    this.build(step);
  }

  /** Puts a part of the city on the graphics card. */
  private build(step: Step) {
    const { gl } = this;
    switch (step.type) {
      case "coast": {
        for (const c of step.coasts) this.coasts.push(this.flat(coastMesh(c), GROUND_FIELDS));
        this.fillLand();
        if (step.terrain.wide > 0) {
          this.hills.push(this.flat(hillMesh(step.terrain), GROUND_FIELDS));
        }
        const { banks, decks, lines, solids } = bridgesMesh(step.bridges, step.widths, step.coasts);
        this.bridges = {
          banks: this.flat(banks, GROUND_FIELDS),
          decks: this.flat(decks, GROUND_FIELDS),
          lines: this.flat(lines, ROAD_FIELDS),
          solids: this.boxes(solids, this.bounds),
          coastRoads: this.flat(coastRoadMesh(step.coasts, step.widths), ROAD_FIELDS),
        };
        return;
      }
      case "ground": {
        const bounds = boundsOf(step.ground.blocks.xy, 40);
        const side = tileSide(Math.max(bounds.x1 - bounds.x0, bounds.y1 - bounds.y0));
        this.pile(this.blocks, blockTiles(step.ground, this.terrain, side), GROUND_FIELDS);
        this.pile(this.roads, roadTiles(step.ground, this.widths, side), ROAD_FIELDS);
        const crossings = crossingSolids(step.ground.crossings, this.widths);
        this.crossings.push(...this.boxes(crossings, bounds));
        const { transit } = step.ground;
        this.layRails(step.ground);
        this.tracks.push(this.flat(trackMesh(transit), ROAD_FIELDS));
        for (const { floor, big, small } of transitSolids(transit, this.terrain)) {
          for (const l of this.boxes(big, bounds)) this.viaducts.push({ ...l, floor });
          for (const l of this.boxes(small, bounds)) this.stops.push({ ...l, floor });
        }
        const high = viaductSolids(step.ground.viaducts, this.terrain);
        // The deck hides from below the street, like the railway.
        for (const l of this.boxes(high.solids, bounds)) this.viaducts.push({ ...l, floor: 0 });
        this.stopGlows.push({ mesh: makeMesh(gl, high.glows, GLOW_FIELDS, this.square), bounds });
        const light = transitGlows(transit);
        this.stopGlows.push({ mesh: makeMesh(gl, light, GLOW_FIELDS, this.square), bounds });
        return;
      }
      case "built": {
        const { built } = step;
        // Piers and ships lie outside every lot.
        const wide = boundsOf(built.paths.xy, 150);
        const side = tileSide(Math.max(wide.x1 - wide.x0, wide.y1 - wide.y0));
        this.pile(this.lots, lotTiles(built, this.terrain, side), GROUND_FIELDS);
        const coast = this.steps
          .flatMap((s) => (s.type === "coast" ? s.coasts : []))
          .find((c) => c.index === built.index);
        this.pile(this.lots, fringeTiles(built, coast, side), GROUND_FIELDS);
        this.pile(this.paths, pathTiles(built, this.terrain, side), GROUND_FIELDS);
        this.pile(this.fences, fenceTiles(built, this.terrain, side), GROUND_FIELDS);
        this.pile(this.marks, markTiles(built, this.terrain, side), GROUND_FIELDS);
        // Only now it is known what lies beside every road.
        for (const own of this.steps) {
          if (own.type !== "ground" || own.ground.index !== built.index) continue;
          this.pile(this.paths, mouthTiles(built, own.ground.blocks, side), GROUND_FIELDS);
          const isle = { ...own.ground, ...built };
          const dirt = trailTiles(isle, this.widths, this.pavement, this.terrain, side);
          this.pile(this.trails, dirt, GROUND_FIELDS);
        }
        this.fields.push({
          mesh: makeMesh(gl, fieldsOf(built), SPORT_FIELDS, this.square),
          bounds: wide,
        });
        this.bigs.push(...this.boxes(bigSolids(built, this.terrain), wide));
        const now = performance.now();
        const small = boxSide(Math.max(wide.x1 - wide.x0, wide.y1 - wide.y0));
        for (const { data, bounds: b } of buildingTiles(step.built, small)) {
          this.buildings.push({
            mesh: makeMesh(gl, data, BUILDING_FIELDS, this.box),
            // Tall ones lean out far past the spot they stand on.
            bounds: { x0: b.x0 - 200, y0: b.y0 - 200, x1: b.x1 + 200, y1: b.y1 + 200 },
            // Tiles rise one after the other, so you see the city grow.
            born: now + (this.buildings.length % 40) * 25,
          });
        }
        return;
      }
      case "done": {
        // What kind of beach it is follows from the whole city, and so does where nobody plays volleyball.
        const { city } = this;
        if (!city) return;
        const land = bayMesh(city);
        if (land.length > 0) this.bays.push(this.flat(land, GROUND_FIELDS));
        // The harbours that were added to the finished map.
        for (const isle of city.islands) {
          this.pile(this.piers, sideTiles(isle), GROUND_FIELDS);
          if (!isle.later) continue;
          this.pile(this.paths, laterTiles(isle, this.terrain), GROUND_FIELDS);
          const big = bigSolids(isle, this.terrain, isle.later.spots);
          this.bigs.push(...this.boxes(big, this.bounds));
        }
        const isles = this.steps.flatMap((s) => (s.type === "built" ? [s.built] : []));
        for (const [n, field] of this.fields.entries()) {
          const isle = isles[n];
          if (!isle) continue;
          const lines = fieldsOf(isle, (sport, x, y) => isOffCourt(city, sport, x, y));
          dropMesh(gl, field.mesh);
          field.mesh = makeMesh(gl, lines, SPORT_FIELDS, this.square);
        }
      }
    }
  }

  /** The railway of one island, with its half of the bridge. That lies far outside the blocks. */
  private layRails({ transit, waters, crossings }: Ground) {
    const line = transit.lines.find((l) => l.system === "train");
    if (!line) return;
    const area = boundsOf(line.path, 60);
    const { sunk, lids, open, roofs } = railwaySolids(
      ...([transit, waters, crossings, this.widths, this.terrain] as const),
      (l) => lineColour(l, transit.lines),
    );
    const list = (s: Solids) => this.boxes(s.out.done(), area);
    this.sunk.push(...list(sunk));
    this.lids.push(...list(lids));
    this.viaducts.push(...list(open).map((l) => ({ ...l, floor: 0 })));
    this.stops.push(...list(roofs).map((l) => ({ ...l, floor: 3 })));
  }

  /** Hands the hills to the graphics card: per point the height, and how much light it catches. */
  private fillLand() {
    const { gl, terrain: t } = this;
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
    gl.bindTexture(gl.TEXTURE_2D, this.landSheet);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG32F, w, h, 0, gl.RG, gl.FLOAT, data);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  }

  /** Puts tiles on the graphics card one by one. */
  private pile(list: Layer[], tiles: Iterable<Tile>, fields: Field[]) {
    for (const { data, bounds } of tiles) {
      list.push({ mesh: makeMesh(this.gl, data, fields), bounds });
    }
  }

  /** One mesh of flat things that keep their order. Only the runs of it that are on the screen are drawn. */
  private flat(data: Uint8Array<ArrayBuffer>, fields: Field[]): Layer {
    const runs = runsOf(data, strideOf(fields), fields === GROUND_FIELDS ? 11 : undefined);
    const bounds = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
    for (const { bounds: b } of runs) {
      [bounds.x0, bounds.y0] = [Math.min(bounds.x0, b.x0), Math.min(bounds.y0, b.y0)];
      [bounds.x1, bounds.y1] = [Math.max(bounds.x1, b.x1), Math.max(bounds.y1, b.y1)];
    }
    return { mesh: makeMesh(this.gl, data, fields), bounds, runs };
  }
  /** What stands on the ground there, in tiles. */
  private boxes(data: Uint8Array<ArrayBuffer>, area: Bounds): Layer[] {
    const side = boxSide(Math.max(area.x1 - area.x0, area.y1 - area.y0));
    return Array.from(solidTiles(data, side), ({ data: own, bounds }) => ({
      mesh: makeMesh(this.gl, own, SOLID_FIELDS, this.box),
      bounds,
    }));
  }

  /** A finished city in one go. */
  addCity(city: City) {
    for (const step of stepsOf(city)) this.add(step);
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
  /** The floors of what is on the screen now, for the lift. */
  storeys(): Storeys[] {
    const { clientWidth, clientHeight } = this.canvas;
    const [[x0, y0], [x1, y1]] = [this.toMap(0, 0), this.toMap(clientWidth, clientHeight)];
    return storeysAt(this.transit, { x0, y0, x1, y1 }, floorOf(this.look));
  }

  /** How high the camera hangs. Far away with a narrow lens nothing leans, close by it does a lot. */
  private eye(): number {
    const lens = 0.06 + (numberOf(this.look, "building-lean") / 100) * 1.3;
    return this.camera.height / 2 / lens;
  }

  /** The tram, train or bus under a finger, no further than so many pixels away. */
  rideUnder(px: number, py: number, reach: number): RideId | null {
    if (this.look["show-cars"] !== true || this.camera.height > RIDES) return null;
    const eye = this.eye();
    const { x: cx, y: cy } = this.camera;
    const ground = heightAt(this.terrain, cx, cy);
    return this.rides.pick(this.moment, floorOf(this.look), reach, (x, y, high) => {
      // The same as `lift` in the shaders: what is higher looks further from the middle.
      const z = high + 2 - ground;
      const cap = eye * 0.82;
      const grow = eye / (eye - (z > 0 ? (cap * z) / (cap + z) : z));
      const [sx, sy] = this.toScreen(cx + (x - cx) * grow, cy + (y - cy) * grow);
      return Math.hypot(sx - px, sy - py);
    });
  }

  /** When everything on the lines drives, and the time on that clock now, in seconds. */
  get timetable(): Timetable {
    return this.rides;
  }
  get clock(): number {
    return this.moment;
  }

  /** Where one stops next, and in how many seconds: five stops at most. */
  nextStops(id: RideId) {
    return this.rides.ahead(id, this.moment, 5);
  }

  /** What the one you follow is called. */
  rideTitle(id: RideId) {
    return this.rides.title(id);
  }

  toScreen(x: number, y: number): [number, number] {
    const { wide, high } = this.screen.high > 0 ? this.screen : this.measured();
    const scale = high / this.camera.height;
    return [(x - this.camera.x) * scale + wide / 2, (y - this.camera.y) * scale + high / 2];
  }
  /**
   * How big the canvas is on the page, since the last picture. Whoever moves a name and then asks the browser
   * again has it lay out the whole page, for every name.
   */
  private screen = { wide: 0, high: 0 };
  private measured() {
    this.screen = { wide: this.canvas.clientWidth, high: this.canvas.clientHeight };
    return this.screen;
  }

  /** How big a pixel of the picture is now, in those of the page, and what it should be since when. */
  private pixel = { now: 0, wish: 0, since: 0 };
  private resize() {
    const { canvas, camera, moment } = this;
    const near = numberOf(this.look, "pixel-size") * this.detail.pixel;
    const sharp = 1 / Math.min(2, window.devicePixelRatio || 1);
    // Chunky pixels up close, a sharp map from far away.
    const wish =
      camera.height < 450 ? near : camera.height < 1400 ? Math.max(sharp, near / 2) : sharp;
    // Another size is a whole new screen in the graphics memory. Who zooms in and out quickly passes these
    // borders many times a second, so it waits until the zoom stays on one side.
    if (wish !== this.pixel.wish) Object.assign(this.pixel, { wish, since: moment });
    const rests = Math.abs(moment - this.pixel.since) >= RESTS;
    if (this.pixel.now === 0 || rests) this.pixel.now = wish;
    const pixel = this.pixel.now;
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
    const { gl, camera } = this;
    if (gl.isContextLost() || this.canvas.clientHeight === 0) return;
    const begun = performance.now();
    this.moment = now / 1000;
    // Who takes the metro sees the floor they are on, and the street again once they are out of it: up the stairs, or put
    // somewhere else in one step (feedback 201).
    const level = this.play?.travels?.level?.value ?? null;
    if (level !== null || this.level !== null) {
      this.look = { ...this.look, "show-level": level ?? "all" };
    }
    this.level = level;
    const { look } = this;
    const fading = this.changeFloor(floorOf(look));
    const with_ = this.follow && this.rides.where(this.follow, this.moment);
    if (with_) [camera.x, camera.y] = [with_.x, with_.y];
    const { wide: across, high: down } = this.measured();
    if (this.play) this.runPlay(this.play, across / down);
    else if (this.peeked) {
      const passed = Math.min(0.1, Math.max(0, this.moment - this.peekedAt));
      this.peekedAt = this.moment;
      this.peeked.inside?.step(passed, null, this.moment, this.sky.hour);
      this.enter(this.peeked, passed);
    }
    this.resize();
    this.frame++;
    this.stats = { ...NO_STATS };
    const on = (name: string) => look[name] === true;
    const share = (name: string) => numberOf(look, name) / 100;
    const wide = this.width / this.height;
    const halfH = camera.height / 2;
    const halfW = halfH * wide;
    const eye = this.eye();
    const { terrain } = this;
    const land = heightAt(terrain, camera.x, camera.y);
    const own = floorOf(look);
    // The camera goes up and down with who plays, so they stay as big on every floor. The street keeps
    // its place while you are under it.
    const eyes = land + this.climb;
    let ground = own < 0 || fading.from < 0 ? land : eyes;
    // From a hill you look down on more land than fits on the screen when all is flat.
    let deep = 0;
    for (let k = 0; ground > 0 && k < 24; k++) {
      const [r, a] = [1 + (k % 3) * 0.45, (k / 24) * Math.PI * 2];
      const [x, y] = [camera.x + Math.cos(a) * halfW * r, camera.y + Math.sin(a) * halfH * r];
      deep = Math.max(deep, ground - heightAt(terrain, x, y));
    }
    const more = 1 + deep / eye;
    const view: Bounds = {
      x0: camera.x - halfW * more,
      y0: camera.y - halfH * more,
      x1: camera.x + halfW * more,
      y1: camera.y + halfH * more,
    };
    const mpp = camera.height / this.height;
    // Under the ground you do not see the street. A trace of it stays, to know where you are.
    // While somebody walks down, the one fades over into the other: `floor` is what is left of the street.
    const { from, part } = fading;
    const floor = own >= 0 ? own : from >= 0 ? from : own;
    const seen = own < 0 ? (from >= 0 ? 1 - part : 0) : from < 0 ? part : 1;
    const faint = 0.09 + 0.91 * seen;
    const { sky } = this;
    const above: Eye = { x: camera.x, y: camera.y, height: camera.height, wide, up: eye };
    sky.move(look, this.moment, above, this.seer(), floor < 0);
    let tint = sky.light.light;
    let { dark } = sky;
    if (faint < 1)
      [tint, dark] = [[tint[0] * faint, tint[1] * faint, tint[2] * faint], dark * seen];
    // From far away the dusk is too dark to read a map.
    const bright =
      share("brightness") * (camera.height > 2500 ? 1.3 : 1 + (camera.height / 2500) * 0.3);
    const zones = on("show-zones") ? 0.7 : 0;
    const dim = 1 - 0.55 * this.within;

    const { play } = this;
    const onScreen = ({ x, y, reach }: Flare) =>
      x + reach > view.x0 && x - reach < view.x1 && y + reach > view.y0 && y - reach < view.y1;
    // Explosions light up the street and the walls, but not a shop or a station you are in.
    const calm = look.lightning !== true || !this.flashes;
    let flares: Flare[] = [];
    if (play && floor >= 0) {
      const blasts = flaresOf(play.effects, play.now, calm, sky.dark);
      const fires = firelight(play.town.flames, play.now, calm, sky.dark, camera);
      const seas = oilLight(play.town.spills, play.now, calm, sky.dark, camera);
      flares = [...blasts, ...fires, ...seas].filter(onScreen).slice(0, MOST_FLARES);
    }
    const begin = (p: Program): Program => {
      // biome-ignore lint/correctness/useHookAtTopLevel: a WebGL call, not a React hook
      gl.useProgram(p.handle);
      gl.uniform3f(p.at("uEye"), camera.x, camera.y, eye);
      gl.uniform2f(p.at("uZoom"), eye / halfW, eye / halfH);
      gl.uniform1i(p.at("uLand"), 2);
      gl.uniform4f(p.at("uLandBox"), terrain.x, terrain.y, terrain.cell, terrain.wide > 0 ? 1 : 0);
      gl.uniform1f(p.at("uGround"), ground);
      gl.uniform1f(p.at("uTall"), share("building-height"));
      gl.uniform3f(p.at("uTint"), tint[0] * bright, tint[1] * bright, tint[2] * bright);
      gl.uniform1f(p.at("uDark"), dark);
      gl.uniform1f(p.at("uMpp"), mpp);
      gl.uniform1f(p.at("uZones"), zones);
      sky.tell(gl, p, this.width, this.height);
      gl.uniform1i(p.at("uFlares"), flares.length);
      flares.forEach((f, i) => {
        const z = heightAt(terrain, f.x, f.y) + f.z - ground;
        gl.uniform4f(p.at(`uFlareAt[${i}]`), f.x - camera.x, f.y - camera.y, z, f.reach);
        gl.uniform3f(p.at(`uFlareHue[${i}]`), ...f.hue);
      });
      // The street gets darker while you are in a shop, and the building over your head is gone.
      gl.uniform1f(p.at("uDim"), dim);
      const { shop } = this;
      const garage = this.parking?.garage;
      const gone = shop ? this.gone : 1;
      if (shop || garage) {
        const h = (shop?.unit.house ?? garage?.house) as House;
        gl.uniform4f(p.at("uHole"), h.x, h.y, h.ux, h.uy);
        gl.uniform3f(p.at("uHoleSize"), h.width / 2, h.depth / 2, gone);
      } else gl.uniform3f(p.at("uHoleSize"), 0, 0, 0);
      // What hangs over who plays: from this close by it turns see-through.
      if (seer) gl.uniform4f(p.at("uSeer"), seer.x, seer.y, seer.z, seer.reach);
      else gl.uniform4f(p.at("uSeer"), 0, 0, 0, 0);
      gl.uniform1f(p.at("uVeiled"), veiled ? 1 : 0);
      return p;
    };
    const seer = own >= 0 ? this.under() : null;
    let veiled = false;
    const near = (b: Bounds) =>
      b.x1 > view.x0 && b.x0 < view.x1 && b.y1 > view.y0 && b.y0 < view.y1;
    const visible = (b: Bounds) => faint > 0 && near(b);
    const triangles = (mesh: Mesh, first = 0, count = mesh.count) => {
      if (count === 0) return;
      gl.bindVertexArray(mesh.array);
      gl.drawArrays(gl.TRIANGLES, first, count);
      this.stats.calls++;
      this.stats.triangles += count / 3;
    };
    const copies = (mesh: Mesh, points: number, count = mesh.count) => {
      if (count === 0) return;
      gl.bindVertexArray(mesh.array);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, points, count);
      this.stats.calls++;
      this.stats.triangles += (points / 3) * count;
    };
    const layer = (list: Layer[]) => {
      for (const { mesh, bounds, runs } of list) {
        if (!visible(bounds)) continue;
        if (!runs) {
          triangles(mesh);
          continue;
        }
        // Runs that follow each other go in one call.
        let [from, to] = [0, 0];
        for (const r of runs) {
          if (!near(r.bounds)) continue;
          if (r.first !== to) {
            triangles(mesh, from, to - from);
            from = r.first;
          }
          to = r.first + r.count;
        }
        triangles(mesh, from, to - from);
      }
    };

    gl.viewport(0, 0, this.width, this.height);
    gl.depthMask(true);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, this.landSheet);
    // Flat things lie on top of each other in this order, without depth.
    gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    const water = floor >= 0 ? (play?.town.sea ?? null) : null;
    this.waves.tell(begin(this.programs.ground), water, view, camera.height);
    this.fillSea(view);
    triangles(this.sea);
    // What a bridge has in the water lies under the land, so it never comes over a street.
    if (this.bridges && faint > 0) layer([this.bridges.banks]);
    layer(this.coasts);
    layer(this.bays);
    // What is below the deck of a pier: under everything that lies higher, or you see one pier through another one.
    layer(this.piers);
    layer(this.hills);
    layer(this.blocks);
    layer(this.lots);
    layer(this.paths);
    // Too far away for small things: fences, and the containers in the harbour, are painted on the ground.
    const far = !on("show-things") || camera.height > numberOf(look, "detail-distance");
    // A fence is 0.3 m wide: with fewer than one pixel per two metres it only costs time.
    if (mpp < 2) {
      layer(this.marks);
      if (far) layer(this.fences);
    }
    const lines = begin(this.programs.field);
    gl.uniform1f(lines.at("uFar"), far && on("show-things") ? 1 : 0);
    for (const f of this.fields) if (visible(f.bounds)) copies(f.mesh, this.square.count);
    if (on("show-markings")) {
      begin(this.programs.road);
      if (this.bridges) layer([this.bridges.coastRoads]);
      layer(this.roads);
      layer(this.tracks);
    }
    if (this.trails.length > 0) {
      begin(this.programs.ground);
      layer(this.trails);
    }
    const planks = play && floor >= 0 && camera.height < RIDES ? play.town.ground.torn : null;
    const holes = planks ? holesIn(planks, view) : [];
    if (play && planks && holes.length > 0) {
      const { ground: under } = play.town;
      const { data, water: open } = holeMesh(this.wakePack, holes, planks, (x, y) =>
        under.isRiver(x, y),
      );
      this.refill(this.torn, data, 12);
      begin(this.programs.ground);
      triangles(this.torn, 0, open);
      // On top of that the shallow water along the coast, only where the holes are: their depth says where that is.
      gl.enable(gl.DEPTH_TEST);
      gl.clearDepth(0);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.POLYGON_OFFSET_FILL);
      gl.polygonOffset(0, 64);
      gl.depthFunc(gl.ALWAYS);
      gl.colorMask(false, false, false, false);
      triangles(this.torn, 0, open);
      gl.colorMask(true, true, true, true);
      gl.disable(gl.POLYGON_OFFSET_FILL);
      gl.depthMask(false);
      gl.depthFunc(gl.LESS);
      layer(this.coasts);
      gl.depthMask(true);
      gl.clearDepth(1);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.disable(gl.DEPTH_TEST);
      triangles(this.torn, open, this.torn.count - open);
    }
    if (water && water.crests.length > 1 && camera.height < RIDES && play) {
      // A bridge hides what goes on below it, and a wake that runs up a beach is gone.
      const { ground: under } = play.town;
      const decks = this.flow?.decks;
      const bridged = (decks?.near(camera.x, camera.y, camera.height * 1.2).length ?? 0) > 0;
      const wet = (x: number, y: number) =>
        under.wet(x, y) && !(bridged && decks?.over(x, y) !== null);
      this.refill(this.washes, wakesOf(this.wakePack, water, view, wet), 12);
      begin(this.programs.ground);
      triangles(this.washes);
    }
    if (this.bridges && faint > 0) {
      begin(this.programs.ground);
      layer([this.bridges.decks]);
      if (on("show-markings")) {
        begin(this.programs.road);
        layer([this.bridges.lines]);
      }
    }

    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LESS);
    const grow = (born: number) => {
      const t = Math.min(1, Math.max(0, (now - born) / RISE));
      return 1 - (1 - t) * (1 - t) * (1 - t);
    };
    const buildings = on("show-buildings") ? this.buildings.filter((b) => visible(b.bounds)) : [];
    const things = on("show-things") && faint > 0 ? this.visibleThings(view, now) : [];
    const solids: Layer[] = things.map((t) => ({ mesh: t.solids, bounds: t.bounds }));
    const shows = (l: Layer) => visible(l.bounds);
    const stand = (list: readonly Layer[]) => {
      for (const l of list) if (visible(l.bounds)) solids.push(l);
    };
    const moves = (mesh: Mesh) => solids.push({ mesh, bounds: EVERYWHERE });
    if (on("show-things") && camera.height < BIG_THINGS) stand(this.bigs);
    if (on("show-buildings") && faint > 0) {
      if (this.bridges) stand(this.bridges.solids);
      if (camera.height < BIG_THINGS) {
        stand(this.crossings);
        // From below the street the railway above it is only in the way.
        stand(this.viaducts.filter((v) => isSeen(v.floor, Math.max(0, floor))));
      }
    }
    if (on("show-things") && camera.height < STOPS) {
      stand(this.stops.filter((s) => isSeen(s.floor, Math.max(0, floor))));
    }
    const ride = (wanted: (own: number) => boolean): Mesh => {
      const data = this.rides.at(this.moment, view, wanted);
      this.riding.count = data.byteLength / SOLID_BYTES;
      gl.bindBuffer(gl.ARRAY_BUFFER, this.riding.buffer);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
      return this.riding;
    };
    if (on("show-things") && camera.height < BIG_THINGS && this.flow) {
      const { works } = this.flow;
      const moving = this.moving.out;
      moving.clear();
      const gone = this.play?.taken ?? null;
      const { wind, swell = wind } = sky.weather;
      works.vane = Math.atan2(swell[1], swell[0]);
      drawWorks(this.moving, works, this.moment, sky.hour, view, camera.height, gone);
      if (this.city) {
        drawPoles(this.moving, this.city, view, camera.height, this.moment, gone);
        const { bodies, people } = this.flow;
        const who = [bodies, people.walkers, this.others, this.play ? [this.play.hero] : []].flat();
        drawBars(this.moving, this.city, view, camera.height, performance.now() / 1000, who);
      }
      if (camera.height < HERDS && this.city) {
        const area = [view.x0 - 4, view.y0 - 4, view.x1 + 4, view.y1 + 4] as const;
        const hero = this.play && !this.play.inside ? this.play.hero : null;
        for (const a of animalsAt(this.city, this.moment, area, hero)) drawAnimal(this.moving, a);
      }
      if (this.city) {
        // In the air it is drawn further out than it is, so look a bit beyond the edge.
        const more = 60 + camera.height * 0.2;
        const [x0, y0] = [view.x0 - more, view.y0 - more];
        for (const p of planesAt(this.city, this.moment, [
          x0,
          y0,
          view.x1 + more,
          view.y1 + more,
        ])) {
          drawPlane(this.moving, p, this.moment, this.terrain);
        }
      }
      this.refill(this.movers, moving.done(), SOLID_BYTES);
      moves(this.movers);
    }
    const riding = on("show-cars") && camera.height < RIDES;
    const lively = this.enliven(view, floor);
    if (riding && floor >= 0) {
      moves(ride((own) => isSeen(own, floor)));
      this.refill(this.diving, this.rides.below(), SOLID_BYTES);
    }
    if (lively) moves(this.living);
    // A shadow multiplies what is there. Two times, because the shader can only make things darker.
    if (on("show-shadows")) gl.blendFunc(gl.DST_COLOR, gl.SRC_COLOR);
    if (on("show-shadows")) {
      // All shadows lie at one height, so where two overlap it does not get darker.
      for (const program of [this.programs.shadow, this.programs.solidShadow]) {
        const p = begin(program);
        sky.shade(gl, p);
        if (program === this.programs.solidShadow) {
          for (const { mesh } of solids) copies(mesh, this.box.count);
          if (lively) copies(this.tipped.living, this.wholeBox.count);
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
      sky.shade(gl, p);
      if (on("show-shadows")) for (const t of things) copies(t.shades, this.square.count);
    }
    // Shadows lie at street level. Left in the depth they would hide what stands lower: in a storm
    // channel, or in a quarry.
    gl.clear(gl.DEPTH_BUFFER_BIT);
    const rails = floor >= 0 && camera.height < BIG_THINGS ? this.sunk.filter(shows) : [];
    if (rails.length > 0) {
      // First what lies in the cutting, below everything on the street. A road over it is only a painting, so it says
      // here where nothing of that is seen.
      gl.disable(gl.BLEND);
      const p = begin(this.programs.solid);
      gl.uniform4f(p.at("uSeer"), 0, 0, 0, 0);
      gl.colorMask(false, false, false, false);
      for (const { mesh } of this.lids.filter(shows)) copies(mesh, this.box.count);
      gl.colorMask(true, true, true, true);
      if (seer) gl.uniform4f(p.at("uSeer"), seer.x, seer.y, seer.z, seer.reach);
      for (const { mesh } of rails) copies(mesh, this.box.count);
      if (riding) {
        gl.uniform1f(p.at("uCover"), 0);
        copies(this.diving, this.box.count);
      }
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.BLEND);
    }
    if (things.length > 0) {
      const p = begin(this.programs.sprite);
      gl.uniform1i(p.at("uSheet"), 0);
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
    /** Holes in the fronts of houses. */
    const bites = (p: Program) => {
      gl.uniform1i(p.at("uBiteCount"), this.bites.length);
      this.bites.forEach((b, i) => {
        gl.uniform4f(p.at(`uBites[${i}]`), b.x, b.y, Math.cos(b.dir), Math.sin(b.dir));
        const high = b.high * share("building-height") + (b.through ? 1 : 0);
        gl.uniform3f(p.at(`uBiteSize[${i}]`), b.long / 2, b.wide / 2, high);
      });
    };
    if (buildings.length > 0) {
      const p = begin(this.programs.building);
      bites(p);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, this.looks);
      gl.uniform1i(p.at("uLooks"), 1);
      gl.uniform1f(p.at("uLit"), share("lit-windows") * sky.light.windows);
      for (const b of buildings) {
        gl.uniform1f(p.at("uGrow"), grow(b.born));
        copies(b.mesh, this.box.count);
      }
    }
    if (solids.length > 0) {
      const p = begin(this.programs.solid);
      for (const { mesh } of solids) {
        // No snow stays on what drives and walks.
        const lives = mesh === this.living || mesh === this.riding;
        if (lives) {
          gl.uniform1f(p.at("uCover"), 0);
          gl.uniform4f(p.at("uSeer"), 0, 0, 0, 0);
        }
        copies(mesh, this.box.count);
        if (!lives) continue;
        gl.uniform1f(p.at("uCover"), 1);
        if (seer) gl.uniform4f(p.at("uSeer"), seer.x, seer.y, seer.z, seer.reach);
      }
    }
    const words = () => {
      if (things.length === 0) return;
      const p = begin(this.programs.sign);
      gl.activeTexture(gl.TEXTURE3);
      gl.bindTexture(gl.TEXTURE_2D, this.signs);
      gl.uniform1i(p.at("uSigns"), 3);
      gl.uniform1f(p.at("uClock"), this.moment % 3600);
      for (const t of things) copies(t.signs, this.square.count);
    };
    if (lively) {
      const p = begin(this.programs.solid);
      gl.uniform1f(p.at("uCover"), 0);
      gl.uniform4f(p.at("uSeer"), 0, 0, 0, 0);
      copies(this.low, this.box.count);
      copies(this.tipped.low, this.wholeBox.count);
      copies(this.tipped.living, this.wholeBox.count);
      if (this.ghost.count > 0) {
        // Below a bridge: through its deck, first only the depth so its boxes do not show each other.
        gl.colorMask(false, false, false, false);
        copies(this.ghost, this.box.count);
        gl.colorMask(true, true, true, true);
        gl.enable(gl.BLEND);
        gl.blendColor(0, 0, 0, 0.55);
        gl.blendFunc(gl.CONSTANT_ALPHA, gl.ONE_MINUS_CONSTANT_ALPHA);
        gl.depthFunc(gl.LEQUAL);
        copies(this.ghost, this.box.count);
        gl.depthFunc(gl.LESS);
        gl.disable(gl.BLEND);
      }
    }
    words();
    if (seer) {
      // A second round for what they look through, over everything else.
      veiled = true;
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      const by = 30;
      const over = ({ bounds: b }: { bounds: Bounds }) =>
        b.x1 > seer.x - by && b.x0 < seer.x + by && b.y1 > seer.y - by && b.y0 < seer.y + by;
      const close = buildings.filter(over);
      if (close.length > 0) {
        const p = begin(this.programs.building);
        bites(p);
        gl.uniform1i(p.at("uLooks"), 1);
        gl.uniform1f(p.at("uLit"), share("lit-windows") * sky.light.windows);
        gl.uniform1f(p.at("uGrow"), 1);
        for (const b of close) copies(b.mesh, this.box.count);
      }
      begin(this.programs.solid);
      for (const { mesh } of solids.filter(over)) {
        if (mesh !== this.living && mesh !== this.riding) copies(mesh, this.box.count);
      }
      words();
      if (things.length > 0) {
        const p = begin(this.programs.sprite);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, this.sheet);
        gl.uniform1i(p.at("uSheet"), 0);
        gl.uniform1f(p.at("uGrow"), 1);
        for (const t of things.filter(over)) copies(t.sprites, this.square.count);
      }
      gl.disable(gl.BLEND);
      veiled = false;
    }
    const { shop } = this;
    const glow = share("lamp-glow") * dim * seen;
    if (glow > 0.01 && floor >= 0 && (things.length > 0 || lively)) {
      gl.enable(gl.BLEND);
      gl.depthMask(false);
      const p = begin(this.programs.glow);
      // On a wet street and in fog you see more of every lamp.
      const { wet, fog } = sky.weather;
      // First the light on what lies there, so the street keeps its own colours. Then the haze over it.
      for (const lifts of [1, 0]) {
        gl.blendFunc(lifts ? gl.DST_COLOR : gl.ONE, gl.ONE);
        gl.uniform1f(p.at("uLift"), lifts);
        const damp = lifts ? 1 : 1 + 0.25 * wet + 0.5 * fog;
        gl.uniform1f(p.at("uGlow"), glow * (0.55 + 0.45 * dark) * damp);
        gl.uniform1f(p.at("uLamps"), dark);
        if (dark > 0.34) {
          for (const t of things) copies(t.glows, this.square.count);
          for (const s of this.stopGlows) if (visible(s.bounds)) copies(s.mesh, this.square.count);
        }
        if (lively) {
          // Headlights and fire know themselves how bright they are.
          gl.uniform1f(p.at("uGlow"), glow);
          gl.uniform1f(p.at("uLamps"), 1);
          copies(this.beams, this.square.count);
        }
      }
      gl.depthMask(true);
    }
    if (lively && floor >= 0 && this.above.count > 0) {
      // The police helicopter hangs over the roofs, and no roof hides it.
      gl.disable(gl.BLEND);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      const p = begin(this.programs.solid);
      gl.uniform1f(p.at("uCover"), 0);
      gl.uniform4f(p.at("uSeer"), 0, 0, 0, 0);
      copies(this.above, this.box.count);
    }
    // From here on it is inside.
    flares = [];
    const room = shop && this.gone > 0 ? this.rooms.get(shop.unit.key)?.mesh : undefined;
    if (shop && room) {
      gl.disable(gl.BLEND);
      // Only their own building could stand over the shop, and that is gone. So the shop wins from all.
      if (this.gone >= 1) gl.clear(gl.DEPTH_BUFFER_BIT);
      // A safehouse lies below the street, so round it there is nothing to see. Not even while they come in.
      if (shop.unit.mall?.den) {
        gl.clearColor(0.03, 0.02, 0.05, 1);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      }
      // It has light of its own, and no weather.
      const p = begin(this.programs.solid);
      const lit = ({ unit }: Inside) => gl.uniform3f(p.at("uTint"), ...unit.kind.light);
      gl.uniform1f(p.at("uDark"), 0.7);
      gl.uniform1f(p.at("uSat"), 1);
      // On an escalator it gets dark between two floors.
      gl.uniform1f(p.at("uDim"), this.play?.between?.light ?? 1);
      gl.uniform1f(p.at("uCover"), 0);
      gl.uniform2f(p.at("uWall"), -0.22, -0.14);
      gl.uniform4f(p.at("uWet"), 0, 0, 0, 0);
      gl.uniform4f(p.at("uFog"), 0, 0, 1, 2);
      gl.uniform3f(p.at("uHoleSize"), 0, 0, 0);
      for (const s of this.beside) {
        const mesh = this.rooms.get(s.unit.key)?.mesh;
        if (!mesh) continue;
        lit(s);
        copies(mesh, this.box.count);
      }
      lit(shop);
      if (this.rest) copies(this.rest.mesh, this.box.count);
      copies(room, this.box.count);
      copies(this.inner, this.box.count);
      // A car in there leans and jumps as on the street.
      copies(this.tipped.inner, this.wholeBox.count);
    }
    if (this.parking && !room) {
      const { garage, floor, parts } = this.parking;
      gl.disable(gl.BLEND);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      const lit = (own: number) => {
        const p = begin(this.programs.solid);
        // On the roof the sky does the light. Below it hang lamps, day and night the same.
        if (own < garage.floors) {
          gl.uniform3f(p.at("uTint"), 0.82, 0.8, 0.78);
          gl.uniform1f(p.at("uDark"), 0.75);
          gl.uniform4f(p.at("uWet"), 0, 0, 0, 0);
          gl.uniform4f(p.at("uFog"), 0, 0, 1, 2);
          gl.uniform1f(p.at("uCover"), 0);
        }
        gl.uniform3f(p.at("uHoleSize"), 0, 0, 0);
        gl.uniform4f(p.at("uSeer"), 0, 0, 0, 0);
        return p;
      };
      for (const { mesh, on, seen } of parts) {
        if (seen <= 0) continue;
        gl.uniform1f(lit(on).at("uThin"), 1 - seen);
        copies(mesh, this.box.count);
      }
      const p = lit(floor);
      gl.uniform1f(p.at("uThin"), 0);
      gl.uniform1f(p.at("uCover"), 0);
      copies(this.inner, this.box.count);
      copies(this.tipped.inner, this.wholeBox.count);
    }
    const covered = this.parking && this.parking.floor < this.parking.garage.floors;
    const roof = shop && (this.beside.length > 0 ? roofOver(shop.unit.house) : shop.unit);
    const dry = roof && this.gone > 0 ? roof : covered ? roofOf(this.parking?.garage) : null;
    // No rain below the street, in the dark round a safehouse.
    const sunk = this.gone > 0 && shop?.unit.mall?.den;
    const drops = sunk
      ? 0
      : sky.fall(gl, this.programs.fall, this.drop, above, this.width, this.height, dry);
    if (drops > 0) {
      this.stats.calls++;
      this.stats.triangles += drops * 2;
    }
    /** One floor of the metro over all that, in the light of its own lamps. `much`: how far it is there. */
    const under = (floor: number, much: number) => {
      ground = eyes;
      gl.clear(gl.DEPTH_BUFFER_BIT);
      this.metro();
      const people = on("show-people") && camera.height < numberOf(look, "detail-distance");
      const melt = () => {
        if (much >= 1) return gl.disable(gl.BLEND);
        gl.enable(gl.BLEND);
        gl.blendColor(0, 0, 0, much);
        gl.blendFunc(gl.CONSTANT_ALPHA, gl.ONE_MINUS_CONSTANT_ALPHA);
      };
      // The floor you are on is lit. What lies deeper is darker, so one is never mistaken for the other.
      for (const lit of [true, false]) {
        const wanted = (own: number) => isSeen(own, floor) && (own === floor) === lit;
        const lamps = lit ? 1 : floor === -1 ? UNDER_HALLS : DEEPER;
        [tint, dark] = [[1.12 * lamps, 1.04 * lamps, lamps], lamps];
        begin(this.programs.solid);
        melt();
        for (const m of this.below) {
          if (wanted(m.floor) && near(m.bounds)) copies(m.mesh, this.box.count);
        }
        if (riding) copies(ride(wanted), this.box.count);
        if (this.play && this.alive && floor === own) {
          const { inner, low } = this.alive;
          gl.disable(gl.BLEND);
          if (lit) {
            this.alive.mess = this.play.mess;
            this.alive.dolls = this.play.town.dolls;
            drawBelow(this.alive, this.others, this.play, this.moment);
            this.refill(this.inner, inner.out.done(), SOLID_BYTES);
            this.refill(this.tipped.inner, inner.tips.done(), TILTED_BYTES);
            this.refill(this.low, low.out.done(), SOLID_BYTES);
          }
          // Those on a deeper floor are in the light of that floor.
          copies(lit ? this.inner : this.low, this.box.count);
          if (lit) copies(this.tipped.inner, this.wholeBox.count);
          melt();
        }
        // Whoever plays sees real people, and not these pictures of them.
        if (!people || this.play) continue;
        const p = begin(this.programs.sprite);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, this.sheet);
        gl.uniform1i(p.at("uSheet"), 0);
        gl.uniform1f(p.at("uGrow"), 1);
        for (const w of this.waiting) {
          if (wanted(w.floor) && near(w.bounds)) copies(w.mesh, this.square.count);
        }
      }
      gl.disable(gl.BLEND);
    };
    // Out of the metro it fades away, and from floor to floor the new one comes over the old one.
    if (from < 0) under(from, own < 0 ? 1 : 1 - part);
    if (own < 0) under(own, part);
    gl.bindVertexArray(null);
    this.lookAhead(begun);
  }

  /** A picture that was ready early works out a bit of what somebody needs when they come closer. */
  private lookAhead(begun: number) {
    const { flow } = this;
    if (!flow || this.ready === flow) return;
    // At least a little, or a slow phone would never get there.
    const until = Math.max(begun + this.spare, performance.now() + 1);
    while (performance.now() < until) {
      if (flow.ahead()) continue;
      this.ready = flow;
      return;
    }
  }
  /** The traffic with nothing left to work out ahead. */
  private ready: Flow | null = null;

  /** The floor of a station whoever plays is on, as the setting `show-level`. Null: they are not in one. */
  private level: string | null = null;
  /** The floor before this one, and since when they are on this one. */
  private storey = { now: Number.NaN, from: Number.NaN, since: 0 };
  /** How far the camera is above the ground, or below it, because of who plays. */
  private climb = 0;
  /** From one floor to the other in half a second. `part` goes from 0 to 1. */
  private changeFloor(floor: number): { from: number; part: number } {
    const { storey, moment } = this;
    // Only who walks sees it change. The lift of the page goes at once.
    if (!this.play || Number.isNaN(storey.now))
      this.storey = { now: floor, from: floor, since: -9 };
    else if (floor !== storey.now) this.storey = { now: floor, from: storey.now, since: moment };
    const part = Math.min(1, Math.max(0, (moment - this.storey.since) / FADE));
    const { now, from } = this.storey;
    return { from: part >= 1 ? now : from, part };
  }

  /** Somebody who walks and drives around. The camera stays with them. */
  play: World | null = null;
  /** What they want now, asked again in every step. */
  wish: () => Wish = () => ({ ...HANDS_OFF, run: false });
  private played = 0;

  /** Who makes the traffic of a city: in a room it comes in from somewhere else. Set it before the city. */
  trafficOf = (city: City, rides: Rides): Flow => new Flow(city, rides.street());
  /** The other players in a room. */
  others: readonly Other[] = [];
  /** Flashes of guns and explosions. Not for who told their device that they want less movement. */
  flashes = !(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false);

  /** Somebody walks around from here on: a new one in the middle of the screen, or one that is there already. */
  startPlay(own?: (flow: Flow, rides: Rides) => World | null): World | null {
    if (!this.flow) return null;
    const { x, y } = this.camera;
    const play = own
      ? own(this.flow, this.rides)
      : new World(this.flow, x, y, parkedIn, diceOf, this.rides);
    if (!play) return null;
    this.follow = null;
    this.play = play;
    this.camera.height = Math.min(this.camera.height, 45);
    this.played = this.moment;
    return this.play;
  }
  stopPlay() {
    this.play = null;
    this.park(null);
    this.climb = 0;
    this.peek(null);
    if (this.flow) [this.flow.others, this.flow.blazes] = [[], []];
    this.dropThings();
  }

  /** Where they stand, how high, and from how many metres what hangs there fades. */
  private under(): { x: number; y: number; z: number; reach: number } | null {
    const { play } = this;
    if (!play || play.inside) return null;
    const { run } = play.machines;
    if (run) {
      // Their own crane is in the way of everything below its hook.
      const at = play.focus();
      const arm = run.machine.what === "crane" ? 38 : 15;
      return { x: at.x, y: at.y, z: heightAt(this.terrain, at.x, at.y) + arm, reach: 15 };
    }
    const { x, y, car } = play.hero;
    const street = heightAt(this.terrain, x, y);
    const z = play.travels?.level?.high ?? street + play.hero.h;
    // Down at the trains the deck of a station is wide, and they want to see what comes.
    return { x, y, z, reach: car ? 2.5 : z < street - 2 ? 8 : 5 };
  }

  /** Who looks around in the fog, and where their headlights point. */
  private seer(): Seer | null {
    const { play } = this;
    if (!play) return null;
    const { x, y, car } = play.hero;
    if (!car) return { x, y, speed: 0, beam: null };
    return {
      x,
      y,
      speed: Math.hypot(car.vx, car.vy),
      beam: [Math.cos(car.dir), Math.sin(car.dir)],
    };
  }

  /** How much further or closer than usual somebody wants to look while they play. */
  private zoom = 1;
  private zoomed = -9;
  zoomBy(times: number) {
    this.zoom = Math.min(2.6, Math.max(0.5, this.zoom * times));
    this.zoomed = this.moment;
    // Whoever does it themselves does not wait for the camera to come up.
    this.wakes = Number.NEGATIVE_INFINITY;
  }
  /** How much of the screen lies under a panel, from its right side and from below: from 0 to 1. */
  covered = { right: 0, bottom: 0 };
  /** How much further away the camera hangs for who aims a gun, and when they did that last. */
  private aimed = { times: 1, at: Number.NEGATIVE_INFINITY };
  /** Whether they sat in something a moment ago. Another height belongs to that, so their own zoom ends there. */
  private drove = false;
  /** How often they woke up in a bed or a cell, and when that was the last time. */
  private woke = 0;
  private wakes = Number.NEGATIVE_INFINITY;
  /** From very close to somebody who wakes up, slowly to the usual `goal`. Null: they are awake for a while. */
  private wakingUp(goal: number, wide: number): number | null {
    const t = (this.moment - this.wakes - WAKES.waits) / WAKES.lasts;
    if (t >= 1) return null;
    const part = Math.max(0, t);
    const near = WAKES.near * Math.max(1, 1 / wide);
    // The same factor every moment, or it would shoot away in the beginning.
    return near * (goal / near) ** (part * part * (3 - 2 * part));
  }

  /** The moment of the last step in a picture of this moment. Whoever stands on a ferry is drawn there: see `clock` in `play/ships.ts`. */
  stepAt(moment: number): number {
    const from = Math.max(Math.min(this.played, moment), moment - 0.1);
    return from + Math.floor((moment - from) / STEP) * STEP;
  }
  /** Lets them move up to this moment, and keeps the camera on them. */
  private runPlay(play: World, wide: number) {
    play.grip = gripOf(this.sky.weather);
    play.town.sea.blows(this.sky.weather);
    play.time = this.moment;
    // In a room the clock can go back, when the owner's device goes on from a save.
    if (this.moment < this.played) this.played = this.moment;
    const passed = Math.min(0.1, this.moment - this.played);
    this.played = Math.max(this.played, this.moment - 0.1);
    while (this.played + STEP <= this.moment) {
      this.played += STEP;
      play.town.ships.clock = this.played;
      play.step(this.wish());
    }
    this.enter(play, passed);
    const { hero } = play;
    const at = play.focus();
    const { vx, vy } = at;
    // From a car they see far enough already.
    const drives = carOf(hero) !== null;
    // Whoever aims a gun sees a bit more, to every side. They stay in the middle: a picture that moves along to where they
    // aim swings with every move of the mouse (feedback 207).
    const watch = play.inside || drives ? null : play.fight.watch;
    // With a sniper rifle a lot more, or they would shoot at what is not on the screen.
    const wider = watch ? Math.min(0.3, watch.reach / 90) + Math.max(0, watch.reach - 34) / 40 : 0;
    if (watch) this.aimed = { times: 1 + wider, at: this.moment };
    if (drives !== this.drove) [this.drove, this.zoom] = [drives, 1];
    if (play.woke !== this.woke) {
      [this.woke, this.zoom] = [play.woke, 1];
      if (this.flashes) this.wakes = this.moment;
    }
    // For a moment after the last shot too, or every tap would pump the picture in and out.
    const aims = !drives && !play.inside && Math.abs(this.moment - this.aimed.at) < STAYS;
    const usual = (reachOf(play) * numberOf(this.look, "play-distance")) / 100;
    const short = usual * this.zoom * (aims ? this.aimed.times : 1);
    const goal = short * Math.max(1, 1 / wide);
    const { camera } = this;
    // Out quickly, in slowly, so a short brake does not make the picture jump.
    // Who turns the wheel wants to see it at once.
    const quick = this.moment - this.zoomed < 0.6;
    const zoom = 1 - Math.exp(-passed / (quick ? 0.09 : goal > camera.height ? 0.5 : 1.2));
    camera.height = this.wakingUp(goal, wide) ?? camera.height + (goal - camera.height) * zoom;
    const speed = Math.hypot(vx, vy);
    // In a shop the camera hangs right above you, so no wall leans over the floor.
    // In a fast car you see mostly what comes.
    const [most, more] = drives ? [0.38, 0.75] : [0.12, 0.3];
    const ahead = Math.min(short * most, speed * more);
    const look = play.inside ? 0 : ahead / Math.max(0.1, speed);
    // To another shop or stop the camera jumps along, instead of flying over the whole city.
    const jumped = Math.hypot(at.x - camera.x, at.y - camera.y) > 120;
    const pull = jumped ? 1 : 1 - Math.exp(-passed * 6);
    // They stay in the middle of what is left to see.
    const { right, bottom } = this.covered;
    const [besides, below] = [(right / 2) * camera.height * wide, (bottom / 2) * camera.height];
    camera.x += (at.x + vx * look + besides - camera.x) * pull;
    camera.y += (at.y + vy * look + below - camera.y) * pull;
    const { level } = play.travels ?? {};
    // Down into a storm drain it goes along, but not up with a jump: then you see the car come closer.
    const low = Math.min(0, hero.h);
    const high = level ? level.high - heightAt(this.terrain, camera.x, camera.y) : low;
    this.climb += (high - this.climb) * pull;
  }

  /** How high the floor of a shop lies: that of its door. */
  private levelOf({ unit: u, room }: Inside): number {
    return heightAt(this.terrain, u.x + room.door * u.ux, u.y + room.door * u.uy);
  }

  /** Shows one shop from the inside without anybody playing, or closes it again with `null`. */
  peek(unit: Unit | null) {
    if (!unit) {
      this.peeked = null;
      this.leaveShop();
      return;
    }
    const inside = new Inside(unit, roomOf(unit));
    this.peeked = { inside, hole: null, shops: new Map([[unit.key, inside]]) };
  }
  private peeked: Pick<World, "inside" | "hole" | "shops"> | null = null;
  private peekedAt = 0;
  private leaveShop() {
    this.shop = null;
    [this.gone, this.within] = [0, 0];
    for (const { mesh } of this.rooms.values()) dropMesh(this.gl, mesh);
    this.rooms.clear();
    this.surround();
  }
  /** Has the dark blocks round the shop they are in ready, without the shops next door that they look into. */
  private surround() {
    const { shop, beside } = this;
    const of = shop ? [shop, ...beside].map((s) => s.unit.key).join(" ") : null;
    if (of === (this.rest?.of ?? null)) return;
    if (this.rest) dropMesh(this.gl, this.rest.mesh);
    this.rest = null;
    if (!shop || of === null) return;
    const { house } = shop.unit;
    const design = this.city?.islands[house.island]?.buildingKind[house.index] ?? 0;
    const data = restSolids(shop, beside, design, this.levelOf(shop)).out.done();
    this.rest = { of, mesh: makeMesh(this.gl, data, SOLID_FIELDS, this.box) };
  }

  /**
   * What to show of a car park building they are in: the floor they are on with its ramp, and on that ramp
   * the next floor, more of it the higher they are. Every part is a mesh, made again when a car leaves.
   */
  private parking: {
    garage: Garage;
    floor: number;
    parts: { mesh: Mesh; on: number; seen: number }[];
  } | null = null;
  private readonly parkParts = new Map<string, Mesh>();
  /** How much there is of the ramp over a floor they just came onto, and which floor that is. */
  private ramp = { floor: -1, seen: 1, since: 0 };
  private park(play: World | null) {
    const garage = play?.garage ?? null;
    const { alive } = this;
    if (!play || !garage || !alive) {
      for (const mesh of this.parkParts.values()) dropMesh(this.gl, mesh);
      this.parkParts.clear();
      this.parking = null;
      if (alive) alive.garage = null;
      return;
    }
    const { x, y, h, z } = play.hero;
    const floor = shownFloor(garage, x, y, h + z);
    const next = floor < garage.floors ? nextFloor(garage, x, y, h + z) : 0;
    const left = garage.bays.reduce((n, b) => n + (play.taken.has(b.key) ? 1 : 0), 0);
    const land = heightAt(this.terrain, garage.house.x, garage.house.y);
    // Who comes up onto a floor stood below its ramp a moment ago: that comes in bit by bit too.
    if (this.ramp.floor !== floor) {
      const up =
        this.parking?.garage === garage && floor > this.ramp.floor && floor < garage.floors;
      this.ramp = { floor, seen: up ? 0 : 1, since: this.moment };
    }
    if (this.ramp.seen < 1) this.ramp.seen = Math.min(1, (this.moment - this.ramp.since) / 0.45);
    const used = new Set<string>();
    const part = (key: string, on: number, seen: number, make: () => Solids) => {
      used.add(key);
      let mesh = this.parkParts.get(key);
      if (!mesh) {
        mesh = makeMesh(this.gl, make().out.done(), SOLID_FIELDS, this.box);
        this.parkParts.set(key, mesh);
      }
      return { mesh, on, seen };
    };
    const { parked } = this.detail;
    const own = `${garage.key}:${left}:${parked}`;
    const level = (n: number, seen: number) =>
      part(`${own}:${n}`, n, seen, () => garageSolids(garage, n, land, play.taken, parked));
    const parts = [
      level(floor, 1),
      part(`${garage.key}:ramp:${floor}`, floor, this.ramp.seen, () =>
        rampSolids(garage, floor, land),
      ),
    ];
    if (next > 0) parts.push(level(floor + 1, next));
    this.parking = { garage, floor, parts };
    for (const [key, mesh] of this.parkParts) {
      if (used.has(key)) continue;
      dropMesh(this.gl, mesh);
      this.parkParts.delete(key);
    }
    alive.garage = garage;
    alive.level = land;
    const top = floor === garage.floors;
    const low = (top ? floor - 1 : floor) * garage.storey;
    // Halfway up you see who is on the next floor.
    const high = low + garage.storey * (next > 0.5 ? 2 : 1) - 0.1;
    alive.storey = { low, high: top ? Infinity : high };
  }

  /** Takes the building over their head away, and has the shops close by ready before they walk in. */
  private enter(play: Pick<World, "inside" | "hole" | "shops">, passed: number) {
    // One that somebody drove into is open for whoever stands before it too (feedback 187).
    const here = play.inside ?? play.hole;
    if (here && this.shop !== here) {
      // From floor to floor in a mall the roof stays off.
      if (this.shop?.unit.house !== here.unit.house) this.gone = 0;
      this.shop = here;
    }
    this.gone = Math.min(1, Math.max(0, this.gone + (here ? passed : -passed) / 0.25));
    this.within = Math.min(1, Math.max(0, this.within + (play.inside ? passed : -passed) / 0.25));
    if (this.gone === 0 && !here) this.shop = null;
    this.beside = this.shop ? nextDoor(this.shop, play.shops.values()) : [];
    this.surround();
    for (const [key, { mesh }] of this.rooms) {
      if (play.shops.has(key)) continue;
      dropMesh(this.gl, mesh);
      this.rooms.delete(key);
    }
    for (const shop of here ? [here, ...play.shops.values()] : play.shops.values()) {
      // One in every picture, and the one they stand in before all others. Where something broke it is made again, but not
      // ten times a second.
      const { key } = shop.unit;
      const old = this.rooms.get(key);
      const broken = shop.broken.length + shop.scorched.length;
      if (old && (old.broken === broken || this.moment - old.since < old.waits)) continue;
      const began = performance.now();
      const data = roomSolids(shop, this.levelOf(shop)).out.done();
      if (old) dropMesh(this.gl, old.mesh);
      const mesh = makeMesh(this.gl, data, SOLID_FIELDS, this.box);
      const waits = Math.max(AGAIN, ((performance.now() - began) / 1000) * SPARES);
      this.rooms.set(key, { mesh, broken, since: this.moment, waits });
      break;
    }
  }
  /** The shops next door that you look into from `shop`: the wall between them is gone. */
  private beside: readonly Inside[] = [];
  private bites: Bite[] = [];
  /** How much they are in a shop themselves, from 0 to 1: then the street gets darker. */
  private within = 0;

  /** Lets the streets live up to this moment, and hands them to the graphics card. */
  private enliven(view: Bounds, floor: number): boolean {
    const { flow, alive, camera, look } = this;
    if (!flow || !alive || camera.height > RIDES) return false;
    if (floor < 0) {
      // Nobody sees the street from the metro. But officers come down from there, so it has to go on.
      if (this.play?.hall) flow.advance(this.moment, view);
      return false;
    }
    const [cars, people] = [look["show-cars"] === true, look["show-people"] === true];
    if (!cars && !people && !this.play && !this.peeked) return false;
    const start = performance.now();
    this.until = start + this.spare;
    const { hour } = this.sky;
    const day = hour < 5 ? 0.35 : hour < 7 ? 0.7 : hour < 21 ? 1 : 0.65;
    flow.cars = cars ? numberOf(look, "traffic") * day : 0;
    // Nobody can see a person from high up.
    flow.walkers = people && camera.height < 520 ? numberOf(look, "walkers") : 0;
    flow.hour = hour;
    flow.people.wet = this.sky.weather.rain;
    alive.dark = this.sky.dark;
    setBreeze(this.sky.weather.swell ?? this.sky.weather.wind);
    alive.calm = look.lightning !== true || !this.flashes;
    alive.gone = this.play?.taken ?? null;
    alive.dolls = this.play?.town.dolls ?? null;
    alive.strays = this.play?.town.strays ?? null;
    alive.mess = this.play?.mess ?? null;
    alive.shop = this.play?.inside ?? this.play?.hole ?? null;
    alive.hall = this.play?.hall ?? null;
    alive.sea = this.play?.town.sea ?? null;
    flow.advance(this.moment, view);
    this.park(this.play);
    // At the moment of the last step, as whoever stands on it.
    alive.sails = this.play?.town.ships.clock ?? null;
    alive.fill(flow, this.moment, view, camera.height, people);
    if (this.play || this.peeked) {
      const { shop } = this;
      if (shop) {
        const seen = (x: number, y: number) =>
          x > view.x0 - 5 && x < view.x1 + 5 && y > view.y0 - 5 && y < view.y1 + 5;
        // Their own one last, because the floor there is the one that all the rest stands on.
        for (const s of [...this.beside, shop]) {
          alive.level = this.levelOf(s);
          if (this.gone <= 0) continue;
          drawInside(alive.inner, s, this.moment, seen, alive.mess, alive.dolls);
        }
        const { play } = this;
        if (this.gone > 0 && play && shop.unit.mall?.den) {
          const { garage } = play.town;
          if (garage) drawGarage(alive.inner, shop.unit, garage.places);
          drawHatch(alive.inner, shop.unit, play);
        }
      }
      for (const s of this.play?.shops.values() ?? []) {
        if (s !== shop && !s.open) drawHoles(alive.solids, s.unit, s.broken);
      }
      if (this.play) {
        const { x, y } = this.play.hero;
        for (const { unit, broken } of this.play.town.stands.openNear(x, y, FAR_HOLES)) {
          if (unit.key !== shop?.unit.key) drawHoles(alive.solids, unit, broken);
        }
      }
      this.bites = [];
      if (this.play) {
        const { taken, town } = this.play;
        const near = town.stands.bitesNear(camera.x, camera.y, FAR_HOLES).slice(0, MOST_BITES);
        for (const b of near) drawBite(alive.solids, b, taken);
        this.bites = near.map((b) => cutOf(b, taken));
      }
      if (this.play) {
        const passed = Math.min(0.1, Math.max(0, this.moment - this.sprayed));
        this.sprayed = this.moment;
        if (passed > 0) this.spray.draw(alive.solids, this.play.town, camera, passed);
        const { ground, rafts, spills } = this.play.town;
        const { torn } = ground;
        drawOil(alive, spills, view);
        drawOilFire(alive, spills, view, this.moment);
        if (torn) drawStumps(alive, torn, holesIn(torn, view), this.moment, rafts.floated);
        drawRafts(alive, rafts, view);
      }
      if (this.play) drawPlay(alive, this.others, this.play, this.moment);
      if (this.play) drawOthers(alive, this.others, this.play, this.moment);
      this.refill(this.inner, alive.inner.out.done(), SOLID_BYTES);
      this.refill(this.tipped.inner, alive.inner.tips.done(), TILTED_BYTES);
    }
    this.refill(this.tipped.low, alive.low.tips.done(), TILTED_BYTES);
    this.refill(this.tipped.living, alive.solids.tips.done(), TILTED_BYTES);
    // Down in a quarry or a storm drain there is life without a player too.
    this.refill(this.low, alive.low.out.done(), SOLID_BYTES);
    this.refill(this.ghost, alive.ghost.out.done(), SOLID_BYTES);
    this.refill(this.above, alive.above.out.done(), SOLID_BYTES);
    this.refill(this.living, alive.solids.out.done(), SOLID_BYTES);
    this.refill(this.beams, alive.glows.done(), GLOW_BYTES);
    this.stats.alive = flow.bodies.length + flow.people.walkers.length;
    this.stats.living = performance.now() - start;
    return true;
  }

  /** Builds the metro of the islands that have none yet. Only when someone looks at it. */
  private metro() {
    const { gl } = this;
    for (const t of this.transit.slice(this.dug)) {
      const bounds = { x0: -Infinity, y0: -Infinity, x1: Infinity, y1: Infinity };
      for (const { floor, data } of undergroundSolids(t)) {
        this.below.push({ mesh: makeMesh(gl, data, SOLID_FIELDS, this.box), bounds, floor });
      }
      for (const { floor, data } of waiting(t, this.terrain)) {
        this.waiting.push({ mesh: makeMesh(gl, data, SPRITE_FIELDS, this.square), bounds, floor });
      }
    }
    this.dug = this.transit.length;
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
      b.set([0, 255, 255, 0], i * 12 + 8);
    });
    this.gl.bindBuffer(this.gl.ARRAY_BUFFER, this.sea.buffer);
    this.gl.bufferSubData(this.gl.ARRAY_BUFFER, 0, data);
  }

  /** The patches of small things on the screen. New ones are worked out a few per frame. */
  private visibleThings(view: Bounds, now: number): Things[] {
    const { city, totals, camera } = this;
    // Not close enough to see any yet: those in the middle of the screen are made ahead.
    const early = camera.height > numberOf(this.look, "detail-distance");
    if (!city || !totals || (early && camera.height > SOON)) return [];
    const examples: Life[] = [];
    if (this.look["show-cars"] === true) examples.push("cars");
    const { parked, ahead } = this.detail;
    // The places for people stay empty: those that walk about are real.
    const made = `${examples.join()} ${parked}`;
    if (made !== this.examples) {
      this.examples = made;
      // One by one, so the street is never empty in between.
      for (const key of this.things.keys()) this.stale.add(key);
      this.half = null;
    }
    // Where something was taken or broken, the patch is made again.
    for (const c of this.play?.changed.splice(0) ?? []) {
      for (const [key, p] of this.index) {
        if (c.x < p.x0 - 3 || c.x > p.x1 + 3 || c.y < p.y0 - 3 || c.y > p.y1 + 3) continue;
        if (this.things.has(key)) this.stale.add(key);
        if (this.half?.key === key) this.half = null;
      }
    }
    const wanted: { key: string; far: number; p: PatchEntry }[] = [];
    // A bit of room for glows and tree tops that reach past the edge.
    const at = (v: number, edge: number, way: number) =>
      early ? v + CLOSE * way : edge + ahead * way;
    const [x0, x1] = [at(camera.x, view.x0, -1), at(camera.x, view.x1, 1)];
    const [y0, y1] = [at(camera.y, view.y0, -1), at(camera.y, view.y1, 1)];
    for (const [key, p] of this.index) {
      if (p.x1 < x0 || p.x0 > x1 || p.y1 < y0 || p.y0 > y1) continue;
      const dx = (p.x0 + p.x1) / 2 - camera.x;
      const dy = (p.y0 + p.y1) / 2 - camera.y;
      wanted.push({ key, far: dx * dx + dy * dy, p });
    }
    wanted.sort((a, b) => a.far - b.far);
    // What nobody sees is made again when somebody comes back.
    const seen = new Set(wanted.map((w) => w.key));
    for (const key of this.stale) if (!seen.has(key)) this.dropThing(key);
    if (this.half && !seen.has(this.half.key)) this.half = null;
    // First the one that is half done, then where something broke, then what is closest.
    const rank = (key: string) => (this.half?.key === key ? 0 : this.stale.has(key) ? 1 : 2);
    const missing = wanted.filter(({ key }) => !this.things.has(key) || this.stale.has(key));
    missing.sort((a, b) => rank(a.key) - rank(b.key));
    const until = performance.now() + this.spare;
    for (const { key, p: at } of missing) {
      this.half ??= {
        key,
        work: layPatch(city, totals, this.index, key, examples, this.play?.taken, parked),
      };
      // At least one bite in every picture, so it always gets there.
      let step = this.half.work.next();
      while (!step.done && performance.now() < until) step = this.half.work.next();
      if (!step.done) break;
      this.half = null;
      const p = step.value;
      const again = this.things.has(key);
      this.dropThing(key);
      this.things.set(key, {
        sprites: makeMesh(this.gl, p.sprites, SPRITE_FIELDS, this.square),
        upTo: p.upTo,
        shades: makeMesh(this.gl, p.shades, SPRITE_FIELDS, this.square),
        glows: makeMesh(this.gl, p.glows, GLOW_FIELDS, this.square),
        solids: makeMesh(this.gl, p.solids, SOLID_FIELDS, this.box),
        signs: makeMesh(this.gl, p.signs, SIGN_FIELDS, this.square),
        bounds: { x0: at.x0 - 20, y0: at.y0 - 20, x1: at.x1 + 20, y1: at.y1 + 20 },
        used: 0,
        born: again ? Number.NEGATIVE_INFINITY : Number.POSITIVE_INFINITY,
      });
      if (performance.now() >= until) break;
    }
    const out: Things[] = [];
    for (const { key } of wanted) {
      const t = this.things.get(key);
      if (t) t.used = this.frame;
      if (early) continue;
      if (t) {
        // They grow from the moment somebody sees them, or from before that when they are made ahead.
        if (t.born === Number.POSITIVE_INFINITY) t.born = now;
        const { x0, x1, y0, y1 } = t.bounds;
        if (x0 < view.x1 && x1 > view.x0 && y0 < view.y1 && y1 > view.y0) out.push(t);
      } else this.stats.waiting++;
    }
    if (this.things.size > Math.max(KEEP_PATCHES, wanted.length * 2)) {
      for (const [key, t] of this.things) {
        if (t.used <= this.frame - 120) this.dropThing(key);
      }
    }
    return out;
  }

  /** Everything that is still rising stands at once. */
  settle() {
    for (const b of this.buildings) b.born = Number.NEGATIVE_INFINITY;
  }
}
