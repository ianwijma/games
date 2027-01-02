/**
 * What `CityView` knows, in small objects by what it is for. They only hold fields. What happens with those is in `view.ts` and in its
 * pieces, such as `viewbuild.ts`: functions that get the view first. The top of each says which of these it works on. What only counts for
 * one picture is not in here, but in the `Frame` of `frame.ts`.
 */
import { Assembly } from "../map/generate";
import type { Lands } from "../map/lands";
import type { Settings } from "../map/settings";
import type { Totals } from "../map/things";
import type { Bridge, City, Step, Terrain, Transit, Widths } from "../map/types";
import type { Bite } from "../play/bites";
import type { Wish } from "../play/wish";
import type { World } from "../play/world";
import type { Garage } from "../shops/garages";
import type { Inside } from "../shops/inside";
import type { Flow } from "../traffic/flow";
import type { CutLeaves } from "./cutleaves";
import type { Detail } from "./detail";
import {
  type Bounds,
  type Hills,
  type Mesh,
  Packer,
  type Program,
  type Run,
  type Shape,
} from "./gl";
import type { LandHelp, LandMade } from "./landhelp";
import type { Life as LifeSolids } from "./life";
import type { layPatch, PatchIndex } from "./meshes";
import type { Other } from "./other";
import type { DrawnRides } from "./rides";
import type { Solids } from "./solids";
import { Spray, type Waves } from "./water";
import type { Sky } from "./weather";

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

/**
 * A view as its pieces know it: all that they may take of it. Only `CityView` is one, and there stands what each of these is. A piece takes
 * this type and never that of `view.ts`, or all of them are in a circle. Does it need something that is not here, then that gets a line.
 */
export interface Viewed {
  readonly gl: WebGL2RenderingContext;
  readonly canvas: HTMLCanvasElement;
  readonly kit: Kit;
  readonly known: Known;
  readonly laid: Laid;
  readonly patches: Patches;
  readonly indoors: Indoors;
  readonly lens: Lens;
  readonly live: Live;
  readonly drawn: Drawn;
  readonly shores: Shores;
  readonly sky: Sky;
  readonly rides: DrawnRides;
  readonly moving: Solids;

  readonly camera: Camera;
  readonly look: Settings;
  readonly detail: Detail;
  readonly spare: number;
  readonly flashes: boolean;
  readonly covered: { right: number; bottom: number };

  readonly city: City | null;
  readonly bounds: Bounds;
  readonly transit: readonly Transit[];
  readonly flow: Flow | null;
  readonly play: World | null;
  readonly others: readonly Other[];
  readonly wish: () => Wish;

  readonly moment: number;
  /** The moment of the last step of whoever plays. */
  played: number;
  readonly stats: Stats;
  refill(mesh: Mesh, list: Packer, stride: number): void;
  /** How high the ground is, in the city and on every other land. */
  high(x: number, y: number): number;
}

