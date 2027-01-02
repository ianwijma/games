/**
 * One picture while it is made: what is on the screen, and what tells the graphics card. `draw` of `view.ts` makes a new one every time.
 *
 * All that is `readonly` stays the same for the whole picture, so take it out as you like: `const { view, floor } = f`. **What changes on
 * the way is in `tells`,** see there. The shop and the car park they are in are not in here, but in `indoors` of the view. `enliven` can
 * put another one there halfway, and then the ground was told the old one and the houses the new one. That is how it is meant to stay.
 *
 * **No pass may put something else in `camera`, `look`, `lens`, `sky` or the `terrain` of the view.** A frame has worked out from those what
 * is on the screen, and `begin` asks the view for them each time. So after that the two would not be about the same picture.
 *
 * **The card never hears where something is in the world.** It has 32 bits, and far from home that shakes. Each list counts from a middle
 * close to it (`Mesh.from`, and why: `map/middle.ts`), and the shaders have to know all places from there. So a place goes through `spot`,
 * and never straight to the card. `triangles` and `copies` see to the rest.
 */
import type { House } from "../map/finder";
import { floorOf } from "../map/floors";
import { GRAIN, HOME, type Middle, middleNear } from "../map/middle";
import { numberOf } from "../map/settings";
import type { Sea } from "../play/sea";
import { type Flare, flaresOf, MOST_FLARES } from "./blast";
import { firelight } from "./burning";
import { RIDES } from "./enliven";
import type { Bounds, Hills, Mesh, Program, TellSpot } from "./gl";
import { oilLight } from "./oillight";
import { eyeOf, seer, under } from "./viewcamera";
import type { Layer, Patch, Things, Viewed } from "./viewstate";
import type { Eye } from "./weather";

const NOTHING: readonly never[] = [];

/**
 * What `begin` tells the card, as it is at that moment. A pass may change it for those after it. **So never keep one of these:** not in a
 * `const` at the top of a pass, and not from one `begin` to the next. Ask `f.tells` when you need it.
 */
interface Tells {
  /** How high the ground is that all is drawn on. The metro has one of its own. */
  ground: number;
  /** The colour of the light, and how much the lamps have to do. The metro has its own. */
  tint: readonly [number, number, number];
  dark: number;
  /** Bangs and fires that light up the street. Inside there are none. */
  flares: readonly Flare[];
  /** Whether it is about what somebody looks through now. */
  veiled: boolean;
}

/** Which places some shaders know, and from where those count. */
interface Spots {
  readonly shaders: Program;
  /** Null: they did not draw yet in this picture. */
  from: Middle | null;
  hills: Hills;
  /** Whether the places that every shader knows have to be told again, and those of `own`. */
  news: boolean;
  ownNews: boolean;
  /** What a pass told them by itself, by the name that it has in there. */
  readonly own: Map<string, (from: Middle) => void>;
}

export class Frame {
  /** From where all lists count that are made again for this picture: what moves, the sea and the wakes. It is close to the camera. */
  readonly middle: Middle;
  private readonly told = new Map<Program, Spots>();
  /** Of the shaders that are on now. And for those: the building that is gone, and who looks through what hangs over them. */
  private spots: Spots | null = null;
  /** The hills of the city, and the picture of hills that is on the card now. */
  private readonly hills: Hills;
  private sheet: WebGLTexture;
  private hole: House | null = null;
  private sees: ReturnType<typeof under> = null;
  /** How high the camera hangs. */
  readonly eye: number;
  /** All the land that can be seen. On a hill that is more than when it was flat. */
  readonly view: Bounds;
  private readonly halfW: number;
  private readonly halfH: number;
  /** Metres of map in one pixel. */
  readonly mpp: number;
  readonly above: Eye;

  /** The floor they look at. While somebody walks down, `from` is the one before that, and `part` how far it is already. */
  readonly own: number;
  readonly from: number;
  readonly part: number;
  /** The floor the street is drawn for: what is left of it while somebody walks down. */
  readonly floor: number;
  /** How much there is of the street, from 0 to 1, and how light it is then. */
  readonly seen: number;
  readonly faint: number;
  /** Whether there is anything that drives. */
  readonly riding: boolean;

