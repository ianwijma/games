/**
 * For tests: short stories in which a view is followed picture by picture, with one line for each of them: what the view keeps then.
 * `testworlds.ts` is about one finished picture. This is about what happens in between: which rooms and patches are made, kept, made
 * again and thrown away, and how the camera goes along.
 *
 * Here the clock of the browser ticks too: every time that somebody asks how late it is, a bit of a millisecond went by. So what a view
 * does "for so many milliseconds" ends somewhere, and always in the same place.
 */
import { vi } from "vitest";
import { vehicleOf } from "../drive/vehicles";
import { makeCity, stepsOf } from "../map/generate";
import { hashText } from "../map/num";
import { defaults, type Settings } from "../map/settings";
import type { City } from "../map/types";
import { ARMS, numberOfArm } from "../people/arms";
import { bitesAt } from "../play/bites";
import { PLAIN, testSpot } from "../play/testspot";
import type { World } from "../play/world";
import { frontKey } from "../shops/pieces";
import type { Unit } from "../shops/unit";
import { onMapOf } from "../shops/units";
import { detailOf, USUAL_DETAIL } from "./detail";
import { makeMesh } from "./gl";
import { codeOf, type Studio } from "./testview";
import { Indoors, Known, Laid, type Layer, Lens, Live, Patches } from "./viewstate";

/** Milliseconds that go by when somebody looks at the clock, the same on a slow device, and seconds from one picture to the next. */
const [TICK, SLOW, EVERY] = [0.05, 8, 0.05];
/** Nothing that drives or walks by itself. */
const QUIET = { "show-cars": false, "show-people": false };

const round = (v: number) => (Number.isFinite(v) ? Math.round(v * 1000) / 1000 + 0 : v);
const list = (all: Iterable<number>) => [...all].map(round).join(" ");
const short = (code: number) => (code >>> 0).toString(36);

/** What a view keeps, wherever it has it. */
function stateOf<T>(of: object, Kind: new () => T): T {
  const found = Object.values(of).find((v): v is T => v instanceof Kind);
  if (!found) throw new Error(`The view has no ${Kind.name}`);
  return found;
}

/** One story: every picture is a line, with what `says` tells of the view. */
class Steps {
  readonly lines: string[] = [];
  readonly keeps: { lens: Lens; indoors: Indoors; patches: Patches; live: Live; known: Known };
  /** How many lists there are on the card that were made since the story began. Thrown away ones do not count. */
  private made = 0;
  /** How often somebody wrote how wide or how high the picture is. */
  resized = 0;
  private readonly back: () => void;
  constructor(
    readonly s: Studio,
    private readonly says: (own: Steps) => string,
    tick = TICK,
  ) {
    const { view, card } = s;
    this.keeps = {
      lens: stateOf(view, Lens),
      indoors: stateOf(view, Indoors),
      patches: stateOf(view, Patches),
      live: stateOf(view, Live),
      known: stateOf(view, Known),
    };
    const { gl } = card;
    const { createBuffer, deleteBuffer } = gl;
    gl.createBuffer = () => {
      this.made++;
      return createBuffer.call(gl);
    };
    gl.deleteBuffer = (b) => {
      this.made--;
      deleteBuffer.call(gl, b);
    };
    let ticks = 0;
    const { canvas } = view;
    // A browser throws the whole picture away when somebody writes one of these, also when it stays the same.
    const sides = (["width", "height"] as const).map((side) => {
      let long = canvas[side];
      const set = (now: number) => {
        long = now;
        this.resized++;
      };
      Object.defineProperty(canvas, side, { get: () => long, set, configurable: true });
      return () => Object.defineProperty(canvas, side, { value: long, writable: true });
    });
    const { clientWidth, clientHeight } = canvas;
    const { spare, covered, detail, flashes } = view;
    const { terrain } = this.keeps.known;
    vi.mocked(performance.now).mockImplementation(() => s.now * 1000 + ticks++ * tick);
    this.back = () => {
      Object.assign(gl, { createBuffer, deleteBuffer });
      for (const plain of sides) plain();
      this.keeps.known.terrain = terrain;
      Object.assign(view, { spare, covered, detail, flashes });
      this.screen(clientWidth, clientHeight, 1);
      vi.mocked(performance.now).mockImplementation(() => s.now * 1000);
    };
  }
  /** So many pictures. */
  next(times = 1, name = "") {
    const { s } = this;
    for (let k = 0; k < times; k++) {
      s.now += EVERY;
      s.view.draw(s.now * 1000);
      const what = k === 0 && name ? `${name}: ` : "";
      this.lines.push(`${what}${this.says(this)}, ${this.made} lists`);
    }
  }
  /**
   * All the land goes up to the east and to the south, only for the view. The middle of a city is flat, and there nothing that stands at
   * a wrong height would show. The heights of a city only go as far as its hills, so this is a grid of its own.
   */
  tilts() {
    const { x0, y0, x1, y1 } = this.s.view.bounds;
    const cell = 50;
    const [wide, high] = [x1 - x0, y1 - y0].map((v) => Math.ceil(v / cell) + 2) as [number, number];
    const up = Float32Array.from({ length: wide * high }, (_, i) => {
      return 3 + (i % wide) * 2 + Math.floor(i / wide) * 1.2;
    });
    this.keeps.known.terrain = { x: x0, y: y0, cell, wide, high, up };
  }
  screen(clientWidth: number, clientHeight: number, devicePixelRatio: number | undefined) {
    Object.assign(this.s.view.canvas, { clientWidth, clientHeight });
    Object.assign(window, { devicePixelRatio });
  }
  /** What a story changed that the next world does not change back. */
  ends(): string[] {
    this.back();
    return this.lines;
  }
}

