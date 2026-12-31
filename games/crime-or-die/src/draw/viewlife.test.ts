/**
 * One view from its first city to its last: somebody looks, takes the metro, walks, turns the wheel and stands in a car park, the browser
 * takes the graphics memory back, the city goes, comes again, and then there is another one. `frames.test.ts` begins every picture from
 * the same point. This is about what a view keeps from one moment to the next, and what it makes again.
 *
 * `viewlife.json` has for each moment, as short numbers:
 *
 * - `picture`: what the card was told for it. See `testcard.ts` for what counts
 * - `boxes`: every box near whoever plays that is made again for each picture, with how high the ground is there
 * - `made`: what was made on the card and thrown away since the moment before. Behind the bytes is a number for what is in them. In which
 *   order they came makes no difference
 *
 * When a change is meant, store them again as `map/testpins.ts` says: `PINS=write npx vitest run src/draw/viewlife.test.ts`. To see what is
 * another picture, print `studio.shoot()` on both sides.
 */
import { afterAll, beforeAll, describe, expect, test, vi } from "vitest";
import { parkedIn } from "../drive/parked";
import { Finder } from "../map/finder";
import { makeCity } from "../map/generate";
import { hashText } from "../map/num";
import { defaults } from "../map/settings";
import { diceOf } from "../map/spotdice";
import { heightAt } from "../map/terrain";
import { pinsIn } from "../map/testpins";
import type { City } from "../map/types";
import { PLAIN, testSpot } from "../play/testspot";
import { World } from "../play/world";
import { Studio } from "./testview";

vi.setConfig({ testTimeout: 60_000, hookTimeout: 180_000 });
const holds = pinsIn(new URL("./viewlife.json", import.meta.url));
const short = (code: number) => (code >>> 0).toString(36);

/** One number for what is in a list for the card. */
function codeOf(data: ArrayBufferView): number {
  const { buffer, byteOffset, byteLength } = data;
  // Most of them do not begin where a whole number can.
  const own = byteOffset % 4 === 0 ? buffer : buffer.slice(byteOffset, byteOffset + byteLength);
  const words = new Uint32Array(own, own === buffer ? byteOffset : 0, byteLength >> 2);
  let code = 0x811c9dc5;
  for (const word of words) code = Math.imul(code ^ word, 0x01000193);
  return code;
}

type Makes = "createBuffer" | "createVertexArray" | "createTexture" | "createProgram";
/** What the card has, and how that came: `+` made, `-` thrown away. */
class Stock {
  private made: Record<string, number> = {};
  private code = 0;
  /** Buffers that are there now, of those that came since this one looks. */
  readonly buffers = new Set<object>();
  constructor(gl: WebGL2RenderingContext) {
    this.counts(gl, "createBuffer", "+buffers", (b) => this.buffers.add(b));
    this.counts(gl, "createVertexArray", "+shapes");
    this.counts(gl, "createTexture", "+textures");
    this.counts(gl, "createProgram", "+programs");
    const { deleteBuffer, deleteVertexArray, bufferData } = gl;
    gl.deleteBuffer = (b) => {
      this.add("-buffers", 1);
      this.buffers.delete(b as object);
      deleteBuffer.call(gl, b);
    };
    gl.deleteVertexArray = (a) => {
      this.add("-shapes", 1);
      deleteVertexArray.call(gl, a);
    };
    const fills = bufferData as (kind: number, data: ArrayBufferView, usage: number) => void;
    gl.bufferData = ((kind: number, data: ArrayBufferView, usage: number) => {
      // What a picture fills again is in the picture, and in its boxes.
      if (usage === gl.STATIC_DRAW) {
        this.add("+bytes", data.byteLength);
        this.code += codeOf(data);
      }
      fills.call(gl, kind, data, usage);
    }) as typeof bufferData;
  }
  private add(what: string, much: number) {
    this.made[what] = (this.made[what] ?? 0) + much;
  }
  private counts(
    gl: WebGL2RenderingContext,
    name: Makes,
    what: string,
    also: (one: object) => void = () => {},
  ) {
    const own = gl[name] as () => object;
    Object.assign(gl, {
      [name]: () => {
        const one = own.call(gl);
        this.add(what, 1);
        also(one);
        return one;
      },
    });
  }
  /** Since the last time that somebody asked. */
  since(): string {
    const all = Object.entries(this.made).sort(([a], [b]) => (a < b ? -1 : 1));
    const says = all.map(([what, n]) =>
      what === "+bytes" ? `${what} ${n} (${short(this.code)})` : `${what} ${n}`,
    );
    [this.made, this.code] = [{}, 0];
    return says.join(", ") || "nothing";
  }
}

/**
 * One small island with everything on its lines. Making a city and handing it to the card is nearly all the time this takes. It has hills,
 * or nothing that stands at a wrong height would show.
 */
