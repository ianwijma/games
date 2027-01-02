/**
 * Draws a city on a canvas, from the whole map down to one street. It knows nothing about panels or
 * React, so the game can use it as it is: give it the steps of `generate` or a finished city, set the
 * camera, call `draw` every frame.
 */
import { HANDS_OFF, STEP } from "../drive/car";
import { parkedIn } from "../drive/parked";
import { finish } from "../map/bites";
import { floorOf, type Storeys, storeysAt } from "../map/floors";
import { Assembly, stepsOf } from "../map/generate";
import type { Timetable } from "../map/journey";
import { landsOf } from "../map/lands";
import { withQuays } from "../map/quays";
import { defaults, type Settings } from "../map/settings";
import { diceOf } from "../map/spotdice";
import { heightAt } from "../map/terrain";
import { measure } from "../map/things";
import type { City, Label, Place, Step, Transit } from "../map/types";
import { garageOnRight } from "../play/chops";
import type { Wish } from "../play/wish";
import { World } from "../play/world";
import { asksSide } from "../shops/den";
import { roomOf } from "../shops/floors";
import { Inside } from "../shops/inside";
import type { Unit } from "../shops/unit";
import { Flow } from "../traffic/flow";
import { readies } from "../traffic/ready";
import type { RideId, Rides } from "../traffic/rides";
import { type Detail, detailOf, USUAL_DETAIL } from "./detail";
import { RIDES } from "./enliven";
import { frameOf } from "./frame";
import { type Bounds, dropMesh, type Mesh, type Packer } from "./gl";
import { Life as LifeSolids } from "./life";
import type { Given } from "./lister";
import { patchesInBites } from "./meshes";
import type { Other } from "./other";
import { PASSES } from "./passes";
import { DrawnRides } from "./rides";
import { Solids } from "./solids";
import { build, layers, setUp } from "./viewbuild";
import { changeFloor, eyeOf, resize, runPlay } from "./viewcamera";
import { changeLands, dropLands } from "./viewlands";
import { roundCoasts } from "./viewlists";
import { dropThings } from "./viewpatches";
import { enter, leaveShop, park } from "./viewrooms";
import {
  type Camera,
  Drawn,
  Indoors,
  Kit,
  Known,
  Laid,
  Lens,
  Live,
  Patches,
  Shores,
  type Stats,
  type Viewed,
} from "./viewstate";
import { Sky } from "./weather";

const NO_STATS: Stats = { calls: 0, triangles: 0, things: 0, waiting: 0, alive: 0, living: 0 };

export class CityView implements Viewed {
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