/** The shops that are ready, the one they are in, and what there is of a car park. */
function saysIndoors({ keeps: { indoors: i, live } }: Steps): string {
  const rooms = [...i.rooms].map(
    ([key, r]) => `${key} ${r.broken} since ${round(r.since)} waits ${round(r.waits)}`,
  );
  const { parking: p } = i;
  const parts = p?.parts.map(({ on, seen }) => `${on} ${round(seen)}`).join(", ");
  const { garage = null, level = 0, storey = { low: 0, high: 0 } } = live.alive ?? {};
  return [
    `in ${i.shop?.unit.key ?? "none"} gone ${round(i.gone)} within ${round(i.within)}`,
    `beside ${i.beside.map((b) => b.unit.key).join(" ") || "none"} rest ${i.rest?.of ?? "none"}`,
    `rooms ${rooms.join("; ") || "none"}`,
    `floor ${p ? `${p.floor} [${parts}]` : "none"} of ${[...i.parkParts.keys()].join(" ") || "none"}`,
    `ramp ${i.ramp.floor} ${round(i.ramp.seen)}`,
    `life ${garage?.key ?? "none"} ${list([level, storey.low, storey.high])}`,
  ].join(" | ");
}
/** Through a car park building, from the street up to the roof and down again. */
function carPark(s: Studio): string[] {
  const [g] = s.known.garages.all;
  if (!g) throw new Error("no car park");
  const [a, b] = [g.door[0] + 5, 6];
  const { hero, me } = s.play(...g.toMap(a, b), QUIET);
  const own = new Steps(s, saysIndoors);
  own.tilts();
  const stands = (part: number, floor: number, times = 1, name = "") => {
    const isRamp = part > 0;
    const [x, y] = isRamp ? g.toMap(g.a0 + part * (g.a1 - g.a0), g.strip + 3) : g.toMap(a, b);
    for (let k = 0; k < times; k++) {
      Object.assign(hero, { x, y, h: (floor + part) * g.storey, z: 0 });
      own.next(1, k === 0 ? name : "");
    }
  };
  stands(0, 0, 2, "on the street");
  for (let floor = 0; floor < g.floors; floor++) {
    for (const part of [0.2, 0.45, 0.52, 0.6, 0.7, 0.97]) stands(part, floor, 1, `up ${part}`);
    // The ramp that they came from comes in bit by bit.
    stands(0, floor + 1, floor === 0 ? 12 : 3, `on floor ${floor + 1}`);
  }
  for (const part of [0.8, 0.6, 0.3]) stands(part, g.floors - 1, 1, `down ${part}`);
  stands(0, g.floors - 1, 2, "below the roof");
  // Up in the air they are not a floor higher yet, but nearly.
  Object.assign(hero, { h: (g.floors - 1) * g.storey, z: g.storey * 0.6 });
  own.next(1, "they jump");
  for (const [part, floor] of [
    [0.4, 0],
    [0.02, g.floors],
  ] as const) {
    const [x, y] = g.toMap(g.a0 + 0.5 * (g.a1 - g.a0), g.strip + 3);
    Object.assign(hero, { x, y, h: (floor + part) * g.storey, z: g.storey * 0.25 });
    own.next(1, floor === 0 ? "they jump on a ramp" : "they jump on the roof, over a ramp");
    Object.assign(hero, { z: g.storey * 0.6 });
    own.next(1, "higher");
  }
  const left = g.bays.find((o) => o.floor === 0);
  if (!left) throw new Error("no car in there");
  stands(0, 0, 1, "down on the street");
  me.taken.add(left.key);
  stands(0, 0, 2, "a car is gone");
  s.view.detail = detailOf(2);
  stands(0, 0, 2, "another detail");
  const [x, y] = g.toMap(a, -9);
  Object.assign(hero, { x, y, h: 0, z: 0 });
  own.next(2, "outside");
  me.taken.delete(left.key);
  return own.ends();
}

