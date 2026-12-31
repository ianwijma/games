/**
 * Draws a city on a canvas, from the whole map down to one street. It knows nothing about panels or
 * React, so the game can use it as it is: give it the steps of `generate` or a finished city, set the
 * camera, call `draw` every frame.
 */
import { HANDS_OFF, STEP } from "../drive/car";
import { parkedIn } from "../drive/parked";
import { floorOf, isSeen, type Storeys, storeysAt } from "../map/floors";
import { Assembly, stepsOf } from "../map/generate";
import type { Timetable } from "../map/journey";
import { withQuays } from "../map/quays";
import { defaults, numberOf, type Settings } from "../map/settings";
import { diceOf } from "../map/spotdice";
import { heightAt } from "../map/terrain";
import { measure } from "../map/things";
import type { City, Label, Place, Step, Transit } from "../map/types";
import { garageOnRight } from "../play/chops";
import { type Wish, World } from "../play/world";
import { asksSide } from "../shops/den";
import { roomOf } from "../shops/floors";
import { Inside } from "../shops/inside";
import type { Unit } from "../shops/unit";
import { Flow } from "../traffic/flow";
import { animalsAt } from "../traffic/herds";
import { planesAt } from "../traffic/planes";
import type { RideId, Rides } from "../traffic/rides";
import { drawAnimal } from "./animals";
import { drawPoles } from "./breeze";
import { type Detail, detailOf, USUAL_DETAIL } from "./detail";
import { enliven, RIDES } from "./enliven";
import { frameOf } from "./frame";
import { roofOf, roofOver } from "./garage";
import { type Bounds, dropMesh, type Mesh, type Program } from "./gl";
import { drawBars } from "./guardpost";
import { Life as LifeSolids } from "./life";
import { indexPatches } from "./meshes";
import type { Other } from "./other";
import { holeMesh, holesIn } from "./piers";
import { drawPlane } from "./planes";
import { drawBelow } from "./play";
import { DrawnRides } from "./rides";
import { SOLID_BYTES, Solids, TILTED_BYTES } from "./solids";
import { boundsOf, build, layers, metro, setUp } from "./viewbuild";
import { changeFloor, eyeOf, resize, runPlay } from "./viewcamera";
import { dropThings, visibleThings } from "./viewpatches";
import { enter, leaveShop, park } from "./viewrooms";
import {
  type Camera,
  Drawn,
  Indoors,
  Kit,
  Known,
  Laid,
  type Layer,
  Lens,
  Live,
  Patches,
  type Stats,
  type Viewed,
} from "./viewstate";
import { wakesOf } from "./water";
import { Sky } from "./weather";
import { drawWorks } from "./works";