  /** How high whoever plays is, on their own floor. */
  readonly eyes: number;
  readonly tells: Tells;
  private bright = 1;
  private readonly zones: number;
  /** The street gets darker while they are in a shop. */
  readonly dim: number;
  /** What hangs over who plays: from this close by it turns see-through. */
  readonly seer: ReturnType<typeof under>;
  /** The waves, while there is water in the picture and somebody plays. */
  readonly water: Sea | null;

  // What stands on the screen. The pass `finds` looks it up, and until then there is nothing.
  buildings: readonly Patch[] = NOTHING;
  things: readonly Things[] = NOTHING;
  /** Everything of boxes that stands straight up, also what moves. */
  solids: readonly Layer[] = NOTHING;
  /** Whether the streets live: see `enliven`. */
  lively = false;

  constructor(
    private readonly me: Viewed,
    /** Milliseconds, as the browser says it. */
    readonly now: number,
    { from, part }: { from: number; part: number },
  ) {
    const { camera, look, lens, play } = me;
    this.middle = middleNear(camera.x, camera.y);
    const wide = lens.width / lens.height;
    const halfH = camera.height / 2;
    const halfW = halfH * wide;
    const eye = eyeOf(me);
    this.sheet = me.kit.landSheet;
    this.hills = { from: HOME, terrain: me.known.terrain, sheet: this.sheet };
    const land = me.high(camera.x, camera.y);
    const own = floorOf(look);
    // The camera goes up and down with who plays, so they stay as big on every floor. The street keeps
    // its place while you are under it.
    const eyes = land + lens.climb;
    const ground = own < 0 || from < 0 ? land : eyes;
    // From a hill you look down on more land than fits on the screen when all is flat.
    let deep = 0;
    for (let k = 0; ground > 0 && k < 24; k++) {
      const [r, a] = [1 + (k % 3) * 0.45, (k / 24) * Math.PI * 2];
      const [x, y] = [camera.x + Math.cos(a) * halfW * r, camera.y + Math.sin(a) * halfH * r];
      deep = Math.max(deep, ground - me.high(x, y));
    }
    const more = 1 + deep / eye;
    this.view = {
      x0: camera.x - halfW * more,
      y0: camera.y - halfH * more,
      x1: camera.x + halfW * more,
      y1: camera.y + halfH * more,
    };
    this.mpp = camera.height / lens.height;
    // Under the ground you do not see the street. A trace of it stays, to know where you are.
    // While somebody walks down, the one fades over into the other: `floor` is what is left of the street.
    const floor = own >= 0 ? own : from >= 0 ? from : own;
    const seen = own < 0 ? (from >= 0 ? 1 - part : 0) : from < 0 ? part : 1;
    const faint = 0.09 + 0.91 * seen;
    [this.eye, this.halfW, this.halfH, this.eyes] = [eye, halfW, halfH, eyes];
    [this.own, this.from, this.part, this.floor] = [own, from, part, floor];
    [this.seen, this.faint] = [seen, faint];
    // The light comes with `lights`, when the sky is at this moment.
    this.tells = { ground, tint: [1, 1, 1], dark: 0, flares: [], veiled: false };
    this.above = { x: camera.x, y: camera.y, height: camera.height, wide, up: eye };
    this.zones = this.on("show-zones") ? 0.7 : 0;
    this.dim = 1 - 0.55 * me.indoors.within;
    this.riding = this.on("show-cars") && camera.height < RIDES;
    this.seer = own >= 0 ? under(me) : null;
    this.water = floor >= 0 ? (play?.town.sea ?? null) : null;
  }

