/**
 * One view from its first city to its last: somebody looks, takes the metro and walks, the browser takes the graphics memory back, the
 * city goes, comes again, and then there is another one. `frames.test.ts` begins every picture from the same point. This is about what a
 * view keeps from one moment to the next, and what it makes again.
 *
 * `viewlife.json` has two rows for each moment: what the card was told for the picture, as one number (see `testcard.ts` for what counts),
 * and what was made on it and thrown away since the moment before. When a change is meant, store them again as `map/testpins.ts` says:
 * `PINS=write npx vitest run src/draw/viewlife.test.ts`. To see what is another picture, print `studio.shoot().calls` on both sides.
 */
import { afterAll, beforeAll, describe, expect, test, vi } from "vitest";
import { parkedIn } from "../drive/parked";
import { makeCity } from "../map/generate";
import { hashText } from "../map/num";
import { defaults } from "../map/settings";
import { diceOf } from "../map/spotdice";
import { pinsIn } from "../map/testpins";
import type { City } from "../map/types";
import { PLAIN, testSpot } from "../play/testspot";
import { World } from "../play/world";
import { Studio } from "./testview";

vi.setConfig({ testTimeout: 60_000, hookTimeout: 180_000 });
const holds = pinsIn(new URL("./viewlife.json", import.meta.url));

/** What the card has, and how that came: `+` made, `-` thrown away. */
class Stock {
  private made: Record<string, number> = {};
  /** Buffers that are there now, of those that came since this one looks. */
  readonly buffers = new Set<object>();
  constructor(gl: WebGL2RenderingContext) {
    this.counts(gl, "createBuffer", "+buffers", (b) => this.buffers.add(b as object));
    this.counts(gl, "createVertexArray", "+shapes");
    this.counts(gl, "createTexture", "+textures");
    this.counts(gl, "createProgram", "+programs");
    this.counts(gl, "deleteVertexArray", "-shapes");
    const { deleteBuffer, bufferData } = gl;
    gl.deleteBuffer = (b) => {
      this.add("-buffers", 1);
      this.buffers.delete(b as object);
      deleteBuffer.call(gl, b);
    };
    // What a picture fills again is in the picture.
    const fills = bufferData as (kind: number, data: ArrayBufferView, usage: number) => void;
    gl.bufferData = ((kind: number, data: ArrayBufferView, usage: number) => {
      if (usage === gl.STATIC_DRAW) this.add("+bytes", data.byteLength);
      fills.call(gl, kind, data, usage);
    }) as typeof bufferData;
  }
  private add(what: string, much: number) {
    this.made[what] = (this.made[what] ?? 0) + much;
  }
  private counts(
    gl: WebGL2RenderingContext,
    name:
      | "createBuffer"
      | "createVertexArray"
      | "createTexture"
      | "createProgram"
      | "deleteVertexArray",
    what: string,
    also: (out: unknown) => void = () => {},
  ) {
    const own = gl[name] as (...given: unknown[]) => unknown;
    Object.assign(gl, {
      [name]: (...given: unknown[]) => {
        const out = own.apply(gl, given);
        this.add(what, 1);
        also(out);
        return out;
      },
    });
  }
  /** Since the last time that somebody asked. */
  since(): string {
    const all = Object.entries(this.made).sort(([a], [b]) => (a < b ? -1 : 1));
    this.made = {};
    return all.map(([what, n]) => `${n > 0 ? what : `no ${what}`} ${n}`).join(", ") || "nothing";
  }
}

/** One small island with everything on its lines. Making a city and handing it to the card is nearly all the time this takes. */
const SMALL = { "island-count": 1, "hub-size": 2.5, "transit-mix": "tram-and-express-and-metro" };
const cityOf = (seed: string): City => makeCity({ ...defaults(), ...PLAIN, ...SMALL, seed });

/** Every moment by its name, in the order in which they came. */
const moments: Record<string, { picture?: string; made: string }> = {};
/** How many buffers there are each time that the view has no city. */
const empty: number[] = [];

let studio: Studio;
beforeAll(() => {
  const [first, second] = [cityOf("h"), cityOf("k")];
  studio = new Studio(first);
  const { view, card } = studio;
  const stock = new Stock(card.gl);
  const makes = (name: string) => {
    moments[name] = { made: stock.since() };
  };
  const shoots = (name: string) => {
    const { calls } = studio.shoot();
    const picture = `${calls.length} lines, ${hashText(calls.join("\n")).toString(36)}`;
    moments[name] = { picture, made: stock.since() };
  };
  /** From above, and then the halls of the metro. Only what this says is another one: all else is as the last moment left it. */
  const looks = (when: string, city: City) => {
    const { x, y } = testSpot(city);
    const { look } = view;
    view.camera = { x, y, height: 300 };
    shoots(`${when}: from above`);
    const line = city.islands[0]?.transit.lines.find((l) => l.system === "metro");
    if (!line) throw new Error("No metro in this city");
    const [px = 0, py = 0] = line.path;
    view.camera = { x: px, y: py, height: 120 };
    view.look = { ...look, "show-level": "metro" };
    shoots(`${when}: the metro`);
    view.look = look;
  };
  const walks = (city: City) => {
    const { x, y } = testSpot(city);
    view.camera = { x, y, height: 45 };
    // The traffic begins with the first picture, and whoever plays needs it to be there.
    view.flow?.advance(studio.now, { x0: x - 60, y0: y - 40, x1: x + 60, y1: y + 40 });
    const me = view.startPlay((flow, rides) => new World(flow, x, y, parkedIn, diceOf, rides));
    studio.run(1);
    return me as World;
  };

  // Only once: this also puts back what a view knows.
  studio.over(0, 0, 300);
  stock.since();
  looks("first city", first);
  const me = walks(first);
  shoots("first city: somebody walks");
  // As in a bed of a hospital: the camera is very close, and only goes up after a while. Unless they turn the wheel.
  me.woke++;
  studio.run(0.2);
  shoots("first city: they wake up");
  view.zoomBy(0.6);
  studio.run(1);
  shoots("first city: they look closer");

  view.revive();
  makes("the card was lost");
  shoots("after that: they still walk there");
  view.stopPlay();
  looks("after that", first);

  for (const [when, city] of [
    ["the same city again", first],
    ["another city", second],
  ] as const) {
    view.clear();
    empty.push(stock.buffers.size);
    makes(`${when}: the last one goes`);
    view.addCity(city);
    view.settle();
    makes(`${when}: it comes`);
    looks(when, city);
    walks(city);
    shoots(`${when}: somebody walks, as close as before`);
  }
  view.clear();
  empty.push(stock.buffers.size);
  makes("at the end");
});
afterAll(() => studio.close());

describe("the life of a view", () => {
  test("is what it was: every picture, and what is made for it", () => {
    for (const [name, moment] of Object.entries(moments)) holds(name, moment);
  });
  test("leaves nothing of a city on the card", () => {
    // What a view without a city has: the same every time, whatever city was there.
    expect(empty).toHaveLength(3);
    expect(new Set(empty).size, empty.join()).toBe(1);
  });
});