const NO_STATS: Stats = { calls: 0, triangles: 0, things: 0, waiting: 0, alive: 0, living: 0 };
/** For what moves: it was picked for this screen already. */
const EVERYWHERE: Bounds = { x0: -Infinity, y0: -Infinity, x1: Infinity, y1: Infinity };
/** Milliseconds a new building takes to rise. */
const RISE = 900;
/** From higher than this, in metres of map on the screen, cranes and ships are left out. */
const BIG_THINGS = 9000;
/** The same for tram stops, poles and stairs. */
const STOPS = 2600;
/** The same for animals. */
const HERDS = 700;
/** How bright a floor of the metro is below the one you are on: seen from the halls, and from a line. */
const [UNDER_HALLS, DEEPER] = [0.6, 0.3];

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
  /** The clock, the light and the weather. */
  readonly sky = new Sky();
  private readonly rides = new DrawnRides();
  /** The tram, train or bus the camera stays with. */
  follow: RideId | null = null;
  /** When the last picture was made, for who taps on something that moves. */
  moment = 0;
  /** Cars, people and traffic lights near the camera. There once the city is complete. */
  flow: Flow | null = null;
  private readonly moving = new Solids((x, y) =>
    this.known.terrain ? heightAt(this.known.terrain, x, y) : 0,
  );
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
    return setUp(this);
  }

  /** Gives a mesh that changes every frame what it has to draw now. */
  refill(mesh: Mesh, data: Uint8Array<ArrayBuffer>, stride: number) {
    const { gl } = this;
    mesh.count = data.byteLength / stride;
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.buffer);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
  }

  /** Forgets the city, for a new one. */
  clear() {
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

  /** Adds a part of the city as the map maker hands it out. */
  add(step: Step) {
    if (step.type === "coast") this.clear();
    const whole = this.known.parts.add(step);
    this.city = whole && withQuays(whole);
    this.known.steps.push(step);
    switch (step.type) {
      case "coast": {
        [this.known.widths, this.known.pavement] = [step.widths, step.pavement];
        this.known.terrain = step.terrain;
        this.known.spans = step.bridges;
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
        this.rides.add(step.ground.transit, this.known.terrain, this.known.spans);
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
        this.known.totals = measure(city.islands);
        this.known.index = indexPatches(city);
        this.flow = this.trafficOf(city, this.rides);
        this.flow.enough = () => performance.now() > this.live.until;
        this.rides.live = this.flow;
        this.rides.sails = this.flow.ferries.sails;
        this.live.alive = new LifeSolids(city.terrain);
      }
    }
    build(this, step);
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
    if (gl.isContextLost() || this.canvas.clientHeight === 0) return;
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
    const {
      view,
      mpp,
      own,
      from,
      part,
      floor,
      seen,
      faint,
      above,
      eyes,
      dim,
      seer,
      water,
      riding,
    } = f;
    const { play, sky } = this;

    gl.viewport(0, 0, this.lens.width, this.lens.height);
    gl.depthMask(true);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, this.kit.landSheet);
    // Flat things lie on top of each other in this order, without depth.
    gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    this.drawn.waves.tell(f.begin(this.kit.programs.ground), water, view, camera.height);
    this.fillSea(view);
    f.triangles(this.drawn.sea);
    // What a bridge has in the water lies under the land, so it never comes over a street.
    if (this.laid.bridges && faint > 0) f.layer([this.laid.bridges.banks]);
    f.layer(this.laid.coasts);
    f.layer(this.laid.bays);
    // What is below the deck of a pier: under everything that lies higher, or you see one pier through another one.
    f.layer(this.laid.piers);
    f.layer(this.laid.hills);
    f.layer(this.laid.blocks);
    f.layer(this.laid.lots);
    f.layer(this.laid.paths);
    // Too far away for small things: fences, and the containers in the harbour, are painted on the ground.
    const far = !f.on("show-things") || camera.height > numberOf(look, "detail-distance");
    // A fence is 0.3 m wide: with fewer than one pixel per two metres it only costs time.
    if (mpp < 2) {
      f.layer(this.laid.marks);
      if (far) f.layer(this.laid.fences);
    }
    const lines = f.begin(this.kit.programs.field);
    gl.uniform1f(lines.at("uFar"), far && f.on("show-things") ? 1 : 0);
    for (const l of this.laid.fields)
      if (f.visible(l.bounds)) f.copies(l.mesh, this.kit.square.count);
    if (f.on("show-markings")) {
      f.begin(this.kit.programs.road);
      if (this.laid.bridges) f.layer([this.laid.bridges.coastRoads]);
      f.layer(this.laid.roads);
      f.layer(this.laid.tracks);
    }
    if (this.laid.trails.length > 0) {
      f.begin(this.kit.programs.ground);
      f.layer(this.laid.trails);
    }
    const planks = play && floor >= 0 && camera.height < RIDES ? play.town.ground.torn : null;
    const holes = planks ? holesIn(planks, view) : [];
    if (play && planks && holes.length > 0) {
      const { ground: under } = play.town;
      const { data, water: open } = holeMesh(this.drawn.wakePack, holes, planks, (x, y) =>
        under.isRiver(x, y),
      );
      this.refill(this.drawn.torn, data, 12);
      f.begin(this.kit.programs.ground);
      f.triangles(this.drawn.torn, 0, open);
      // On top of that the shallow water along the coast, only where the holes are: their depth says where that is.
      gl.enable(gl.DEPTH_TEST);
      gl.clearDepth(0);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.POLYGON_OFFSET_FILL);
      gl.polygonOffset(0, 64);
      gl.depthFunc(gl.ALWAYS);
      gl.colorMask(false, false, false, false);
      f.triangles(this.drawn.torn, 0, open);
      gl.colorMask(true, true, true, true);
      gl.disable(gl.POLYGON_OFFSET_FILL);
      gl.depthMask(false);
      gl.depthFunc(gl.LESS);
      f.layer(this.laid.coasts);
      gl.depthMask(true);
      gl.clearDepth(1);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.disable(gl.DEPTH_TEST);
      f.triangles(this.drawn.torn, open, this.drawn.torn.count - open);
    }
    if (water && water.crests.length > 1 && camera.height < RIDES && play) {
      // A bridge hides what goes on below it, and a wake that runs up a beach is gone.
      const { ground: under } = play.town;
      const decks = this.flow?.decks;
      const bridged = (decks?.near(camera.x, camera.y, camera.height * 1.2).length ?? 0) > 0;
      const wet = (x: number, y: number) =>
        under.wet(x, y) && !(bridged && decks?.over(x, y) !== null);
      this.refill(this.drawn.washes, wakesOf(this.drawn.wakePack, water, view, wet), 12);
      f.begin(this.kit.programs.ground);
      f.triangles(this.drawn.washes);
    }
    if (this.laid.bridges && faint > 0) {
      f.begin(this.kit.programs.ground);
      f.layer([this.laid.bridges.decks]);
      if (f.on("show-markings")) {
        f.begin(this.kit.programs.road);
        f.layer([this.laid.bridges.lines]);
      }
    }

    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LESS);
    const grow = (born: number) => {
      const t = Math.min(1, Math.max(0, (now - born) / RISE));
      return 1 - (1 - t) * (1 - t) * (1 - t);
    };
    const buildings = f.on("show-buildings")
      ? this.laid.buildings.filter((b) => f.visible(b.bounds))
      : [];
    const things = f.on("show-things") && faint > 0 ? visibleThings(this, view, now) : [];
    const solids: Layer[] = things.map((t) => ({ mesh: t.solids, bounds: t.bounds }));
    const shows = (l: Layer) => f.visible(l.bounds);
    const stand = (list: readonly Layer[]) => {
      for (const l of list) if (f.visible(l.bounds)) solids.push(l);
    };
    const moves = (mesh: Mesh) => solids.push({ mesh, bounds: EVERYWHERE });
    if (f.on("show-things") && camera.height < BIG_THINGS) stand(this.laid.bigs);
    if (f.on("show-buildings") && faint > 0) {
      if (this.laid.bridges) stand(this.laid.bridges.solids);
      if (camera.height < BIG_THINGS) {
        stand(this.laid.crossings);
        // From below the street the railway above it is only in the way.
        stand(this.laid.viaducts.filter((v) => isSeen(v.floor, Math.max(0, floor))));
      }
    }
    if (f.on("show-things") && camera.height < STOPS) {
      stand(this.laid.stops.filter((s) => isSeen(s.floor, Math.max(0, floor))));
    }
    const ride = (wanted: (own: number) => boolean): Mesh => {
      const data = this.rides.at(this.moment, view, wanted);
      this.drawn.riding.count = data.byteLength / SOLID_BYTES;
      gl.bindBuffer(gl.ARRAY_BUFFER, this.drawn.riding.buffer);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
      return this.drawn.riding;
    };
    if (f.on("show-things") && camera.height < BIG_THINGS && this.flow) {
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
          drawPlane(this.moving, p, this.moment, this.known.terrain);
        }
      }
      this.refill(this.drawn.movers, moving.done(), SOLID_BYTES);
      moves(this.drawn.movers);
    }
    const lively = enliven(this, view, floor);
    if (riding && floor >= 0) {
      moves(ride((own) => isSeen(own, floor)));
      this.refill(this.drawn.diving, this.rides.below(), SOLID_BYTES);
    }
    if (lively) moves(this.live.living);
    // A shadow multiplies what is there. Two times, because the shader can only make things darker.
    if (f.on("show-shadows")) gl.blendFunc(gl.DST_COLOR, gl.SRC_COLOR);
    if (f.on("show-shadows")) {
      // All shadows lie at one height, so where two overlap it does not get darker.
      for (const program of [this.kit.programs.shadow, this.kit.programs.solidShadow]) {
        const p = f.begin(program);
        sky.shade(gl, p);
        if (program === this.kit.programs.solidShadow) {
          for (const { mesh } of solids) f.copies(mesh, this.kit.box.count);
          if (lively) f.copies(this.live.tipped.living, this.kit.wholeBox.count);
          continue;
        }
        for (const b of buildings) {
          gl.uniform1f(p.at("uGrow"), grow(b.born));
          f.copies(b.mesh, this.kit.box.count);
        }
      }
    }
    if (things.length > 0) {
      const p = f.begin(this.kit.programs.sprite);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.kit.sheet);
      gl.uniform1i(p.at("uSheet"), 0);
      gl.uniform1f(p.at("uGrow"), 1);
      sky.shade(gl, p);
      if (f.on("show-shadows")) for (const t of things) f.copies(t.shades, this.kit.square.count);
    }
    // Shadows lie at street level. Left in the depth they would hide what stands lower: in a storm
    // channel, or in a quarry.
    gl.clear(gl.DEPTH_BUFFER_BIT);
    const rails = floor >= 0 && camera.height < BIG_THINGS ? this.laid.sunk.filter(shows) : [];
    if (rails.length > 0) {
      // First what lies in the cutting, below everything on the street. A road over it is only a painting, so it says
      // here where nothing of that is seen.
      gl.disable(gl.BLEND);
      const p = f.begin(this.kit.programs.solid);
      gl.uniform4f(p.at("uSeer"), 0, 0, 0, 0);
      gl.colorMask(false, false, false, false);
      for (const { mesh } of this.laid.lids.filter(shows)) f.copies(mesh, this.kit.box.count);
      gl.colorMask(true, true, true, true);
      if (seer) gl.uniform4f(p.at("uSeer"), seer.x, seer.y, seer.z, seer.reach);
      for (const { mesh } of rails) f.copies(mesh, this.kit.box.count);
      if (riding) {
        gl.uniform1f(p.at("uCover"), 0);
        f.copies(this.drawn.diving, this.kit.box.count);
      }
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.BLEND);
    }
    if (things.length > 0) {
      const p = f.begin(this.kit.programs.sprite);
      gl.uniform1i(p.at("uSheet"), 0);
      gl.disable(gl.BLEND);
      for (const t of things) {
        // Anything smaller than a pixel is left out.
        let count = 0;
        for (const u of t.upTo) if (u.size > mpp * 1.2) count = u.count;
        gl.uniform1f(p.at("uGrow"), Math.min(1, 0.4 + (now - t.born) / 500));
        f.copies(t.sprites, this.kit.square.count, count);
        this.stats.things += count;
      }
    }
    gl.disable(gl.BLEND);
    /** Holes in the fronts of houses. */
    const bites = (p: Program) => {
      gl.uniform1i(p.at("uBiteCount"), this.live.bites.length);
      this.live.bites.forEach((b, i) => {
        gl.uniform4f(p.at(`uBites[${i}]`), b.x, b.y, Math.cos(b.dir), Math.sin(b.dir));
        const high = b.high * f.share("building-height") + (b.through ? 1 : 0);
        gl.uniform3f(p.at(`uBiteSize[${i}]`), b.long / 2, b.wide / 2, high);
      });
    };
    if (buildings.length > 0) {
      const p = f.begin(this.kit.programs.building);
      bites(p);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, this.kit.looks);
      gl.uniform1i(p.at("uLooks"), 1);
      gl.uniform1f(p.at("uLit"), f.share("lit-windows") * sky.light.windows);
      for (const b of buildings) {
        gl.uniform1f(p.at("uGrow"), grow(b.born));
        f.copies(b.mesh, this.kit.box.count);
      }
    }
    if (solids.length > 0) {
      const p = f.begin(this.kit.programs.solid);
      for (const { mesh } of solids) {
        // No snow stays on what drives and walks.
        const lives = mesh === this.live.living || mesh === this.drawn.riding;
        if (lives) {
          gl.uniform1f(p.at("uCover"), 0);
          gl.uniform4f(p.at("uSeer"), 0, 0, 0, 0);
        }
        f.copies(mesh, this.kit.box.count);
        if (!lives) continue;
        gl.uniform1f(p.at("uCover"), 1);
        if (seer) gl.uniform4f(p.at("uSeer"), seer.x, seer.y, seer.z, seer.reach);
      }
    }
    const words = () => {
      if (things.length === 0) return;
      const p = f.begin(this.kit.programs.sign);
      gl.activeTexture(gl.TEXTURE3);
      gl.bindTexture(gl.TEXTURE_2D, this.kit.signs);
      gl.uniform1i(p.at("uSigns"), 3);
      gl.uniform1f(p.at("uClock"), this.moment % 3600);
      for (const t of things) f.copies(t.signs, this.kit.square.count);
    };
    if (lively) {
      const p = f.begin(this.kit.programs.solid);
      gl.uniform1f(p.at("uCover"), 0);
      gl.uniform4f(p.at("uSeer"), 0, 0, 0, 0);
      f.copies(this.live.low, this.kit.box.count);
      f.copies(this.live.tipped.low, this.kit.wholeBox.count);
      f.copies(this.live.tipped.living, this.kit.wholeBox.count);
      if (this.live.ghost.count > 0) {
        // Below a bridge: through its deck, first only the depth so its boxes do not show each other.
        gl.colorMask(false, false, false, false);
        f.copies(this.live.ghost, this.kit.box.count);
        gl.colorMask(true, true, true, true);
        gl.enable(gl.BLEND);
        gl.blendColor(0, 0, 0, 0.55);
        gl.blendFunc(gl.CONSTANT_ALPHA, gl.ONE_MINUS_CONSTANT_ALPHA);
        gl.depthFunc(gl.LEQUAL);
        f.copies(this.live.ghost, this.kit.box.count);
        gl.depthFunc(gl.LESS);
        gl.disable(gl.BLEND);
      }
    }
    words();
    if (seer) {
      // A second round for what they look through, over everything else.
      f.tells.veiled = true;
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      const by = 30;
      const over = ({ bounds: b }: { bounds: Bounds }) =>
        b.x1 > seer.x - by && b.x0 < seer.x + by && b.y1 > seer.y - by && b.y0 < seer.y + by;
      const close = buildings.filter(over);
      if (close.length > 0) {
        const p = f.begin(this.kit.programs.building);
        bites(p);
        gl.uniform1i(p.at("uLooks"), 1);
        gl.uniform1f(p.at("uLit"), f.share("lit-windows") * sky.light.windows);
        gl.uniform1f(p.at("uGrow"), 1);
        for (const b of close) f.copies(b.mesh, this.kit.box.count);
      }
      f.begin(this.kit.programs.solid);
      for (const { mesh } of solids.filter(over)) {
        if (mesh !== this.live.living && mesh !== this.drawn.riding)
          f.copies(mesh, this.kit.box.count);
      }
      words();
      if (things.length > 0) {
        const p = f.begin(this.kit.programs.sprite);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, this.kit.sheet);
        gl.uniform1i(p.at("uSheet"), 0);
        gl.uniform1f(p.at("uGrow"), 1);
        for (const t of things.filter(over)) f.copies(t.sprites, this.kit.square.count);
      }
      gl.disable(gl.BLEND);
      f.tells.veiled = false;
    }
    const { shop } = this.indoors;
    const glow = f.share("lamp-glow") * dim * seen;
    if (glow > 0.01 && floor >= 0 && (things.length > 0 || lively)) {
      gl.enable(gl.BLEND);
      gl.depthMask(false);
      const p = f.begin(this.kit.programs.glow);
      // On a wet street and in fog you see more of every lamp.
      const { wet, fog } = sky.weather;
      // First the light on what lies there, so the street keeps its own colours. Then the haze over it.
      for (const lifts of [1, 0]) {
        gl.blendFunc(lifts ? gl.DST_COLOR : gl.ONE, gl.ONE);
        gl.uniform1f(p.at("uLift"), lifts);
        const damp = lifts ? 1 : 1 + 0.25 * wet + 0.5 * fog;
        gl.uniform1f(p.at("uGlow"), glow * (0.55 + 0.45 * f.tells.dark) * damp);
        gl.uniform1f(p.at("uLamps"), f.tells.dark);
        if (f.tells.dark > 0.34) {
          for (const t of things) f.copies(t.glows, this.kit.square.count);
          for (const s of this.laid.stopGlows)
            if (f.visible(s.bounds)) f.copies(s.mesh, this.kit.square.count);
        }
        if (lively) {
          // Headlights and fire know themselves how bright they are.
          gl.uniform1f(p.at("uGlow"), glow);
          gl.uniform1f(p.at("uLamps"), 1);
          f.copies(this.live.beams, this.kit.square.count);
        }
      }
      gl.depthMask(true);
    }
    if (lively && floor >= 0 && this.live.above.count > 0) {
      // The police helicopter hangs over the roofs, and no roof hides it.
      gl.disable(gl.BLEND);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      const p = f.begin(this.kit.programs.solid);
      gl.uniform1f(p.at("uCover"), 0);
      gl.uniform4f(p.at("uSeer"), 0, 0, 0, 0);
      f.copies(this.live.above, this.kit.box.count);
    }
    // From here on it is inside.
    f.tells.flares = [];
    const room =
      shop && this.indoors.gone > 0 ? this.indoors.rooms.get(shop.unit.key)?.mesh : undefined;
    if (shop && room) {
      gl.disable(gl.BLEND);
      // Only their own building could stand over the shop, and that is gone. So the shop wins from all.
      if (this.indoors.gone >= 1) gl.clear(gl.DEPTH_BUFFER_BIT);
      // A safehouse lies below the street, so round it there is nothing to see. Not even while they come in.
      if (shop.unit.mall?.den) {
        gl.clearColor(0.03, 0.02, 0.05, 1);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      }
      // It has light of its own, and no weather.
      const p = f.begin(this.kit.programs.solid);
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
      for (const s of this.indoors.beside) {
        const mesh = this.indoors.rooms.get(s.unit.key)?.mesh;
        if (!mesh) continue;
        lit(s);
        f.copies(mesh, this.kit.box.count);
      }
      lit(shop);
      if (this.indoors.rest) f.copies(this.indoors.rest.mesh, this.kit.box.count);
      f.copies(room, this.kit.box.count);
      f.copies(this.live.inner, this.kit.box.count);
      // A car in there leans and jumps as on the street.
      f.copies(this.live.tipped.inner, this.kit.wholeBox.count);
    }
    if (this.indoors.parking && !room) {
      const { garage, floor, parts } = this.indoors.parking;
      gl.disable(gl.BLEND);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      const lit = (own: number) => {
        const p = f.begin(this.kit.programs.solid);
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
        f.copies(mesh, this.kit.box.count);
      }
      const p = lit(floor);
      gl.uniform1f(p.at("uThin"), 0);
      gl.uniform1f(p.at("uCover"), 0);
      f.copies(this.live.inner, this.kit.box.count);
      f.copies(this.live.tipped.inner, this.kit.wholeBox.count);
    }
    const covered =
      this.indoors.parking && this.indoors.parking.floor < this.indoors.parking.garage.floors;
    const roof = shop && (this.indoors.beside.length > 0 ? roofOver(shop.unit.house) : shop.unit);
    const dry =
      roof && this.indoors.gone > 0 ? roof : covered ? roofOf(this.indoors.parking?.garage) : null;
    // No rain below the street, in the dark round a safehouse.
    const sunk = this.indoors.gone > 0 && shop?.unit.mall?.den;
    const drops = sunk
      ? 0
      : sky.fall(
          gl,
          this.kit.programs.fall,
          this.kit.drop,
          above,
          this.lens.width,
          this.lens.height,
          dry,
        );
    if (drops > 0) {
      this.stats.calls++;
      this.stats.triangles += drops * 2;
    }
    /** One floor of the metro over all that, in the light of its own lamps. `much`: how far it is there. */
    const under = (floor: number, much: number) => {
      f.tells.ground = eyes;
      gl.clear(gl.DEPTH_BUFFER_BIT);
      metro(this);
      const people = f.on("show-people") && camera.height < numberOf(look, "detail-distance");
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
        [f.tells.tint, f.tells.dark] = [[1.12 * lamps, 1.04 * lamps, lamps], lamps];
        f.begin(this.kit.programs.solid);
        melt();
        for (const m of this.laid.below) {
          if (wanted(m.floor) && f.near(m.bounds)) f.copies(m.mesh, this.kit.box.count);
        }
        if (riding) f.copies(ride(wanted), this.kit.box.count);
        if (this.play && this.live.alive && floor === own) {
          const { inner, low } = this.live.alive;
          gl.disable(gl.BLEND);
          if (lit) {
            this.live.alive.mess = this.play.mess;
            this.live.alive.dolls = this.play.town.dolls;
            drawBelow(this.live.alive, this.others, this.play, this.moment);
            this.refill(this.live.inner, inner.out.done(), SOLID_BYTES);
            this.refill(this.live.tipped.inner, inner.tips.done(), TILTED_BYTES);
            this.refill(this.live.low, low.out.done(), SOLID_BYTES);
          }
          // Those on a deeper floor are in the light of that floor.
          f.copies(lit ? this.live.inner : this.live.low, this.kit.box.count);
          if (lit) f.copies(this.live.tipped.inner, this.kit.wholeBox.count);
          melt();
        }
        // Whoever plays sees real people, and not these pictures of them.
        if (!people || this.play) continue;
        const p = f.begin(this.kit.programs.sprite);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, this.kit.sheet);
        gl.uniform1i(p.at("uSheet"), 0);
        gl.uniform1f(p.at("uGrow"), 1);
        for (const w of this.laid.waiting) {
          if (wanted(w.floor) && f.near(w.bounds)) f.copies(w.mesh, this.kit.square.count);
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

  /** The moment of the last step in a picture of this moment. Whoever stands on a ferry is drawn there: see `clock` in `play/ships.ts`. */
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
    this.gl.bindBuffer(this.gl.ARRAY_BUFFER, this.drawn.sea.buffer);
    this.gl.bufferSubData(this.gl.ARRAY_BUFFER, 0, data);
  }

  /** Everything that is still rising stands at once. */
  settle() {
    for (const b of this.laid.buildings) b.born = Number.NEGATIVE_INFINITY;
  }
}