const SMALL = {
  ...{ "island-count": 1, "hub-size": 2.5, hilliness: "hilly" },
  "transit-mix": "tram-and-express-and-metro",
};
const cityOf = (seed: string): City => makeCity({ ...defaults(), ...PLAIN, ...SMALL, seed });
/** A street that lies some metres higher than the same spot of another city. The middle of a city is always flat. */
function hillOf(city: City, other: City): { x: number; y: number } {
  const finder = new Finder(city);
  const { x: hx, y: hy } = city.islands[0] as City["islands"][0];
  for (let r = 100; r < 1300; r += 10) {
    for (let k = 0; k < 48; k++) {
      const way = (k / 48) * Math.PI * 2;
      const [x, y] = [hx + Math.cos(way) * r, hy + Math.sin(way) * r];
      const [here, there] = [city, other].map((c) => heightAt(c.terrain, x, y)) as [number, number];
      if (here < 5 || Math.abs(here - there) < 5) continue;
      const around = [-4, 0, 4].flatMap((a) => [-4, 0, 4].map((b) => [a, b] as const));
      if (around.every(([a, b]) => !finder.blockAt(x + a, y + b))) return { x, y };
    }
  }
  throw new Error("No street on a hill");
}

interface Moment {
  picture?: string;
  boxes?: string;
  made: string;
}
/** Every moment by its name, in the order in which they came. */
const moments: Record<string, Moment> = {};
/** What is left each time that a city went. */
const empty: { buffers: number; names: unknown[]; follow: unknown }[] = [];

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
    const { calls, boxes } = studio.shoot();
    moments[name] = {
      picture: `${calls.length} lines, ${short(hashText(calls.join("\n")))}`,
      ...(view.play && { boxes: `${boxes.length} lines, ${short(hashText(boxes.join("\n")))}` }),
      made: stock.since(),
    };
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
  const walks = ({ x, y }: { x: number; y: number }): World => {
    view.camera = { x, y, height: 45 };
    // The traffic begins with the first picture, and whoever plays needs it to be there.
    view.flow?.advance(studio.now, { x0: x - 60, y0: y - 40, x1: x + 60, y1: y + 40 });
    const me = view.startPlay((flow, rides) => new World(flow, x, y, parkedIn, diceOf, rides));
    studio.run(1);
    return me as World;
  };
  const turns = (times: number, name: string) => {
    view.zoomBy(times);
    studio.run(1);
    shoots(name);
  };
  /** On the first floor of a car park building. */
  const parks = ({ garages, hero }: World) => {
    const [garage] = garages.all;
    if (!garage) throw new Error("No car park in this city");
    const [x, y] = garage.toMap(garage.door[0] + 5, 6);
    Object.assign(hero, { x, y });
    studio.run(0.3);
    Object.assign(hero, { x, y, h: garage.storey });
    studio.run(0.2);
  };
  /** Down on a platform of the metro. */
  const takesMetro = ({ travels, hero }: World, city: City) => {
    const { stations, lines } = (city.islands[0] as City["islands"][0]).transit;
    const station = stations.find((s) => lines[s.line]?.system === "metro");
    if (!station || !travels) throw new Error("No station of the metro");
    const walk = travels.walkOf(0, station.stop);
    const floor = station.floors.findIndex((f) => f.kind === "platform");
    const { x, y, at } = walk.onPlatform(station, floor, station.x, station.y);
    Object.assign(hero, { x, y });
    travels.now = { kind: "station", island: 0, stop: station.stop, walk, at };
    studio.run(1);
  };
  const loses = (name: string) => {
    card.lose();
    stock.buffers.clear();
    view.revive();
    makes(name);
  };
  const goes = (name: string) => {
    view.clear();
    const { labels, places, transit, follow } = view;
    empty.push({ buffers: stock.buffers.size, names: [...labels, ...places, ...transit], follow });
    makes(name);
  };
  const comes = (name: string, city: City) => {
    view.addCity(city);
    view.settle();
    makes(name);
  };

  // Only once: this also puts back what a view knows.
  studio.over(0, 0, 300);
  stock.since();
  looks("first city", first);
  const me = walks(testSpot(first));
  shoots("first city: somebody walks");
  // As in a bed of a hospital: the camera is very close, and only goes up after a while. Unless they turn the wheel.
  me.woke++;
  studio.run(0.2);
  shoots("first city: they wake up");
  turns(0.6, "first city: they look closer");
  turns(0.1, "first city: as close as they can");
  turns(10, "first city: as far as they can");
  parks(me);
  shoots("first city: they stand in a car park");
  loses("the card is lost there");
  shoots("after that: they still stand there");
  view.stopPlay();
  looks("after that", first);

  const shop = [...me.shops.values()][0]?.unit;
  if (!shop) throw new Error("No shop where they walked");
  view.camera = { x: shop.x, y: shop.y, height: 45 };
  view.peek(shop);
  studio.run(0.5);
  shoots("after that: a look into a shop");
  loses("the card is lost there too");
  shoots("after both: still a look into that shop");
  goes("the city goes, from in that shop");

  comes("the same city again", first);
  looks("the same city again", first);
  takesMetro(walks(testSpot(first)), first);
  shoots("the same city again: somebody in the metro");
  view.follow = { service: 0, number: 0 };
  goes("the city goes, from down there");

  comes("another city", second);
  looks("another city", second);
  walks(hillOf(second, first));
  shoots("another city: somebody walks up a hill, as far away as before");
  goes("at the end");
});
afterAll(() => studio.close());

describe("the life of a view", () => {
  test("is what it was: every picture, and what is made for it", () => {
    for (const [name, moment] of Object.entries(moments)) holds(name, moment);
  });
  test("leaves nothing of a city behind, on the card or in the view", () => {
    expect(empty).toHaveLength(3);
    for (const { buffers, names, follow } of empty) {
      expect(buffers).toBe(empty[0]?.buffers);
      expect(names).toEqual([]);
      expect(follow).toBeNull();
    }
  });
});