/** Into a shop where things break and burn, out again, before one that is open to the street, and away. */
function shops(s: Studio): string[] {
  const unit = s.known.open.find((u) => !u.mall && u.wide > 5);
  if (!unit) throw new Error("no shop");
  const { hero, me, town } = s.play(...onMapOf(unit, unit.wide / 2, -3), QUIET);
  // What takes long to make is made again less often.
  const own = new Steps(s, saysIndoors, SLOW);
  own.tilts();
  const goes = (inwards: number, times: number, name: string) => {
    [hero.x, hero.y] = onMapOf(unit, unit.wide / 2, inwards);
    own.next(times, name);
  };
  own.next(3, "before the door");
  goes(3, 8, "in");
  const { inside } = me;
  if (!inside) throw new Error("not in the shop");
  // One thing in every picture: the shop may not be made again that often.
  const [x, y] = [hero.x, hero.y];
  for (const piece of inside.pieces.filter((p) => !p.wall).slice(0, 7)) {
    town.stands.take(piece.key, x, y);
    own.next(1, "something breaks");
  }
  own.next(4);
  const [bx, by] = onMapOf(unit, unit.wide / 2, 4);
  const pool = { h: 0, left: 5, by: null, shop: inside.id, wide: 2.6 };
  town.systems.shells.pools.push({ ...pool, x: bx, y: by });
  own.next(12, "it burns");
  goes(-3, 8, "out");
  opens(me, unit);
  goes(-1, 6, "it is open to the street");
  goes(-5, 8, "away from it");
  goes(3, 6, "in it again");
  const isIn = (u: Unit, name: string, times: number) => {
    [hero.x, hero.y] = onMapOf(u, u.wide / 2, 3);
    own.next(times, name);
  };
  // In the same house the roof stays off. In another one it only goes now.
  const beside = s.known.open.find((u) => u !== unit && u.house === unit.house && !u.mall);
  const far = s.known.open.find((u) => Math.hypot(u.x - unit.x, u.y - unit.y) > 150);
  if (!beside || !far) throw new Error("no shop beside it, or none far from there");
  isIn(beside, "in the one beside it", 4);
  isIn(far, "in one far from there", 8);
  // After a while they do not know the first ones any more.
  for (const key of [unit.key, beside.key]) {
    me.shops.delete(key);
    own.next(1, "one shop less");
  }
  s.view.stopPlay();
  own.next(1, "nobody plays");
  s.view.peek(far);
  own.next(7, "a look into it");
  s.view.peek(null);
  own.next(2, "no look any more");
  return own.ends();
}
/** Breaks the front of a shop. */
function opens({ town: { stands } }: World, unit: Unit) {
  stands.take(frontKey(unit), unit.x, unit.y);
  for (const p of stands.roomIn(unit).pieces.filter((o) => o.wall)) {
    stands.take(p.key, unit.x, unit.y);
  }
}

