/**
 * For tests: the view of the game with a city in it, on a card that draws nothing (`testcard.ts`). It has a clock of its own, so
 * a picture is the same every time and on every machine.
 */
import { vi } from "vitest";
import { HANDS_OFF, STEP } from "../drive/car";
import { parkedIn } from "../drive/parked";
import { middleNear } from "../map/middle";
import { hashText } from "../map/num";
import { defaults, type Settings } from "../map/settings";
import { diceOf } from "../map/spotdice";
import type { City } from "../map/types";
import type { Wish } from "../play/wish";
import { World } from "../play/world";
import type { Pass } from "./frame";
import { SOLID_BYTES, TILTED_BYTES } from "./solids";
import { Card, canvasOn, type Drawn, plainCanvas } from "./testcard";
import { CityView } from "./view";
import * as states from "./viewstate";
import { Spray, Waves } from "./water";
import { Sky } from "./weather";

/** What is about the moment: an empty street on a clear afternoon, where the clock stands still. */
const STILL: Settings = {
  ...{ traffic: 0, walkers: 0, "time-of-day": 14, "day-length": 0 },
  ...{ weather: "clear", "weather-strength": 100, lightning: false },
};
/** When every world begins, in seconds, and how long it is from one picture to the next. */
const [BEGINS, EVERY] = [110, 0.05];

/** One picture: what the card was told, and all boxes and pools of light that are made again for every picture. */
export interface Picture {
  calls: string[];
  boxes: string[];
}

/** Numbers, texts and so on, and objects with nothing else in them. */
const isPlain = (v: unknown): boolean => {
  if (typeof v !== "object" || v === null) return typeof v !== "function";
  return Object.getPrototypeOf(v) === Object.prototype && Object.values(v).every(isPlain);
};
/** One of the small objects in which a view keeps what it knows. That file can also have something else than classes. */
const isState = (v: unknown): v is object =>
  Object.values(states).some((K) => typeof K === "function" && v instanceof K);
/**
 * Remembers what something keeps in plain fields, and how long its lists are. Gives what puts all that back. So it does not matter how
 * those fields are called, or in which small object somebody puts them later: what is in an object of `viewstate.ts` counts as if the
 * view had it itself. Without that a world begins with what the one before it left there, such as its floor.
 */
function memoryOf(of: object): () => void {
  const all = Object.entries(of);
  const inside = all.flatMap(([, v]) => (isState(v) ? [memoryOf(v)] : []));
  const plain = structuredClone(Object.fromEntries(all.filter(([, v]) => isPlain(v))));
  const lists = all.flatMap(([k, v]) => (Array.isArray(v) ? [[k, v, v.length] as const] : []));
  return () => {
    for (const back of inside) back();
    Object.assign(of, structuredClone(plain));
    for (const [name, list, many] of lists) {
      list.length = Math.min(list.length, many);
      Object.assign(of, { [name]: list });
    }
  };
}

/** The numbers, words and yes or no in the fields of something, and of what is in there, so many steps deep. Gives what puts them back. */
function countsOf(of: object, deep: number, known: Set<unknown>): () => void {
  known.add(of);
  const all = Object.entries(of);
  const own = Object.fromEntries(all.filter(([, v]) => Object(v) !== v));
  const isMore = (v: unknown): v is object =>
    typeof v === "object" && v !== null && !known.has(v) && !ArrayBuffer.isView(v);
  const more = all.flatMap(([, v]) =>
    deep > 0 && isMore(v) && !Array.isArray(v) ? [countsOf(v, deep - 1, known)] : [],
  );
  return () => {
    for (const back of more) back();
    for (const [name, v] of Object.entries(own)) {
      if (!Object.is(Reflect.get(of, name), v)) Object.assign(of, { [name]: v });
    }
  };
}

export class Studio {
  readonly card = new Card();
  readonly view: CityView;
  /** Seconds on the only clock there is. */
  now = BEGINS;