  /** The light of this moment: of the sky, that moved on to it, and of all that burns. */
  lights() {
    const { me, floor, faint, seen, view, tells } = this;
    const { camera, look, play, sky } = me;
    const tint = sky.light.light;
    const { dark } = sky;
    [tells.tint, tells.dark] = [tint, dark];
    if (faint < 1)
      [tells.tint, tells.dark] = [[tint[0] * faint, tint[1] * faint, tint[2] * faint], dark * seen];
    // From far away the dusk is too dark to read a map.
    this.bright =
      this.share("brightness") * (camera.height > 2500 ? 1.3 : 1 + (camera.height / 2500) * 0.3);
    const onScreen = ({ x, y, reach }: Flare) =>
      x + reach > view.x0 && x - reach < view.x1 && y + reach > view.y0 && y - reach < view.y1;
    // Explosions light up the street and the walls, but not a shop or a station you are in.
    const calm = look.lightning !== true || !me.flashes;
    if (play && floor >= 0) {
      const blasts = flaresOf(play.effects, play.now, calm, sky.dark);
      const fires = firelight(play.town.flames, play.now, calm, sky.dark, camera);
      const seas = oilLight(play.town.systems.oil.all, play.now, calm, sky.dark, camera);
      tells.flares = [...blasts, ...fires, ...seas].filter(onScreen).slice(0, MOST_FLARES);
    }
  }

  on(name: string): boolean {
    return this.me.look[name] === true;
  }
  share(name: string): number {
    return numberOf(this.me.look, name) / 100;
  }