/** Where the camera hangs, how big the picture is, and what it knows of who plays. */
function saysCamera({ s: { view, now }, keeps: { lens: l }, resized }: Steps): string {
  const { camera: c, canvas, play } = view;
  return [
    `at ${list([c.x, c.y, c.height])}`,
    `size ${canvas.width}x${canvas.height} of ${l.width}x${l.height} written ${resized}`,
    `pixel ${list([l.pixel.now, l.pixel.wish, l.pixel.since])}`,
    `floor ${l.level ?? "none"} ${list([l.storey.now, l.storey.from, l.storey.since])} climb ${round(l.climb)}`,
    `zoom ${list([l.zoom, l.zoomed])} aimed ${list([l.aimed.times, l.aimed.at])}`,
    `drove ${l.drove} woke ${l.woke} ${round(l.wakes)}`,
    `step ${round(view.stepAt(now))} ships ${round(play?.town.systems.ships.clock ?? 0)}`,
  ].join(" | ");
}
/** How sharp the picture is from every height, on every kind of screen. */
function screens(s: Studio, city: City): string[] {
  const { x, y } = testSpot(city);
  s.over(x, y, 300, { ...QUIET, "show-things": false });
  const own = new Steps(s, saysCamera);
  for (const height of [440, 460, 1390, 1410, 1700, 449, 451, 300]) {
    s.view.camera.height = height;
    own.next(5, `from ${height}`);
  }
  // Who zooms quickly over a border and back: nothing changes.
  for (const height of [500, 300, 500, 300]) {
    s.view.camera.height = height;
    own.next(1, `for a moment from ${height}`);
  }
  for (const n of [0, 2, 3]) {
    s.view.detail = detailOf(n);
    own.next(5, `detail ${n}`);
  }
  // With more detail than usual a pixel up close is as small as one from far away, and then the last border does not show.
  s.view.detail = detailOf(USUAL_DETAIL);
  for (const [wide, high, sharp] of [
    [390, 844, 3],
    [390, 844, 1.5],
    [391, 845, undefined],
    // As when the bar of a browser comes: only the height is another one.
    [391, 700, undefined],
    [1, 1, 1],
  ] as const) {
    own.screen(wide, high, sharp);
    for (const height of [300, 1390, 1410]) {
      s.view.camera.height = height;
      own.next(5, `${wide}x${high} at ${sharp} from ${height}`);
    }
  }
  return own.ends();
}
/** The camera over somebody who walks, drives, aims, wakes up, and whose clock goes back. */
function camera(s: Studio, city: City): string[] {
  const { x, y } = testSpot(city);
  const { hero, me, town } = s.play(x, y, QUIET);
  const { view } = s;
  const own = new Steps(s, saysCamera);
  own.next(3, "stands there");
  s.wish({ toward: 0.4, push: 1, run: true });
  own.next(10, "runs");
  s.wish();
  own.next(4, "stands still");
  view.covered = { right: 0.4, bottom: 0.3 };
  own.next(6, "a panel over the screen");
  view.covered = { right: 0, bottom: 0 };
  own.screen(390, 844, 1);
  own.next(8, "a tall screen");
  me.woke++;
  own.next(14, "wakes up there");
  // To the end of it: over a second it waits, and then it takes three and a half.
  for (let k = 0; k < 22; k++) {
    own.next(1, k === 0 ? "comes up" : "");
    s.run(0.2);
  }
  own.screen(640, 360, 1);
  me.woke++;
  view.flashes = false;
  own.next(4, "wakes up without movement");
  view.zoomBy(1.7);
  own.next(16, "looks from further");

  me.fight.wear(ARMS.map(() => 50));
  for (const arm of ["pistol", "sniper"] as const) {
    me.fight.armed = numberOfArm(arm);
    s.wish({ aim: 0.3 });
    own.next(8, `aims with a ${arm}`);
    s.wish();
    for (let k = 0; k < 9; k++) {
      own.next(1, k === 0 ? "does not aim any more" : "");
      s.run(0.25);
    }
  }
  s.wish({ aim: 0.3 });
  own.next(3, "aims, and gets in a car");
  s.wish();
  me.fight.armed = 0;

  const car = town.free(vehicleOf("merrow"), [200, 60, 60], 0.4, hero.x, hero.y, 0);
  hero.car = Object.assign(car, { driven: true });
  own.next(4, "in a car");
  // From a certain speed they look no further ahead. It is put back every time, or it would hit something.
  const from = { x: car.x, y: car.y, dir: car.dir };
  for (const vx of [6, 14, 30, 60]) {
    for (let k = 0; k < 5; k++) {
      Object.assign(car, { ...from, vx, vy: vx / 3 });
      own.next(1, k === 0 ? `at ${vx} metres a second` : "");
    }
  }
  // Aiming out of a car changes nothing: from there they see far enough.
  me.fight.armed = numberOfArm("pistol");
  s.wish({ aim: 0.3 });
  own.next(4, "aims in the car");
  s.wish();
  hero.car = null;
  Object.assign(hero, { x: x + 400, y: y + 30 });
  own.next(5, "far from there at once");
  Object.assign(hero, { x, y });
  for (let k = 0; k < 6; k++) {
    Object.assign(hero, { h: -3 });
    own.next(1, k === 0 ? "down in a drain" : "");
  }
  for (let k = 0; k < 4; k++) {
    Object.assign(hero, { h: 3 });
    own.next(1, k === 0 ? "up in the air" : "");
  }
  Object.assign(hero, { h: 0 });
  own.next(4, "on the street");
  // In a shop the camera hangs right above them, also when they run.
  const unit = s.known.open.find((u) => !u.mall && u.wide > 5);
  if (!unit) throw new Error("no shop");
  [hero.x, hero.y] = onMapOf(unit, unit.wide / 2, 3);
  own.next(2, "in a shop");
  s.wish({ toward: 0.4, push: 1, run: true });
  own.next(4, "runs in there");
  s.wish();
  Object.assign(hero, { x, y });
  own.next(3, "out of it");
  // The device of the owner went on from a save.
  s.now -= 5;
  own.next(4, "the clock goes back");
  s.now += 3;
  own.next(3, "the clock jumps ahead");
  return own.ends();
}
/** On the stairs of the metro, floor by floor. */
function floors(s: Studio, city: City): string[] {
  const { stations = [], lines = [] } = city.islands[0]?.transit ?? {};
  const own = stations.find((o) => lines[o.line]?.system === "metro");
  if (!own) throw new Error("no metro");
  const { me, hero } = s.play(own.x, own.y, QUIET);
  const { travels } = me;
  if (!travels) throw new Error("no trains");
  const steps = new Steps(s, saysCamera);
  steps.tilts();
  steps.next(2, "on the street");
  const walk = travels.walkOf(0, own.stop);
  const floor = own.floors.findIndex((f) => f.kind === "platform");
  const { x, y, at } = walk.onPlatform(own, floor, own.x, own.y);
  Object.assign(hero, { x, y });
  travels.now = { kind: "station", island: 0, stop: own.stop, walk, at };
  steps.next(14, "on a platform");
  const { level } = travels;
  if (!level) throw new Error("on no floor");
  s.pretend(travels, "level", { ...level, value: "metro" } as typeof level);
  steps.next(5, "in the halls");
  s.pretend(travels, "level", null as never);
  travels.now = null;
  hero.h = 0;
  steps.next(13, "on the street again");
  return steps.ends();
}