export interface Layer {
  mesh: Mesh;
  bounds: Bounds;
  /** For one big mesh of flat things: its parts, to leave out what is off the screen. */
  runs?: Run[];
}
/** Something you only see when you look at its floor, or at one above it. See `map/floors.ts`. */
export interface Stacked extends Layer {
  floor: number;
}
export interface Patch extends Layer {
  born: number;
}
export interface Things {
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

/** A part of another land on the card, and the last picture that it was in. */
export interface DrawnPart {
  ground: Layer;
  solids: Layer;
  /** What grows there, and the shadows right below it: see `viewleaves.ts`. */
  leaves: Layer;
  shades: Layer;
  /** How sharp it is: 0 is the sharpest, and how all of it looks from far away is the least sharp, without an end. */
  readonly level: number;
  used: number;
  /** Takes out what somebody cut. Not given: nothing low grows in it. */
  readonly cut?: CutLeaves | undefined;
}
/** What there is of another land: all of it from far away, and the pieces of it that are close by, by their square. */
export interface DrawnLand {
  readonly hills: Hills;
  far: { rough: boolean; part: DrawnPart } | null;
  readonly pieces: Map<string, DrawnPart>;
  /** The last picture that any of it was in. */
  used: number;
}
/** The lands beside the city: see `viewlands.ts`. */
export class Shores {
  /** All there are in this world. Null: the city is not there yet. */
  world: Lands | null = null;
  /** Those on the card, by their name. */
  readonly lands = new Map<string, DrawnLand>();
  /** What of them is in this picture, in the order in which it lies over each other. */
  seen: DrawnPart[] = [];
  /** The hills of the one in this picture that is closest to the camera. Not given: there is none in it. */
  hills: Hills | undefined;
  /** Who works things out for this page. Null: it does that itself. */
  help: LandHelp | null = null;
  /** What was asked there and is not on the card yet, by the land and what of it. */
  readonly coming = new Map<string, Coming>();
  /** That one has to hear when nobody is close to any land any more. */
  isHelped = false;
  /** The name of the land whose plan it has since then, or makes as its first answer. */
  taught: string | null = null;
  /** Where the camera was in the last picture. */
  was = { x: 0, y: 0 };
}
/** Something of a land that a worker makes. */
export interface Coming {
  /** Null: it is not there yet. */
  made: LandMade | null;
  drop: () => void;
  /** The last picture that wanted it. */
  used: number;
}

/** What the graphics card has for every city the same. */
export class Kit {
  programs!: Record<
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
  box!: Shape;
  square!: Shape;
  /** One drop of rain or flake of snow. Its copies work out their own place. */
  drop!: Mesh;
  sheet!: WebGLTexture;
  /** For the leaves of a forest. Null: nobody looked at one yet, and a city needs none of it. See `viewleaves.ts`. */
  leaf: { program: Program; sheet: WebGLTexture } | null = null;
  looks!: WebGLTexture;
  landSheet!: WebGLTexture;
  wholeBox!: Shape;
  /** Words on awnings and roofs. */
  signs!: WebGLTexture;
}

/** The city, as far as it came in, and what follows from it. */
export class Known {
  terrain: Terrain = {
    x: 0,
    y: 0,
    cell: 1,
    wide: 0,
    high: 0,
    up: new Float32Array(0),
  };
  /** The bridges, for what drives over the water on its line. */
  spans: readonly Bridge[] = [];
  parts = new Assembly();
  /** The same parts as they came in, for `revive`. They share their lists with the city. */
  steps: Step[] = [];
  totals: Totals | null = null;
  index: PatchIndex = new Map();
  widths: Widths = [];
  pavement = 0;
}

/** All that stands and lies in this city, on the graphics card. */
export class Laid {
  /** Asphalt under the hills. */
  hills: Layer[] = [];
  coasts: Layer[] = [];
  /** Dunes and rough grass behind some of the beaches. */
  bays: Layer[] = [];
  blocks: Layer[] = [];
  lots: Layer[] = [];
  paths: Layer[] = [];
  /** The sides of piers and quays, and what stands below them. */
  piers: Layer[] = [];
  fences: Layer[] = [];
  /** Thin lines that are only paint. */
  marks: Layer[] = [];
  fields: Layer[] = [];
  roads: Layer[] = [];
  /** Dirt roads, over the avenues that they were. */
  trails: Layer[] = [];
  bridges:
    | (Record<"banks" | "decks" | "lines" | "coastRoads", Layer> & { solids: Layer[] })
    | null = null;
  /** What stands on the low bridges over rivers, per island. */
  crossings: Layer[] = [];
  /** Per island: tram tracks, the elevated railway, stops and stairs, and their light. */
  tracks: Layer[] = [];
  viaducts: Stacked[] = [];
  stops: Stacked[] = [];
  /** The railway in its cutting, and the roads over it that hide what is there. */
  sunk: Layer[] = [];
  lids: Layer[] = [];
  stopGlows: Layer[] = [];
  /** The metro under the ground and the people there, per floor. Empty until someone looks. */
  below: Stacked[] = [];
  waiting: Stacked[] = [];
  /** Of how many islands the metro is in those. */
  dug = 0;
  /** Cranes, ships and towers, per island. */
  bigs: Layer[] = [];
  buildings: Patch[] = [];
}

/** The small things on the street, patch by patch. Made when somebody comes near. */
export class Patches {
  things = new Map<string, Things>();
  /** Patches where something was taken or broken. The old one stays on the screen until the new one is there. */
  readonly stale = new Set<string>();
  /** The patch that was not ready in time for the last picture. */
  half: { key: string; work: ReturnType<typeof layPatch> } | null = null;
  /** Which examples the patches above were made with. */
  examples = "";
  frame = 0;
}

/** The shop or the car park somebody is in. */
export class Indoors {
  /** The shops close to who plays. */
  readonly rooms = new Map<string, { mesh: Mesh; broken: number; since: number; waits: number }>();
  /** The rest of the building round it, and for which shops. */
  rest: { of: string; mesh: Mesh } | null = null;
  /** The shop they are in or just left, and how far its building is gone, from 0 to 1. */
  shop: Inside | null = null;
  gone = 0;
  peeked: Pick<World, "inside" | "hole" | "shops"> | null = null;
  peekedAt = 0;
  /**
   * What to show of a car park building they are in: the floor they are on with its ramp, and on that ramp
   * the next floor, more of it the higher they are. Every part is a mesh, made again when a car leaves.
   */
  parking: {
    garage: Garage;
    floor: number;
    parts: { mesh: Mesh; on: number; seen: number }[];
  } | null = null;
  readonly parkParts = new Map<string, Mesh>();
  /** How much there is of the ramp over a floor they just came onto, and which floor that is. */
  ramp = { floor: -1, seen: 1, since: 0 };
  /** The shops next door that you look into from `shop`: the wall between them is gone. */
  beside: readonly Inside[] = [];
  /** How much they are in a shop themselves, from 0 to 1: then the street gets darker. */
  within = 0;
}

/** How the camera hangs over who plays, and how big the picture is. */
export class Lens {
  width = 0;
  height = 0;
  /**
   * How big the canvas is on the page, since the last picture. Whoever moves a name and then asks the browser
   * again has it lay out the whole page, for every name.
   */
  screen = { wide: 0, high: 0 };
  /** How big a pixel of the picture is now, in those of the page, and what it should be since when. */
  pixel = { now: 0, wish: 0, since: 0 };
  /** The floor of a station whoever plays is on, as the setting `show-level`. Null: they are not in one. */
  level: string | null = null;
  /** The floor before this one, and since when they are on this one. */
  storey = { now: Number.NaN, from: Number.NaN, since: 0 };
  /** How far the camera is above the ground, or below it, because of who plays. */
  climb = 0;
  /** How much further or closer than usual somebody wants to look while they play. */
  zoom = 1;
  zoomed = -9;
  /** How much further away the camera hangs for who aims a gun, and when they did that last. */
  aimed = { times: 1, at: Number.NEGATIVE_INFINITY };
  /** Whether they sat in something a moment ago. Another height belongs to that, so their own zoom ends there. */
  drove = false;
  /** How often they woke up in a bed or a cell, and when that was the last time. */
  woke = 0;
  wakes = Number.NEGATIVE_INFINITY;
}

/** What lives on the street. Filled again for every picture. */
export class Live {
  readonly spray = new Spray();
  sprayed = 0;
  alive: LifeSolids | null = null;
  /** Cars, people and traffic lights near the camera. */
  living!: Mesh;
  /** What is down in a storm drain, and what is below a bridge there. */
  low!: Mesh;
  ghost!: Mesh;
  /** Cars that lean, fly or lie on their roof: on the street, below it, and in a car park. */
  tipped!: { living: Mesh; low: Mesh; inner: Mesh };
  beams!: Mesh;
  /** Who and what moves in the shop, the car park or the station somebody is in. */
  inner!: Mesh;
  /** What hangs in the air: see `Life.above`. */
  above!: Mesh;
  /** The moment on which this picture has used its `spare` milliseconds. */
  until = 0;
  /** The traffic with nothing left to work out ahead. */
  ready: Flow | null = null;
  bites: Bite[] = [];
}

/** The water, and what moves by itself. Filled again for every picture too. */
export class Drawn {
  sea!: Mesh;
  /** What boats leave behind on it, and the waves of the weather. */
  washes!: Mesh;
  /** Holes in piers, and the planks beside them. */
  torn!: Mesh;
  readonly wakePack = new Packer();
  waves!: Waves;
  /** The trains in the cutting of the railway. */
  diving!: Mesh;
  /** What drives at this moment. Filled again in every frame. */
  riding!: Mesh;
  /** The arms and hooks of cranes, and diggers. */
  movers!: Mesh;
}
