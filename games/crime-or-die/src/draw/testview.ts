/**
 * For tests: the view of the game with a city in it, on a card that draws nothing (`testcard.ts`). It has a clock of its own, so
 * a picture is the same every time and on every machine.
 */
import { vi } from "vitest";
import { HANDS_OFF, STEP } from "../drive/car";
import { type City, defaults, hashText, type Settings } from "../map/index";
import { type Wish, World } from "../play/world";
import { diceOf } from "./meshes";
import { parkedIn } from "./props";
import { SOLID_BYTES, TILTED_BYTES } from "./solids";
import { Card, canvasOn, type Drawn, plainCanvas } from "./testcard";
import { CityView } from "./view";

/** What is about the moment: an empty street on a clear afternoon, where the clock stands still. */
export const STILL: Settings = {
  ...{ traffic: 0, walkers: 0, "time-of-day": 14, "day-length": 0 },
  ...{ weather: "clear", "weather-strength": 100, lightning: false },
};
/** Seconds between two pictures. */
const EVERY = 0.05;

/** One picture: what the card was told, and all boxes and pools of light that are made again for every picture. */
export interface Picture {
  calls: string[];
  boxes: string[];
}

export class Studio {
  readonly card = new Card();
  readonly view: CityView;
  /** Seconds on the only clock there is. */
  now = 100;

  /** Take it down again with `close`: other files run in the same process. */
  constructor(city: City) {
    if (typeof document === "undefined") {
      vi.stubGlobal("window", { devicePixelRatio: 1 });
      vi.stubGlobal("document", { createElement: plainCanvas });
    }
    vi.spyOn(performance, "now").mockImplementation(() => this.now * 1000);
    this.view = new CityView(canvasOn(this.card, 640, 360));
    // Nothing waits for the next picture, however long this one takes.
    this.view.spare = Number.POSITIVE_INFINITY;
    this.view.addCity(city);
    this.view.settle();
  }
  close() {
    vi.mocked(performance.now).mockRestore();
    vi.unstubAllGlobals();
  }

  /** Nobody plays: a look at the map from so high. */
  over(x: number, y: number, height: number, look: Settings = {}) {
    const { view } = this;
    this.wish();
    for (const back of this.pretended.splice(0)) back();
    view.stopPlay();
    view.look = { ...defaults(), ...STILL, ...look };
    view.flow?.restart();
    this.now += 10;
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
  run(seconds: number, each?: () => void) {
    for (let t = 0; t < seconds - 1e-9; t += EVERY) {
      this.now += EVERY;
      this.view.draw(this.now * 1000);
      each?.();
    }
  }
  /** One step further, and what it looks like then. `reach`: metres round whoever plays in which every box is written down. */
  shoot(reach = 8): Picture {
    this.now += STEP;
    this.reach = reach;
    this.from = { ...this.view.camera };
    return this.again();
  }
  private reach = 0;
  private from = { x: 0, y: 0, height: 0 };
  /** The same moment once more, from where the camera was before it. */
  again(): Picture {
    const { view, card, reach } = this;
    Object.assign(view.camera, this.from);
    card.clear();
    view.draw(this.now * 1000);
    const { calls, triangles, things, waiting, alive } = view.stats;
    const { x, y } = view.play?.focus() ?? view.camera;
    const counts = { calls, triangles, things, waiting, alive };
    return {
      calls: [...card.read(), `stats ${JSON.stringify(counts).replaceAll('"', "")}`],
      boxes: boxesOf(card.drawn, x, y, reach),
    };
  }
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