/** Which patches of small things there are, in their order, and which of them have to be made again. */
function saysPatches({ s, keeps: { patches: p } }: Steps): string {
  const all = [...p.things].map(([key, t]) => {
    const born = Number.isFinite(t.born) ? "" : t.born > 0 ? " unseen" : " old";
    return `${key}${born}${t.used === p.frame ? "" : ` ${t.used - p.frame}`}`;
  });
  const { waiting, things } = s.view.stats;
  const [first] = p.things.values();
  return [
    `first ${list(Object.values(first?.bounds ?? {}))}`,
    `${p.things.size} there: ${all.slice(0, 6).join(", ")}, last ${all.slice(-3).join(", ")}`,
    `stale ${p.stale.size}: ${[...p.stale].slice(0, 4).join(" ")}`,
    `half ${p.half?.key ?? "none"} with ${p.examples}`,
    `waiting ${waiting} drawn ${things}`,
  ].join(" | ");
}
/** Closer and closer, with a few milliseconds for each picture, then other examples, and something that breaks. */
function patches(s: Studio, city: City): string[] {
  const { x, y } = testSpot(city);
  const look: Settings = { ...QUIET, "detail-distance": 700 };
  s.over(x, y, 3000, look);
  const { view } = s;
  const own = new Steps(s, saysPatches);
  view.spare = 1;
  own.next(2, "too high for any");
  view.camera.height = 2599;
  own.next(8, "from where they are made ahead");
  view.camera.x += 200;
  own.next(4, "a bit further, still high");
  view.camera.height = 260;
  own.next(20, "close by");
  view.detail = detailOf(2);
  own.next(8, "with more round the screen");
  view.look = { ...view.look, "show-cars": true };
  own.next(8, "with parked cars");
  view.camera.x += 900;
  own.next(6, "somewhere else, halfway through that");
  view.camera.x -= 900;
  own.next(6, "back");
  view.spare = Number.POSITIVE_INFINITY;
  own.next(2, "all at once");

  // Somebody plays, and things are taken away round them.
  view.look = { ...view.look, "show-cars": false };
  view.startPlay();
  const { play } = view;
  if (!play) throw new Error("nobody plays");
  own.next(3, "somebody plays");
  view.spare = 0.4;
  const { known } = own.keeps;
  const [here] = [...known.index.values()].filter(
    (p) =>
      p.x0 < view.camera.x && p.x1 > view.camera.x && p.y0 < view.camera.y && p.y1 > view.camera.y,
  );
  if (!here) throw new Error("no patch there");
  const { x0, x1, y0, y1 } = here;
  // On each side, just inside and just outside of the three metres that still count.
  for (const off of [2.5, 3.5]) {
    for (const [cx, cy] of [
      [x0 - off, (y0 + y1) / 2],
      [x1 + off, (y0 + y1) / 2],
      [(x0 + x1) / 2, y0 - off],
      [(x0 + x1) / 2, y1 + off],
    ] as const) {
      play.changed.push({ x: cx, y: cy });
      own.next(1, `something breaks ${off} beside it`);
    }
  }
  own.next(8);
  // They stop while some are out of date and one is half done: nothing of that may stay.
  play.changed.push({ x: (x0 + x1) / 2, y: (y0 + y1) / 2 }, { x: x1 + 1, y: y1 + 1 });
  own.next(1, "something breaks once more");
  view.stopPlay();
  own.lines.push(`nobody plays: ${saysPatches(own)}`);
  own.next(2);
  return own.ends();
}
/**
 * More patches than a view keeps. Somebody has to see a whole big city for that, so here most of them are empty: as if this view was
 * over them so many pictures ago.
 */