  readonly gl: WebGL2RenderingContext;
  // What it knows, by what it is for: see `viewstate.ts`. Not private, because the pieces of the view in files of their own work on
  // it, through `Viewed`. Nobody else does.
  readonly kit = new Kit();
  readonly known = new Known();
  readonly laid = new Laid();
  readonly patches = new Patches();
  readonly indoors = new Indoors();
  readonly lens = new Lens();
  readonly live = new Live();
  readonly drawn = new Drawn();
  readonly shores = new Shores();
  /** The clock, the light and the weather. */
  readonly sky = new Sky();
  readonly rides = new DrawnRides();
  /** The tram, train or bus the camera stays with. */
  follow: RideId | null = null;
  /** When the last picture was made, for who taps on something that moves. */
  moment = 0;
  /** Cars, people and traffic lights near the camera. There once the city is complete. */
  flow: Flow | null = null;
  /** What moves by itself and does not live, for one picture: cranes, barriers, animals and planes. */
  readonly moving = new Solids((x, y) => this.high(x, y));
  /** The city, once it is complete. */
  city: City | null = null;
  /**
   * Milliseconds of one picture for what can also wait for the next: small things that come on the screen,
   * and cars far down the street. A phone draws 60 a second, so a whole one has 16. `Infinity` has all of it
   * there at once, for a photo.
   */
  spare = 4;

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
    for (const list of layers(this)) list.length = 0;
    for (const kept of [
      this.patches.things,
      this.patches.stale,
      this.indoors.rooms,
      this.indoors.parkParts,
      this.shores.lands,
    ])
      kept.clear();
    [this.laid.bridges, this.indoors.parking, this.laid.dug, this.patches.half, this.indoors.rest] =
      [null, null, 0, null, null];
    this.setUp();
    for (const step of this.known.steps) build(this, step);
    this.settle();
  }

  // --- On the graphics card: see `viewbuild.ts` ---

  /**
   * The constructor goes through this line on purpose. `cli/page.ts` makes a view while it loads, and this fills the sheet of small
   * pictures of `sprites.ts`: called straight from there, the guard of the structure is red.
   */
  setUp() {
    [this.ready, this.failed] = [false, null];
    return setUp(this);
  }
  private ready = false;
  /** Why this card never draws. Only `canDraw` says it, and not every picture again. */
  private failed: { why: unknown } | null = null;
  /** Whether the card has everything to draw with. Until then there is no picture, and the page goes on. */
  private isReady(): boolean {
    if (this.ready || this.failed) return this.ready;
    const all = Object.values(this.kit.programs);
    if (!all.every((p) => p.isReady())) return false;
    try {
      for (const p of all) p.check();
      this.ready = true;
    } catch (why) {
      this.failed = { why };
    }
    return this.ready;
  }
  /** Comes when it can draw. Fails when this card cannot make what it needs for that, and then there never is a picture. */
  async canDraw() {
    while (!this.isReady()) {
      if (this.failed) throw this.failed.why;
      await new Promise((next) => setTimeout(next, 30));
    }
  }

  /** Gives a mesh that changes every frame what it has to draw now, and from where that counts. */
  refill(mesh: Mesh, list: Packer, stride: number) {
    const { gl } = this;
    const data = list.done();
    mesh.count = data.byteLength / stride;
    mesh.from = list.from;
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.buffer);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
  }

  /** How high the ground is, in the city and on every other land. */
  high(x: number, y: number): number {
    const own = heightAt(this.known.terrain, x, y);
    return own === 0 ? (this.shores.world?.high(x, y) ?? 0) : own;
  }

  /** Forgets the city, and the lands beside it. */
  clear() {
    this.empties();
    dropLands(this);
    this.shores.world = null;
  }
  /** Forgets the city, for a new one. The lands stay until that one is there: most often they are the same ones then. */
  private empties() {
    const { gl } = this;
    for (const list of layers(this)) {
      for (const l of list) dropMesh(gl, l.mesh);
      list.length = 0;
    }
    for (const l of Object.values(this.laid.bridges ?? {}).flat()) dropMesh(gl, l.mesh);
    dropThings(this);
    this.laid.bridges = null;
    this.city = null;
    this.known.parts = new Assembly();
    this.known.steps = [];
    this.known.totals = null;
    this.known.index = new Map();
    this.labels = [];
    this.places = [];
    this.transit = [];
    this.laid.dug = 0;
    this.rides.clear();
    this.rides.live = null;
    this.stopPlay();
    [this.flow, this.live.ready] = [null, null];
    this.live.alive = null;
    this.follow = null;
  }

  /** Adds a part of the city as the map maker hands it out. `given`: what a worker made for it, or all of it is made here. */
  add(step: Step, given?: Given) {
    finish(this.adds(step, given));
  }
  /**
   * The same, a bit at a time: after the last part there is a lot to work out. Nobody sees a whole city before that is done. Whoever
   * stops halfway leaves the parts that were there, and the next city takes their place.
   */
  *adds(step: Step, given?: Given): Generator<void> {
    if (step.type === "coast") this.empties();
    const { parts } = this.known;
    const whole = parts.add(step);
    const city = whole && withQuays(whole, given?.harbours);
    const finds = city && (yield* this.finds(city));
    // There is another city meanwhile.
    if (this.known.parts !== parts) return;
    this.city = city;
    if (city) changeLands(this, landsOf(city));
    switch (step.type) {
      case "coast":
        [this.known.widths, this.known.pavement] = [step.widths, step.pavement];
        this.known.terrain = step.terrain;
        this.known.spans = step.bridges;
        this.bounds = roundCoasts(step.coasts);
        break;
      case "ground":
        for (const _ of this.rides.adds(
          ...([step.ground.transit, this.known.terrain, this.known.spans] as const),
        )) {
          yield;
          if (this.known.parts !== parts) return;
        }
        this.transit = [...this.transit, step.ground.transit];
        this.labels = [...this.labels, ...step.ground.labels];
        break;
      case "built":
        this.places = [...this.places, ...step.built.places];
        break;
      case "done":
        if (!city || !finds) return;
        // The page of the map maker draws safehouses without a town.
        asksSide(garageOnRight);
        Object.assign(this.known, finds);
        this.flow = this.trafficOf(city, this.rides);
        this.flow.enough = () => performance.now() > this.live.until;
        this.rides.live = this.flow;
        this.rides.sails = this.flow.ferries.sails;
        this.live.alive = new LifeSolids(city.terrain, (x, y) => this.high(x, y));
    }
    // Only now: `revive` builds all that is in here, and it can come between two bites.
    this.known.steps.push(step);
    build(this, step, given?.lists);
  }
  /** What is where in this city, and all that its traffic needs: that waits for `trafficOf`. */
  private *finds(city: City): Generator<void, Pick<Known, "totals" | "index">> {
    yield;
    const totals = measure(city.islands);
    yield;
    yield* readies(city);
    return { totals, index: yield* patchesInBites(city) };
  }

  /** A finished city in one go. */
  addCity(city: City) {
    for (const step of stepsOf(city)) this.add(step);
  }

  /** All there is to look at: the city, and the lands beside it from the moment that the city is whole. */
  get whole(): Bounds {
    let { x0, y0, x1, y1 } = this.bounds;
    for (const { land } of this.shores.world?.all ?? []) {
      const { middle, reach } = land;
      [x0, y0] = [Math.min(x0, middle.x - reach), Math.min(y0, middle.y - reach)];
      [x1, y1] = [Math.max(x1, middle.x + reach), Math.max(y1, middle.y + reach)];
    }
    return { x0, y0, x1, y1 };
  }

  /** The whole city fits on the screen, or all that lies in here. */
  showAll({ x0, y0, x1, y1 }: Bounds = this.bounds) {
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

  /** The tram, train or bus under a finger, no further than so many pixels away. */
  rideUnder(px: number, py: number, reach: number): RideId | null {
    if (this.look["show-cars"] !== true || this.camera.height > RIDES) return null;
    const eye = eyeOf(this);
    const { x: cx, y: cy } = this.camera;
    const ground = heightAt(this.known.terrain, cx, cy);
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
    const { wide, high } = this.lens.screen.high > 0 ? this.lens.screen : this.measured();
    const scale = high / this.camera.height;
    return [(x - this.camera.x) * scale + wide / 2, (y - this.camera.y) * scale + high / 2];
  }
  private measured() {
    this.lens.screen = { wide: this.canvas.clientWidth, high: this.canvas.clientHeight };
    return this.lens.screen;
  }

  draw(now: number) {
    const { gl, camera } = this;
    if (gl.isContextLost() || this.canvas.clientHeight === 0 || !this.isReady()) return;
    const begun = performance.now();
    this.moment = now / 1000;
    // Who takes the metro sees the floor they are on, and the street again once they are out of it: up the stairs, or put
    // somewhere else in one step (feedback 201).
    const level = this.play?.travels?.level?.value ?? null;
    if (level !== null || this.lens.level !== null) {
      this.look = { ...this.look, "show-level": level ?? "all" };
    }
    this.lens.level = level;
    const { look } = this;
    const fading = changeFloor(this, floorOf(look));
    const with_ = this.follow && this.rides.where(this.follow, this.moment);
    if (with_) [camera.x, camera.y] = [with_.x, with_.y];
    const { wide: across, high: down } = this.measured();
    if (this.play) runPlay(this, this.play, across / down);
    else if (this.indoors.peeked) {
      const passed = Math.min(0.1, Math.max(0, this.moment - this.indoors.peekedAt));
      this.indoors.peekedAt = this.moment;
      this.indoors.peeked.inside?.step(passed, null, this.moment, this.sky.hour);
      enter(this, this.indoors.peeked, passed);
    }
    resize(this);
    this.patches.frame++;
    this.stats = { ...NO_STATS };
    const f = frameOf(this, now, fading);
    for (const pass of PASSES) pass(this, f);
    this.lookAhead(begun);
  }

  /** A picture that was ready early works out a bit of what somebody needs when they come closer. */
  private lookAhead(begun: number) {
    const { flow } = this;
    if (!flow || this.live.ready === flow) return;
    // At least a little, or a slow phone would never get there.
    const until = Math.max(begun + this.spare, performance.now() + 1);
    while (performance.now() < until) {
      if (flow.ahead()) continue;
      this.live.ready = flow;
      return;
    }
  }

  /** Somebody who walks and drives around. The camera stays with them. */
  play: World | null = null;
  /** What they want now, asked again in every step. */
  wish: () => Wish = () => ({ ...HANDS_OFF, run: false });
  played = 0;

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
    park(this, null);
    this.lens.climb = 0;
    this.peek(null);
    if (this.flow) [this.flow.others, this.flow.blazes] = [[], []];
    dropThings(this);
  }
  zoomBy(times: number) {
    this.lens.zoom = Math.min(2.6, Math.max(0.5, this.lens.zoom * times));
    this.lens.zoomed = this.moment;
    // Whoever does it themselves does not wait for the camera to come up.
    this.lens.wakes = Number.NEGATIVE_INFINITY;
  }
  /** How much of the screen lies under a panel, from its right side and from below: from 0 to 1. */
  covered = { right: 0, bottom: 0 };

  /**
   * The moment of the last step in a picture of this moment. Whoever stands on a ferry is drawn there: see `clock` in
   * `features/ships/rules.ts`.
   */
  stepAt(moment: number): number {
    const from = Math.max(Math.min(this.played, moment), moment - 0.1);
    return from + Math.floor((moment - from) / STEP) * STEP;
  }

  // --- Inside: see `viewrooms.ts` ---

  /** Shows one shop from the inside without anybody playing, or closes it again with `null`. */
  peek(unit: Unit | null) {
    if (!unit) {
      this.indoors.peeked = null;
      leaveShop(this);
      return;
    }
    const inside = new Inside(unit, roomOf(unit));
    this.indoors.peeked = { inside, hole: null, shops: new Map([[unit.key, inside]]) };
  }

  /** Everything that is still rising stands at once. */
  settle() {
    for (const b of this.laid.buildings) b.born = Number.NEGATIVE_INFINITY;
  }
}