  /**
   * Tells the shaders that are on where something is. **A pass never tells a place in another way.** They hear it right before something
   * is drawn: not earlier is it known from where that counts. What every shader has to know is in `places`.
   */
  readonly spot: TellSpot = (name, tell) => {
    if (!this.spots) throw new Error("A place is told before any shaders are on");
    this.spots.own.set(name, tell);
    this.spots.ownNews = true;
  };
  /** What is drawn now counts from there, so the shaders that are on hear all places from there, if they do not know them already. */
  private countsFrom({ from, hills = this.hills }: Mesh) {
    const { spots } = this;
    if (!spots) throw new Error("Something is drawn before any shaders are on");
    const { from: old, ownNews } = spots;
    const moved = old === null || from.x !== old.x || from.y !== old.y;
    const news = moved || spots.news || hills !== spots.hills;
    if (!news && !ownNews) return;
    if (news) this.places(spots.shaders, from, hills);
    if (moved || ownNews) for (const tell of spots.own.values()) tell(from);
    [spots.from, spots.hills, spots.news, spots.ownNews] = [from, hills, false, false];
  }
  /** The places that are the same for everything: the camera, the hills, the fog, the building they are in, and who plays. */
  private places(p: Program, { x, y }: Middle, { from, terrain, sheet }: Hills) {
    const { me, eye, hole, sees } = this;
    const { gl, camera, sky } = me;
    gl.uniform3f(p.at("uEye"), camera.x - x, camera.y - y, eye);
    gl.uniform2f(p.at("uFrom"), x / GRAIN, y / GRAIN);
    const [landX, landY] = [from.x - x + terrain.x, from.y - y + terrain.y];
    gl.uniform4f(p.at("uLandBox"), landX, landY, terrain.cell, terrain.wide > 0 ? 1 : 0);
    // The picture begins with those of the city on the card: see `clears` in `passes.ts`.
    if (sheet !== this.sheet) {
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, sheet);
      this.sheet = sheet;
    }
    sky.clears(gl, p, x, y);
    if (hole) gl.uniform4f(p.at("uHole"), hole.x - x, hole.y - y, hole.ux, hole.uy);
    // What hangs over who plays: from this close by it turns see-through.
    if (sees) gl.uniform4f(p.at("uSeer"), sees.x - x, sees.y - y, sees.z, sees.reach);
    else gl.uniform4f(p.at("uSeer"), 0, 0, 0, 0);
  }

  /** Has the card draw with these shaders from here on, and tells them all that is the same for everything in this part of the picture. */
  begin(p: Program): Program {
    const { me, eye, halfW, halfH, mpp, bright, zones, dim } = this;
    const { ground, tint, dark, flares, veiled } = this.tells;
    const { gl, camera, lens, sky } = me;
    // biome-ignore lint/correctness/useHookAtTopLevel: a WebGL call, not a React hook
    gl.useProgram(p.handle);
    // What a pass told these shaders before, such as the waves, they still know.
    this.spots = this.told.get(p) ?? {
      ...{ shaders: p, from: null, hills: this.hills, own: new Map() },
      ...{ news: true, ownNews: false },
    };
    this.told.set(p, this.spots);
    this.spots.news = true;
    gl.uniform2f(p.at("uZoom"), eye / halfW, eye / halfH);
    gl.uniform1i(p.at("uLand"), 2);
    gl.uniform1f(p.at("uGround"), ground);
    gl.uniform1f(p.at("uTall"), this.share("building-height"));
    gl.uniform3f(p.at("uTint"), tint[0] * bright, tint[1] * bright, tint[2] * bright);
    gl.uniform1f(p.at("uDark"), dark);
    gl.uniform1f(p.at("uMpp"), mpp);
    gl.uniform1f(p.at("uZones"), zones);
    sky.tell(gl, p, lens.width, lens.height);
    gl.uniform1i(p.at("uFlares"), flares.length);
    flares.forEach((f, i) => {
      const z = me.high(f.x, f.y) + f.z - ground;
      gl.uniform4f(p.at(`uFlareAt[${i}]`), f.x - camera.x, f.y - camera.y, z, f.reach);
      gl.uniform3f(p.at(`uFlareHue[${i}]`), ...f.hue);
    });
    // The street gets darker while you are in a shop, and the building over your head is gone.
    gl.uniform1f(p.at("uDim"), dim);
    const { shop } = me.indoors;
    const garage = me.indoors.parking?.garage;
    const gone = shop ? me.indoors.gone : 1;
    const h = shop?.unit.house ?? garage?.house ?? null;
    if (h) gl.uniform3f(p.at("uHoleSize"), h.width / 2, h.depth / 2, gone);
    else gl.uniform3f(p.at("uHoleSize"), 0, 0, 0);
    [this.hole, this.sees] = [h, this.seer];
    gl.uniform1f(p.at("uVeiled"), veiled ? 1 : 0);
    return p;
  }
  /** Whether what hangs over who plays turns see-through in what is drawn next. `begin` has it on. */
  seesThrough(on: boolean) {
    this.sees = on ? this.seer : null;
    if (this.spots) this.spots.news = true;
  }

  /** Whether any of it is on the screen, and whether the street is there too. */
  near(b: Bounds): boolean {
    const { view } = this;
    return b.x1 > view.x0 && b.x0 < view.x1 && b.y1 > view.y0 && b.y0 < view.y1;
  }
  visible(b: Bounds): boolean {
    return this.faint > 0 && this.near(b);
  }

  triangles(mesh: Mesh, first = 0, count = mesh.count) {
    if (count === 0) return;
    const { gl, stats } = this.me;
    this.countsFrom(mesh);
    gl.bindVertexArray(mesh.array);
    gl.drawArrays(gl.TRIANGLES, first, count);
    stats.calls++;
    stats.triangles += count / 3;
  }
  /** One shape of so many points, as often as the mesh says. */
  copies(mesh: Mesh, points: number, count = mesh.count) {
    if (count === 0) return;
    const { gl, stats } = this.me;
    this.countsFrom(mesh);
    gl.bindVertexArray(mesh.array);
    gl.drawArraysInstanced(gl.TRIANGLES, 0, points, count);
    stats.calls++;
    stats.triangles += (points / 3) * count;
  }
  /** Flat things, as far as they are on the screen. */
  layer(list: readonly Layer[]) {
    for (const { mesh, bounds, runs } of list) {
      if (!this.visible(bounds)) continue;
      if (!runs) {
        this.triangles(mesh);
        continue;
      }
      // Runs that follow each other go in one call.
      let [from, to] = [0, 0];
      for (const r of runs) {
        if (!this.near(r.bounds)) continue;
        if (r.first !== to) {
          this.triangles(mesh, from, to - from);
          from = r.first;
        }
        to = r.first + r.count;
      }
      this.triangles(mesh, from, to - from);
    }
  }
}

/** One step of making a picture. It draws, or finds what a later one draws. */
export type Pass = (me: Viewed, f: Frame) => void;

/** A new picture, of this moment: where the camera looks, and the sky and the light there. */
export function frameOf(me: Viewed, now: number, fading: { from: number; part: number }): Frame {
  const f = new Frame(me, now, fading);
  me.sky.move(me.look, me.moment, f.above, seer(me), f.floor < 0);
  f.lights();
  return f;
}