function tooMany(s: Studio, city: City): string[] {
  const { x, y } = testSpot(city);
  s.over(x, y, 260, { ...QUIET, "detail-distance": 700 });
  const own = new Steps(s, saysPatches);
  own.next(2, "a few streets");
  const kept = own.keeps.patches;
  const { things } = kept;
  const { gl } = s.card;
  const empty = () => makeMesh(gl, new Uint8Array(0), []);
  let made = 0;
  const fills = (upTo: number) => {
    while (things.size < upTo) {
      things.set(`far:${made}`, {
        ...{ sprites: empty(), shades: empty(), glows: empty(), signs: empty(), solids: empty() },
        ...{ upTo: [], bounds: { x0: 9e6, y0: 9e6, x1: 9e6, y1: 9e6 }, born: 0 },
        // Some a bit less long ago than when they go, and some a bit longer.
        used: kept.frame - 100 - (made++ % 40),
      });
    }
  };
  fills(700);
  own.next(2, "as many as it keeps");
  fills(701);
  own.next(3, "one more than it keeps");
  // Twice as many as there are on the screen always stay.
  s.view.detail = { ...s.view.detail, ahead: 5000 };
  own.next(1, "a very big screen");
  const seen = [...things.values()].filter((t) => t.used === kept.frame).length;
  fills(2 * seen);
  own.next(2, "twice as many as on that screen");
  fills(2 * seen + 1);
  own.next(3, "one more than that");
  return own.ends();
}