  /** Take it down again with `close`: other files run in the same process. */
  constructor(city: City) {
    if (typeof document === "undefined") {
      vi.stubGlobal("window", { devicePixelRatio: 1 });
      vi.stubGlobal("document", { createElement: plainCanvas });
    } else {
      const { getContext } = plainCanvas();
      this.back = vi
        .spyOn(HTMLCanvasElement.prototype, "getContext")
        .mockImplementation(getContext as never);
    }
    vi.spyOn(performance, "now").mockImplementation(() => this.now * 1000);
    this.view = new CityView(canvasOn(this.card, 640, 360));
    // Nothing waits for the next picture, however long this one takes.
    this.view.spare = Number.POSITIVE_INFINITY;
    this.view.addCity(city);
    this.view.settle();
    this.fresh = memoryOf(this.view);
  }
  /** Has the view as it was when it just got its city. */
  private readonly fresh: () => void;
  private unthrown: (() => void) | null = null;
  /**
   * What comes now is the same as after the first time that somebody called this, whatever played in between: the traffic and the spray of
   * the sea throw the same dice again, and nobody played yet. Without it a picture is only the same after the same ones before it.
   */
  forgets() {
    const { flow, live, drawn, gl, city } = this.view;
    if (!flow) throw new Error("There is no city to forget things of");
    // Two steps deep: the traffic, its people, and their dice. Not the roads: they keep the lanes that they made, so they have to go on
    // counting, or two lanes have one number.
    this.unthrown ??= countsOf(flow, 2, new Set([city, this.view, flow.roads]));
    // Its cars and people only go when it is asked for another moment, and for who looks at a street without them nobody asks.
    Object.assign(flow, { cars: 0, walkers: 0 });
    flow.restart();
    flow.advance(BEGINS, { x0: 0, y0: 0, x1: 0, y1: 0 });
    this.unthrown();
    drawn.diving.count = 0;
    Object.assign(live, { spray: new Spray(), sprayed: 0 });
    // While nobody plays there is still the sea of whoever played last in here.
    drawn.waves = new Waves(gl);
    this.last = null;
  }
  private readonly back: { mockRestore: () => void } | null = null;
  close() {
    this.back?.mockRestore();
    vi.mocked(performance.now).mockRestore();
    vi.unstubAllGlobals();
  }

  /** Nobody plays: a look at the map from so high. */
  over(x: number, y: number, height: number, look: Settings = {}) {
    const { view } = this;
    this.wish();
    // The newest first: of what was pretended twice, only the oldest knows how it really was.
    for (const back of this.pretended.splice(0).reverse()) back();
    view.stopPlay();
    // Always the same moment, under a new sky, and nothing of the last one still fades or zooms.
    this.now = BEGINS;
    this.fresh();
    Object.assign(view, { sky: new Sky() });
    view.look = { ...defaults(), ...STILL, ...look };
    view.flow?.restart();
    Object.assign(view.camera, { x, y, height });
  }
  /** Somebody new walks around there, in a town where nothing happened yet. */
  play(x: number, y: number, look: Settings = {}) {
    const { view } = this;
    this.over(x, y, 45, look);
    view.others = [];
    // The traffic begins with the first picture, and whoever plays needs it to be there.
    view.flow?.advance(this.now, { x0: x - 60, y0: y - 40, x1: x + 60, y1: y + 40 });
    const me = view.startPlay((flow, rides) => new World(flow, x, y, parkedIn, diceOf, rides));
    if (!me) throw new Error("There is no city to play in");
    Object.assign(me.hero, { x, y });
    this.last = me;
    return { me, hero: me.hero, town: me.town, flow: me.flow };
  }
  private last: World | null = null;
  /** Somebody who played before, to ask where something is in this city: a new town takes half a second. */
  get known(): World {
    return this.last ?? this.play(0, 0).me;
  }
  private readonly pretended: (() => void)[] = [];
  /** Something of the city answers this, until the next one plays: all of them are in the same city. */
  pretend<T extends object, K extends keyof T>(of: T, name: K, value: T[K]) {
    const own = Object.getOwnPropertyDescriptor(of, name);
    Object.defineProperty(of, name, { value, configurable: true, writable: true });
    this.pretended.push(() => {
      if (own) Object.defineProperty(of, name, own);
      else delete of[name];
    });
  }
  /** What whoever plays wants from now on. */
  wish(wish: Partial<Wish> = {}) {
    this.view.wish = () => ({ ...HANDS_OFF, run: false, ...wish });
  }
  /** Time passes, with a picture every twentieth of a second. */
  run(seconds: number) {
    for (let t = 0; t < seconds - 1e-9; t += EVERY) {
      this.now += EVERY;
      this.view.draw(this.now * 1000);
    }
  }
  /** One step further, and what it looks like then. `reach`: metres round whoever plays in which every box is written down. */
  shoot(reach = 8): Picture {
    const { view, card } = this;
    this.now += STEP;
    card.clear();
    view.draw(this.now * 1000);
    const { calls, triangles, things, waiting, alive } = view.stats;
    const { x, y } = view.play?.focus() ?? view.camera;
    // From where those lists count.
    const from = middleNear(view.camera.x, view.camera.y);
    const counts = { calls, triangles, things, waiting, alive };
    return {
      calls: [...card.read(), `stats ${JSON.stringify(counts).replaceAll('"', "")}`],
      boxes: boxesOf(card.drawn, x - from.x, y - from.y, reach),
    };
  }
}