/** What the traffic and all that lives hear of the moment. */
function saysLife({ s: { view }, keeps: { live } }: Steps): string {
  const { flow, stats } = view;
  const { alive } = live;
  if (!flow || !alive) return "nothing lives";
  const has = (["gone", "dolls", "strays", "mess", "shop", "hall", "sea", "sails"] as const).map(
    (name) => `${name} ${alive[name] === null ? "no" : "yes"}`,
  );
  return [
    `cars ${round(flow.cars)} walkers ${round(flow.walkers)} hour ${round(flow.hour)} wet ${round(flow.people.wet)}`,
    `dark ${round(alive.dark)} calm ${alive.calm} until ${round(live.until - view.clock * 1000)}`,
    has.join(" "),
    `bites ${live.bites.length} alive ${stats.alive} in ${round(stats.living)} drawn in ${stats.calls}`,
    `boxes ${live.living.count} low ${live.low.count} inner ${live.inner.count}`,
  ].join(" | ");
}
/** A shop that is open to the street and a bite out of a house, from closer and closer: from so many metres they are drawn. */
function fromAfar(s: Studio): string[] {
  const unit = s.known.open.find((u) => !u.mall && u.wide > 5);
  if (!unit) throw new Error("no shop");
  const { x, y } = unit;
  const { hero, me, town, flow } = s.play(x, y, QUIET);
  const { stands } = town;
  opens(me, unit);
  const plain = [...flow.finder.housesIn(x - 60, y - 60, x + 60, y + 60)].find(
    (h) => stands.unitsOf(h).length === 0 && !stands.garages.of(h),
  );
  if (!plain) throw new Error("no house without shops");
  const front = [
    plain.x + (plain.uy * plain.depth) / 2,
    plain.y - (plain.ux * plain.depth) / 2,
  ] as const;
  for (const name of bitesAt(plain, stands.blocksOf(plain), [front], 1, null)) {
    stands.take(name, ...front);
  }
  const own = new Steps(s, saysLife);
  // The map looks for houses in big squares, so it is not one border at exactly so many metres.
  for (let far = 140; far > 0; far -= 6) {
    const [px, py] = onMapOf(unit, unit.wide / 2, -far);
    Object.assign(hero, { x: px, y: py, h: 0 });
    Object.assign(s.view.camera, { x: px, y: py });
    own.next(1, `from ${far} metres`);
  }
  return own.ends();
}
/** The street at every hour and from every height, for whoever only looks and for who plays. */
function streets(s: Studio, city: City): string[] {
  const { x, y } = testSpot(city);
  s.over(x, y, 200, { traffic: 40, walkers: 40, weather: "rain" });
  const { view } = s;
  const own = new Steps(s, saysLife);
  const looks = (look: Settings, name: string, times = 1) => {
    view.look = { ...view.look, ...look };
    own.next(times, name);
  };
  for (const hour of [4.9, 5, 6.9, 7, 20.9, 21, 23.5]) looks({ "time-of-day": hour }, `${hour}`);
  for (const height of [519, 521, 1599, 1601]) {
    view.camera.height = height;
    own.next(1, `from ${height}`);
  }
  view.camera.height = 200;
  looks({ "show-cars": false }, "no cars");
  looks({ "show-people": false }, "no people either");
  looks({ "show-cars": true }, "only cars");
  looks({ lightning: true, "show-people": true }, "lightning");
  view.flashes = false;
  own.next(1, "no flashes");
  view.flashes = true;
  view.spare = 2;
  own.next(2, "two milliseconds");
  view.camera.height = 45;
  view.startPlay();
  own.next(3, "somebody plays");
  looks(QUIET, "alone on the street", 3);
  view.stopPlay();
  own.next(1, "nobody plays");
  return own.ends();
}

/** Two islands with hills, a railway and all else on their lines, and one that is flat and has no beach. */
const HILLS = {
  ...{ ...PLAIN, "island-count": 2, "hub-size": 2.5, hilliness: "hilly", railway: true },
  "transit-mix": "tram-and-express-and-metro",
};
const FLAT = { ...PLAIN, "island-count": 1, "hub-size": 1.5, "beach-coast": 0 };
/** What is on the card after each part of a city came in: how much of everything, where that is, and one number for all bytes. */
function builds(s: Studio): string[] {
  const { view, card, now } = s;
  const { gl } = card;
  const { bufferData, texImage2D } = gl;
  const laid = stateOf(view, Laid);
  const lines: string[] = [];
  let bytes = 0;
  let textures: string[] = [];
  Object.assign(gl, {
    bufferData: (kind: number, data: ArrayBufferView, usage: number) => {
      if (usage === gl.STATIC_DRAW) bytes = (bytes + codeOf(data)) | 0;
      (bufferData as (...given: unknown[]) => void).call(gl, kind, data, usage);
    },
    texImage2D: (...all: unknown[]) => {
      const says = all.map((v) =>
        ArrayBuffer.isView(v) ? short(codeOf(v)) : typeof v === "number" ? v : "a sheet",
      );
      textures.push(says.join(","));
      (texImage2D as (...given: unknown[]) => void).apply(gl, all);
    },
  });
  const says = (name: string) => {
    const lists = Object.entries({ ...laid, ...laid.bridges }).flatMap(([what, all]) => {
      const own: (Layer & { floor?: number; born?: number })[] = Array.isArray(all)
        ? all
        : typeof all === "object" && all && "mesh" in all
          ? [all]
          : [];
      if (own.length === 0) return [];
      const where = own.map(({ mesh, bounds: b, runs = [], floor = "", born }) => {
        const at = runs.flatMap((r) => [r.first, r.count, ...Object.values(r.bounds)]);
        const rises = born === undefined ? "" : round(born - now * 1000);
        return `${mesh.count} ${list(Object.values(b))} ${floor} ${rises} ${list(at)}`;
      });
      const high = [...new Set(own.map(({ floor }) => floor))].filter((f) => f !== undefined);
      const on = high.length > 0 ? ` on ${high.sort((a, b) => a - b).join(" ")}` : "";
      return [`${what} ${own.length}${on} ${short(hashText(where.join()))}`];
    });
    lines.push(`${name}: ${lists.join(", ")} | dug ${laid.dug} | ${short(bytes)}`);
    if (textures.length > 0) lines.push(`textures: ${textures.join(" ")}`);
    [bytes, textures] = [0, []];
  };
  const looksBelow = (city: City) => {
    const line = city.islands[0]?.transit.lines.find((l) => l.system === "metro");
    if (!line) return;
    view.camera = { x: line.path[0] ?? 0, y: line.path[1] ?? 0, height: 120 };
    view.look = { ...view.look, ...QUIET, "show-things": false, "show-level": "metro" };
    view.draw(now * 1000);
    says("somebody looks at the metro");
    view.look = { ...view.look, "show-level": "all" };
  };
  for (const [name, settings] of Object.entries({ hills: HILLS, flat: FLAT })) {
    const city = makeCity({ ...defaults(), ...settings });
    view.clear();
    for (const step of stepsOf(city)) {
      view.add(step);
      says(`${name}, ${step.type}`);
    }
    looksBelow(city);
    view.revive();
    says("the card was lost");
    looksBelow(city);
  }
  Object.assign(gl, { bufferData, texImage2D });
  return lines;
}

export const STORIES = {
  ...{ carPark, shops, screens, camera, floors, patches, tooMany, streets, fromAfar },
  // After this one the view has another city.
  builds,
} satisfies Record<string, (s: Studio, city: City) => string[]>;