/**
 * Which of these passes drew something in the last picture, by their names. It stands between them and the view, until `stops`. `all`: a
 * list that `draw` walks.
 */
export function listens(all: readonly Pass[]): { drew: Set<string>; stops: () => void } {
  const [list, own, drew] = [all as Pass[], [...all], new Set<string>()];
  for (const [k, pass] of own.entries()) {
    list[k] = (me, f) => {
      if (k === 0) drew.clear();
      const { calls } = me.stats;
      pass(me, f);
      if (me.stats.calls > calls) drew.add(pass.name);
    };
  }
  return { drew, stops: () => void list.splice(0, own.length, ...own) };
}

/** One number for what is in a list for the card. */
export function codeOf(data: ArrayBufferView): number {
  const { buffer, byteOffset, byteLength } = data;
  // Most of them do not begin where a whole number can.
  const own = byteOffset % 4 === 0 ? buffer : buffer.slice(byteOffset, byteOffset + byteLength);
  const words = new Uint32Array(own, own === buffer ? byteOffset : 0, byteLength >> 2);
  let code = 0x811c9dc5;
  for (const word of words) code = Math.imul(code ^ word, 0x01000193);
  return code;
}

/** In centimetres, so the last bit of a sine never matters. And never `-0`. */
const cm = (v: number): number => Math.round(v * 100) / 100 + 0;
const hex = (...rgb: number[]) => `#${rgb.map((v) => v.toString(16).padStart(2, "0")).join("")}`;

/**
 * One line for every box that has an end at most `reach` metres from a spot, in the order in which they are drawn. How many there
 * are further away is in the line above them.
 *
 * - A box is a bar: `x,y x,y` its two ends, `bottom top`, the same at its other end when that differs, and `w` how wide it is.
 *   Then `g` how high the ground is there, its colour, and `p` its pattern. One that is turned in space has `s` its side, and its
 *   top, too.
 * - A pool of light is `o x,y`, then its direction, how long and how wide it is, its height, its colour, and how strong it is.
 */
export function boxesOf(drawn: readonly Drawn[], x: number, y: number, reach: number): string[] {
  const at = (px = 0, py = 0) => `${cm(px - x)},${cm(py - y)}`;
  const list = (all: readonly number[]) => all.map(cm).join(" ");
  const near = (px = 0, py = 0) => Math.hypot(px - x, py - y) <= reach;
  const seen: string[] = [];
  return drawn.flatMap(({ program, stride, data }, k) => {
    const floats = new Float32Array(data.buffer, data.byteOffset, data.byteLength / 4);
    const isBox = program.startsWith("SOLID");
    if (isBox && stride !== SOLID_BYTES && stride !== TILTED_BYTES) {
      throw new Error(`A box of ${stride} bytes is new here`);
    }
    const all: string[] = [];
    for (let from = 0; from < data.byteLength; from += stride) {
      const v = floats.subarray(from / 4, (from + stride) / 4 - 1);
      const [r = 0, g = 0, b = 0, last = 0] = data.subarray(from + stride - 4, from + stride);
      const [x0, y0, x1, y1, z0 = 0, z1 = 0, z2 = 0, z3 = 0, wide = 0, ground = 0, ...turned] = v;
      const colour = hex(r, g, b);
      if (!isBox) {
        if (near(x0, y0)) all.push(`o ${at(x0, y0)} ${list([...v].slice(2))} ${colour} ${last}`);
        continue;
      }
      if (!near(x0, y0) && !near(x1, y1)) continue;
      const [one, other] = [list([z0, z1]), list([z2, z3])];
      const line = [`${at(x0, y0)} ${at(x1, y1)}`, one, ...(one === other ? [] : [other])];
      line.push(`w${cm(wide)}`, ...(cm(ground) === 0 ? [] : [`g${cm(ground)}`]));
      line.push(colour, ...(last === 0 ? [] : [`p${last}`]));
      if (turned.length > 0) line.push(`s${list(turned)}`);
      all.push(line.join(" "));
    }
    // All colours in their order, also of what is further away: another one first is another number.
    const colours = data.filter((_, i) => i % stride >= stride - 4).join();
    const code = hashText(colours).toString(36);
    const title = `-- list ${k + 1}: ${data.byteLength / stride} of ${stride} bytes, colours ${code}`;
    // The metro is drawn twice in a picture: see `under` in `CityView.draw`.
    const own = `${data.byteLength} ${code} ${all.join()}`;
    const same = seen.indexOf(own);
    seen.push(own);
    return same >= 0 && all.length > 0 ? [`${title}, as list ${same + 1}`] : [title, ...all];
  });
}
